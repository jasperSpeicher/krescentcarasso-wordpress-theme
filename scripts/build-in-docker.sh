#!/usr/bin/env bash
#
# Builds the theme using the original Node 8 toolchain, in a container.
#
#   ./scripts/build-in-docker.sh            # production build into dist/
#   ./scripts/build-in-docker.sh build      # non-prod build
#   ./scripts/build-in-docker.sh shell      # poke around inside the container
#
# Why a container: Angular 4 / CLI 1.4 needs Node 8, which has no darwin-arm64
# build, and its dependency tree includes node-sass 4.x (no arm64 prebuilds) and
# webpack 3 (broken by the OpenSSL 3 hash change on Node 17+). Rather than fight
# any of that, run the toolchain exactly as it was.
#
# node_modules is kept in a named volume rather than the bind mount, so Linux
# binaries never land in the host tree.

set -euo pipefail

IMAGE="node:8"
PLATFORM="linux/amd64"
VOLUME="krescentcarasso-node-modules"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

TARGET="${1:-build:prod}"

if ! docker info >/dev/null 2>&1; then
  echo "error: the Docker daemon is not running. Start Docker Desktop first." >&2
  exit 1
fi

if [ "${TARGET}" = "shell" ]; then
  COMMAND="bash"
else
  # npm 6 (bundled with node:8) reads the lockfile as-is. --legacy-peer-deps is
  # an npm 7+ flag and is deliberately not used here.
  COMMAND="npm install --no-audit --no-fund && npm run ${TARGET}"
fi

echo "==> building with ${IMAGE} (${PLATFORM}), target: ${TARGET}"

# Only allocate a TTY when there is one, so this works from CI and from tooling.
# Plain string rather than an array: macOS ships bash 3.2, where expanding an
# empty array under `set -u` is an error.
TTY_FLAGS=""
if [ -t 0 ] && [ -t 1 ]; then
  TTY_FLAGS="-it"
fi

# shellcheck disable=SC2086 # intentional word splitting: empty means no flag
docker run --rm ${TTY_FLAGS} \
  --platform "${PLATFORM}" \
  -v "${REPO_ROOT}":/app \
  -v "${VOLUME}":/app/node_modules \
  -w /app \
  "${IMAGE}" \
  bash -lc "${COMMAND}"

if [ "${TARGET}" != "shell" ]; then
  echo
  echo "==> dist/ contents"
  ls -la "${REPO_ROOT}/dist" | head -20
fi
