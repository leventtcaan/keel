// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*'],
  },
  {
    // Every text goes through components/Text: the ceiling on iOS's text size lives there (tokens.textScale).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/components/Text.tsx', 'src/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react-native',
              importNames: ['Text', 'TextInput'],
              message: "Use Text and TextInput from '@/components/Text' (the text size ceiling).",
            },
          ],
        },
      ],
    },
  },
]);
