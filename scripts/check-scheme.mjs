#!/usr/bin/env node
/**
 * check-scheme.mjs — does every colour of the agent-written pages have a dark value?
 *
 * index.css carries the dark scheme: tokens, Tailwind's palette mirrored, a
 * solid colour ground keeping its own palette. What it cannot reach is a colour
 * written past those three: half-transparent white on the page, a hex in a
 * class or an inline style, a near-black literal handed to a chart, an own CSS
 * file. This script finds exactly those, by file and line, with the ROLE the
 * colour plays (a light ground is a light island on the dark page, a dark
 * foreground is unreadable there). Text-based on purpose, like the other gates.
 *
 *   node scripts/check-scheme.mjs            → findings as lines, exit 1 if any
 *   node scripts/check-scheme.mjs --json f   → also writes { healed, findings } to f
 *   node scripts/check-scheme.mjs --heal     → first rewrites what has ONE right
 *                                              answer (hsl(var(--token)) → var(--token))
 *
 * Generator-owned files are not judged (an update replaces them), public pages
 * neither (they stay light).
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const OWNED = new Set(["src/App.tsx", "src/components/ActionsSidebar.tsx", "src/components/AddressAutocomplete.tsx", "src/components/AttachmentsSection.tsx", "src/components/BudgetTracker.tsx", "src/components/Combobox.tsx", "src/components/ConfirmDialog.tsx", "src/components/DashboardGrid.tsx", "src/components/DashboardStates.tsx", "src/components/DatePicker.tsx", "src/components/EntityCrud.tsx", "src/components/EntitySelectStep.tsx", "src/components/ErrorBoundary.tsx", "src/components/ErrorBus.tsx", "src/components/FieldPolicyEditor.tsx", "src/components/HeroBanner.tsx", "src/components/IntentPolicyLoader.tsx", "src/components/IntentWizardShell.tsx", "src/components/IntentsNav.tsx", "src/components/Layout.tsx", "src/components/NavRows.tsx", "src/components/PageJobDialog.tsx", "src/components/PageJobStatus.tsx", "src/components/PageShell.tsx", "src/components/PickExistingDialog.tsx", "src/components/PlanNotice.tsx", "src/components/PublicShell.tsx", "src/components/SatelliteSection.tsx", "src/components/StatCard.tsx", "src/components/StatusBadge.tsx", "src/components/ToolButton.tsx", "src/components/VersionCheck.tsx", "src/components/WorkList.tsx", "src/components/blocks/AvailabilityRangePicker.tsx", "src/components/blocks/Bound.tsx", "src/components/blocks/BudgetTracker.tsx", "src/components/blocks/ChoiceChecks.tsx", "src/components/blocks/ChoiceGroup.tsx", "src/components/blocks/EntitySelectStep.tsx", "src/components/blocks/Field.tsx", "src/components/blocks/FieldErrorSummary.tsx", "src/components/blocks/FileField.tsx", "src/components/blocks/GeoField.tsx", "src/components/blocks/InlineCreate.tsx", "src/components/blocks/IntentWizardShell.tsx", "src/components/blocks/ListEntries.tsx", "src/components/blocks/LoadProblem.tsx", "src/components/blocks/OptionVote.tsx", "src/components/blocks/StatusBadge.tsx", "src/components/blocks/StepNav.tsx", "src/components/blocks/SubmissionLinkBox.tsx", "src/components/blocks/SuccessStep.tsx", "src/components/blocks/SuggestionPicker.tsx", "src/components/blocks/SummaryStep.tsx", "src/components/blocks/ViewTextEditor.tsx", "src/components/details/AnmeldungenDetails.tsx", "src/components/details/SchichtenDetails.tsx", "src/components/dialogs/AnmeldungenDialog.tsx", "src/components/dialogs/SchichtenDialog.tsx", "src/components/public/DesignedDisplay.tsx", "src/components/public/DesignedEntry.tsx", "src/components/public/DesignedList.tsx", "src/components/public/DesignedPage.tsx", "src/components/public/DesignedVote.tsx", "src/components/widgets/CalendarWidget.example.tsx", "src/components/widgets/CalendarWidget.tsx", "src/components/widgets/ChartWidget.example.tsx", "src/components/widgets/ChartWidget.tsx", "src/components/widgets/JoinQr.tsx", "src/components/widgets/KanbanWidget.example.tsx", "src/components/widgets/KanbanWidget.tsx", "src/components/widgets/MapWidget.example.tsx", "src/components/widgets/MapWidget.tsx", "src/components/widgets/MediaViewer.example.tsx", "src/components/widgets/MediaViewer.tsx", "src/components/widgets/PublicPageQr.tsx", "src/components/widgets/QrCode.example.tsx", "src/components/widgets/QrCode.tsx", "src/components/widgets/RecordDoorLink.tsx", "src/components/widgets/RecordView.example.tsx", "src/components/widgets/RecordView.tsx", "src/components/widgets/ResourceTimeline.example.tsx", "src/components/widgets/ResourceTimeline.tsx", "src/components/widgets/SubmissionEditLink.tsx", "src/components/widgets/primitives.ts", "src/config/ai-features.ts", "src/config/designs.ts", "src/config/device.ts", "src/config/entries.ts", "src/config/form-enhancements/Anmeldungen.ts", "src/config/form-enhancements/Schichten.ts", "src/config/form-enhancements/types.ts", "src/config/intents.ts", "src/config/journey.ts", "src/config/lists.ts", "src/config/pages.ts", "src/config/plan.ts", "src/hooks/useDashboardData.ts", "src/hooks/useLiveRecords.ts", "src/hooks/usePageJobs.ts", "src/i18n/common.ts", "src/i18n/index.ts", "src/index.css", "src/lib/ai.ts", "src/lib/appMap.ts", "src/lib/colorScheme.ts", "src/lib/consent.ts", "src/lib/enrich.ts", "src/lib/formatters.ts", "src/lib/intentsAdmin.ts", "src/lib/journey/displayOrder.ts", "src/lib/journey/draft.ts", "src/lib/journey/exclusive.ts", "src/lib/journey/fields.ts", "src/lib/journey/flowLinks.ts", "src/lib/journey/flows/FuerSchichtAnmelden.ts", "src/lib/journey/format.ts", "src/lib/journey/index.ts", "src/lib/journey/intentPolicy.ts", "src/lib/journey/messages.ts", "src/lib/journey/occupancy.ts", "src/lib/journey/ownSubmissions.ts", "src/lib/journey/pageSpec.ts", "src/lib/journey/policy.ts", "src/lib/journey/port.ts", "src/lib/journey/publicColumn.ts", "src/lib/journey/publicPort.ts", "src/lib/journey/ranking.ts", "src/lib/journey/readFailures.ts", "src/lib/journey/recordLabels.ts", "src/lib/journey/refNames.ts", "src/lib/journey/reference.ts", "src/lib/journey/rules.ts", "src/lib/journey/search.ts", "src/lib/journey/selectMode.ts", "src/lib/journey/submissions.ts", "src/lib/journey/suggestions.ts", "src/lib/journey/summary.ts", "src/lib/journey/upload.ts", "src/lib/journey/useCounters.ts", "src/lib/journey/useJourneySubmit.ts", "src/lib/journey/useLiveList.ts", "src/lib/journey/useOccupancy.ts", "src/lib/journey/useOptionVote.ts", "src/lib/journey/usePolicy.ts", "src/lib/journey/usePublicEntry.ts", "src/lib/journey/usePublicList.ts", "src/lib/journey/usePublicPage.ts", "src/lib/journey/useRecordCount.ts", "src/lib/journey/useRecordSearch.ts", "src/lib/journey/useStepForm.ts", "src/lib/journey/visitorKey.ts", "src/lib/journey/votes.ts", "src/lib/origin.ts", "src/lib/pageJobs.ts", "src/lib/permissions.ts", "src/lib/polish.ts", "src/lib/publicClient.ts", "src/lib/publicDoors.ts", "src/lib/publicPagesAdmin.ts", "src/lib/sentry.ts", "src/lib/stale-bundle.ts", "src/pages/AppMap.tsx", "src/pages/DashboardReady.tsx", "src/pages/IntentFields.tsx", "src/pages/IntentsAdmin.tsx", "src/pages/PublicPageFields.tsx", "src/pages/PublicPagesAdmin.tsx", "src/pages/public/PublicFormPage.tsx", "src/pages/public/PublicPage.tsx", "src/pages/public/designed/index.ts", "src/pages/public/registry.tsx", "src/services/journeyPort.ts", "src/theme/custom-colors.css", "src/types/enriched.ts", "src/types/la-widgets.d.ts", "src/types/leaflet-plugins.d.ts"]);
const args = process.argv.slice(2);
const HEAL = args.includes('--heal');
const JSON_OUT = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;
// --file <page>: ONE file — the flow lane's own staged page (check-staging), while the lane can still fix it
const ONLY = args.includes('--file') ? args[args.indexOf('--file') + 1] : null;

const HUES = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose';
const DARK_CARD = [27, 26, 25];
const WHITE = [255, 255, 255];

// ── colours ──────────────────────────────────────────────────────────────
function clamp255(v) { return Math.max(0, Math.min(255, v)); }
function num(s, scale) {
  s = String(s).trim();
  if (s.endsWith('%')) return parseFloat(s) / 100 * scale;
  return parseFloat(s);
}
function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
function oklchToRgb(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
  ];
  return lin.map(v => clamp255((v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055) * 255));
}
/** → [r, g, b, alpha] or null. Takes CSS and Tailwind's underscore form. */
function parseColor(raw) {
  let s = String(raw).trim().toLowerCase().replace(/_/g, ' ');
  if (s === 'white') return [255, 255, 255, 1];
  if (s === 'black') return [0, 0, 0, 1];
  let m = /^#([0-9a-f]{3,8})$/.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
  }
  m = /^(rgba?|hsla?|oklch)\(([^()]*)\)$/.exec(s);
  if (!m) return null;
  const [body, alphaPart] = m[2].split('/');
  const parts = body.split(/[\s,]+/).filter(Boolean);
  let alpha = alphaPart !== undefined ? num(alphaPart, 1) : 1;
  if (alphaPart === undefined && parts.length === 4) alpha = num(parts.pop(), 1);
  if (parts.length !== 3 || parts.some(p => Number.isNaN(parseFloat(p)))) return null;
  if (m[1].startsWith('rgb')) return [num(parts[0], 255), num(parts[1], 255), num(parts[2], 255), alpha];
  if (m[1].startsWith('hsl')) return [...hslToRgb(parseFloat(parts[0]), num(parts[1].endsWith('%') ? parts[1] : parts[1] + '%', 1), num(parts[2].endsWith('%') ? parts[2] : parts[2] + '%', 1)), alpha];
  return [...oklchToRgb(parts[0].endsWith('%') ? parseFloat(parts[0]) / 100 : parseFloat(parts[0]), parseFloat(parts[1]), parseFloat(parts[2])), alpha];
}
function lum(c) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
function contrast(a, b) {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** A colour used as text, line, fill: bad only where the dark page makes it WORSE and unreadable. */
function badForeground(c) {
  const onDark = contrast(c, DARK_CARD);
  return onDark < 3 && onDark < contrast(c, WHITE);
}
const COLOR_LITERAL = String.raw`#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|oklch)\([^()]*\)`;

// ── files ────────────────────────────────────────────────────────────────
function walk(dir, skipDirs) {
  let out = [];
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, n.name);
    if (n.isDirectory()) { if (!skipDirs.includes(n.name)) out = out.concat(walk(full, skipDirs)); }
    else out.push(full);
  }
  return out;
}
const sources = ONLY ? [ONLY] : [...new Set([
  ...walk('src/pages', ['public']),
  ...walk('src/components/custom', []),
  ...walk('src/components/overview', []),
])].filter(f => /\.tsx?$/.test(f) && !f.endsWith('.example.tsx') && !OWNED.has(f));

