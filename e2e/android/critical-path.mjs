// The critical path, end to end, on a real Android build (T1):
// fresh install → onboarding with a passcode → log a date with a new person →
// save → leave the app and come back (locked) → wrong code, right code →
// cold start → encrypted backup → plain export.
//
//   node e2e/android/critical-path.mjs            run against the installed app
//   node e2e/android/critical-path.mjs --keep     don't wipe app data first
//   … --large-text   system font at 200% (the largest Android offers)
//   … --dark         system dark theme
// (T2: the device-matrix conditions an emulator can stand in for. Both are
// put back as they were when the run ends.)
//
// It erases Orbit's data on the device it runs on. Point it at an emulator.
// Failures leave a screenshot and the visible labels in e2e/android/out/.

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as d from './driver.mjs';

const OUT = join(fileURLToPath(new URL('.', import.meta.url)), 'out');
const PIN = '1234';
const PERSON = 'Robin';
const BACKUP_PASSWORD = 'e2e-backup-pass';
const keep = process.argv.includes('--keep');
const largeText = process.argv.includes('--large-text');
const dark = process.argv.includes('--dark');

const steps = [];
const step = (name, fn) => steps.push({ name, fn });

async function unlock() {
  await d.waitForAny(['Enter your code', /or enter your code$/], { timeout: 20000 });
  await d.enterPin(PIN);
  await d.waitFor('Log a date', { timeout: 15000 });
}

/** Dismisses the "Want a nudge after your next date?" card if it is showing. */
async function dismissReminderOffer() {
  if (d.isVisible('Not now')) await d.tap('Not now');
}

async function expectShareSheet(timeout = 60000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (/intentresolver|ChooserActivity|ResolverActivity/i.test(d.focusedWindow())) {
      await d.sleep(800);
      await d.back();
      return;
    }
    await d.sleep(500);
  }
  throw new d.StepError('the share sheet never opened', d.screen());
}

// ── Steps ────────────────────────────────────────────────────────────────

step('launch on a clean install', async () => {
  d.forceStop();
  if (!keep) d.clearData();
  d.launch();
  await d.waitFor('Dating is data you never write down.', { timeout: 30000 });
});

step('onboarding: three intro slides', async () => {
  await d.tap('Continue');
  await d.waitFor('Answer a few honest questions.');
  await d.tap('Continue');
  await d.waitFor('Patterns you cannot see from inside one date.');
  await d.tap('Continue');
});

step('onboarding: goal is required', async () => {
  await d.waitFor('What are you after right now?');
  await d.waitFor('Pick one to continue');
  await d.tap('Something serious');
  await d.tap('Continue');
});

step('onboarding: turn on the passcode', async () => {
  await d.waitFor('Lock it down?');
  const sw = d.screen().find((n) => n.desc === 'Passcode lock' && /Switch/.test(n.cls));
  if (!sw) throw new d.StepError('no passcode switch', d.screen());
  d.shell('input', 'tap', String(sw.x), String(sw.y));
  await d.waitFor('Create a passcode');
  await d.enterPin(PIN);
  await d.enterPin(PIN); // confirm
  await d.waitFor('Lock it down?');
  const on = d.screen().find((n) => n.desc === 'Passcode lock' && /Switch/.test(n.cls));
  if (!on?.checked) throw new d.StepError('passcode switch did not stay on', d.screen());
  await d.tap('Start tracking');
});

step('home: skip the tour, empty state', async () => {
  await d.tap('Skip tour', { timeout: 15000 });
  await d.waitFor('Level 1 starts with one date');
});

step('log: add a new person from the log form', async () => {
  await d.tap('Log your first date');
  await d.waitFor('How was it?');
  await d.waitFor('Pick who you saw');
  await d.tap('+ New person');
  await d.tap('Their name');
  await d.type(PERSON);
  // With the keyboard still open, as a person would: scrollTo keeps its
  // swipes and targets above the keyboard.
  await d.scrollAndTap('Hinge');
  // A private note too: on a fresh install the name and the note are the
  // first two fields ever encrypted, in parallel — the case that once
  // sealed them under two different keys (see src/platform/secureKey.ts).
  await d.scrollAndTap('Anything you want to remember about them...');
  await d.type('Met at the climbing gym');
  await d.scrollAndTap('Add person');
  await d.waitFor('Add person', { gone: true });
  await d.waitFor('How was it?');
  await d.waitFor(PERSON);
});

