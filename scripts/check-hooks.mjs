#!/usr/bin/env node
// Gate: the Rules of Hooks — a hook called conditionally crashes the page.
//
// React error #310 ("Rendered more hooks than during the previous render")
// takes the WHOLE page down: the ErrorBoundary catches it and the user can do
// nothing. It happens when a hook sits after an early return — the first
// render (loading) runs fewer hooks than the second. Live-proven: a dashboard
// overview whose author even wrote "Early returns AFTER all hooks" above the
// returns, then declared three useCallback below them.
//
// tsc does not see this (it is legal TypeScript), and no hand-written regex
// gets it right — a `return` inside a useMemo callback is not an early return.
// eslint-plugin-react-hooks does it properly on the AST, and ships with the
// base template already.
//
// ONLY `rules-of-hooks` is enabled. The plugin's other rules (exhaustive-deps,
// set-state-in-effect, immutability, …) report >100 findings on the
// generator's own working output — useful advice, but not a build gate.

import { ESLint } from 'eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const eslint = new ESLint({
  // Ignore the project's eslint.config.js: it enables the full recommended
  // set, which would fail every build for style reasons.
  overrideConfigFile: true,
  overrideConfig: [
    {
      files: ['**/*.{ts,tsx}'],
      languageOptions: {
        parser: tseslint.parser,
        parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
      },
      plugins: { 'react-hooks': reactHooks },
      rules: { 'react-hooks/rules-of-hooks': 'error' },
    },
  ],
});

// `node scripts/check-hooks.mjs .intents-staging/Page.tsx` lints ONE file —
// check-staging runs it per lane; a conditional useEffect used to pass the lane
// and fail the integration gate (live 07.09.2026, a public page). No argument: src/.
const targets = process.argv.slice(2).filter(a => !a.startsWith('--'));
const results = await eslint.lintFiles(targets.length ? targets : ['src']);
const problems = results.flatMap(r =>
  r.messages
    .filter(m => m.ruleId === 'react-hooks/rules-of-hooks')
    .map(m => ({ file: r.filePath.replace(`${process.cwd()}/`, ''), line: m.line, message: m.message })),
);

// ── A flow page on its generated hook draws; it does not load or save ────────
// The hook (use<Pascal>Flow from @/lib/journey/flows/…) owns every read with a
// scope and every write. A page that composes one may not reach around it:
// no service, no dashboard data, no door of its own, no network call. Held on
// the AST (an import is an import, whatever its spelling), in the lane's
// check-staging AND in the gate band (this script is one of its steps).
// A flow page WITHOUT a hook is older free code and is not judged here.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const HOOK_IMPORT = /from\s*['"]@\/lib\/journey\/flows\/\w+['"]/;
function flowPagesOf(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(n => n.endsWith('.tsx')).map(n => join(dir, n));
}
const flowCandidates = targets.length
  ? targets.filter(t => /(^|\/)(\.intents-staging|src\/pages\/intents)\/[^/]+\.tsx$/.test(t))
  : flowPagesOf('src/pages/intents');
const hookPages = flowCandidates.filter(p => existsSync(p) && HOOK_IMPORT.test(readFileSync(p, 'utf8')));

