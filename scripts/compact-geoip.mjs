import {mkdirSync, openSync, readFileSync, closeSync, writeSync} from 'node:fs'
import {createRequire} from 'node:module'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const require = createRequire(import.meta.url)
const DEFAULT_OUT_DIR = path.resolve('apps/backend/dist/geoip')
const geoDataDir = path.join(path.dirname(require.resolve('geoip-lite/package.json')), 'data')

const NO_LOCATION = 0xffffffff
const GAP_SENTINEL = 0xffff
const MAX_U32 = 0xffffffff
const MAX_U64 = 0xffffffffffffffffn

// Quantize to 0.25 degrees (~27 km — still ~4x finer than the Globe's 120 km H3 res-3 hexes)
// so adjacent ISP subnets in the same metro coalesce into a single range and fit in a uint16 palette.
const quantizeDeg100 = (raw10000) => Math.round(raw10000 / 2500) * 25

function createPalette() {
	const indexByKey = new Map()
	const coords = []

	return {
		intern(lat100, lng100) {
			const key = ((lat100 + 9000) << 16) | (lng100 + 18000)
			let idx = indexByKey.get(key)
			if (idx === undefined) {
				idx = coords.length
				if (idx >= GAP_SENTINEL) {
					throw new Error(`GeoIP palette exceeded uint16 limit (${GAP_SENTINEL})`)
				}
				indexByKey.set(key, idx)
				coords.push([lat100, lng100])
			}
			return idx
		},
		write(dstFile) {
			const buf = Buffer.allocUnsafe(coords.length * 4)
			for (let i = 0; i < coords.length; i++) {
				buf.writeInt16BE(coords[i][0], i * 4)
				buf.writeInt16BE(coords[i][1], i * 4 + 2)
			}
			const fd = openSync(dstFile, 'w')
			try {
				writeSync(fd, buf)
			} finally {
				closeSync(fd)
			}
			console.log(`[compact-geoip] palette: ${coords.length} coords (${(buf.length / 1e3).toFixed(1)} KB)`)
		},
	}
}

// Start-only transition table: 6 bytes/entry (uint32BE start + uint16BE paletteIdx).
// Unallocated address gaps are marked with GAP_SENTINEL (0xffff), cutting size 50% vs floor+ceil+lat+lng.
function compactV4(srcFile, dstFile, palette) {
	const data = readFileSync(srcFile)
	const count = Math.floor(data.length / 24)
	// Worst case: every range + a gap sentinel + 1 trailing sentinel
	const out = Buffer.allocUnsafe((count * 2 + 1) * 6)
	let outCount = 0
	let prevFloor = 0
	let prevCeil = 0
	let prevIdx = 0
	let hasPrev = false
	let lastEmittedCeil = -1

	const emitEntry = (start, idx) => {
		const off = outCount * 6
		out.writeUInt32BE(start, off)
		out.writeUInt16BE(idx, off + 4)
		outCount++
	}

	const flush = () => {
		if (lastEmittedCeil >= 0 && prevFloor > lastEmittedCeil + 1) {
			emitEntry(lastEmittedCeil + 1, GAP_SENTINEL)
		}
		emitEntry(prevFloor, prevIdx)
		lastEmittedCeil = prevCeil
	}

	for (let i = 0; i < count; i++) {
		const off = i * 24
		const loc = data.readUInt32BE(off + 8)
		if (loc >= NO_LOCATION) continue
		let floor = data.readUInt32BE(off)
		const ceil = data.readUInt32BE(off + 4)
		const idx = palette.intern(quantizeDeg100(data.readInt32BE(off + 12)), quantizeDeg100(data.readInt32BE(off + 16)))

		if (hasPrev && floor <= prevCeil) {
			if (ceil <= prevCeil) continue
			if (idx === prevIdx) {
				prevCeil = ceil
				continue
			}
			floor = prevCeil + 1
		}

		if (hasPrev && idx === prevIdx && floor <= prevCeil + 1) {
			if (ceil > prevCeil) prevCeil = ceil
		} else {
			if (hasPrev) flush()
			prevFloor = floor
			prevCeil = ceil
			prevIdx = idx
			hasPrev = true
		}
	}
	if (hasPrev) flush()
	if (lastEmittedCeil >= 0 && lastEmittedCeil < MAX_U32) {
		emitEntry(lastEmittedCeil + 1, GAP_SENTINEL)
	}

	const fd = openSync(dstFile, 'w')
	try {
		writeSync(fd, out.subarray(0, outCount * 6))
	} finally {
		closeSync(fd)
	}
	console.log(
		`[compact-geoip] v4: ${count} (${(data.length / 1e6).toFixed(1)} MB) -> ${outCount} (${((outCount * 6) / 1e6).toFixed(1)} MB)`,
	)
}

