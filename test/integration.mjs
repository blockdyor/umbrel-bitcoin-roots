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
	for (const subdir of ['bitcoin', 'app', 'tor']) {
		const dir = path.join(directory, 'data', subdir)
		await mkdir(dir)
		await chmod(dir, 0o777)
	}
	await cp('umbrel/bitcoin-roots/hooks', path.join(directory, 'hooks'), {recursive: true})
	await writeFile(
		override,
		`services:
  app_proxy:
    image: busybox:1.37
  app:
    ports: !reset []
    environment:
      DEFAULT_CHAIN: regtest
networks:
  default:
    ipam:
      config:
        - subnet: 10.21.0.0/16
`,
	)
	await mkdir(path.join(directory, 'data', 'tor', 'public'))
	compose('config', '--quiet')
	// The CI runner can have a different UID. Only the isolated Tor fixture needs owner-only mode.
	compose('run', '--rm', '--no-deps', '--user', '0:0', '--entrypoint', 'chown', 'tor', '-R', '1000:1000', '/data/tor')
	compose('up', '-d', 'app')
	await until(() => assert.equal(rpc('getblockchaininfo').chain, 'regtest'))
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
	node(`import {readFileSync} from 'node:fs'; import assert from 'node:assert/strict';
const conf = readFileSync('/data/bitcoin/umbrel-bitcoin.conf','utf8');
assert.ok(conf.includes('bind=10.21.120.8:8333'));
assert.ok(!conf.includes(':8334=onion'));
for(const kind of ['p2p','electrum','rpc']) {
  assert.throws(()=>readFileSync('/data/tor/'+kind+'/hs_ed25519_secret_key'), {code:'ENOENT'})
}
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
		await rm(directory, {recursive: true, force: true}).catch(() => {})
	}
}
