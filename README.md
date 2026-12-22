<p align="center">
  <a href="https://plan-b.foundation/bitcoin-roots">
    <img src="apps/ui/public/favicon.svg" width="96" height="96" alt="Bitcoin Roots">
  </a>
</p>

<h1 align="center">Bitcoin Roots for umbrelOS</h1>

<p align="center">
  <em>Self-hosted Bitcoin Roots (<code>v32.1-roots.4</code>) full node for umbrelOS with a zero-private-key Watch-Only Wallet &amp; PSBT UR QR builder, built-in Electrum server, Relay &amp; Mining Policy controls, Core v32.1 settings, DATUM &amp; Stratum V2 IPC support, persistent Tor &amp; I2P, and <code>implements: bitcoin, electrs</code>.</em>
</p>

<p align="center">
  <a href="https://github.com/blockdyor/umbrel-bitcoin-roots/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/blockdyor/umbrel-bitcoin-roots/ci.yml?branch=master&style=flat-square&label=CI" alt="CI"></a>
  <a href="https://sonarcloud.io/summary/overall?id=blockdyor_umbrel-bitcoin-roots"><img src="https://sonarcloud.io/api/project_badges/measure?project=blockdyor_umbrel-bitcoin-roots&metric=alert_status" alt="Quality Gate Status"></a>
  <img src="https://img.shields.io/badge/Bitcoin%20Roots-v32.1--roots.4-F7931A?style=flat-square" alt="Bitcoin Roots v32.1-roots.4">
  <img src="https://img.shields.io/badge/arch-amd64%20%7C%20arm64-111111?style=flat-square" alt="amd64 and arm64">
  <a href="LICENSE.md"><img src="https://img.shields.io/github/license/blockdyor/umbrel-bitcoin-roots?style=flat-square&color=111111" alt="License"></a>
</p>

<p align="center">
  <img src="docs/screenshot.jpg" alt="Bitcoin Roots dashboard running on umbrelOS" width="820">
</p>
<p align="center">
  <img src="docs/wallet-screenshot.jpg" alt="Bitcoin Roots Watch-Only Wallet and PSBT Builder" width="820">
</p>

---

## Install on umbrelOS (Community App Store)

