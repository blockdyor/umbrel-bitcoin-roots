import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import path from 'node:path'
import {tmpdir} from 'node:os'
import {packageUmbrel} from '../scripts/package-umbrel.mjs'

test('release artifact carries matching provider exports and a pinned image', async (t) => {
	const tmp = await mkdtemp(path.join(tmpdir(), 'roots-release-'))
	t.after(() => rm(tmp, {force: true, recursive: true}))
	const target = path.join(tmp, 'package')
	const manifest = await readFile('umbrel/bitcoin-roots/umbrel-app.yml', 'utf8')
	const version = manifest
		.match(/^version: '(.+)'$/m)[1]
		.replace('.0-roots.', '-roots.')
		.replace(/-patch\.[1-9]\d*$/, '')
	const image = 'ghcr.io/blockdyor/umbrel-bitcoin-roots:v' + version
	await assert.rejects(packageUmbrel(image, target), /digest-pinned/)
	const pinned = image + '@sha256:' + 'a'.repeat(64)
	await assert.rejects(packageUmbrel(pinned.replace(':v', ':v9'), target), /version differs/)
	await packageUmbrel(pinned, target)
	const compose = await readFile(target + '/docker-compose.yml', 'utf8')
	assert.ok(compose.includes('image: ' + pinned))
	assert.ok(!compose.includes('ROOTS_IMAGE'))
	assert.ok(compose.includes('tor-init:'))
	assert.ok(compose.includes('condition: service_completed_successfully'))
	assert.ok(compose.includes('/data/tor/public:/data/tor:ro'))
	for (const file of ['exports.sh', 'hooks/tor-entrypoint.sh', 'umbrel-app.yml', 'data/tor/public/.gitkeep']) {
		assert.deepEqual(await readFile(target + '/' + file), await readFile('umbrel/bitcoin-roots/' + file))
	}
})
