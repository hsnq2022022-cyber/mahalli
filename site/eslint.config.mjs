import js from '@eslint/js';
import globals from 'globals';
export default [
  js.configs.recommended,
  { files: ['**/*.js'], languageOptions: { ecmaVersion: 2023, sourceType: 'script', globals: { ...globals.browser, supabase: 'readonly', qrcode: 'readonly', BarcodeDetector: 'readonly' } },
    rules: { 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }], 'no-empty': ['warn', { allowEmptyCatch: true }], 'no-prototype-builtins': 'off', 'no-useless-escape': 'warn', 'no-inner-declarations': 'off' } },
  { files: ['**/tests/**/*.js', '**/tools/**/*.js'], languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, ...globals.browser, S: 'readonly', t: 'readonly', loadDemo: 'readonly', render: 'readonly', opsLoad: 'readonly', earn: 'readonly', lastLoad: 'writable', callWallet: 'writable' } } },
  { files: ['**/app.js','**/legal.js'], languageOptions: { globals: { t: 'readonly', tl: 'readonly', LANG: 'writable', LANGS: 'readonly', storedExplicit: 'readonly', applyDocLang: 'readonly', initLang: 'readonly', setLang: 'readonly', numberFormatter: 'readonly', regionName: 'readonly', langSwitchHTML: 'readonly', DEMO: 'readonly' } } },
  { files: ['**/lang.js','**/demo-data.js','**/security.js'], rules: { 'no-unused-vars': 'off' } },
  { ignores: ['**/vendor/**'] },
];
