const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  ...expoConfig,
  {
    ignores: ['assets-local/**', '.expo/**', 'coverage/**', 'dist/**', 'ios/**', 'android/**'],
  },
]);
