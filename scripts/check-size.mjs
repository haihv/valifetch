// Size budget for the published ESM entry points: each is bundled the way an
// app bundler would (minified, peer dependencies external) and gzipped, then
// compared to its budget. Run after `npm run build`.
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

// Bytes, minified + gzipped. Raise a budget only deliberately, in the PR that
// needs it, and say why in the PR description.
const BUDGETS = {
  'dist/index.js': 6_600,
  'dist/auth.js': 400,
  'dist/mock.js': 1_000,
  'dist/error.js': 400,
};

const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const external = Object.keys(pkg.peerDependencies ?? {});

let failed = false;
for (const [entry, budget] of Object.entries(BUDGETS)) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'neutral',
    external,
    write: false,
    logLevel: 'silent',
  });
  const size = gzipSync(result.outputFiles[0].contents, { level: 9 }).length;
  const ok = size <= budget;
  failed ||= !ok;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${entry.padEnd(16)} ${String(size).padStart(6)} B gz  (budget ${budget} B)`
  );
}

if (failed) {
  console.error(
    '\nBundle size budget exceeded. Shrink the change, or raise the budget in scripts/check-size.mjs with a reason.'
  );
  process.exit(1);
}
