# Multi-stage Dockerfile for Umbrel Bitcoin Node app
#
# * dev: `docker compose up` builds the **dev** stage only
# hot-reloading backend container (the UI dev server lives in its own
# apps/ui/Dockerfile; both share a hoisted node_modules volume in the compose file).
#
# * production: `docker build ...` produces a single self-contained image containing:
#  – compiled backend
#  – bundled React UI (Vite output → dist/public)
#  – compiled shared libs (libs/settings, libs/shared-types)
#  – Bitcoin Roots binaries

###########################################
###########################################
# Bitcoin Roots
###########################################
# Downloads and verifies the Bitcoin Roots release binaries for the target
# architecture. Checksums are the SHA-512 digests published in the release's
# signed SHA512SUMS manifest.
# https://github.com/LuganoPlanB/bitcoin-roots
FROM --platform=$BUILDPLATFORM debian:bookworm-slim AS bitcoind_32_1_roots_4
ARG TARGETARCH
ARG ROOTS_VERSION=32.1-roots.4
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl \
 && rm -rf /var/lib/apt/lists/*
RUN set -eux; \
    case "${TARGETARCH}" in \
      amd64) roots_arch='x86_64';  roots_sha512='8d3bae6f30b9d679feced3e8467910988353f6379f8e5ab2ad6413f5235afaf20178de0978df22b3421f449eb3bfe7000cc739f96b2129cea6dddc62df306c51' ;; \
      arm64) roots_arch='aarch64'; roots_sha512='67fa9cc958915262fe70aa1b5f786864cb5dee33ccbb3255f52c2bd5b45560eb3e3b5b4fa926a3ce6908cf7c8f297fe93757ccf8adf08209c5c239056129ad63' ;; \
      *) echo "Unsupported TARGETARCH: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    curl --proto '=https' --tlsv1.2 -fsSL -o /tmp/bitcoin-roots.tar.gz "https://github.com/LuganoPlanB/bitcoin-roots/releases/download/v${ROOTS_VERSION}/bitcoin-roots-linux-${roots_arch}.tar.gz"; \
    echo "${roots_sha512}  /tmp/bitcoin-roots.tar.gz" | sha512sum -c -; \
    tar -xzf /tmp/bitcoin-roots.tar.gz -C /tmp; \
    install -Dm0755 "/tmp/bitcoin-roots-${ROOTS_VERSION}/bin/bitcoind" /bin/bitcoind; \
    install -Dm0755 "/tmp/bitcoin-roots-${ROOTS_VERSION}/bin/bitcoin-cli" /bin/bitcoin-cli; \
    install -Dm0755 "/tmp/bitcoin-roots-${ROOTS_VERSION}/bin/bitcoin" /bin/bitcoin; \
    install -Dm0755 "/tmp/bitcoin-roots-${ROOTS_VERSION}/libexec/bitcoin-node" /usr/bin/bitcoin-node; \
    rm -rf /tmp/bitcoin-roots.tar.gz "/tmp/bitcoin-roots-${ROOTS_VERSION}"

##########################################################
# Dependencies layer — install every workspace deps
# Functions as a shared cache for dev & app-builder stages
##########################################################
# Roots release binaries require GLIBC >= 2.38 and GLIBCXX >= 3.4.32.
# Pin Trixie explicitly: the unqualified Node slim image uses older libraries.
FROM node:24.22.3-trixie-slim@sha256:4d00acb4bcc42c454c4eb801526f7ad7f772ea3bd4fd168c5cc2e384abcbb9d4 AS deps
WORKDIR /repo

# Copy only dependency manifests to keep this layer cache-friendly
COPY package*.json ./
COPY apps/backend/package*.json apps/backend/
COPY apps/ui/package*.json apps/ui/

RUN npm ci --workspaces --include-workspace-root --install-strategy=hoisted --ignore-scripts

# Add npm binaries to PATH so subsequent stages can invoke tsc / vite / etc.
ENV PATH="/repo/node_modules/.bin:$PATH"

####################################################
# DEV-ONLY build stage: Backend hot-reload image
# - Not referenced by later COPY --from=… steps,
#   so it’s skipped during a plain `docker build`.
# - `docker compose up` targets it via `target: dev`
#   in the docker-compose.yml file.
####################################################
FROM deps AS dev
WORKDIR /repo/apps/backend

VOLUME /data

# Bitcoin Roots binaries:
# - bitcoind: normal monolithic daemon
# - bitcoin-cli: RPC client used by the backend and manual container execs
# - bitcoin + bitcoin-node: multiprocess IPC mode
RUN mkdir -p /opt/bitcoind/v32.1-roots.4
COPY --from=bitcoind_32_1_roots_4 /bin/bitcoind         /opt/bitcoind/v32.1-roots.4/bitcoind
COPY --from=bitcoind_32_1_roots_4 /bin/bitcoin-cli      /opt/bitcoind/v32.1-roots.4/bitcoin-cli
COPY --from=bitcoind_32_1_roots_4 /bin/bitcoin          /opt/bitcoind/v32.1-roots.4/bitcoin
COPY --from=bitcoind_32_1_roots_4 /usr/bin/bitcoin-node /opt/bitcoind/v32.1-roots.4/bitcoin-node

# Give 1000:1000 write permissions to /opt/bitcoind itself so we can flip
# the current-version symlink while the container runs as 1000:1000.
RUN chown 1000:1000 /opt/bitcoind

# Symbolic links for default Bitcoin Roots binaries
# By default we point to the latest version of Bitcoin Roots
RUN ln -sfn /opt/bitcoind/v32.1-roots.4 /opt/bitcoind/current
RUN ln -sfn /opt/bitcoind/current/bitcoind     /usr/local/bin/bitcoind
RUN ln -sfn /opt/bitcoind/current/bitcoin-cli  /usr/local/bin/bitcoin-cli
RUN ln -sfn /opt/bitcoind/current/bitcoin      /usr/local/bin/bitcoin
RUN ln -sfn /opt/bitcoind/current/bitcoin-node /usr/local/bin/bitcoin-node

# Fail the build immediately if a bundled binary cannot load its shared libraries.
RUN bitcoind --version && bitcoin-cli --version && bitcoin -m node --version

# Symlink for datadir so bitcoin-cli auto-finds the RPC cookie
# Allows exec'ing bitcoin-cli inside the container without specifying credentials
RUN ln -sfn /data/bitcoin /root/.bitcoin
RUN mkdir -p /home/node \
 && ln -sfn /data/bitcoin /home/node/.bitcoin \
 && chown -h 1000:1000 /home/node/.bitcoin

CMD ["npm","run","dev"]

#################################################
# app-builder stage
#################################################
FROM deps AS app-builder
WORKDIR /repo
COPY . .

# build shared libraries (libs/*/dist)
# build backend (ts → js) (apps/backend/dist)
# compact GeoIP tables (~98 MB -> ~15 MB start-only + palette) for on-disk binary search
# bundle UI (vite build) + pre-compress (.br / .gz) static assets (apps/ui/dist)
RUN tsc -b libs/shared-types libs/settings apps/backend \
 && node scripts/compact-geoip.mjs \
 && npm run --workspace apps/ui build \
 && node scripts/precompress-ui.mjs \
 && find apps/backend/dist libs/settings/dist libs/shared-types/dist -type f \( -name '*.tsbuildinfo' -o -name '*.d.ts' -o -name '*.map' \) -delete

