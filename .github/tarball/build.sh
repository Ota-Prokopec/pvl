#!/usr/bin/env bash
# Builds only the published packages.
set -euo pipefail
pnpm build --filter="@pcvl/*"
