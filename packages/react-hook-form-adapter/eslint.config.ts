import { config } from '@repo/eslint-config/base';

// `.pvl/` is generated output: the Compiled Schemas the tests import.
export default [{ ignores: ['.pvl'] }, ...config];
