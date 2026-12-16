import { config } from '@repo/eslint-config/base';

// `.pvl/` is generated output: the case corpus with its Schemas compiled.
export default [{ ignores: ['.pvl'] }, ...config];
