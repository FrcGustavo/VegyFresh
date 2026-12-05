import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/**', '.output/**', '.nitro/**', '.netlify/**', 'src/routeTree.gen.ts'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['public/reparto.js'],
    languageOptions: {
      globals: {
        document: 'readonly',
        window: 'readonly',
        IntersectionObserver: 'readonly',
      },
    },
  },
);
