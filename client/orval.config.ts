import { defineConfig } from 'orval';

export default defineConfig({
  honobp: {
    input: {
      target: '../public/docs/openapi.json',
    },
    output: {
      target: './src/lib/api/generated.ts',
      client: 'fetch',
      mode: 'split',
      clean: true,
      prettier: true,
    },
    hooks: {
      afterAllFilesWrite: 'prettier --write',
    },
  },
}); 