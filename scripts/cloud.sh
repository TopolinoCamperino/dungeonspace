#!/usr/bin/env bash
# Run a pnpm script in a cloud session with the Node and Chromium already installed there.
set -euo pipefail
cd "$(dirname "$0")/.."
right_node() { node -e 'process.exit([24, 26].includes(parseInt(process.versions.node)) ? 0 : 1)' 2>/dev/null; }
# Append the current PATH, so that pnpm is still found if this Node has none.
right_node || export PATH="${DS_NODE_BIN:-/opt/node24/bin}:$PATH"
right_node || { echo "Serve Node 24 o 26. Indicarne la cartella bin in DS_NODE_BIN" >&2; exit 1; }
if [[ -z "${DS_CHROMIUM:-}" && -x /opt/pw-browsers/chromium ]]; then
  export DS_CHROMIUM=/opt/pw-browsers/chromium
fi
echo "Node $(node -v), Chromium ${DS_CHROMIUM:-di Playwright}"
pnpm install --frozen-lockfile
exec pnpm "$@"
