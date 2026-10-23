import { defineConfig } from 'vitest/config'

import { ELECTRON_SPECS } from './vitest.electron.config.js'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.spec.ts', 'test/**/*.spec.tsx'],
    // The real-process specs live in their own segment (`vitest.electron.config.ts`); running them
    // here would put 180 s window launches in the same budget as 2800 unit tests.
    exclude: ['node_modules/**', ...ELECTRON_SPECS],
  },
})
