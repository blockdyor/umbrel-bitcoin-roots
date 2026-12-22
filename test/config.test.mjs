import assert from 'node:assert/strict'
import {after, test} from 'node:test'
import {mkdtemp, mkdir, writeFile, readFile, rm, stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

const directory = await mkdtemp(path.join(tmpdir(), 'roots-config-'))
Object.assign(process.env, {
	RPC_PASS: 'unit-test-only',
	BITCOIN_DIR: path.join(directory, 'bitcoin'),
	APP_STATE_DIR: path.join(directory, 'app'),
	BITCOIND_BIN: '/bin/true',
	BITCOIND_IP: '10.21.120.8',
	TOR_HOST: '10.21.120.9',
	TOR_SOCKS_PORT: '9050',
	TOR_CONTROL_PORT: '9051',
	TOR_CONTROL_PASSWORD: 'testpassword',
	I2P_HOST: '10.21.120.10',
	I2P_SAM_PORT: '7656',
})
await mkdir(process.env.APP_STATE_DIR)
const {ensureConfig} = await import('../dist/modules/config/config.js')
after(() => rm(directory, {recursive: true, force: true}))

async function configure(settings) {
	await writeFile(path.join(process.env.APP_STATE_DIR, 'settings.json'), JSON.stringify(settings))
	await ensureConfig()
	return (await readFile(path.join(process.env.BITCOIN_DIR, 'umbrel-bitcoin.conf'), 'utf8')).split('\n')
}

test('default outgoing Tor uses the packaged SOCKS endpoint', async () => {
	const lines = await configure({})
	assert.ok(lines.includes('onlynet=onion'))
	assert.ok(lines.includes('onion=10.21.120.9:9050'))
	assert.ok(lines.includes('listenonion=0'))
	assert.ok(!lines.some((line) => line.startsWith('torpassword=')))
	assert.ok(!lines.some((line) => line.includes('undefined')))
})

test('incoming Tor configures control authentication and the onion listener', async () => {
	const lines = await configure({listen: ['tor']})
	for (const line of [
		'listenonion=1',
		'torcontrol=10.21.120.9:9051',
		'torpassword=testpassword',
		'bind=10.21.120.8:8334=onion',
	]) {
		assert.ok(lines.includes(line), line)
	}
})

test('clearnet proxy is opt-in and removed when Tor is disabled', async () => {
	let lines = await configure({proxy: true})
	assert.ok(lines.includes('proxy=10.21.120.9:9050'))
	lines = await configure({onlynet: ['clearnet'], listen: [], proxy: true})
	assert.ok(!lines.some((line) => /^(proxy|onion|torcontrol|torpassword)=/.test(line)))
	assert.ok(lines.includes('listenonion=0'))
})

test('default Bitcoin Roots relay and mining policy options are written', async () => {
	const lines = await configure({})
	for (const expected of [
		'datacarrier=1',
		'datacarriersize=83',
		'datacarriercost=1',
		'datacarrierfullcount=1',
		'acceptnonstddatacarrier=0',
		'permitbaredatacarrier=0',
		'rejectparasites=1',
		'rejecttokens=0',
		'permitbaremultisig=0',
		'permitbarepubkey=0',
		'permitbareanchor=1',
		'permitephemeral=anchor,-dust,-send',
		'acceptunknownwitness=1',
		'mempoolreplacement=fee,-optin',
		'mempooltruc=enforce',
		'spkreuse=allow',
		'maxscriptsize=1650',
		'bytespersigop=20',
		'bytespersigopstrict=20',
		'maxtxlegacysigops=2500',
		'subdustfeepenalty=1',
		'dustdynamic=off',
		'minrelaycoinblocks=0',
		'minrelaymaturity=0',
		'blockmaxsize=4000000',
		'blockmaxweight=1200000',
		'blockprioritysize=100000',
	]) {
		assert.ok(lines.includes(expected), `missing ${expected}`)
	}
})

test('strict filtering and ephemeral policy overrides serialize cleanly', async () => {
	let lines = await configure({
		datacarrier: false,
		datacarriercost: 2.5,
		rejecttokens: true,
		rejectparasites: true,
		permitbaremultisig: false,
		mempoolreplacement: '0',
		mempooltruc: 'reject',
		spkreuse: 'conflict',
		permitephemeral: [],
		dustdynamic: 'target:6',
		blockmaxsize: 1_000_000,
		blockmaxweight: 4_000_000,
		blockprioritysize: 50_000,
	})
	for (const expected of [
		'datacarrier=0',
		'datacarriercost=2.5',
		'rejecttokens=1',
		'rejectparasites=1',
		'permitbaremultisig=0',
		'mempoolreplacement=0',
		'mempooltruc=reject',
		'spkreuse=conflict',
		'permitephemeral=0',
		'dustdynamic=target:6',
		'blockmaxsize=1000000',
		'blockmaxweight=4000000',
		'blockprioritysize=50000',
	]) {
		assert.ok(lines.includes(expected), `missing ${expected}`)
	}

	lines = await configure({permitephemeral: ['dust']})
	assert.ok(lines.includes('permitephemeral=-anchor,dust,-send'))
})

test('Core v32.1 networking options and DATUM blocknotify serialize cleanly', async () => {
	// Defaults: asmap and blocknotify omitted, privatebroadcast=0, inboundrelaypercent=50,
	// maxconnections=200, prevoutfetchthreads=8, rpcmaxconnections=128
	let lines = await configure({})
	assert.ok(!lines.some((line) => line.startsWith('asmap=')))
	assert.ok(!lines.some((line) => line.startsWith('blocknotify=')))
	assert.ok(lines.includes('privatebroadcast=0'))
	assert.ok(lines.includes('inboundrelaypercent=50'))
	assert.ok(lines.includes('maxconnections=200'))
	assert.ok(lines.includes('prevoutfetchthreads=8'))
	assert.ok(lines.includes('rpcmaxconnections=128'))
	assert.ok(lines.includes('blockreservedweight=8000'))

	// Enabled with Tor/I2P outgoing allowed
	lines = await configure({
		asmap: true,
		privatebroadcast: true,
		inboundrelaypercent: 25,
		maxconnections: 125,
		prevoutfetchthreads: 4,
		rpcmaxconnections: 64,
		blockreservedweight: 66_000,
		blocknotify: true,
	})
	assert.ok(lines.includes('asmap=1'))
	assert.ok(lines.includes('privatebroadcast=1'))
	assert.ok(lines.includes('inboundrelaypercent=25'))
	assert.ok(lines.includes('maxconnections=125'))
	assert.ok(lines.includes('prevoutfetchthreads=4'))
	assert.ok(lines.includes('rpcmaxconnections=64'))
	assert.ok(lines.includes('blockreservedweight=66000'))
	assert.ok(lines.some((line) => /^blocknotify=node .+notify-datum\.js$/.test(line)))

	// privatebroadcast automatically disabled when neither Tor nor I2P is enabled for outgoing peers
	lines = await configure({onlynet: ['clearnet'], privatebroadcast: true})
	assert.ok(lines.includes('privatebroadcast=0'))
})

test('built-in Electrum server auto-enables required indexes and disables under pruning', async () => {
	// Default: electrum disabled, script/spender indexes omitted
	let lines = await configure({})
	assert.ok(lines.includes('electrum=0'))
	assert.ok(!lines.some((line) => line.startsWith('txoscriptindex=')))
	assert.ok(!lines.some((line) => line.startsWith('txospenderindex=')))

	// Enabled: auto-enables txindex, txoscriptindex, and txospenderindex
	lines = await configure({electrum: true, txindex: false})
	assert.ok(lines.includes('electrum=1'))
	assert.ok(lines.includes('txindex=1'))
	assert.ok(lines.includes('txoscriptindex=1'))
	assert.ok(lines.includes('txospenderindex=1'))

	// Pruning overrides Electrum and incompatible indexes so bitcoind starts cleanly
	lines = await configure({electrum: true, prune: 10})
	assert.ok(lines.includes('electrum=0'))
	assert.ok(lines.includes('txindex=0'))
	assert.ok(!lines.some((line) => line.startsWith('txoscriptindex=')))
	assert.ok(!lines.some((line) => line.startsWith('txospenderindex=')))
})

test('RPC bind, allowlist fallback, and server timeout defaults are safe for dependent apps', async () => {
	const prevSubnet = process.env.APPS_SUBNET
	try {
		delete process.env.APPS_SUBNET
		let lines = await configure({})
		assert.deepEqual(
			lines.filter((line) => line.startsWith('rpcallowip=')),
			['rpcallowip=127.0.0.1'],
		)
		assert.deepEqual(
			lines.filter((line) => line.startsWith('rpcbind=')),
			['rpcbind=127.0.0.1'],
		)
		process.env.APPS_SUBNET = '10.21.0.0/16'
		lines = await configure({})
		assert.ok(lines.includes('rpcallowip=10.21.0.0/16'))
		assert.ok(lines.includes('rpcallowip=127.0.0.1'))
		assert.ok(lines.includes('rpcservertimeout=60'))
		assert.ok(lines.includes('rpcbind=0.0.0.0'))

		for (const invalid of [
			'/16',
			'999.0.0.0/16',
			'10.0.0.0/33',
			'0.0.0.0/0',
			'10.21.0.1/16',
			'192.168.0.0/8',
			'172.16.0.0/11',
		]) {
			process.env.APPS_SUBNET = invalid
			await assert.rejects(configure({}), /APPS_SUBNET/)
		}

		process.env.APPS_SUBNET = '10.42.0.0/16'
		lines = await configure({})
		assert.ok(lines.includes('rpcallowip=10.42.0.0/16'))
	} finally {
		if (prevSubnet === undefined) delete process.env.APPS_SUBNET
		else process.env.APPS_SUBNET = prevSubnet
	}
})

test('provider and public peer listeners follow independent incoming settings', async () => {
	process.env.P2P_INGRESS_PORT = '38333'
	try {
		for (const listen of [[], ['tor'], ['clearnet'], ['i2p'], ['tor', 'clearnet'], []]) {
			const lines = await configure({listen})
			assert.ok(lines.includes('bind=10.21.120.8:8333'))
			assert.equal(lines.includes('bind=0.0.0.0:38333'), listen.includes('clearnet'))
			assert.equal(lines.includes('bind=10.21.120.8:8334=onion'), listen.includes('tor'))
			assert.equal(lines.includes('i2pacceptincoming=1'), listen.includes('i2p'))
		}
	} finally {
		delete process.env.P2P_INGRESS_PORT
	}
})

test('missing RPC credentials stop configuration before any writes', async () => {
	const previous = process.env.RPC_PASS
	const file = path.join(process.env.BITCOIN_DIR, 'umbrel-bitcoin.conf')
	await configure({})
	const before = await readFile(file, 'utf8')
	try {
		for (const value of [undefined, '', '  ']) {
			if (value === undefined) delete process.env.RPC_PASS
			else process.env.RPC_PASS = value
			await assert.rejects(ensureConfig(), /RPC_PASS/)
			assert.equal(await readFile(file, 'utf8'), before)
		}
	} finally {
		process.env.RPC_PASS = previous
	}
})

test('private config backups survive a settings parse error', async () => {
	await configure({listen: ['tor']})
	await ensureConfig()
	const settings = path.join(process.env.APP_STATE_DIR, 'settings.json')
	for (const file of [
		settings,
		path.join(process.env.BITCOIN_DIR, 'umbrel-bitcoin.conf'),
		path.join(process.env.BITCOIN_DIR, 'bitcoin.conf'),
	]) {
		for (const suffix of ['', '.bak']) assert.equal((await stat(file + suffix)).mode & 0o777, 0o600)
	}
	const backup = await readFile(settings + '.bak', 'utf8')
	await writeFile(settings, '{')
	await assert.rejects(ensureConfig(), /Cannot read settings/)
	assert.equal(await readFile(settings, 'utf8'), '{')
	assert.equal(await readFile(settings + '.bak', 'utf8'), backup)
	await rm(settings)
	await assert.rejects(ensureConfig(), /Cannot read settings/)
	assert.equal(await readFile(settings + '.bak', 'utf8'), backup)
})
