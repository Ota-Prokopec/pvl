#!/usr/bin/env bash
# Checks every manifest for publishing mistakes (exports, files, fields).
set -euo pipefail
pnpm dlx publint@0.3.25 packages/schema
pnpm dlx publint@0.3.25 packages/compiler
pnpm dlx publint@0.3.25 packages/react-hook-form-adapter
