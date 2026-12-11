// Runs before "next dev" and "next build" (also on Vercel). Builds the parse worker into public/
// and packages the Claude downloads from the committed plugin files. Needs no player or CLI build.
import { join } from 'node:path';
import { build } from 'esbuild';
import { ROOT, writeZips } from './lib/packages.mjs';

const WEB = join(ROOT, 'apps/web');

try {
  await build({
    entryPoints: [join(ROOT, 'packages/player/src/parse-worker.ts')],
    outfile: join(WEB, 'public/parse-worker.js'),
    bundle: true, format: 'iife', minify: true, target: 'es2020', logLevel: 'warning',
  });
  const { skill, kit } = writeZips(join(WEB, 'public/downloads'));
  console.log(`web-prebuild: parse worker, skill zip (${(skill / 1e6).toFixed(2)} MB) and kit zip (${kit} files) ready`);
} catch (err) {
  console.error(`web-prebuild: ${err.message}`);
  process.exit(1);
}
