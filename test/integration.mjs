// Runs the actual Umbrel package with an isolated regtest datadir and network.
// No public Tor bootstrap, blockchain download, or registry write is required.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtemp, mkdir, writeFile, cp, chmod, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const directory = await mkdtemp(path.join(tmpdir(), 'roots-integration-'))
const subnetPrefix = process.env.E2E_SUBNET_PREFIX ?? ['10', '21'].join('.')
const dockerBin = process.env.DOCKER_BIN ?? '/usr/bin/docker'
const env = {
	...process.env,
	APP_DATA_DIR: directory,
	ROOTS_IMAGE: process.env.ROOTS_IMAGE || 'umbrel-bitcoin-roots:prod',
	NETWORK_IP: `${subnetPrefix}.0.0`,
	APP_BITCOIN_ROOTS_NODE_IP: `${subnetPrefix}.120.8`,
	APP_BITCOIN_ROOTS_TOR_IP: `${subnetPrefix}.120.9`,
	APP_BITCOIN_ROOTS_I2P_IP: `${subnetPrefix}.120.10`,
	APP_BITCOIN_ROOTS_RPC_USER: 'umbrel',
	APP_BITCOIN_ROOTS_RPC_PASS: 'integrationrpcpassword',
	APP_BITCOIN_ROOTS_TOR_PASSWORD: 'integrationtorpassword',
	DEVICE_DOMAIN_NAME: 'localhost',
}
const gateway = `${subnetPrefix}.0.1`
const override = path.join(directory, 'compose.yml')
const args = [
	'compose',
	'-p',
	`roots-test-${process.pid}`,
	'-f',
	'umbrel/bitcoin-roots/docker-compose.yml',
	'-f',
	override,
]
function compose(...command) {
	return execFileSync(dockerBin, [...args, ...command], {
		env,
		encoding: 'utf8',
		timeout: 180_000,
		maxBuffer: 8 * 1024 * 1024,
	})
}
// Only the temporary test data is mounted. The host runner can have a different UID.
function fixture(script) {
	execFileSync(
		dockerBin,
		[
			'run',
			'--rm',
			'--network',
			'none',
			'--user',
			'0:0',
			'--entrypoint',
			'sh',
			'--mount',
			`type=bind,src=${path.join(directory, 'data')},dst=/fixture`,
			env.ROOTS_IMAGE,
			'-ec',
			script,
		],
		{timeout: 60_000},
	)
}
async function cleanupFixture() {
	try {
		await rm(directory, {recursive: true, force: true})
	} catch (error) {
		if (!['EACCES', 'EPERM', 'ENOTEMPTY'].includes(error.code)) throw error
		// A non-1000 runner cannot traverse Tor's private directories.
		fixture('rm -rf /fixture/tor /fixture/app /fixture/bitcoin')
		await rm(directory, {recursive: true, force: true})
	}
}
const node = (code) => compose('exec', '-T', 'app', 'node', '--input-type=module', '-e', code)
// The Umbrel package keeps RPC on 8332 even when the test selects regtest.
const rpc = (method, ...params) =>
	JSON.parse(
		compose(
			'exec',
			'-T',
			'app',
			'bitcoin-cli',
			'-datadir=/data/bitcoin',
			'-regtest',
			'-rpcport=8332',
			method,
			...params,
		),
	)

async function configureGateway() {
	// Umbrel 2 resolves the proxy address from the gateway fragment before starting Compose.
	await writeFile(path.join(directory, 'docker-compose.app_gateway.yml'), 'services: {}\n')
	const script = `
set -euo pipefail
derive_entropy() { printf '%s' "$1" | sha256sum | cut -d ' ' -f 1; }
source umbrel/bitcoin-roots/exports.sh
printf '%s' "$APP_BITCOIN_ROOTS_MANAGEMENT_PROXY_IP"
`
	env.APP_BITCOIN_ROOTS_MANAGEMENT_PROXY_IP = execFileSync('/bin/bash', ['-c', script], {
		encoding: 'utf8',
		env: {
			...env,
			EXPORTS_APP_ID: 'bitcoin-roots',
			EXPORTS_APP_DATA_DIR: path.join(directory, 'data'),
			SCRIPT_DOCKER_FRAGMENTS: directory,
			GATEWAY_IP: gateway,
		},
	})
	assert.equal(env.APP_BITCOIN_ROOTS_MANAGEMENT_PROXY_IP, gateway)
}

