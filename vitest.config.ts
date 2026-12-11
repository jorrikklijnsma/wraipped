import { defineConfig } from 'vitest/config';

// Tests run in UTC (set by the npm script) so hours and dates are deterministic.
export default defineConfig({ test: { include: ['packages/*/test/**/*.test.ts', 'scripts/test/**/*.test.ts'] } });
