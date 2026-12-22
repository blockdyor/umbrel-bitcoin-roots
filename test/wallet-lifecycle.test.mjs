import assert from 'node:assert/strict'
import {test} from 'node:test'
import {rpcClient} from '../dist/modules/bitcoind/rpc-client.js'
import {loadWatchOnlyWallet, createWatchOnlyWallet} from '../dist/modules/wallet/wallet.js'

function fixture(
	t,
	{
		privateKeys = false,
		importResult = [{success: true}],
		descriptors = [{desc: 'wpkh(public)'}],
		infoError = false,
		cleanupError = false,
		scanning = false,
	} = {},
) {
	const calls = []
	t.mock.method(rpcClient, 'command', async (...args) => {
		calls.push(args)
		if (args[0] === 'getdescriptorinfo') return {descriptor: args[1], hasprivatekeys: false, isrange: false}
		if (args[0] === 'unloadwallet' && cleanupError) throw new Error('test cleanup')
	})
	t.mock.method(rpcClient, 'walletCommand', async (_name, method) => {
		if (method === 'getwalletinfo') {
			if (infoError) throw new Error('test unavailable')
			return {private_keys_enabled: privateKeys, txcount: 0, scanning}
		}
		if (method === 'listdescriptors') return {descriptors}
		if (method === 'getbalances') return {mine: {}}
		return []
	})
	t.mock.method(rpcClient, 'walletCommandWithTimeout', async () => {
		if (importResult === 'timeout') throw new DOMException('timeout', 'TimeoutError')
		return importResult
	})
	return calls
}
for (const options of [{privateKeys: true}, {privateKeys: null}, {infoError: true}]) {
	test('rejected wallet leaves startup preference unchanged ' + JSON.stringify(options), async (t) => {
		const calls = fixture(t, options)
		await assert.rejects(loadWatchOnlyWallet('sample'))
		assert.deepEqual(calls, [
			['loadwallet', 'sample'],
			['unloadwallet', 'sample'],
		])
	})
}
test('cleanup failures are reported', async (t) => {
	fixture(t, {privateKeys: true, cleanupError: true})
	await assert.rejects(loadWatchOnlyWallet('sample'), /could not be unloaded/)
})
test('only a verified watch-only wallet is persisted', async (t) => {
	const calls = fixture(t)
	assert.equal((await loadWatchOnlyWallet('sample')).watchOnly, true)
	assert.deepEqual(calls, [
		['loadwallet', 'sample'],
		['unloadwallet', 'sample'],
		['loadwallet', 'sample', true],
	])
})
const wallet = {name: 'sample', descriptor: 'wpkh(public)'}
for (const options of [
	{importResult: 'timeout', descriptors: []},
	{importResult: []},
	{importResult: [{success: false}]},
	{descriptors: []},
]) {
	test('incomplete import cannot enable startup ' + JSON.stringify(options), async (t) => {
		const calls = fixture(t, options)
		await assert.rejects(createWatchOnlyWallet(wallet))
		assert.equal(calls.find((c) => c[0] === 'createwallet')[7], undefined)
		assert.deepEqual(calls.at(-1), ['unloadwallet', 'sample'])
		assert.ok(!calls.some((c) => c[0] === 'loadwallet'))
	})
}
test('timeout requires independent confirmation of imported descriptors', async (t) => {
	const calls = fixture(t, {importResult: 'timeout'})
	assert.equal((await createWatchOnlyWallet(wallet)).watchOnly, true)
	assert.deepEqual(calls.at(-1), ['loadwallet', 'sample', true])
})

test('verified imports never unload a wallet while Core is still scanning', async (t) => {
	const calls = fixture(t, {importResult: 'timeout', scanning: {duration: 125, progress: 0.2}})
	const summary = await createWatchOnlyWallet(wallet)
	assert.equal(summary.temporaryLoad, true)
	assert.equal(summary.scanning.progress, 0.2)
	assert.ok(!calls.some((c) => c[0] === 'unloadwallet'))
})
