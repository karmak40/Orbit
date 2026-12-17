# End-to-end checks

`npm test` covers the domain logic. This folder checks the thing a person
actually uses: a release build on Android, driven through its real UI.

## Android critical path

```bash
npm run e2e:android                          # ~4 min
npm run e2e:android -- --large-text --dark   # font 200 %, dark system theme, ~5 min
npm run e2e:android -- --keep                # don't wipe app data first
```

What it does, on a clean install (13 steps):

1. Onboarding: the three slides, the goal step (refuses to continue without
   one), passcode turned on (created and confirmed).
2. Skips the tour, sees the empty home.
3. Logs a date: adds a new person from the log form, answers the questions,
   reveals the result, saves it to the journal.
4. Leaves the app for longer than the 30 s grace period and comes back: the
   lock screen is up, the person **can't be reached by a screen reader behind
   it**, a wrong code is refused, the right one opens.
5. Cold start: still locked, the date is still there.
6. Encrypted backup: password twice → the system share sheet opens.
7. Plain export → the share sheet opens.

**It erases Orbit's data on the device it runs on.** Run it on an emulator.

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
- With the keyboard open, the first tap outside it only closes it.
- A footer pinned to the bottom (the log form's "Reveal my result") covers
  what's under it, so targets are scrolled into the upper three quarters
  before tapping.
- Back closes an open sheet: don't use it to close the keyboard.
