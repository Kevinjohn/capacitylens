# Use BuildKit's bundled frontend to avoid a separate Docker Hub syntax-image pull.

# GitHub-hosted runners are exempt from Docker Hub public-image pull limits; ECR Public is not.
FROM docker.io/library/node:24-bookworm-slim@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c AS deps
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
# better-sqlite3 compiles its native binding during the frozen dependency install.
RUN apt-get update \
    && apt-get install --yes --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
# Copy workspace manifests first so dependency installation and native compilation cache across source edits.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/package.json
COPY apps/frontend/package.json apps/frontend/package.json
COPY packages/shared/package.json packages/shared/package.json
COPY tooling/package.json tooling/package.json
RUN pnpm install --frozen-lockfile

FROM deps AS build
WORKDIR /app
COPY . .
ARG VITE_CAPACITYLENS_BUILD_SHA=""
ARG VITE_CAPACITYLENS_FEEDBACK_MAILTO=""
ENV VITE_CAPACITYLENS_BUILD_SHA=${VITE_CAPACITYLENS_BUILD_SHA}
ENV VITE_CAPACITYLENS_FEEDBACK_MAILTO=${VITE_CAPACITYLENS_FEEDBACK_MAILTO}
# The build compiles the shared domain package, Vite SPA (synced into backend public/) and AdonisJS server.
RUN NODE_ENV=production HOST=127.0.0.1 PORT=0 LOG_LEVEL=error APP_KEY=capacitylens-build-key-0123456789abcdef \
    APP_URL=https://127.0.0.1 CAPACITYLENS_PUBLIC_URL=https://127.0.0.1 pnpm run build

# Deployment runs in this disposable build stage, preserving the pinned release-asset packages.
FROM build AS server-deploy
RUN pnpm --filter @capacitylens/backend deploy --prod --legacy --no-optional /runtime-deploy \
    && node scripts/release/docker/prepare-container-runtime.mjs /app /runtime-deploy /prod/backend \
    && cp scripts/release/docker/container-entrypoint.mjs /prod/backend/container-entrypoint.mjs

FROM docker.io/library/node:24-bookworm-slim@sha256:c86ecead9e55a5210ac1727de38a4ca840bf03dcaf34dc9749addbf383b1920c AS app
# Links the published image to this repository on GitHub Container Registry.
LABEL org.opencontainers.image.source="https://github.com/kevinjohn/capacitylens"
WORKDIR /app/backend
ENV NODE_ENV=production
ENV HOST=0.0.0.0 PORT=8787
COPY --from=server-deploy /prod/backend ./
# Apply Debian security updates and remove package managers that the runtime does not need.
RUN apt-get update \
    && apt-get upgrade --yes \
    && rm -rf /var/lib/apt/lists/* \
    && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
      /opt/yarn-v1.22.22 /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
      /usr/local/bin/yarn /usr/local/bin/yarnpkg \
    && mkdir -p /data /backups /app/backend/tmp \
    && chown node:node /data /backups /app/backend/tmp
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/health/ready',{signal:AbortSignal.timeout(4000)}).then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})"]
CMD ["node", "container-entrypoint.mjs"]