function declared(css, selector) {
  const names = new Set();
  const re = new RegExp(selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + String.raw`\s*\{([^}]*)\}`, 'g');
  for (const m of css.matchAll(re)) for (const d of m[1].matchAll(/(--[\w-]+)\s*:/g)) names.add(d[1]);
  return names;
}
const indexCss = existsSync('src/index.css') ? readFileSync('src/index.css', 'utf8') : '';
const TOKENS = new Set([...indexCss.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]));
const CUSTOM_FILE = 'src/theme/custom-colors.css';
const customCss = existsSync(CUSTOM_FILE) ? readFileSync(CUSTOM_FILE, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '') : '';
const customLight = declared(customCss, ':root');
const customDark = declared(customCss, '.dark');
for (const n of [...customLight, ...customDark, ...[...customCss.matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1])]) TOKENS.add(n);

const findings = [];
const add = (file, line, kind, text, why) => findings.push({ file, line, kind, text: String(text).replace(/\s+/g, ' ').slice(0, 160), why });
const lineAt = (text, i) => text.slice(0, i).split('\n').length;

// own colour names need BOTH values, and no token of index.css is redefined
for (const n of customLight) if (!customDark.has(n)) add(CUSTOM_FILE, lineAt(customCss, customCss.indexOf(n)), 'custom-colour', n, 'has a :root value and no .dark value');
for (const n of customDark) if (!customLight.has(n)) add(CUSTOM_FILE, lineAt(customCss, customCss.indexOf(n)), 'custom-colour', n, 'has a .dark value and no :root value');
for (const n of new Set([...customLight, ...customDark])) {
  if (new RegExp(n.replace(/[-]/g, '\\-') + String.raw`\s*:`).test(indexCss)) add(CUSTOM_FILE, lineAt(customCss, customCss.indexOf(n)), 'custom-colour', n, 'redefines a token of index.css — give the colour its own name');
}