async function checkGatewayAccess() {
	// Linux routes host requests to the container through the test bridge's gateway.
	const url = `http://${env.APP_BITCOIN_ROOTS_NODE_IP}:3000/api/bitcoind/status`
	const response = await fetch(url, {signal: AbortSignal.timeout(5000)})
	assert.equal(response.status, 200, 'The Umbrel host gateway must reach the dashboard API')
	assert.equal((await response.json()).running, true)

	// A second container on the same bridge is not the host gateway.
	const peerStatus = compose(
		'run',
		'--rm',
		'--no-deps',
		'-T',
		'--entrypoint',
		'node',
		'peer',
		'--input-type=module',
		'-e',
		`const response = await fetch(process.argv[1], {signal: AbortSignal.timeout(5000)}); console.log(response.status)`,
		url,
	)
	assert.equal(peerStatus.trim(), '403', 'Unrelated app containers must remain blocked')
}

async function until(check) {
	let failure
	for (let attempt = 0; attempt < 60; attempt++) {
		try {
			return await check()
		} catch (error) {
			failure = error
		}
		await delay(2000)
	}
	throw failure
}

try {
	await chmod(directory, 0o755)
	await mkdir(path.join(directory, 'data'), {mode: 0o777})
	for (const subdir of ['bitcoin', 'app']) {
		const dir = path.join(directory, 'data', subdir)
		await mkdir(dir)
		await chmod(dir, 0o777)
	}
	await cp('umbrel/bitcoin-roots/hooks', path.join(directory, 'hooks'), {recursive: true})
	await configureGateway()
	await writeFile(
		override,
		`services:
  app_proxy:
    image: busybox:1.37
  peer:
    image: ${env.ROOTS_IMAGE}
  app:
    ports: !reset []
    environment:
      DEFAULT_CHAIN: regtest
networks:
  default:
    ipam:
      config:
        - subnet: ${env.NETWORK_IP}/16
          gateway: ${gateway}
`,
	)
	compose('config', '--quiet')
	// Reproduce a Docker-created root-owned public bind source inside existing Tor state.
	// Only the shipped tor-init service may make it writable by Tor.
	fixture(`
		install -d -m 0700 -o 1000 -g 1000 /fixture/tor
		install -d -m 0755 -o 0 -g 0 /fixture/tor/public
		test "$(stat -c '%u:%g:%a' /fixture/tor)" = '1000:1000:700'
		test "$(stat -c '%u:%g:%a' /fixture/tor/public)" = '0:0:755'
	`)
	compose('up', '-d', 'app')
	await until(() => assert.equal(rpc('getblockchaininfo').chain, 'regtest'))
	await checkGatewayAccess()
	const versionInfo = JSON.parse(
		node(
			`const r = await fetch('http://127.0.0.1:3000/api/bitcoind/version'); if (!r.ok) throw new Error('HTTP ' + r.status); console.log(JSON.stringify(await r.json()));`,
		),
	)
	assert.equal(versionInfo.implementation, 'Bitcoin Roots')
	assert.match(versionInfo.version, /^v\d+\.\d+(?:\.\d+)?-roots\.\d+$/)
	const network = rpc('getnetworkinfo')
	const onion = network.networks.find((entry) => entry.name === 'onion')
	assert.equal(onion.proxy, '10.21.120.9:9050')
	assert.equal(onion.reachable, true)
	// Exercise the SOCKS protocol and authenticated control protocol from the app.
	node(`
import net from 'node:net';
import assert from 'node:assert/strict';
async function exchange(port, request, expected) {
  await new Promise((resolve, reject) => {
    const socket = net.connect(port, process.env.TOR_HOST, () => socket.write(request));
    let response = Buffer.alloc(0);
    socket.setTimeout(5000, () => socket.destroy(new Error('Tor timeout')));
    socket.on('error', reject);
    socket.on('data', chunk => {
      response = Buffer.concat([response, chunk]);
      if (response.length < expected.length) return;
      socket.destroy();
      try { assert.deepEqual(response.subarray(0, expected.length), expected); resolve(); }
      catch (error) { reject(error); }
    });
  });
}
await exchange(9050, Buffer.from([5,1,0]), Buffer.from([5,0]));
await exchange(9051, 'AUTHENTICATE "' + process.env.TOR_CONTROL_PASSWORD + '"\\r\\n', Buffer.from('250 OK'));
`)
	const details = () =>
		JSON.parse(
			node(
				`const r = await fetch('http://127.0.0.1:3000/api/connect/details'); if (!r.ok) throw new Error('HTTP ' + r.status); console.log(JSON.stringify(await r.json()));`,
			),
		)
	const first = await until(() => {
		const result = details()
		assert.equal(result.p2p.tor.enabled, false)
		assert.equal(result.p2p.local.enabled, false)
		assert.deepEqual(new Set(Object.keys(result.rpc)), new Set(['local', 'tor']))
		for (const endpoint of Object.values(result.rpc)) {
			assert.deepEqual(new Set(Object.keys(endpoint)), new Set(['host', 'port']))
		}
		assert.match(result.p2p.tor.host, /^[a-z2-7]{56}\.onion$/)
		assert.match(result.rpc.tor.host, /^[a-z2-7]{56}\.onion$/)
		assert.match(result.electrum.tor.host, /^[a-z2-7]{56}\.onion$/)
		return result
	})
	// Verify actual Tor identities exist, but only their public names reach the app.
	assert.equal(compose('exec', '-T', 'tor', 'id', '-u').trim(), '1000')
	assert.equal(compose('exec', '-T', 'tor', 'stat', '-c', '%u:%g', '/data/tor/public').trim(), '1000:1000')
	for (const kind of ['p2p', 'rpc', 'electrum']) {
		compose('exec', '-T', 'tor', 'bash', '-c', 'test -s "$1"', '_', `/data/tor/${kind}/hs_ed25519_secret_key`)
		assert.equal(compose('exec', '-T', 'tor', 'cat', `/data/tor/${kind}/hostname`).trim(), first[kind].tor.host)
	}
	node(`import {readdirSync} from 'node:fs'; import assert from 'node:assert/strict';
for (const kind of ['p2p', 'rpc', 'electrum']) {
  assert.deepEqual(readdirSync('/data/tor/' + kind), ['hostname']);
}`)
	node(`import {readFileSync} from 'node:fs'; import assert from 'node:assert/strict';
const conf = readFileSync('/data/bitcoin/umbrel-bitcoin.conf','utf8');
assert.ok(conf.includes('bind=10.21.120.8:8333'));
assert.ok(!conf.includes(':8334=onion'));
assert.ok(!conf.includes(':38333'));`)
	// Test both kinds of blank wallet on isolated regtest. Neither fixture contains key material.
	for (const [name, disableKeys] of [
		['watchonly', 'true'],
		['rejected', 'false'],
	]) {
		rpc('createwallet', name, disableKeys, 'true')
		rpc('unloadwallet', name, 'false')
	}
	node(`import assert from 'node:assert/strict';
for (const [name,status] of [['rejected',403],['watchonly',200]]) {
  const response = await fetch('http://127.0.0.1:3000/api/wallet/'+name+'/load', {
    method:'POST', headers:{'X-Roots-Request':'1'}
  });
  assert.equal(response.status,status,await response.text())
}`)
	assert.deepEqual(rpc('listwallets'), ['watchonly'])
	// Use the real settings API to enable incoming Tor, proxy clearnet traffic, strict Roots policy filters, and built-in Electrum server.
	node(`const r = await fetch('http://127.0.0.1:3000/api/config/settings', {
  method: 'PATCH', headers: {'X-Roots-Request': '1','Content-Type': 'application/json'},
  body: JSON.stringify({
    listen: ['tor'],
    proxy: true,
    electrum: true,
    datacarrier: false,
    rejecttokens: true,
    rejectparasites: true,
    permitbaremultisig: false,
    mempoolreplacement: '0',
    permitephemeral: [],
  })
}); if (!r.ok) throw new Error('Settings HTTP ' + r.status + ': ' + await r.text());`)
	await until(() => {
		const updated = rpc('getnetworkinfo')
		assert.deepEqual(rpc('listwallets'), ['watchonly'])
		assert.equal(updated.networks.find((entry) => entry.name === 'ipv4').proxy, '10.21.120.9:9050')
	})
	node(`import {readFileSync} from 'node:fs'; import assert from 'node:assert/strict';
const conf = readFileSync('/data/bitcoin/umbrel-bitcoin.conf', 'utf8');
assert.ok(conf.includes('torcontrol=10.21.120.9:9051'));
assert.ok(conf.includes('listenonion=1'));
assert.ok(conf.includes(':8334=onion'));
assert.ok(!conf.includes(':38333'));
assert.ok(conf.includes('electrum=1'));
assert.ok(conf.includes('txindex=1'));
assert.ok(conf.includes('txoscriptindex=1'));
assert.ok(conf.includes('txospenderindex=1'));
assert.ok(conf.includes('datacarrier=0'));
assert.ok(conf.includes('rejecttokens=1'));
assert.ok(conf.includes('rejectparasites=1'));
assert.ok(conf.includes('mempoolreplacement=0'));
assert.ok(conf.includes('permitephemeral=0'));`)
	// Verify built-in Electrum status endpoint and real Electrum JSON-RPC handshake through our TCP forwarder (port 50003).
	await until(() => {
		const status = JSON.parse(
			node(
				`const r = await fetch('http://127.0.0.1:3000/api/electrum/status'); if (!r.ok) throw new Error('HTTP ' + r.status); console.log(JSON.stringify(await r.json()));`,
			),
		)
		assert.equal(status.enabled, true)
		assert.equal(status.indexes.txindex?.synced, true)
		assert.equal(status.indexes.txoscriptindex?.synced, true)
		assert.equal(status.indexes.txospenderindex?.synced, true)
	})
	await until(() => {
		const reply = JSON.parse(
			node(`
import net from 'node:net';
const out = await new Promise((resolve, reject) => {
  const s = net.connect(50003, '127.0.0.1', () => s.write('{"id":1,"method":"server.version","params":["roots-ci","1.4"]}\\n'));
  let buf = '';
  s.setTimeout(5000, () => s.destroy(new Error('Electrum timeout')));
  s.on('error', reject);
  s.on('data', (chunk) => {
    buf += chunk.toString('utf8');
    if (buf.includes('\\n')) { s.end(); resolve(buf.trim()); }
  });
});
console.log(out);
`),
		)
		assert.equal(reply.id, 1)
		assert.ok(Array.isArray(reply.result), `unexpected Electrum server.version reply: ${JSON.stringify(reply)}`)
	})
	compose('restart', 'tor')
	await until(() =>
		assert.equal(compose('exec', '-T', 'tor', 'cat', '/data/tor/p2p/hostname').trim(), first.p2p.tor.host),
	)
	assert.equal(details().rpc.tor.host, first.rpc.tor.host)
	assert.equal(details().p2p.tor.enabled, true)
	assert.equal(details().p2p.local.enabled, false)
	console.log(
		'PASS: Roots regtest RPC, Tor proxy, SOCKS handshake, control authentication, settings restart, onion discovery and persistence',
	)
} catch (error) {
	try {
		console.error(compose('logs', '--no-color', '--tail', '100'))
	} catch {}
	throw error
} finally {
	try {
		compose('down', '--volumes', '--remove-orphans', '--timeout', '30')
	} finally {
		await cleanupFixture().catch((error) => console.warn('Could not remove temporary test data', error.message))
	}
}
