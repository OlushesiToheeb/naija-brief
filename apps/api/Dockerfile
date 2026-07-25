# syntax=docker/dockerfile:1
#
# The Naija Brief API — NestJS + the local Kokoro voice.
# Build from the REPO ROOT (this is a monorepo):
#   docker build -f apps/api/Dockerfile -t naija-brief-api .
#
# Debian slim (not alpine): the voice stack ships prebuilt binaries that expect
# glibc, and ffmpeg arrives through the bundled ffmpeg-static package.

ARG NODE_VERSION=22

# ── build ───────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-slim AS builder
WORKDIR /app

# Manifests first, so the dependency layer caches independently of source edits.
# Every workspace manifest must be present or npm ci rejects the lockfile.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci

# The shared package is type-only and ships raw TypeScript, so the API build
# just needs it on disk.
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build --workspace apps/api

# Drop the web workspace BEFORE pruning. apps/web keeps next/react/@next-swc in
# `dependencies`, so `npm prune --omit=dev` alone leaves them in place — ~300MB
# of browser toolchain the server never loads, in every layer and every deploy
# pull. Removing the workspace makes them extraneous so prune can collect them.
# (`npm ci --workspace apps/api` does NOT help: it scopes what gets linked, not
# what gets installed — the whole lockfile lands either way.)
RUN rm -rf apps/web node_modules/web && npm prune --omit=dev

# ── run ─────────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-slim AS runner
ENV NODE_ENV=production
WORKDIR /app

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

# Bake the ~90MB Kokoro voice into the image so a cold container can speak
# immediately — container disks don't survive a redeploy. This sits ABOVE the
# source COPYs on purpose: it is keyed on node_modules alone, so a code-only
# deploy reuses the layer instead of re-downloading the model every build.
# transformers.js caches package-relative (node_modules/@huggingface/
# transformers/.cache) and reads no env vars, so there is no cache path to set.
# Best-effort: if the download is unavailable the image still ships and the
# model is fetched on first use instead — slower first brief, never a failed build.
RUN node -e "import('kokoro-js').then((m) => m.KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8', device: 'cpu' })).then(() => console.log('kokoro model baked in')).catch((e) => console.warn('kokoro prewarm skipped:', e.message))" || true

COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder /app/apps/api/dist ./apps/api/dist

WORKDIR /app/apps/api

# Render (and most hosts) inject PORT; main.ts honours it.
EXPOSE 3001

# Migrations are idempotent — already-applied ones are skipped — so running them
# on boot keeps the schema in step with the image without a separate release
# phase. Run exactly ONE instance: the cron and job queue assume single-flight.
# `exec` hands PID 1 to node so Render's SIGTERM reaches enableShutdownHooks()
# and in-flight jobs drain; behind `npm run` the signal would die in the wrapper.
CMD ["sh", "-c", "npm run migration:run:prod && exec node dist/main"]