// Start-only transition table: 10 bytes/entry (uint64BE start + uint16BE paletteIdx).
function compactV6(srcFile, dstFile, palette) {
	const data = readFileSync(srcFile)
	const count = Math.floor(data.length / 48)
	const out = Buffer.allocUnsafe((count * 2 + 1) * 10)
	let outCount = 0
	let prevFloor = 0n
	let prevCeil = 0n
	let prevIdx = 0
	let hasPrev = false
	let lastEmittedCeil = -1n

	const emitEntry = (start, idx) => {
		const off = outCount * 10
		out.writeBigUInt64BE(start, off)
		out.writeUInt16BE(idx, off + 8)
		outCount++
	}

	const flush = () => {
		if (lastEmittedCeil >= 0n && prevFloor > lastEmittedCeil + 1n) {
			emitEntry(lastEmittedCeil + 1n, GAP_SENTINEL)
		}
		emitEntry(prevFloor, prevIdx)
		lastEmittedCeil = prevCeil
	}

	for (let i = 0; i < count; i++) {
		const off = i * 48
		const loc = data.readUInt32BE(off + 32)
		if (loc >= NO_LOCATION) continue
		let floor = data.readBigUInt64BE(off)
		const ceil = data.readBigUInt64BE(off + 16)
		const idx = palette.intern(quantizeDeg100(data.readInt32BE(off + 36)), quantizeDeg100(data.readInt32BE(off + 40)))

		if (hasPrev && floor <= prevCeil) {
			if (ceil <= prevCeil) continue
			if (idx === prevIdx) {
				prevCeil = ceil
				continue
			}
			floor = prevCeil + 1n
		}

		if (hasPrev && idx === prevIdx && floor <= prevCeil + 1n) {
			if (ceil > prevCeil) prevCeil = ceil
		} else {
			if (hasPrev) flush()
			prevFloor = floor
			prevCeil = ceil
			prevIdx = idx
			hasPrev = true
		}
	}
	if (hasPrev) flush()
	if (lastEmittedCeil >= 0n && lastEmittedCeil < MAX_U64) {
		emitEntry(lastEmittedCeil + 1n, GAP_SENTINEL)
	}

	const fd = openSync(dstFile, 'w')
	try {
		writeSync(fd, out.subarray(0, outCount * 10))
	} finally {
		closeSync(fd)
	}
	console.log(
		`[compact-geoip] v6: ${count} (${(data.length / 1e6).toFixed(1)} MB) -> ${outCount} (${((outCount * 10) / 1e6).toFixed(1)} MB)`,
	)
}

export function compactGeoip(outDir = DEFAULT_OUT_DIR) {
	mkdirSync(outDir, {recursive: true})
	const palette = createPalette()
	compactV4(path.join(geoDataDir, 'geoip-city.dat'), path.join(outDir, 'geoip-v4.bin'), palette)
	compactV6(path.join(geoDataDir, 'geoip-city6.dat'), path.join(outDir, 'geoip-v6.bin'), palette)
	palette.write(path.join(outDir, 'geoip-palette.bin'))
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	compactGeoip()
}
