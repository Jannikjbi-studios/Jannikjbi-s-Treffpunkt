# Optional: Selbsthosting statt Vercel (Web-App + Worker aus einem Image).
# Build:  docker compose build
FROM node:24-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM node:24-alpine AS builder
WORKDIR /app
RUN apk add --no-cache openssl
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
# NEXT_PUBLIC_* werden beim Bauen eingebaut. Auf dem Server liegen sie in build-public.env (vom Admin-Panel gepflegt).
RUN set -a; [ -f build-public.env ] && . ./build-public.env; set +a; npx prisma generate && npx next build
# Standalone verschlanken: Prisma-Laufzeiten für fremde Datenbanken/Engines (~55 MB) braucht der Client nicht –
# er lädt seinen Postgres-Query-Compiler aus .prisma/client. CLI, Engines und TypeScript ebenso nicht.
RUN cd .next/standalone/node_modules \
 && rm -rf @prisma/client/runtime/query_engine_bg.* @prisma/client/runtime/query_compiler_bg.* \
      @prisma/client/runtime/binary.* @prisma/client/runtime/library.* @prisma/client/runtime/react-native.* \
      @prisma/client/runtime/edge* @prisma/client/runtime/wasm-* @prisma/client/runtime/*.map \
      .prisma/client/edge.js .prisma/client/wasm* .prisma/client/*.d.ts \
      @img/sharp-wasm32 prisma @prisma/engines typescript \
# sharp (Bild-Uploads): Next packt die glibc-Variante ein, Alpine braucht musl (trace-excludes.json schließt
# musl für Vercel aus) – also tauschen, sonst scheitert jeder Upload mit „Could not load the sharp module“.
 && rm -rf @img/sharp-linux-x64 @img/sharp-libvips-linux-x64 \
 && cp -r /app/node_modules/@img/sharp-linuxmusl-x64 /app/node_modules/@img/sharp-libvips-linuxmusl-x64 @img/

# ─── Laufzeit-Pakete für den Worker: ohne Dev-Pakete (Tests, Lint, Tailwind, eingebettetes Postgres) ───
FROM node:24-alpine AS worker-deps
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma
# postinstall erzeugt den Prisma-Client. Danach weg, was der Worker nie lädt (per esbuild-Metafile geprüft):
# Next-Compiler (SWC), Next-Build-Werkzeuge, vorkompilierte Next-Pakete außer @edge-runtime/ua-parser-js,
# Icons, sharp, KI-SDK, react-dom, TypeScript, Prisma-Laufzeiten für fremde Datenbanken.
# Die Prisma-CLI (Migrationen) bleibt.
RUN npm ci --omit=dev --no-audit --no-fund \
 && cd node_modules \
 && rm -rf @next/swc-* @phosphor-icons @img sharp @dnd-kit @anthropic-ai react-dom caniuse-lite typescript \
      next/dist/esm next/dist/docs next/dist/build next/dist/bundle-analyzer next/dist/next-devtools \
      @prisma/client/runtime/query_engine_bg.* @prisma/client/runtime/query_compiler_bg.* \
      @prisma/client/runtime/edge* @prisma/client/runtime/react-native.* @prisma/client/runtime/*.map \
 && find next/dist/compiled -mindepth 1 -maxdepth 1 ! -name @edge-runtime ! -name ua-parser-js -exec rm -rf {} + \
 && npm cache clean --force

# ─── Web (Next.js standalone) ───
# Minimale Basis: nur das Node-Programm aus dem Node-Image (ohne npm, yarn, C-Header). openssl braucht das
# Web nicht – Prisma läuft ohne native Engine (engineType = "client"), TLS bringt Node selbst mit.
FROM alpine:3.24 AS web
WORKDIR /app
RUN apk add --no-cache libstdc++ libgcc && addgroup -S nodejs && adduser -S nextjs -G nodejs
COPY --from=deps /usr/local/bin/node /usr/local/bin/node
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
CMD ["node", "server.js"]

# ─── Worker (Discord-Gateway, Outbox, Löschfristen) + Setup-Tasks (Migrationen, Seed) ───
# Nur Quelltext + Laufzeit-Pakete – kein Next-Build, keine Dev-Pakete (vorher ~2,2 GB)
FROM node:24-alpine AS worker
WORKDIR /app
RUN apk add --no-cache openssl
ENV NODE_ENV=production
COPY --from=worker-deps /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig.json ./
COPY prisma ./prisma
COPY scripts ./scripts
COPY worker ./worker
COPY src ./src
CMD ["npx", "tsx", "--conditions=react-server", "worker/index.ts"]
