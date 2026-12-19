#!/usr/bin/env node
/**
 * Builds the privacy policy and terms pages for onyxsystems.ch from
 * legal/{privacy,terms}.{lang}.md + legal/operator.json.
 *
 *   node scripts/build-legal.mjs           release build; fails on any TODO
 *   node scripts/build-legal.mjs --draft   preview; TODOs highlighted
 *
 * Output: legal/site/orbit/{privacy,terms}/index.html (English) and
 * legal/site/orbit/{privacy,terms}/{de,ru,uk}/index.html — upload the
 * `orbit` folder to the web root so the URLs match src/platform/legal.ts.
 *
 * The pages are self-contained: no external fonts, scripts or images, so
 * reading the privacy policy doesn't itself make a request to anyone.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['en', 'de', 'ru', 'uk'];
const DOCS = ['privacy', 'terms'];
const LANG_NAMES = { en: 'English', de: 'Deutsch', ru: 'Русский', uk: 'Українська' };
const DOC_NAMES = {
  privacy: { en: 'Privacy', de: 'Datenschutz', ru: 'Конфиденциальность', uk: 'Конфіденційність' },
  terms: { en: 'Terms', de: 'Bedingungen', ru: 'Условия', uk: 'Умови' },
};
const draft = process.argv.includes('--draft');

const op = JSON.parse(readFileSync(join(root, 'legal/operator.json'), 'utf8'));

/** Path of a page relative to the site's `orbit/` folder, and its public URL. */
export function pagePath(doc, lang) {
  return lang === 'en' ? `${doc}/` : `${doc}/${lang}/`;
}
const url = (doc, lang) => `${op.baseUrl}/${pagePath(doc, lang)}`;

function vars(lang) {
  return {
    UPDATED: op.updated[lang],
    OPERATOR_NAME: op.operatorName,
    OPERATOR_ADDRESS: op.operatorAddress,
    SUPPORT_EMAIL: op.supportEmail,
    GOVERNING_LAW: op.governingLaw[lang],
    PRIVACY_URL: url('privacy', lang),
  };
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function inline(s) {
  return esc(s)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])_([^_]+)_(?=[\s.,)]|$)/g, '$1<em>$2</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/([\w.+-]+@[\w-]+\.[\w.]+)(?![^<]*<\/a>)/g, '<a href="mailto:$1">$1</a>')
    .replace(/\u0001/g, '<mark>')
    .replace(/\u0002/g, '</mark>');
}

/** Just the markdown this folder uses: #/## headings, paragraphs, "- " lists, **bold**, _em_, [links](). */
function markdown(src) {
  const out = [];
  let para = [];
  let list = null;
  const flushPara = () => {
    if (para.length) out.push(`<p>${inline(para.join(' '))}</p>`);
    para = [];
  };
  const flushList = () => {
    if (list) out.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join('')}</ul>`);
    list = null;
  };
  for (const raw of src.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flushPara();
      flushList();
    } else if (/^#{1,2} /.test(line)) {
      flushPara();
      flushList();
      const level = line.startsWith('## ') ? 2 : 1;
      out.push(`<h${level}>${inline(line.replace(/^#+ /, ''))}</h${level}>`);
    } else if (line.startsWith('- ')) {
      flushPara();
      (list ??= []).push(line.slice(2));
    } else if (list && /^\s+/.test(line)) {
      list[list.length - 1] += ' ' + line.trim();
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  return out.join('\n');
}

function page(doc, lang) {
  let src = readFileSync(join(root, `legal/${doc}.${lang}.md`), 'utf8');
  const fm = src.match(/^---\n([\s\S]*?)\n---\n/);
  const meta = Object.fromEntries((fm?.[1] ?? '').split('\n').map((l) => l.split(/:\s(.*)/s).slice(0, 2)));
  src = src.slice(fm ? fm[0].length : 0);
  const v = vars(lang);
  const fill = (s) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => {
    if (!(k in v)) throw new Error(`${doc}.${lang}.md: unknown placeholder {{${k}}}`);
    // Unfilled values are wrapped in sentinels that inline() turns into <mark>.
    return String(v[k]).includes('TODO') ? `\u0001${v[k]}\u0002` : v[k];
  });
  const body = markdown(fill(src));
  const title = fill(meta.title ?? 'Orbit');
  const langNav = LANGS.map((l) =>
    l === lang ? `<strong>${LANG_NAMES[l]}</strong>` : `<a href="${url(doc, l)}" hreflang="${l}">${LANG_NAMES[l]}</a>`
  ).join(' · ');
  const docNav = DOCS.map((d) =>
    d === doc ? `<strong>${DOC_NAMES[d][lang]}</strong>` : `<a href="${url(d, lang)}">${DOC_NAMES[d][lang]}</a>`
  ).join(' · ');
  const alternates = LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${url(doc, l)}">`).join('\n');
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
<link rel="canonical" href="${url(doc, lang)}">
${alternates}
<style>
  :root { color-scheme: light; --surface: #f2ece3; --card: #fffdf9; --ink: #241f1b; --muted: #695f53; --coral: #b13626; --line: rgba(36,31,27,.1); }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--surface); color: var(--ink); font: 17px/1.6 -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
  main { max-width: 720px; margin: 0 auto; padding: 32px 22px 64px; }
  nav { font-size: 14px; color: var(--muted); display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 16px; padding-bottom: 16px; border-bottom: 1px solid var(--line); }
  article { background: var(--card); border-radius: 20px; padding: 8px 26px 26px; margin-top: 22px; }
  h1 { font-family: Georgia, "Times New Roman", serif; font-weight: 500; font-size: 34px; line-height: 1.15; margin: 22px 0 4px; }
  h2 { font-family: Georgia, "Times New Roman", serif; font-weight: 500; font-size: 23px; margin: 30px 0 6px; }
  p, ul { margin: 10px 0; }
  ul { padding-left: 22px; }
  li { margin: 4px 0; }
  em { color: var(--muted); font-style: normal; font-size: 15px; }
  a { color: var(--coral); }
  mark { background: #ffe08a; padding: 0 3px; }
  footer { margin-top: 26px; font-size: 14px; color: var(--muted); text-align: center; }
</style>
</head>
<body>
<main>
<nav><span>${docNav}</span><span>${langNav}</span></nav>
<article>
${body}
</article>
<footer>Orbit · <a href="mailto:${esc(op.supportEmail)}">${esc(op.supportEmail)}</a></footer>
</main>
</body>
</html>
`;
}

const todos = [];
(function scan(o, path) {
  for (const [k, val] of Object.entries(o)) {
    if (k.startsWith('_')) continue;
    if (typeof val === 'object') scan(val, `${path}${k}.`);
    else if (String(val).includes('TODO')) todos.push(`${path}${k}`);
  }
})(op, '');
if (todos.length && !draft) {
  console.error(`legal/operator.json still has TODOs: ${todos.join(', ')}\nFill them in, or run with --draft to preview.`);
  process.exit(1);
}

const outRoot = join(root, 'legal/site/orbit');
rmSync(join(root, 'legal/site'), { recursive: true, force: true });
for (const doc of DOCS) {
  for (const lang of LANGS) {
    const file = join(outRoot, pagePath(doc, lang), 'index.html');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, page(doc, lang));
  }
}
console.log(`${draft ? 'Draft' : 'Release'} pages written to legal/site/orbit (${DOCS.length * LANGS.length} pages)${todos.length ? ` — TODO left: ${todos.join(', ')}` : ''}`);
