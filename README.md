<p align="center">
  <a href="https://plan-b.foundation/bitcoin-roots">
    <img src="apps/ui/src/assets/logo.svg" width="96" height="96" alt="Bitcoin Roots">
  </a>
</p>

<h1 align="center">Bitcoin Roots for umbrelOS</h1>

<p align="center">
  Run a full node, follow your wallet and connect Lightning and mining apps on your Umbrel.
</p>

<p align="center">
  <a href="https://github.com/blockdyor/umbrel-bitcoin-roots/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/blockdyor/umbrel-bitcoin-roots/ci.yml?branch=master&style=flat-square&label=CI" alt="CI"></a>
  <a href="https://sonarcloud.io/summary/overall?id=blockdyor_umbrel-bitcoin-roots"><img src="https://sonarcloud.io/api/project_badges/measure?project=blockdyor_umbrel-bitcoin-roots&metric=alert_status" alt="Quality Gate Status"></a>
  <img src="https://img.shields.io/badge/Bitcoin%20Roots-v32.1--roots.4-F7931A?style=flat-square" alt="Bitcoin Roots v32.1-roots.4">
  <img src="https://img.shields.io/badge/arch-amd64%20%7C%20arm64-111111?style=flat-square" alt="amd64 and arm64">
  <a href="LICENSE.md"><img src="https://img.shields.io/github/license/blockdyor/umbrel-bitcoin-roots?style=flat-square&color=111111" alt="License"></a>
</p>

<p align="center">
  <a href="#install-or-update">Install or update</a> ·
  <a href="#watch-only-wallet">Wallet</a> ·
  <a href="#read-the-dashboard">Node status</a> ·
  <a href="#connect-other-apps">Connections</a> ·
  <a href="#build-and-test-locally">Development</a>
</p>

<p align="center">
  <img src="docs/screenshot.jpg" alt="Bitcoin Roots dashboard showing sync progress, connected peers and recent blocks" width="820">
</p>

## Install or update

