#!/usr/bin/env node
/**
 * check-all — everything the dashboard agent runs BEFORE `npm run build`, in
 * the one order that works: the two form post-processors, then every
 * pre-build check. One command instead of a list to copy (eleven lines in the
 * prompt, one of them forgotten or run out of order often enough).
 *
 * Every script runs — a red one does not hide the next one's findings — and
 * the exit code is 1 when any was red. A script that is not in this tree (an
 * older dashboard) is skipped by name.
 *
 *   node scripts/check-all.mjs && node scripts/heal-tsc.mjs && node scripts/i18n-tx.mjs wrap && npm run build
 */
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const STEPS = [
  'apply-placeholders', 'parse-formulas',
  'check-dashboard', 'check-lookup-keys', 'check-hub', 'check-icons', 'check-blocks',
  'check-components', 'check-public', 'check-hooks', 'check-intents',
];

const red = [];
for (const name of STEPS) {
  const file = `scripts/${name}.mjs`;
  if (!existsSync(file)) { console.log(`check-all: ${file} not in this tree — skipped`); continue; }
  const r = spawnSync('node', [file], { encoding: 'utf8', env: process.env });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.status !== 0) red.push(name);
}
if (red.length) {
  console.error(`\ncheck-all: ${red.length} red — ${red.join(', ')}. Repair the named lines with Edit, then run check-all again.`);
  process.exit(1);
}
console.log('check-all: OK');
