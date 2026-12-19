// A small, dependency-free UI driver for the Android emulator: adb +
// `uiautomator dump`. It finds elements by their visible text or their
// accessibility label (content-desc) — the same things a user and a screen
// reader see — so a flow breaks when the UI a person relies on changes, not
// when a style or a layout coordinate does.
//
// Deliberately tiny. Maestro would also do this, but needs its own CLI and
// Java 17; this needs only the Android SDK that `expo run:android` already
// requires. See e2e/README.md.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk');
const ADB = existsSync(join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb'))
  ? join(sdk, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb')
  : 'adb';

export const PACKAGE = process.env.ORBIT_PACKAGE || 'app.orbit.tracker';
const DUMP = '/sdcard/orbit-e2e-ui.xml';

export function adb(...args) {
  return execFileSync(ADB, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}
export const shell = (...args) => adb('shell', ...args);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

/**
 * Every labelled node an accessibility service can reach, as { text, desc,
 * label, x, y, bounds, checked, enabled, cls }. `--compressed` leaves out
 * views hidden from accessibility — so what this sees is what TalkBack reads,
 * and the journal behind the lock screen (hidden with
 * importantForAccessibility) is correctly absent.
 */
export function screen() {
  let xml = '';
  // uiautomator occasionally reports "could not get idle state" mid-animation.
  for (let i = 0; i < 4 && !xml.includes('<hierarchy'); i++) {
    try {
      shell('uiautomator', 'dump', '--compressed', DUMP);
      xml = adb('exec-out', 'cat', DUMP);
    } catch {
      xml = '';
    }
  }
  const nodes = [];
  for (const [, attrs] of xml.matchAll(/<node ([^>]*?)\/?>/g)) {
    const a = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, k, v]) => [k, decode(v)]));
    const b = a.bounds?.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    if (!b) continue;
    const [x1, y1, x2, y2] = b.slice(1).map(Number);
    if (!a.text && !a['content-desc']) continue;
    nodes.push({
      text: a.text,
      desc: a['content-desc'],
      label: a.text || a['content-desc'],
      cls: a.class,
      checked: a.checked === 'true',
      enabled: a.enabled !== 'false',
      clickable: a.clickable === 'true',
      x: (x1 + x2) >> 1,
      y: (y1 + y2) >> 1,
      bounds: [x1, y1, x2, y2],
    });
  }
  return nodes;
}

const matches = (n, want) =>
  want instanceof RegExp ? want.test(n.text) || want.test(n.desc) : n.text === want || n.desc === want;

/** The first match, preferring a node that is itself clickable (the button, not its label). */
export function find(want, nodes = screen()) {
  const all = nodes.filter((n) => matches(n, want));
  return all.find((n) => n.clickable) ?? all[0] ?? null;
}

export const isVisible = (want) => find(want) !== null;

export async function waitFor(want, { timeout = 15000, gone = false } = {}) {
  const until = Date.now() + timeout;
  let nodes = [];
  while (Date.now() < until) {
    nodes = screen();
    const n = find(want, nodes);
    if (gone ? !n : n) return n;
    await sleep(400);
  }
  throw new StepError(`${gone ? 'still visible' : 'not found'}: ${want}`, nodes);
}

/** Waits for the first of several things to appear; returns which one. */
export async function waitForAny(wants, { timeout = 15000 } = {}) {
  const until = Date.now() + timeout;
  let nodes = [];
  while (Date.now() < until) {
    nodes = screen();
    for (const w of wants) if (find(w, nodes)) return w;
    await sleep(400);
  }
  throw new StepError(`none of: ${wants.join(' | ')}`, nodes);
}

export async function tap(want, opts) {
  const n = await waitFor(want, opts);
  shell('input', 'tap', String(n.x), String(n.y));
  await sleep(500);
  return n;
}

/**
 * Scrolls down until `want` is fully on screen, then returns it. Swipes in the
 * upper half: a swipe that starts on an open keyboard glide-types instead.
 */
export async function scrollTo(want, { max = 16, up = false } = {}) {
  const [w, h] = displaySize();
  let before = '';
  for (let i = 0; i <= max; i++) {
    // With the keyboard open, only the part above it counts as on screen,
    // and swipes stay there too (one that starts on the keyboard types).
    const top = keyboardShown() ? keyboardTop() ?? h * 0.5 : null;
    const kb = top !== null;
    const bottom = kb ? top - 10 : h * 0.98;
    const nodes = screen();
    const n = find(want, nodes);
    const whole = n && n.bounds[3] < bottom && n.bounds[3] - n.bounds[1] > 10;
    // Keep it out of the bottom 15 %: a footer pinned to the bottom
    // (the log screen's "Reveal my result") can cover what's under it, and
    // the tap would land on the footer. At the end of the page, take it
    // wherever it is.
    const now = nodes.map((x) => `${x.label}@${x.y}`).join('|');
    if (whole && (up || kb || n.y < h * 0.85 || now === before)) return n;
    before = now;
    const [from, to] = kb ? (up ? [0.15, 0.4] : [0.4, 0.15]).map((f) => (f * top) / h) : up ? [0.3, 0.55] : [0.55, 0.3];
    shell('input', 'swipe', String(w >> 1), String(Math.round(h * from)), String(w >> 1), String(Math.round(h * to)), '400');
    await sleep(700);
  }
  throw new StepError(`not found after scrolling: ${want}`, screen());
}

export async function scrollAndTap(want) {
  const n = await scrollTo(want);
  shell('input', 'tap', String(n.x), String(n.y));
  await sleep(500);
}

/** Types ASCII text into the focused field. */
export async function type(text) {
  // `input text` treats a space as an argument break; %s is its escape for one.
  shell('input', 'text', text.replace(/ /g, '%s'));
  await sleep(400);
}