// any other stylesheet with colours of its own
for (const f of walk('src', ['ui', 'node_modules'])) {
  if (!f.endsWith('.css') || f === 'src/index.css' || f === CUSTOM_FILE) continue;
  const css = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const m = new RegExp(COLOR_LITERAL).exec(css);
  if (m) add(f, lineAt(css, m.index), 'own-css', m[0], 'a stylesheet with its own colours has no dark values — move the colours to tokens, palette classes or ' + CUSTOM_FILE);
}

// ── JSX context ──────────────────────────────────────────────────────────
function stripComments(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (m, p) => p + ' '.repeat(m.length - p.length));
}
/** Every JSX opening tag with its attribute text and its parent tag. */
function tagsOf(text) {
  const tags = [];
  const stack = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '<') continue;
    if (text[i + 1] === '/') {
      const m = /^<\/([A-Za-z][\w.]*)?\s*>/.exec(text.slice(i, i + 80));
      if (m) { if (stack.length) stack.pop(); i += m[0].length - 1; }
      continue;
    }
    if (!/[A-Za-z]/.test(text[i + 1] || '')) continue;
    const before = text.slice(Math.max(0, i - 1), i);
    if (/[\w)\]]/.test(before)) continue;                      // a comparison or a generic, not a tag
    let j = i + 1;
    while (/[\w.]/.test(text[j] || '')) j++;
    const name = text.slice(i + 1, j);
    let depth = 0, quote = null, k = j, closed = false, self = false;
    for (; k < text.length && k < j + 6000; k++) {
      const ch = text[k];
      if (quote) { if (ch === quote && text[k - 1] !== '\\') quote = null; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0 && text[k - 1] !== '=') { closed = true; self = text[k - 1] === '/'; break; }
    }
    if (!closed) continue;
    const tag = { name, start: i, end: k, attrs: text.slice(j, k), parent: stack.length ? stack[stack.length - 1] : -1 };
    tags.push(tag);
    if (!self) stack.push(tags.length - 1);
    i = k;
  }
  return tags;
}
function chainAt(tags, pos) {
  let idx = -1;
  for (let t = 0; t < tags.length; t++) if (tags[t].start <= pos && pos <= tags[t].end) idx = t;
  if (idx < 0) for (let t = tags.length - 1; t >= 0; t--) if (tags[t].end < pos) { idx = t; break; }   // text between tags: nearest opened before
  const chain = [];
  for (let t = idx; t >= 0 && chain.length < 40; t = tags[t].parent) chain.push(tags[t]);
  return chain;
}
const SOLID = new RegExp(String.raw`(?:^|[\s'"\`{(])(?:bg|from)-(?:${HUES})-(?:500|600|700|800|900|950)(?=$|[\s'"\`})])|(?:^|[\s'"\`{(])bg-(?:primary|destructive|black)(?:\/\d+)?(?=$|[\s'"\`})])|\bdata-on-color\b`);
function onColour(texts) { return texts.some(t => SOLID.test(t)); }
/** The string literal around `pos` on its line, else the line. */
function stringAround(text, pos) {
  const ls = text.lastIndexOf('\n', pos) + 1;
  let le = text.indexOf('\n', pos); if (le < 0) le = text.length;
  const line = text.slice(ls, le), p = pos - ls;
  for (const q of ['"', "'", '`']) {
    const a = line.lastIndexOf(q, p - 1), b = line.indexOf(q, p);
    if (a >= 0 && b > a) return line.slice(a, b + 1);
  }
  return line;
}