step('log: answer the questions and reveal the result', async () => {
  await d.tap('Coffee');
  for (const [q, v] of [['Chemistry', 4], ['Conversation', 4], ['Comfort & safety', 5], ['Fun', 4]]) {
    await d.scrollAndTap(`${q}: ${v} of 5`);
  }
  // A note, and it must stay visible while typing: edge-to-edge Android
  // doesn't resize the window for the keyboard, so the field once sat under it.
  await d.scrollAndTap('A moment you want to remember, a thought, an ick...');
  await d.type('Great talk about books');
  await d.sleep(800);
  const top = d.keyboardTop();
  const field = d.find('Great talk about books');
  if (top !== null && (!field || field.bounds[1] + 40 > top)) {
    throw new d.StepError(`the note field is under the keyboard (keyboard at ${top}, field at ${field?.bounds})`, d.screen());
  }
  // The pinned footer stays under the keyboard while typing; close it first.
  await d.hideKeyboard('Anything else?', 'Red flags ⚑');
  await d.scrollAndTap('Reveal my result →');
});

step('result: save to the journal', async () => {
  await d.tap('Save to journal', { timeout: 20000 });
  await d.waitFor('Log a date', { timeout: 15000 });
  await dismissReminderOffer();
  await d.scrollTo(PERSON);
});

step('lock: leaving for longer than the grace period locks the journal', async () => {
  d.home();
  // The lock waits 30 s (LOCK_GRACE_MS in app/_layout.tsx) so a quick trip
  // to another app doesn't ask for the code.
  await d.sleep(32000);
  d.launch();
  await d.waitForAny(['Enter your code', /or enter your code$/], { timeout: 20000 });
  if (d.isVisible(PERSON)) throw new d.StepError(`${PERSON} is visible behind the lock screen`, d.screen());
});

step('lock: a wrong code is refused, the right one opens', async () => {
  await d.enterPin('0000');
  await d.waitFor(/^Wrong code/);
  await d.enterPin(PIN);
  await d.waitFor('Log a date');
  await d.scrollTo(PERSON);
});

step('cold start: the journal is still there and still locked', async () => {
  d.forceStop();
  d.launch();
  await unlock();
  await d.scrollTo(PERSON);
});

step('settings: encrypted backup reaches the share sheet', async () => {
  await d.scrollTo('Settings', { up: true });
  await d.tap('Settings');
  await d.scrollAndTap('Back up to a file');
  await d.tap('Password');
  await d.type(BACKUP_PASSWORD);
  await d.tap('Repeat password');
  await d.type(BACKUP_PASSWORD);
  // Enter on the second field submits, as a person would.
  d.key('KEYCODE_ENTER');
  // scrypt runs in JS on Hermes: allow it time (S7/U11).
  await expectShareSheet(90000);
  await d.waitFor('Encrypt and save', { gone: true });
});

step('settings: plain export reaches the share sheet', async () => {
  await d.scrollAndTap('Export my data');
  await expectShareSheet(30000);
});

// ── Runner ───────────────────────────────────────────────────────────────

d.deviceReady();
const restore = [];
if (largeText) {
  const was = d.shell('settings', 'get', 'system', 'font_scale').trim();
  d.shell('settings', 'put', 'system', 'font_scale', '2.0');
  restore.push(() => d.shell('settings', 'put', 'system', 'font_scale', /^[\d.]+$/.test(was) ? was : '1.0'));
}
if (dark) {
  const was = /yes/i.test(d.shell('cmd', 'uimode', 'night'));
  d.shell('cmd', 'uimode', 'night', 'yes');
  restore.push(() => d.shell('cmd', 'uimode', 'night', was ? 'yes' : 'no'));
}
const putBack = () => restore.forEach((f) => f());
process.on('exit', putBack);
process.on('SIGINT', () => process.exit(130));
const mode = [largeText && 'font 200%', dark && 'dark theme'].filter(Boolean).join(', ');
await d.runSteps(`critical path${mode ? ` · ${mode}` : ''}`, steps, OUT);
