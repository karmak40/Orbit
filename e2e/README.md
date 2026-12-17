# End-to-end checks

`npm test` covers the domain logic. This folder checks the thing a person
actually uses: a release build on Android, driven through its real UI.

## Android

```bash
npm run e2e:android                          # critical path, ~4.5 min
npm run e2e:android -- --large-text --dark   # same at font 200 %, dark system theme
npm run e2e:android -- --keep                # don't wipe app data first
npm run e2e:android:restore                  # new phone from a backup, ~1.5 min
```

### Critical path

What it does, on a clean install (13 steps):

1. Onboarding: the three slides, the goal step (refuses to continue without
   one), passcode turned on (created and confirmed).
2. Skips the tour, sees the empty home.
3. Logs a date: adds a new person (with a private note) from the log form,
   answers the questions, reveals the result, saves it to the journal. The
   name and the note are the first fields ever encrypted on that install,
   in parallel; that once sealed them under two different keys.
4. Leaves the app for longer than the 30 s grace period and comes back: the
   lock screen is up, the person **can't be reached by a screen reader behind
   it**, a wrong code is refused, the right one opens.
5. Cold start: still locked, the date is still there.
6. Encrypted backup: password twice → the system share sheet opens.
7. Plain export → the share sheet opens.

### Restore on a new phone

Fresh install, then "I have a backup" on the first slide. It picks
`e2e/fixtures/sample-backup.orbit` in the system picker (one person, one
date; password `test-backup-7`, test data only). A wrong password is refused
and the right one restores the journal. Onboarding then jumps to the lock: a
passcode is set for this phone. Home shows the restored date and no tour,
and a cold start asks for the new code (9 steps).

**Both erase Orbit's data on the device they run on.** Run them on an emulator.

### Setup

- The Android SDK (`ANDROID_HOME`, or the default
  `%LOCALAPPDATA%\Android\Sdk`) and a running emulator. Nothing else: no npm
  packages, no Java beyond what Gradle already needs.
- A **release** build installed. A debug build works too, but the dev
  launcher and the Metro connection change the first screens.

  ```bash
  cd android
  ./gradlew app:assembleRelease -x lint -PreactNativeArchitectures=x86_64
  adb install -r app/build/outputs/apk/release/app-release.apk
  ```

  Or install the `preview` APK from EAS and run with
  `ORBIT_PACKAGE=app.orbit.tracker.preview`.
- Emulator language **English**: the steps find buttons by their English text.

### When it fails

It prints the step and what it was waiting for, and writes
`e2e/android/out/fail-NN.txt` (every label on screen with its position) and
`fail-NN.png`. The screenshot is black once the passcode is on: Orbit blocks
screenshots then, by design. The `.txt` is the useful one.

### How it works, and why not Maestro

[`android/driver.mjs`](android/driver.mjs) is ~200 lines over `adb` and
`uiautomator dump --compressed`. It finds elements by visible text or
accessibility label, as a person or TalkBack would. The `--compressed` dump
leaves out views hidden from accessibility, so "Robin isn't on screen" means
"TalkBack can't read Robin".

Maestro does the same job and also covers iOS. But it needs its own CLI and
Java 17, and this needs only the Android SDK the build already uses. For the
iOS release (I1), the steps above map one to one onto a Maestro flow.

Emulator pitfalls the driver already handles:

- `adb input text` is ignored while stylus handwriting is on (Android 14+).
  The driver turns it off.
- A swipe that starts over the open keyboard glide-types into the field.
  Scrolls start in the upper half, and the flow closes the keyboard first.
- With the keyboard open, a tap low on the screen lands on the keyboard.
  `hideKeyboard()` taps a heading in the top 40 %, after the sheet has
  finished sliding up.
- A footer pinned to the bottom (the log form's "Reveal my result") covers
  what's under it, so targets are scrolled into the upper three quarters
  before tapping.
- Back closes an open sheet: don't use it to close the keyboard.
- The emulator can come back in landscape after a restart. The driver
  locks it to portrait.
