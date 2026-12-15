#!/usr/bin/env node
// The `pvl` executable `package.json`'s `bin` points at. It sits outside `dist`
// so pnpm links it on a fresh install, before the build has written `dist`.
import '../dist/bin.js';
