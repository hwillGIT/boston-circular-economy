# Boston Circular Economy prototype. Issue #150.
# One image for a developer desktop and for staging.
# The image holds the built client, the Node server, and a read-only
# seed copy of the listing data. No API key. No outside database.
# Boundary: the build needs the internet. Running needs it only for
# the map background (OpenFreeMap tiles).

# ---- Stage 0: stop with a plain message when the source is absent ----
# Later stages copy from this one, so this check runs before them.
FROM node:24-bookworm@sha256:2eff7bfe375e165896a9398f15ec98647a1882909c9fb31fca16dd3e1dfe3624 AS source
WORKDIR /src
COPY . .
RUN sh prototype-preflight.sh

# ---- Seed: one database file from dev.db and dev.db-wal ----
# Its own stage, so a code edit leaves the seed layer as it is.
FROM node:24-bookworm@sha256:2eff7bfe375e165896a9398f15ec98647a1882909c9fb31fca16dd3e1dfe3624 AS seed
WORKDIR /seed
COPY --from=source /src/dev.db* ./in/
COPY --from=source /src/prototype-seed.py ./
RUN python3 -I prototype-seed.py in out/dev.db

# ---- Stage 1: install and build ----
FROM node:24-bookworm@sha256:2eff7bfe375e165896a9398f15ec98647a1882909c9fb31fca16dd3e1dfe3624 AS build
WORKDIR /app
COPY --from=source /src/package.json /src/package-lock.json ./
COPY --from=source /src/client/package.json client/
COPY --from=source /src/server/package.json server/
RUN --mount=type=cache,target=/root/.npm npm ci --include=dev
# The bundler belongs to this package, so no prototype has to declare it.
RUN --mount=type=cache,target=/root/.npm \
  npm install --prefix /opt/bundler --no-audit --no-fund esbuild@0.27.3
COPY --from=source /src/client/ client/
COPY --from=source /src/server/ server/
# npm exec takes the vite nearest to client/.
RUN cd client && npm exec --no -- vite build \
 && cd ../server && /opt/bundler/node_modules/.bin/esbuild src/index.ts \
      --bundle --platform=node --format=esm \
      --outfile=dist/index.js --packages=external --metafile=meta.json
# npm keeps a package in server/node_modules when two versions are in use.
RUN npm prune --omit=dev && mkdir -p server/node_modules

# ---- Stage 2: the prototype ----
FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS prototype
WORKDIR /app
ENV NODE_ENV=production \
    PORT=8080 \
    SQLITE_PATH=/app/data/dev.db
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server/node_modules ./server/node_modules
# Holds "type": "module", which tells Node how to load the bundle.
COPY --from=build /app/server/package.json ./server/
COPY --from=build /app/client/dist ./client/dist
COPY --from=build /app/server/dist ./server/dist
COPY --from=source /src/package.json ./
# A missing package stops the build here, not at the first start.
COPY --from=source /src/prototype-imports.mjs ./server/dist/
COPY --from=build /app/server/meta.json /tmp/meta.json
RUN node server/dist/prototype-imports.mjs /tmp/meta.json better-sqlite3 \
 && rm server/dist/prototype-imports.mjs /tmp/meta.json
# Read-only seed. First start copies it to the data volume.
# Rebuilds never touch the volume. See docker-entrypoint.sh.
# The folder also holds dev.db.warning when the seed holds accounts.
COPY --from=seed /seed/out/ ./seed/
COPY --from=source /src/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN chmod 755 /usr/local/bin/docker-entrypoint.sh \
 && chmod 444 /app/seed/dev.db \
 && sha256sum /app/seed/dev.db | cut -d' ' -f1 > /app/seed/dev.db.sha256 \
 && mkdir -p /app/data \
 && chown -R node:node /app/data
USER node
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=15s --retries=6 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/v1/ping').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "server/dist/index.js"]
