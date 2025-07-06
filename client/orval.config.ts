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
      override: {
        mutator: {
          path: './src/lib/utils/api-mutator.ts',
          name: 'customInstance',
        },
      },
    },
    hooks: {
      afterAllFilesWrite: 'prettier --write',
    },
  },
}); 