#######################################################
# prod-deps stage — pruned production node_modules only
#######################################################
FROM node:24.22.3-trixie-slim@sha256:4d00acb4bcc42c454c4eb801526f7ad7f772ea3bd4fd168c5cc2e384abcbb9d4 AS prod-deps
ARG TARGETARCH
WORKDIR /app

COPY package*.json ./
COPY apps/backend/package*.json apps/backend/
RUN set -eux; \
    npm ci --omit=dev --install-strategy=hoisted --ignore-scripts; \
    case "${TARGETARCH}" in \
      amd64) zmq_arch='x64' ;; \
      arm64) zmq_arch='arm64' ;; \
      *) echo "Unsupported TARGETARCH: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    rm -rf /app/node_modules/geoip-lite \
      /app/node_modules/zeromq/build/darwin /app/node_modules/zeromq/build/win32 \
      /app/node_modules/zeromq/src; \
    find /app/node_modules/zeromq/build/linux -mindepth 1 -maxdepth 1 ! -name "${zmq_arch}" -exec rm -rf {} +; \
    find "/app/node_modules/zeromq/build/linux/${zmq_arch}/node" -mindepth 1 -maxdepth 1 ! -name 'glibc-127-Release' -exec rm -rf {} +; \
    find /app/node_modules -type f \( -name '*.md' -o -name '*.map' -o -name '*.d.ts' -o -name '*.ts' -o -name 'LICENSE*' \) -delete