const NO_IO = 'a flow page on its hook draws and decides, it never loads or saves by itself — ';
const boundary = [];
if (hookPages.length) {
  const io = new ESLint({
    overrideConfigFile: true,
    overrideConfig: [
      {
        files: ['**/*.{ts,tsx}'],
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaVersion: 'latest', sourceType: 'module', ecmaFeatures: { jsx: true } },
        },
        rules: {
          'no-restricted-imports': ['error', {
            paths: [
              { name: '@/services/livingAppsService', message: NO_IO + 'writes go through flow.submit, reads through the hook (flow.picks, flow.port for a list or a count).' },
              { name: '@/services/journeyPort', message: NO_IO + 'the hook has the door: flow.port reads, flow.submit writes.' },
              { name: '@/hooks/useDashboardData', message: NO_IO + 'picks are flow.picks.<field>, a list is useLiveList(flow.port, …), a count useRecordCount(flow.port, …).' },
              { name: '@/lib/publicClient', message: NO_IO + 'a flow is internal; the public client belongs to public pages.' },
              { name: '@/lib/journey', importNames: ['useStepForm', 'useJourneySubmit', 'useRecordSearch', 'createPublicPort'], message: NO_IO + 'the hook owns the forms (flow.forms), the picks (flow.picks) and the submit plan (flow.submit).' },
              { name: '@/lib/journey/useStepForm', importNames: ['useStepForm'], message: NO_IO + 'the form is flow.forms.<key>.' },
              { name: '@/lib/journey/useJourneySubmit', importNames: ['useJourneySubmit'], message: NO_IO + 'the submit plan is flow.submit.' },
              { name: '@/lib/journey/useRecordSearch', importNames: ['useRecordSearch'], message: NO_IO + 'the pick is flow.picks.<field>.' },
            ],
            patterns: [{ group: ['axios', 'ky', 'swr', '@tanstack/*'], message: NO_IO + 'no HTTP client in a flow page.' }],
          }],
          'no-restricted-globals': ['error',
            { name: 'fetch', message: NO_IO + 'no fetch in a flow page.' },
            { name: 'XMLHttpRequest', message: NO_IO + 'no XMLHttpRequest in a flow page.' },
            { name: 'WebSocket', message: NO_IO + 'no WebSocket in a flow page.' },
            { name: 'EventSource', message: NO_IO + 'no EventSource in a flow page.' },
          ],
          'no-restricted-properties': ['error',
            { object: 'window', property: 'fetch', message: NO_IO + 'no fetch in a flow page.' },
            { object: 'globalThis', property: 'fetch', message: NO_IO + 'no fetch in a flow page.' },
            { object: 'self', property: 'fetch', message: NO_IO + 'no fetch in a flow page.' },
            { object: 'navigator', property: 'sendBeacon', message: NO_IO + 'no sendBeacon in a flow page.' },
          ],
          'no-restricted-syntax': ['error',
            { selector: 'ImportExpression', message: NO_IO + 'no dynamic import() in a flow page (it would reach any module unseen).' },
            { selector: "CallExpression[callee.name='require']", message: NO_IO + 'no require() in a flow page.' },
          ],
        },
      },
    ],
  });
  const BOUNDARY_RULES = new Set(['no-restricted-imports', 'no-restricted-globals', 'no-restricted-properties', 'no-restricted-syntax']);
  for (const r of await io.lintFiles(hookPages.map(p => resolve(p)))) {
    for (const m of r.messages) {
      if (BOUNDARY_RULES.has(m.ruleId)) boundary.push({ file: r.filePath.replace(`${process.cwd()}/`, ''), line: m.line, message: m.message });
    }
  }
}
if (boundary.length > 0) {
  for (const p of boundary) console.error(`ERROR: ${p.file}:${p.line}: ${p.message}`);
  console.error(
    '\nA custom input (a map, a timeline, a seat plan) is yours to draw: it gets its data from the hook ' +
    'and reports ONE value back (flow.forms.<key>.input(\'<field>\').choose(value)); the hook saves it.' +
    '\nFix with a TARGETED Edit: remove the import or the call named above.',
  );
}

if (problems.length > 0) {
  for (const p of problems) {
    console.error(`ERROR: ${p.file}:${p.line}: ${p.message}`);
  }
  console.error(
    '\nMove every hook ABOVE the early returns (or drop the hook — a plain ' +
    'function works when the value is not passed to a memoized child).' +
    '\nMove the HOOK up — never the early returns down. The `if (loading)` / ' +
    '`if (error)` pair is fixed page furniture: a live build "fixed" this by ' +
    'deleting both lines, and needed two more edits to get them back.' +
    '\nFix this with a TARGETED Edit on the flagged lines. Do NOT rewrite the ' +
    'whole file: re-generating a large page to relocate one hook costs a ' +
    'minute and risks losing work that already passed the other gates.',
  );
  process.exit(1);
}
if (boundary.length > 0) process.exit(1);
console.log(`check-hooks: OK (${results.length} files${hookPages.length ? `, ${hookPages.length} flow page(s) on their hook` : ''})`);
