import tseslint from 'typescript-eslint';

export default [
  { ignores: ['**/dist/**', '**/node_modules/**'] },
  tseslint.configs.base,
  { files: ['**/*.{js,mjs,cjs,ts}'], rules: { 'no-debugger': 'error', 'no-unreachable': 'error', 'no-constant-condition': 'error' } },
];