########################################
# runtime stage — lean Debian Trixie + single node binary (no npm, yarn, corepack, or C++ headers)
########################################
FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0 AS runtime
WORKDIR /app

# Create non-root node user (1000:1000) matching Umbrel's container UID/GID
RUN groupadd --gid 1000 node \
 && useradd --uid 1000 --gid node --shell /bin/sh --create-home node \
 && rm -rf /usr/share/doc /usr/share/man

# Copy only the Node.js runtime binary (drops ~25 MiB compressed of npm, yarn, corepack, and headers)
COPY --from=prod-deps /usr/local/bin/node /usr/local/bin/node

# Import-map in package.json resolves "#settings/#types"; copy pruned production node_modules
COPY package.json ./
COPY apps/backend/package.json apps/backend/
COPY --from=prod-deps /app/node_modules ./node_modules

# Backend JS bundle (includes compacted start-only dist/geoip/*.bin)
COPY --from=app-builder /repo/apps/backend/dist ./dist
# Verify node, zeromq native addon, and compacted GeoIP tables load cleanly on the lean base
RUN node -e "import('zeromq').then(() => import('./dist/modules/peers/ip-to-location.js')).then(({lookupPublicIpLatLng}) => { const it = lookupPublicIpLatLng('87.0.1.1'); const us = lookupPublicIpLatLng('8.8.8.8'); const v6 = lookupPublicIpLatLng('2606:4700:4700::1111'); if (!it || it[0] < 35 || it[0] > 48 || it[1] < 6 || it[1] > 19 || !us || !v6) throw new Error('GeoIP sanity check failed: ' + JSON.stringify({it, us, v6})); console.log('runtime ok', {it, us, v6}); })"

# Pre-bundled & pre-compressed React UI → backend serves this from /public/*
COPY --from=app-builder /repo/apps/ui/dist ./dist/public

# Compiled shared libs (referenced at runtime via import-map)
COPY --from=app-builder /repo/libs/settings/dist ./libs/settings/dist
COPY --from=app-builder /repo/libs/shared-types/dist ./libs/shared-types/dist

# Bitcoin Roots binaries:
# - bitcoind: normal monolithic daemon
# - bitcoin-cli: RPC client used by the backend and manual container execs
# - bitcoin + bitcoin-node: multiprocess IPC mode
COPY --from=bitcoind_32_1_roots_4 /bin/bitcoind         /opt/bitcoind/v32.1-roots.4/bitcoind
COPY --from=bitcoind_32_1_roots_4 /bin/bitcoin-cli      /opt/bitcoind/v32.1-roots.4/bitcoin-cli
COPY --from=bitcoind_32_1_roots_4 /bin/bitcoin          /opt/bitcoind/v32.1-roots.4/bitcoin
COPY --from=bitcoind_32_1_roots_4 /usr/bin/bitcoin-node /opt/bitcoind/v32.1-roots.4/bitcoin-node

# Flip-ready symlink layout + binary sanity check + datadir symlinks in a single layer
RUN chown 1000:1000 /opt/bitcoind \
 && ln -sfn /opt/bitcoind/v32.1-roots.4 /opt/bitcoind/current \
 && ln -sfn /opt/bitcoind/current/bitcoind     /usr/local/bin/bitcoind \
 && ln -sfn /opt/bitcoind/current/bitcoin-cli  /usr/local/bin/bitcoin-cli \
 && ln -sfn /opt/bitcoind/current/bitcoin      /usr/local/bin/bitcoin \
 && ln -sfn /opt/bitcoind/current/bitcoin-node /usr/local/bin/bitcoin-node \
 && bitcoind --version && bitcoin-cli --version && bitcoin -m node --version \
 && ln -sfn /data/bitcoin /root/.bitcoin \
 && mkdir -p /home/node \
 && ln -sfn /data/bitcoin /home/node/.bitcoin \
 && chown -h 1000:1000 /home/node/.bitcoin

ENV NODE_ENV=production
ENV NODE_OPTIONS="--max-old-space-size=192"

# Data dirs inside /data
ENV BITCOIN_DIR=/data/bitcoin
ENV APP_STATE_DIR=/data/app

# 3000 = HTTP API, 8332 = RPC, 8333 = P2P, 50003 = Electrum TCP forwarder
EXPOSE 3000 8332 8333 50003
# app and bitcoind data
VOLUME /data

USER node

CMD ["node", "dist/server.js"]