export const key = (k) => shell('input', 'keyevent', k);

export const keyboardShown = () => /mInputShown=true/.test(shell('dumpsys', 'input_method'));

/** Where the on-screen keyboard starts (its top edge, in pixels), or null when it's hidden. */
export function keyboardTop() {
  const m = shell('dumpsys', 'window').match(/type=ime frame=\[\d+,(\d+)\]\[\d+,\d+\][^\n]*visible=true/);
  return m ? Number(m[1]) : null;
}

/**
 * Closes the on-screen keyboard by tapping the first of `labels` (headings
 * or other plain text on the same sheet) that is in the top 40 % of the
 * screen — anything lower may sit under the keyboard, and the tap would type
 * instead. Back would close the whole sheet, not just the keyboard.
 */
export async function hideKeyboard(...labels) {
  const [, h] = displaySize();
  const [w] = displaySize();
  for (let i = 0; i < 6 && keyboardShown(); i++) {
    // The sheet slides as the keyboard opens; a position read mid-slide can
    // land on the backdrop and close the sheet.
    await sleep(800);
    const nodes = screen();
    const target = labels.map((l) => nodes.find((n) => matches(n, l) && n.y < h * 0.4)).find(Boolean);
    if (!target) {
      // Large text pushes every heading down: scroll back a little, with a
      // swipe that stays clear of the keyboard.
      shell('input', 'swipe', String(w >> 1), String(Math.round(h * 0.12)), String(w >> 1), String(Math.round(h * 0.38)), '400');
      continue;
    }
    shell('input', 'tap', String(target.x), String(target.y));
    await sleep(500);
  }
  if (keyboardShown()) throw new StepError('the keyboard would not close', screen());
}
export const back = async () => {
  key('KEYCODE_BACK');
  await sleep(700);
};

let size;
export function displaySize() {
  if (!size) {
    const m = shell('wm', 'size').match(/(\d+)x(\d+)\s*$/m);
    size = m ? [Number(m[1]), Number(m[2])] : [1080, 2400];
  }
  return size;
}

/** Enters a passcode on Orbit's keypad (keys are labelled by their digit). */
export async function enterPin(pin) {
  await waitFor('1');
  const nodes = screen();
  for (const d of pin) {
    const k = nodes.find((n) => n.desc === d) ?? nodes.find((n) => n.text === d);
    if (!k) throw new StepError(`no keypad key ${d}`, nodes);
    shell('input', 'tap', String(k.x), String(k.y));
    // Slower than a person, on purpose: a dropped tap is a false failure.
    await sleep(450);
  }
  await sleep(800);
}

export function launch() {
  shell('monkey', '-p', PACKAGE, '-c', 'android.intent.category.LAUNCHER', '1');
}
export const forceStop = () => shell('am', 'force-stop', PACKAGE);
export const clearData = () => shell('pm', 'clear', PACKAGE);
export const home = () => key('KEYCODE_HOME');
export const focusedWindow = () => (shell('dumpsys', 'window').match(/mCurrentFocus=.*$/m) ?? [''])[0];

export function deviceReady() {
  const devices = adb('devices').split('\n').slice(1).filter((l) => /\tdevice$/.test(l.trim()) || /\tdevice\s*$/.test(l));
  if (!devices.length) throw new Error('No Android device or emulator connected (adb devices is empty).');
  const installed = shell('pm', 'list', 'packages', PACKAGE).includes(`package:${PACKAGE}`);
  if (!installed) throw new Error(`${PACKAGE} is not installed. Build and install a release APK first (see e2e/README.md).`);
  // `adb input text` is swallowed while stylus handwriting is on (Android 14+ emulators).
  try {
    shell('settings', 'put', 'secure', 'stylus_handwriting_enabled', '0');
    // Portrait, always: the flows scroll and measure as on a phone held upright.
    shell('settings', 'put', 'system', 'accelerometer_rotation', '0');
    shell('settings', 'put', 'system', 'user_rotation', '0');
  } catch {}
  return devices[0].split('\t')[0];
}

export class StepError extends Error {
  constructor(message, nodes = []) {
    super(message);
    this.nodes = nodes;
  }
}

/**
 * Runs named steps in order, timing each. On the first failure, saves what
 * was on screen and exits non-zero.
 */
export async function runSteps(title, steps, outDir) {
  const serial = deviceReady();
  console.log(`Orbit e2e · ${title} · ${serial}\n`);
  const t0 = Date.now();
  for (const [i, s] of steps.entries()) {
    const ts = Date.now();
    try {
      await s.fn();
      console.log(`  ✓ ${s.name}  (${((Date.now() - ts) / 1000).toFixed(1)} s)`);
    } catch (e) {
      const name = `fail-${String(i + 1).padStart(2, '0')}`;
      snapshot(outDir, name, e.nodes?.length ? e.nodes : undefined);
      console.log(`  ✗ ${s.name}\n\n    ${e.message}\n    screen: ${join(outDir, name)}.png / .txt`);
      console.log(`\n${i} of ${steps.length} steps passed.`);
      process.exit(1);
    }
  }
  console.log(`\nAll ${steps.length} steps passed in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
}

/** Saves a screenshot and the visible labels, so a failure explains itself. */
export function snapshot(dir, name, nodes = screen()) {
  mkdirSync(dir, { recursive: true });
  try {
    writeFileSync(join(dir, `${name}.png`), execFileSync(ADB, ['exec-out', 'screencap', '-p']));
  } catch {}
  writeFileSync(join(dir, `${name}.txt`), nodes.map((n) => `${JSON.stringify(n.label)}  (${n.x},${n.y})${n.checked ? ' checked' : ''}`).join('\n'));
}