**Already using Bitcoin Roots from the blockdyor store?** Open its listing on Umbrel and choose **Update**. See the [latest release](https://github.com/blockdyor/umbrel-bitcoin-roots/releases/latest) for changes. Keep the app installed and leave its data in place.

**Switching from Core or Knots?** Start with the [illustrated migration guide](https://github.com/blockdyor/blockdyor-umbrel-community-app-store/blob/master/MIGRATION.md). Bitcoin Core and Roots share ports `8333` and `8332`. Stop Core before installing Roots.

For a new node, open **App Store → ⋮ → Community App Stores** on Umbrel. Add this URL, then install **Bitcoin Roots** from the blockdyor store.

```text
https://github.com/blockdyor/blockdyor-umbrel-community-app-store
```

Open **Home** to follow the initial download. Wait for synchronization before relying on balances or connecting other apps.

## Watch-only wallet

<p align="center">
  <img src="docs/wallet-screenshot.jpg" width="820" alt="Wallet showing a confirmed balance in BTC and sats, a separate pending amount and activity with confirmation counts">
  <br><sub>Sample wallet with fictional transactions · <a href="docs/wallet-mobile.jpg">View on mobile</a></sub>
</p>

### Follow a wallet

1. Open **Wallet → Import** and choose a public descriptor, an extended public key (`xpub`, `ypub`, `zpub`) or a supported wallet JSON export. Keep the seed phrase and private keys on your signer.
2. Wait for the scan to finish. Select the confirmed balance to switch between BTC and sats. The eye button hides amounts. The UTXO and transaction counts sit beside the secondary balance. A clock marks any pending amount on its own line.
3. Open an **Activity** row for the full address, block height and transaction details. **Receive** shows an address and QR code. Check the address on your signing device before using it.

### Prepare a payment

1. In **UTXOs**, select individual unspent outputs for coin control or freeze outputs you want to keep out of a payment.
2. Choose **Build PSBT** to prepare a partially signed Bitcoin transaction. Review the recipient, amount, change and fee.
3. Transfer the PSBT to your signer. The builder supports v0, v2 and animated `UR:CRYPTO-PSBT` QR codes for compatible devices. Verify the details on the signer before approving.
4. Bring the signed transaction back to the wallet. For multisig, combine the required signatures. Check mempool acceptance before broadcasting.

**Tools** also includes a raw transaction inspector and BIP322 message verification.

## Read the dashboard

| Home shows | What it means | What to check |
| --- | --- | --- |
| **Running** | The node process is running. | Check sync progress and the latest block separately. |
| **Status unavailable** | The dashboard could not confirm the process state. | The dashboard retries automatically. If this persists, reopen the app through Umbrel and check its logs. |
| **Not running** | The backend reported that the node stopped. | Check startup logs for the last error before restarting. |

During startup, RPC code `-28` can appear while the block index loads. Look for `Done loading` and subsequent peer connections. A missing peer count means the dashboard lacks data. A reported zero means the node has no connected peers.

## Connect other apps

In each dependent app’s Umbrel settings, open **Connections** or **Dependencies** and select **Bitcoin Roots**. Umbrel supplies the [connection details](https://github.com/blockdyor/blockdyor-umbrel-community-app-store/blob/master/blockdyor-bitcoin-roots/exports.sh). Check each app’s block height after switching.

| App | How it connects | Setup |
| --- | --- | --- |
| Core Lightning | Bitcoin RPC | Select Roots as the Bitcoin provider. |
| LND | RPC and ZMQ raw blocks and transactions | Check that LND follows the node tip. |
| DATUM Gateway | RPC block templates | For immediate updates, enable **Settings → Interfaces → DATUM Block Notifications** when running DATUM on Umbrel. |
| [Bassin](https://github.com/blockdyor/bassin) | RPC and ZMQ block hashes, optional IPC | Enable **Settings → Interfaces → IPC Mining Interface** for mining clients that require the socket. |
| Wallets (Sparrow, Blockstream) | Built-in Electrum server | On an unpruned node, enable **Settings → Interfaces → Built-in Electrum Server**. Wait for indexing, then connect on port `50003` (LAN / Tailscale, SSL off) or `.onion:50001` (Tor). |
| P2P exchanges (Bisq, Peach) | Bitcoin P2P (Bisq) or Electrum (Peach) | Bisq (decentralized, non-KYC) uses **Peer Bloom Filters** + `umbrel.local:8333` without Tor for Bitcoin; Peach (centralized, non-KYC) uses `umbrel.local:50003` with SSL off. |

### Connect wallets and P2P exchanges

Electrum-based wallets and exchanges below use Bitcoin Roots’ built-in Electrum server. On an unpruned node (`Prune Old Blocks = 0`), turn on **Settings → Interfaces → Built-in Electrum Server**, save changes, and wait until `txindex`, `txoscriptindex`, and `txospenderindex` finish syncing. You can check indexing progress and copy or scan your LAN and Tor addresses in **Connect → Electrum**.

#### Wallets

- **Sparrow Wallet (Electrum)**
  1. Wait until **Connect → Electrum** shows the built-in Electrum server is synced.
  2. In Sparrow Wallet, open **Preferences → Server → Private Electrum**.
  3. **Over LAN or Tailscale**: Enter `umbrel.local` (or your Umbrel’s LAN or Tailscale IP) as the URL and `50003` as the port. Leave **Use SSL** off and click **Test Connection**.
  4. **Over Tor**: Copy the `.onion` address from **Connect → Electrum → Tor**, paste it into the URL field with port `50001`, enable **Use Proxy** (Tor), leave **Use SSL** off, and click **Test Connection**.
- **Blockstream App (Electrum)**
  1. Ensure **Built-in Electrum Server** is enabled and synced in Bitcoin Roots.
  2. In the Blockstream app, open **App Settings → Bitcoin Electrum Server**.
  3. Enter `umbrel.local:50003` (your Umbrel’s Tailscale IP with port `50003` also works).

#### P2P exchanges

- **Bisq (decentralized, non-KYC; P2P and Bloom Filters)**
  1. In Bitcoin Roots, open **Settings → Peers**, enable **Peer Bloom Filters** (`peerbloomfilters`), and click **Save changes** (the node restarts to apply this setting).
  2. In Bisq, open **Settings → Network Info**, turn **off** connecting to the Bitcoin network via Tor (**Use Tor for Bitcoin network**), select **Use custom Bitcoin Core nodes**, and enter `umbrel.local:8333` (your Umbrel’s LAN or Tailscale IP with port `8333` also works).
  3. Restart Bisq and confirm it connects to your node.
- **Peach Bitcoin (centralized, non-KYC; Electrum)**
  1. Ensure **Built-in Electrum Server** is enabled and synced in Bitcoin Roots.
  2. In Peach Bitcoin, open **Settings → Use your own node** and select **Use custom Bitcoin Core nodes**.
  3. Enter your Electrum address `umbrel.local:50003` (your Umbrel’s Tailscale IP with port `50003` also works) and **disable SSL**.

<details>
<summary><strong>Ports, private networks and backups</strong></summary>

| Service | Address or port |
| --- | --- |
| Community app UI | `2111` |
| P2P / RPC | `8333` / `8332` |
| Electrum on LAN / Tor | `50003` / `.onion:50001` |
| Node / Tor / I2P on the Umbrel network | `10.21.120.8` / `10.21.120.9` / `10.21.120.10` |
| Internal whitebind / ZMQ | `8335` / `28332–28336` |

Keep [RPC](https://github.com/bitcoin/bitcoin/blob/master/doc/JSON-RPC-interface.md) private. Never forward port `8332` to the internet. Back up wallet records and configuration privately. Include `data/tor/` to retain persistent onion identities.

</details>

<details>
<summary><strong>Policy, networking and indexes</strong></summary>

- **Relay &amp; Mining** groups data carrier rules, script limits, replacement policy, dust handling and block template weight. Review any changes against the requirements of your Lightning or mining apps.
- **Network controls** include ASMap, private broadcast over Tor or I2P, connection limits and inbound relay allocation.
- **Interfaces** includes RPC connection limits, IPC and block notifications. Built-in Electrum requires `txindex`, `txoscriptindex` and `txospenderindex`. Allow time and disk space to build these indexes.
- The [settings reference in source](libs/settings/settings.meta.ts) lists the available switches, defaults and corresponding Bitcoin configuration keys.

</details>

## Build and test locally

Use [Node 24](.nvmrc) and Docker with Compose v2 on a development machine. The integration suite starts an isolated regtest stack on `10.21.0.0/16`. Check for network overlap first.

```sh
npm ci --workspaces --include-workspace-root
npm test
npm run typecheck:backend
docker build -f apps/backend/Dockerfile -t umbrel-bitcoin-roots:prod .
npm run test:integration
```

- **Unit tests** build the backend and UI, stage the runtime and run regressions for settings, RPC, status, exports, GeoIP and connection recovery.
- **Integration tests** check RPC startup, version detection, Tor authentication, saved settings and onion addresses across restarts.
- **Local development** needs a `data` directory writable by UID `1000`. Use `docker compose up --build` for development or `docker compose -f docker-compose.prod.yml up` for the production image.

### CI and GHCR distribution

[CI](.github/workflows/ci.yml) tests native AMD64 and ARM64 containers. The [tag workflow](.github/workflows/on-tag.yml) repeats those checks before publishing a multi-platform image to [GHCR](https://github.com/blockdyor/umbrel-bitcoin-roots/pkgs/container/umbrel-bitcoin-roots). The [bundled package](umbrel/bitcoin-roots) and [Community Store package](https://github.com/blockdyor/blockdyor-umbrel-community-app-store/tree/master/blockdyor-bitcoin-roots) pin the image by digest.

Built on [LuganoPlanB’s Bitcoin Roots app](https://github.com/LuganoPlanB/umbrel-bitcoin-roots) and [Umbrel’s Bitcoin app](https://github.com/getumbrel/umbrel-bitcoin). See [Bitcoin Roots](https://github.com/LuganoPlanB/bitcoin-roots) for the node software and [LICENSE.md](LICENSE.md) for licensing.