This fork powers the live **`blockdyor-bitcoin-roots`** package in the [blockdyor Umbrel Community App Store](https://github.com/blockdyor/blockdyor-umbrel-community-app-store):

1. Open **App Store** on your Umbrel.
2. Click the **&ctdot;** menu in the top-right corner and choose **Community App Stores**.
3. Add `https://github.com/blockdyor/blockdyor-umbrel-community-app-store` and install **Bitcoin Roots**.

> Migrating from Bitcoin Core or Bitcoin Knots without re-syncing? See the illustrated step-by-step guide in [MIGRATION.md](https://github.com/blockdyor/blockdyor-umbrel-community-app-store/blob/master/MIGRATION.md).

---

## What's in this fork

Built on [`LuganoPlanB/umbrel-bitcoin-roots`](https://github.com/LuganoPlanB/umbrel-bitcoin-roots) (forked from [`getumbrel/umbrel-bitcoin`](https://github.com/getumbrel/umbrel-bitcoin)) and actively maintained with all improvements also submitted upstream via PRs (`#4`–`#11`):

- **Watch-Only Wallet, Coin Control & Air-Gapped PSBT (`Wallet` tab):** Strictly zero-private-key watch-only wallets (import Output Descriptors, SLIP-132 `xpub`/`ypub`/`zpub`, or Sparrow/Coldcard/Jade/Passport/Keystone JSON), Receive QR & derived address explorer, UTXO Coin Control & Freeze, 3-step PSBT v0/v2 builder with zero-dependency BCR-2020-005 animated `UR:CRYPTO-PSBT` QR for air-gapped signers (Blockstream Jade, SeedSigner, Passport, Keystone, Krux, Coldcard Q), multisig `combinepsbt` + `testmempoolaccept`, wallet-free BIP322 verification & Raw Tx inspector, and real-time `-walletnotify` WebSocket incoming/outgoing transaction toasts.

- **Bundled Bitcoin Roots `v32.1-roots.4`** (SHA-512 verified release tarballs on a multi-arch `linux/amd64` + `linux/arm64` `node:24.22.3-trixie-slim` runtime, including `.3`'s ~90% faster Linux chainstate resync and `/Satoshi:32.1.0-roots.4/` peer user agent).
- **Built-in Electrum Server (`Settings → Interfaces` & `Connect → Electrum`):** Single opt-in toggle that auto-enables `txindex`, `txoscriptindex`, and `txospenderindex` (disabled when pruning is active), bridged via a zero-bloat `node:net` TCP forwarder on port `50003` and persistent Tor `.onion:50001` hidden service (zero collision with Electrs `50001` or Fulcrum `50002`). Includes a Fulcrum-style connection card with live index sync progress bar, Index DB size, Local/Tor toggle, and scannable QR code.
- **Relay & Mining Policy UI (`Settings → Relay & Mining Policy`):** Native controls for `datacarrier`, `datacarriersize`, `datacarriercost`, `datacarrierfullcount`, `acceptnonstddatacarrier`, `permitbaredatacarrier`, `rejectparasites`, `rejecttokens`, `permitbaremultisig`, `permitbarepubkey`, `permitbareanchor`, `permitephemeral`, `acceptunknownwitness`, `mempoolreplacement`, `mempooltruc`, `spkreuse`, `maxscriptsize`, `bytespersigop`, `bytespersigopstrict`, `maxtxlegacysigops`, `subdustfeepenalty`, `dustdynamic`, `minrelaycoinblocks`, `minrelaymaturity`, `blockmaxsize`, `blockmaxweight`, `blockreservedweight` (with DATUM 66,000 WU guidance), and `blockprioritysize`.
- **Bitcoin Core v32.1 & Mining Controls:** Native toggles and inputs for `asmap` (embedded ASMap), `privatebroadcast` (requires Tor/I2P), `inboundrelaypercent`, `maxconnections` (default `200`), `prevoutfetchthreads` (default `8`), `rpcmaxconnections` (default `128`), **IPC Mining Interface** (`ipcbind` for Stratum V2 / Bassin), and zero-bloat **DATUM Block Notifications** (`blocknotify` using Node's built-in `node:http` with no `curl` dependency).
- **Umbrel Bitcoin Provider (`implements: bitcoin`):** Exports the full canonical `APP_BITCOIN_*` contract (RPC, P2P, ZMQ, IPC, Tor/I2P, and `EXPORTS_APP_ID` secret derivation) so Core Lightning, LND, Electrs, Bassin, and DATUM can select Bitcoin Roots directly.
- **Performance, Footprint & Stability:**
  - Synced `getumbrel/umbrel-bitcoin` v1.4.1 dashboard WebSocket & block-stream connection recovery (fresh-token reconnect, backoff, handshake timeouts, missed-block catch-up).
  - On-disk binary-search GeoIP tables (`~15.7 MB` start-only + palette vs `~98 MB` raw), Brotli/Gzip pre-compressed code-split UI (pure-SVG Home donut, lazy-loaded Connect), ~350+ MB lower backend/I2P RAM footprint, and `~112 MiB` production container image.
  - Full backend & frontend leak hardening (21 memory, WebGL, ZMQ, timer, and polling leak fixes; zero idle GPU blur passes; `0` open SonarCloud issues and `0` security hotspots).
- **Persistent Tor & I2P:** Dedicated unprivileged Tor and non-transit I2P sidecars with persistent P2P and RPC `.onion` addresses discovered automatically in **Connect**.

---

## Build and test locally

Use Node 24 (see [`.nvmrc`](.nvmrc)) and Docker with Compose v2:

```sh
npm ci --workspaces --include-workspace-root
npm test
npm run typecheck:backend
npm run typecheck
docker build -f apps/backend/Dockerfile -t umbrel-bitcoin-roots:prod .
npm run test:integration
```

- `npm test` builds the backend and UI, stages the runtime layout, and runs the Node regression tests (config serialization, exports, version parsing, RPC cache, compact GeoIP, Globe GeoJSON, WebSocket recovery, and block-stream catch-up).
- `npm run test:integration` boots the packaged `umbrel/bitcoin-roots` Compose stack on isolated regtest data (`10.21.0.0/16`) and verifies RPC startup, Roots version detection, Tor SOCKS + control authentication, settings persistence, and `.onion` hostname survival across restarts. Run it on a dev machine, not a live Umbrel.

For local development, create a `data` directory writable by UID `1000` and run `docker compose up --build` (or `docker compose -f docker-compose.prod.yml up` for the production image at `http://127.0.0.1:3000`).

---

## CI and GHCR distribution

- Every branch push and PR runs unit tests plus native `linux/amd64` and `linux/arm64` Docker builds and container integration tests (`.github/workflows/ci.yml`).
- Tag pushes (`v*`) run the full test & integration suite before publishing multi-arch manifests to `ghcr.io/blockdyor/umbrel-bitcoin-roots` (`.github/workflows/on-tag.yml`).
- The release workflow packages the [Umbrel template](umbrel/bitcoin-roots) with the published multi-architecture digest. Use the `bitcoin-roots-umbrel` artifact to update the store. Keep the store's ID, gallery and other store-specific metadata. Deploy the image, Compose file and data directories together. The source template requires `ROOTS_IMAGE` for isolated integration tests.
- The API trusts the TCP address of the authenticated app proxy and loopback. Keep the proxy IP and `MANAGEMENT_PROXY_IP` aligned. Only the two read-only Umbrel widget endpoints accept other peers. Browser mutations require `X-Roots-Request: 1`. Preserve the original Host or X-Forwarded-Host on the proxy for origin checks. The local wallet notification hook accepts loopback only.
- An empty or missing `RPC_PASS` prevents startup. The RPC allowlist accepts private IPv4 network prefixes. Keep RPC and unencrypted Electrum ports behind your firewall. The Connect dialog fetches RPC credentials only after an explicit reveal.
- If an import is still scanning after the request timeout, verified descriptors can be viewed while the scan continues. Reload the wallet after the next node restart to enable automatic loading.

---

## Ports & Network

- **Web UI:** `2111` (community store package)
- **Published Host Ports:** `8333` (P2P), `8332` (RPC), `50003` (Built-in Electrum TCP; `.onion:50001` over Tor). Stop Bitcoin Core before starting Bitcoin Roots; Bitcoin Knots (`9333`/`9332`), Electrs (`50001`), and Fulcrum (`50002`) do not collide.
- **Internal Static IPs:** `10.21.120.8` (node), `10.21.120.9` (Tor), `10.21.120.10` (I2P), `10.21.120.11` (legacy app proxy). On umbrelOS 2 the host gateway handles dashboard requests. The package uses its GATEWAY_IP instead of the legacy address.
- **RPC access** — Compose supplies the private bridge network through `APPS_SUBNET`. Custom deployments that omit it accept only local RPC. Set the private network CIDR explicitly when other containers need RPC.
- **Peer access** — Host port 8333 maps to container port 38333, enabled only for incoming clearnet peers. Umbrel providers continue to connect to internal port 8333. The Tor sidecar retains its identity when incoming Tor peers are disabled, while the node closes its onion listener. Review manually configured binds in Custom Options separately.
- **Tor startup** — The package runs a one-shot, network-isolated service to prepare the Tor directory and its public hostname directories for UID 1000. This repairs root-owned bind mounts on upgrades without changing hidden-service keys. The node only mounts the public subtree, read-only.
- **Tor Backups:** Back up `data/tor` alongside application config to retain persistent P2P and RPC `.onion` identities.
