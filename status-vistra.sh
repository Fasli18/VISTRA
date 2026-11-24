#!/bin/bash
set -euo pipefail
VISTRA_ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$HOME/.local/bin:$HOME/.docker/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
exec /usr/bin/env python3 "$VISTRA_ROOT/tools/vistra_services.py" status "$@"
