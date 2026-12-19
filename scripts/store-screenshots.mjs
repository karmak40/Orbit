#!/usr/bin/env node
/**
 * Google Play screenshots and feature graphic, rendered from the real app.
 *
 *   npx expo start --web          (in another terminal, port 8081)
 *   node scripts/store-screenshots.mjs [en de ru uk]
 *
 * How: each shot is a small HTML page — caption on top, a phone frame below —
 * whose screen is an <iframe> of the running dev app at 390×780 CSS px. Chrome's
 * plain headless `--screenshot` renders that page at 540×960 × 2 = 1080×1920.
 * It shoots when the page's load event fires, so each page also loads an image
 * from a local server here that answers only after a few seconds — real time
 * for the app to open its database and finish animating. (Chrome's
 * --virtual-time-budget doesn't work: the database never opens under it.)
 * No DevTools protocol (machine policy may forbid remote debugging), so the
 * app is put into each state with the dev-only `?storeShots=` hook in
 * src/dev/storeShots.ts instead of clicks. One throwaway browser profile per
 * language keeps the journal between shots.
 *
 * Output: store/screenshots/{lang}/NN-shot.png  1080×1920 (Play phone, 9:16)
 *         store/feature-graphic/{lang}.png       1024×500
 */
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = process.env.ORBIT_URL ?? 'http://localhost:8081';
const CHROME =
  process.env.CHROME ??
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
  ].find((p) => existsSync(p));
const argLangs = process.argv.slice(2).filter((a) => /^[a-z]{2}$/.test(a));
const langs = argLangs.length ? argLangs : ['en', 'de', 'ru', 'uk'];
const captions = JSON.parse(readFileSync(join(root, 'store/screenshots/captions.json'), 'utf8'));

/** Route and dev hook per shot (see src/dev/storeShots.ts). */
const ROUTES = {
  home: '/?storeShots=1',
  log: '/log?storeShots=log',
  result: '/date/d1/result?storeShots=1',
  insights: '/insights?storeShots=1',
  timeline: '/timeline?storeShots=1',
  awards: '/awards?storeShots=1',
  lock: '/?storeShots=1',
};

const fileUrl = (p) => pathToFileURL(join(root, p)).href;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const FONTS = `
@font-face { font-family: 'Instrument Serif'; src: url('${fileUrl('node_modules/@expo-google-fonts/instrument-serif/400Regular/InstrumentSerif_400Regular.ttf')}'); }
@font-face { font-family: 'Hanken Grotesk'; font-weight: 600; src: url('${fileUrl('node_modules/@expo-google-fonts/hanken-grotesk/600SemiBold/HankenGrotesk_600SemiBold.ttf')}'); }
`;
// Design tokens (src/ui/theme.ts).
const T = { surface: '#f2ece3', ink: '#241f1b', coral: '#d34331', gold: '#c8912f', onInk: '#f2ece3', onInkSoft: 'rgba(242,236,227,.72)' };

// Answers /wait?ms=N after N ms with a 1×1 GIF: holds a page's load event open.
const GIF = Buffer.from('R0lGODlhAQABAAAAACw=', 'base64');
const waiter = createServer((req, res) => {
  const ms = Number(new URL(req.url, 'http://x').searchParams.get('ms')) || 0;
  setTimeout(() => res.end(GIF), ms);
});
await new Promise((r) => waiter.listen(0, '127.0.0.1', r));
const holdFor = (ms) => `<img src="http://127.0.0.1:${waiter.address().port}/wait?ms=${ms}" style="position:absolute;width:1px;height:1px;opacity:0">`;

