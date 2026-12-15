import { config } from '@repo/eslint-config/base';

// `.pvl/` is generated output: the Compiled Schema the app imports.
export default [{ ignores: ['.pvl'] }, ...config];
