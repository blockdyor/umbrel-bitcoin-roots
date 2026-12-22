import {cp, readFile, writeFile, mkdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

const source = 'umbrel/bitcoin-roots'

async function validateTag(tag, {packageOnly = false} = {}) {
	const match = /^v(\d+\.\d+)(-roots\.\d+-blockdyor\.\d+)$/.exec(tag)
	const manifest = await readFile(source + '/umbrel-app.yml', 'utf8')
	// Only packaging an existing digest may use an Umbrel-only revision.
	// Keep --check-tag strict so a package patch cannot republish the base image.
	const version = manifest.match(/^version: '([^']+)'$/m)?.[1]
	const base = packageOnly ? version?.replace(/-patch\.[1-9]\d*$/, '') : version
	if (!match || base !== match[1] + '.0' + match[2]) throw new Error('Package version differs from release tag')
	return manifest
}

export async function packageUmbrel(image, target) {
	const match = /^ghcr\.io\/[a-z0-9._-]+\/[a-z0-9._-]+:([a-z0-9.-]+)@sha256:[a-f0-9]{64}$/.exec(image)
	if (!match) throw new Error('Expected a digest-pinned Bitcoin Roots release')
	const manifest = await validateTag(match[1], {packageOnly: true})
	const template = await readFile(source + '/docker-compose.yml', 'utf8')
	const compose = template.replace(/\$\{ROOTS_IMAGE:[^}]+\}/, image)
	if (compose === template) throw new Error('Missing image placeholder')
	// Use a fresh directory and copy only package files. Never distribute local data.
	await mkdir(target)
	for (const dir of ['app', 'bitcoin', 'i2pd', 'tor/public']) {
		await mkdir(target + '/data/' + dir, {recursive: true})
		await writeFile(target + '/data/' + dir + '/.gitkeep', '')
	}
	for (const file of ['exports.sh', 'hooks/tor-entrypoint.sh']) await cp(source + '/' + file, target + '/' + file)
	await writeFile(target + '/umbrel-app.yml', manifest)
	await writeFile(target + '/docker-compose.yml', compose)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	if (process.argv[2] === '--check-tag') await validateTag(process.argv[3])
	else {
		await mkdir('dist', {recursive: true})
		await packageUmbrel(process.argv[2], 'dist/bitcoin-roots')
	}
}