/** 540×960 CSS px; the phone's screen is the app at 390×780, scaled to 360×720. */
function framePage(caption, appUrl, wait) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${FONTS}
  html,body{margin:0;width:540px;height:960px;overflow:hidden}
  body{background:linear-gradient(180deg,#f7f1e8 0%,${T.surface} 55%,#eadfce 100%)}
  .dot{position:absolute;top:29px;left:263px;width:14px;height:14px;border-radius:50%;background:linear-gradient(135deg,${T.coral},${T.gold})}
  .cap{position:absolute;top:50px;left:44px;right:44px;height:140px;display:flex;align-items:center;justify-content:center;text-align:center;
       font-family:'Instrument Serif',Georgia,serif;font-size:42px;line-height:1.06;color:${T.ink};text-wrap:balance}
  .phone{position:absolute;top:200px;left:85px;width:360px;height:720px;border:5px solid ${T.ink};border-radius:32px;overflow:hidden;
         box-shadow:0 20px 45px rgba(36,31,27,.22),0 4px 12px rgba(36,31,27,.12);background:${T.ink}}
  iframe{border:0;width:390px;height:780px;transform:scale(${360 / 390});transform-origin:0 0;display:block}
  </style></head><body><div class="dot"></div><div class="cap">${esc(caption)}</div>
  <div class="phone"><iframe src="${esc(appUrl)}"></iframe></div>${holdFor(wait)}</body></html>`;
}

function featurePage(tagline) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${FONTS}
  html,body{margin:0;width:1024px;height:500px;overflow:hidden}
  body{background:radial-gradient(circle at 26% 50%,#4a2a22 0%,${T.ink} 58%);display:flex;align-items:center;font-family:'Hanken Grotesk',sans-serif}
  img{width:400px;height:400px;margin-left:40px;flex:none}
  h1{margin:0;font-family:'Instrument Serif',Georgia,serif;font-weight:400;font-size:132px;line-height:1;color:${T.onInk};letter-spacing:1px}
  p{margin:18px 0 0;font-size:34px;line-height:1.25;color:${T.onInkSoft};max-width:520px;font-weight:600}
  </style></head><body><img src="${fileUrl('assets/android-icon-foreground.png')}"><div><h1>Orbit</h1><p>${esc(tagline)}</p></div></body></html>`;
}

/** One headless Chrome run: load `html` (which holds its load event open), save a PNG. */
async function shoot(profile, html, { width, height, scale, out }) {
  const page = join(profile, '..', `${process.pid}-page.html`);
  writeFileSync(page, html);
  const target = out ?? join(profile, '..', `${process.pid}-discard.png`);
  mkdirSync(dirname(target), { recursive: true });
  rmSync(target, { force: true });
  await new Promise((resolve, reject) =>
    execFile(
    CHROME,
    [
      '--headless=new',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--hide-scrollbars',
      '--force-color-profile=srgb',
      '--allow-file-access-from-files',
      `--force-device-scale-factor=${scale}`,
      `--window-size=${width},${height}`,
      `--screenshot=${target}`,
      pathToFileURL(page).href,
    ],
    { timeout: 120000 },
    (err) => (err && !existsSync(target) ? reject(err) : resolve())
    )
  );
  if (!existsSync(target)) throw new Error(`no screenshot written for ${out ?? 'setup step'}`);
}

if (!CHROME) throw new Error('Chrome or Edge not found; set CHROME=/path/to/chrome');
try {
  await fetch(APP);
} catch {
  throw new Error(`Orbit isn't running at ${APP} — start it with: npx expo start --web`);
}

for (const lang of langs) {
  const work = mkdtempSync(join(tmpdir(), `orbit-shots-${lang}-`));
  const profile = join(work, 'profile');
  const frame = (caption, path, wait = 7000) => framePage(caption, APP + path, wait);
  const at = { width: 540, height: 960, scale: 2 };
  try {
    process.stdout.write(`${lang}: setup… `);
    await shoot(profile, frame('', `/?storeShots=setup&lang=${lang}`, 9000), at);

    for (const [i, name] of captions.shots.entries()) {
      if (name === 'lock') await shoot(profile, frame('', '/settings?storeShots=lock', 6000), at);
      const n = String(i + 1).padStart(2, '0');
      process.stdout.write(`${name} `);
      await shoot(profile, frame(captions[lang][name], ROUTES[name], name === 'result' ? 9000 : 7000), {
        ...at,
        out: join(root, `store/screenshots/${lang}/${n}-${name}.png`),
      });
    }

    const tagline = JSON.parse(readFileSync(join(root, `src/i18n/locales/${lang}.json`), 'utf8')).splash.tagline;
    await shoot(profile, featurePage(tagline), { width: 1024, height: 500, scale: 1, out: join(root, `store/feature-graphic/${lang}.png`) });
    console.log('done');
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  }
}
waiter.close();