const WHITE_CLASS = /(?<![\w\-/[.])((?:[a-z][\w-]*(?:\[[^\]\s]*\])?:)*)(bg|text|border|border-[trblxy]|from|to|via|ring|divide|outline|fill|stroke)-(white|black)(\/(?:\d+|\[[^\]\s]+\]))?(?![\w-])/g;
const ARBITRARY = new RegExp(String.raw`(?<![\w\-/[.])((?:[a-z][\w-]*(?:\[[^\]\s]*\])?:)*)(bg|text|border|ring|ring-offset|fill|stroke|from|to|via|outline|decoration|divide|caret|accent)-\[((?:color:)?(?:#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\([^\]]*\)|var\(--[\w-]+\)))\]`, 'g');
const DARK_PALETTE = new RegExp(String.raw`\bdark:(?:[a-z-]+:)*(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration)-(?:(?:${HUES})-\d{2,3}|white|black)(?:\/\d+)?`, 'g');
const STYLE_PROP = new RegExp(String.raw`\b(background|backgroundColor|backgroundImage|color|borderColor|border(?:Top|Right|Bottom|Left)?(?:Color)?|outlineColor|fill|stroke|caretColor|textDecorationColor)\s*:\s*(['"\`])((?:(?!\2).)*)\2`, 'g');
const HSL_VAR = /hsla?\(\s*var\((--[\w-]+)\)\s*\)/g;

