// Setting Orbit up on a new phone from a backup (U11):
// fresh install → "I have a backup" on the first slide → pick the file →
// wrong password refused, right one opens it → the journal is back and
// onboarding jumps to the lock → passcode on → home shows the restored date,
// no tour → cold start asks for the new passcode.
//
//   node e2e/android/restore-new-phone.mjs
//
// Uses e2e/fixtures/sample-backup.orbit (one person, Kai 🌙, one date;
// password below — test data only). Erases Orbit's data on the device.

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as d from './driver.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const OUT = join(HERE, 'out');
const FIXTURE = join(HERE, '..', 'fixtures', 'sample-backup.orbit');
const ON_DEVICE = 'orbit-e2e-backup.orbit';
const PASSWORD = 'test-backup-7';
const PIN = '1357';

const steps = [];
const step = (name, fn) => steps.push({ name, fn });

step('put the backup file in Downloads', async () => {
  d.adb('push', FIXTURE, `/sdcard/Download/${ON_DEVICE}`);
  // So the picker's Downloads/Recent lists it straight away.
  d.shell('am', 'broadcast', '-a', 'android.intent.action.MEDIA_SCANNER_SCAN_FILE', '-d', `file:///sdcard/Download/${ON_DEVICE}`);
});

step('fresh install, first slide offers a restore', async () => {
  d.forceStop();
  d.clearData();
  d.launch();
  await d.waitFor('Dating is data you never write down.', { timeout: 30000 });
  await d.tap('I have a backup');
});

step('pick the file in the system picker', async () => {
  const seen = await d.waitForAny([ON_DEVICE, 'Show roots'], { timeout: 20000 });
  if (seen === 'Show roots') {
    await d.tap('Show roots');
    await d.tap('Downloads');
  }
  await d.tap(ON_DEVICE, { timeout: 15000 });
  await d.waitFor('Open backup', { timeout: 15000 });
});

step('a wrong password is refused', async () => {
  await d.tap('Password');
  await d.type('not-the-password');
  d.key('KEYCODE_ENTER');
  await d.waitFor("That password doesn't open this backup.", { timeout: 90000 });
});

step('the right password restores the journal', async () => {
  await d.tap('Password');
  // Clear what's there: select all, delete.
  d.shell('input', 'keycombination', 'KEYCODE_CTRL_LEFT', 'KEYCODE_A');
  d.key('KEYCODE_DEL');
  await d.type(PASSWORD);
  d.key('KEYCODE_ENTER');
  await d.waitFor(/^Your journal is back: 1 person and 1 date\./, { timeout: 90000 });
  await d.waitFor('Lock it down?');
});

step('set a passcode for this phone and finish', async () => {
  const sw = d.screen().find((n) => n.desc === 'Passcode lock' && /Switch/.test(n.cls));
  if (!sw) throw new d.StepError('no passcode switch', d.screen());
  d.shell('input', 'tap', String(sw.x), String(sw.y));
  await d.waitFor('Create a passcode');
  await d.enterPin(PIN);
  await d.enterPin(PIN);
  await d.tap('Start tracking');
});

step('home shows the restored journal, no tour', async () => {
  await d.waitFor('Hey, Restored', { timeout: 15000 });
  await d.waitFor(/Kai/);
  if (d.isVisible('Skip tour')) throw new d.StepError('the tour started again after a restore', d.screen());
});

step('cold start asks for the new passcode', async () => {
  d.forceStop();
  d.launch();
  await d.waitForAny(['Enter your code', /or enter your code$/], { timeout: 20000 });
  await d.enterPin(PIN);
  await d.waitFor('Hey, Restored');
});

step('clean up the file', async () => {
  d.shell('rm', '-f', `/sdcard/Download/${ON_DEVICE}`);
});

await d.runSteps('restore on a new phone', steps, OUT);