let healed = 0;
for (const file of sources) {
  let raw = readFileSync(file, 'utf8');
  if (HEAL) {
    const next = raw.replace(HSL_VAR, (m, name) => (TOKENS.has(name) ? (healed++, `var(${name})`) : m));
    if (next !== raw) { writeFileSync(file, next); raw = next; }
  }
  const text = stripComments(raw);
  const tags = tagsOf(text);
  const taken = [];                                      // spans already judged (a literal inside a class or a style)
  const mark = (a, b) => taken.push([a, b]);
  const isTaken = (i) => taken.some(([a, b]) => i >= a && i < b);
  const context = (pos) => {
    const chain = chainAt(tags, pos);
    return { chain, texts: [stringAround(text, pos), ...chain.map(t => t.attrs)] };
  };

  // hsl(var(--token)) — invalid against hex tokens, already broken in light
  for (const m of text.matchAll(/hsla?\(\s*var\((--[\w-]+)\)[^)]*\)/g)) {
    mark(m.index, m.index + m[0].length);
    add(file, lineAt(text, m.index), 'hsl-var', m[0], TOKENS.has(m[1]) ? 'the tokens are hex values — write var(' + m[1] + ') (an alpha: the class with /NN)' : 'no such token');
  }

  // dark: palette on a shadcn component — the one place `dark:` still applies
  const UI = new Set();
  for (const im of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]@\/components\/ui\/[^'"]+['"]/g)) {
    for (const n of im[1].split(',')) { const name = n.trim().split(/\s+as\s+/).pop(); if (name) UI.add(name); }
  }
  for (const m of text.matchAll(DARK_PALETTE)) {
    const { chain } = context(m.index);
    const host = chain[0];
    if (host && host.start <= m.index && m.index <= host.end && UI.has(host.name.split('.')[0])) {
      add(file, lineAt(text, m.index), 'dark-variant', m[0], `on <${host.name}> the dark: variant applies and the mirrored palette shows the LIGHT colour — remove the dark: class, keep the light one`);
    }
  }

  // white / black utilities the scheme does not reach
  for (const m of text.matchAll(WHITE_CLASS)) {
    const [whole, prefix, prop, tone, alpha] = m;
    mark(m.index, m.index + whole.length);
    if (/(^|:)dark:/.test(prefix)) continue;                                   // dead outside components, judged above
    if (tone === 'black' && (alpha || prop !== 'text')) continue;              // a black veil or hairline darkens — harmless on dark
    if (tone === 'black' && prop === 'bg') continue;
    if (!prefix && !alpha && ((prop === 'bg' && tone === 'white') || (prop === 'text' && tone === 'black'))) continue;   // index.css turns these
    const { texts } = context(m.index);
    if (onColour(texts)) continue;
    const why = prop === 'text'
      ? 'white text needs a ground the scheme knows: is its ground a colour (an image, a gradient, a parent component)? put data-on-color on that ground element; on the page itself use text-foreground'
      : tone === 'black' ? 'black text with an opacity stays black on the dark page — use text-foreground/NN or text-muted-foreground'
      : 'a white layer is a light island on the dark page — on the page use bg-card/NN, border-border, hover:bg-muted; on a coloured ground mark that ground with data-on-color';
    add(file, lineAt(text, m.index), 'white', whole, why);
  }

  // arbitrary colour values in classes
  for (const m of text.matchAll(ARBITRARY)) {
    const [whole, prefix, prop, value] = m;
    mark(m.index, m.index + whole.length);
    if (/(^|:)dark:/.test(prefix)) continue;
    const v = value.replace(/^color:/, '');
    const varName = /^var\((--[\w-]+)\)$/.exec(v);
    if (varName) {
      if (!TOKENS.has(varName[1])) add(file, lineAt(text, m.index), 'arbitrary', whole, `${varName[1]} is no token of index.css and no name in ${CUSTOM_FILE}`);
      continue;
    }
    const c = parseColor(v);
    const { chain, texts } = context(m.index);
    if (!c) { add(file, lineAt(text, m.index), 'arbitrary', whole, 'a colour written into the class has no dark value'); continue; }
    if (prop === 'bg' || prop === 'from' || prop === 'to' || prop === 'via') {
      if (c[3] < 0.35 && onColour(texts)) continue;
      if (lum(c) > 0.6 || c[3] < 0.35) add(file, lineAt(text, m.index), 'arbitrary', whole, 'a light ground written as a literal is a light island on the dark page — use a token (bg-card, bg-muted), a palette class of the same hue, or a name in ' + CUSTOM_FILE);
      else if (!(chain[0] && /\bdata-on-color\b/.test(chain[0].attrs))) add(file, lineAt(text, m.index), 'ground', whole, 'a colour ground written as a literal: keep it, and put data-on-color on this element so what lies on it keeps its colours (or use the palette class of this hue)');
      continue;
    }
    if (onColour(texts)) continue;
    if (badForeground(c)) add(file, lineAt(text, m.index), 'arbitrary', whole, 'unreadable on the dark page — use text-foreground / text-muted-foreground / border-border, the palette class of this hue, or a name in ' + CUSTOM_FILE);
  }

  // inline styles
  for (const m of text.matchAll(STYLE_PROP)) {
    const [whole, prop, , value] = m;
    const colours = [...value.matchAll(new RegExp(COLOR_LITERAL + String.raw`|\b(?:white|black)\b`, 'g'))].map(x => x[0]);
    if (!colours.length) continue;
    if (/<\w|;\s*[a-z-]+\s*:/.test(value)) continue;                            // CSS text of a print window, not a style
    const { chain, texts } = context(m.index);
    const host = chain.find(t => t.start <= m.index && m.index <= t.end);
    if (!host) continue;                                                        // an object elsewhere — its literals are judged below as literals
    mark(m.index, m.index + whole.length);
    const parsed = colours.map(parseColor).filter(Boolean);
    if (!parsed.length) { add(file, lineAt(text, m.index), 'inline', whole, 'a colour in an inline style has no dark value'); continue; }
    if (/^background/.test(prop)) {
      const glass = parsed.every(c => c[3] < 0.35);
      if (glass && onColour(texts.slice(1))) continue;
      const light = parsed.every(c => lum(c) > 0.6 || c[3] < 0.35);
      if (light) add(file, lineAt(text, m.index), 'inline', whole, 'a light ground in an inline style is a light island on the dark page — use className with a token (bg-card, bg-muted), the palette class of this hue, or a name in ' + CUSTOM_FILE);
      else if (!/\bdata-on-color\b/.test(host.attrs)) add(file, lineAt(text, m.index), 'ground', whole, 'a colour ground in an inline style: keep it, and put data-on-color on this element so what lies on it keeps its colours');
      continue;
    }
    if (onColour(texts)) continue;
    if (parsed.some(badForeground)) add(file, lineAt(text, m.index), 'inline', whole, 'unreadable on the dark page — use className with text-foreground / text-muted-foreground / border-border, the palette class of this hue, or var(--…) of a name in ' + CUSTOM_FILE);
  }

  // every other colour literal: a chart series, an SVG attribute, a map of colours
  for (const m of text.matchAll(new RegExp(String.raw`(['"\`])(${COLOR_LITERAL})\1|\b(?:fill|stroke|stopColor|color)=(['"])(white|black)\3`, 'g'))) {
    if (isTaken(m.index)) continue;
    const literal = m[2] || m[4];
    const c = parseColor(literal);
    if (!c || c[3] < 0.35) continue;
    const ls = text.lastIndexOf('\n', m.index) + 1;
    const lineText = text.slice(ls, text.indexOf('\n', m.index) < 0 ? text.length : text.indexOf('\n', m.index));
    if (/\b(?:dark|light)\s*[:=]|qr/i.test(lineText)) continue;                // a QR code is black on white, always
    if (onColour(context(m.index).texts)) continue;
    if (badForeground(c)) add(file, lineAt(text, m.index), 'literal', literal, `near-black on the dark page (${contrast(c, DARK_CARD).toFixed(1)}:1) — a text or line colour: var(--foreground) / var(--muted-foreground) / var(--border); a series colour: var(--chart-1) … var(--chart-5) or a mid tone of the same hue`);
  }
}

// one staged page: only its own places count (the colour file is the dashboard's)
if (ONLY) for (let i = findings.length - 1; i >= 0; i--) if (findings[i].file !== ONLY) findings.splice(i, 1);
const out = { healed, findings };
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(out, null, 2));
if (healed) console.log(`check-scheme: ${healed} hsl(var(--token)) rewritten to var(--token)`);
for (const f of findings) console.log(`SCHEME: ${f.file}:${f.line} — ${f.kind} — ${f.text} — ${f.why}`);
if (findings.length) {
  console.log(`\ncheck-scheme: ${findings.length} colour(s) without a dark value in ${new Set(findings.map(f => f.file)).size} file(s).`);
  process.exit(1);
}
console.log('check-scheme: OK — every colour of the agent-written pages has a dark value');
