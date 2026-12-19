# Test device matrix (T2)

Orbit supports Android 7.0+ (`minSdk 24`, `targetSdk 36`) and, later, iOS.
Nobody owns every phone, so each row of the matrix says what it is there to
catch, what stands in for it, and whether it has been run.

**Before every upload to Play:** rows 1–2 on the emulator (automated, ~10
minutes together). **Before the first release and after big changes:** every
row. Write the date and the result in the "Last run" column.

## Android

| # | Device / condition | Catches | How | Last run |
|---|---|---|---|---|
| 1 | Pixel emulator, Android 16 (API 36), default settings | The whole critical path on the newest OS, and setting up a new phone from a backup | `npm run e2e:android`, `npm run e2e:android:restore` | 2026-12-19 (`ecd6e99`): 13/13 ✓, 9/9 ✓ |
| 2 | Same emulator, **font 200 %**, **dark system theme** | Clipped or overlapping text, buttons pushed off screen, a theme the app doesn't expect | `npm run e2e:android -- --large-text --dark`, then look through onboarding, home, log, Settings and the backup sheet by hand | 2026-12-19 (`ecd6e99`): 13/13 ✓ automated. Screens last looked at by hand 2026-12-17: text wraps, nothing cut off |
| 3 | **Your own Android phone** | Real fingerprint/face unlock, real share targets (Drive, Gmail), notification timing, speed on real hardware | By hand: the steps in [e2e/README.md](../e2e/README.md), plus biometric unlock, a reminder actually arriving, a backup saved to Drive and restored | — |
| 4 | **Budget Android, 2–3 GB RAM**, Android 10–12 | Slow start, the backup taking much longer than 10 s (scrypt in JS, U11), the app being killed in the background mid-entry | Borrowed phone, or Play Console's pre-launch report (it runs on real budget devices automatically after the closed-test upload, R3) | — |
| 5 | **Samsung with One UI** | Samsung's own biometric prompt, its "secure folder"/battery optimisation killing reminders, its keyboard | Borrowed phone or the pre-launch report | — |
| 6 | **Android 7–8 (API 24–26)** emulator | The oldest supported OS: crypto, SQLite, notifications on the old APIs | Emulator image `system-images;android-26;google_apis;x86_64` (~1 GB download), then row 1's command | — |
| 7 | Small screen (≈ 5", 720 × 1280) | Sheets and the keypad not fitting | Emulator with a small profile, or `adb shell wm size 720x1280` on row 1's emulator, then look by hand | — |

Rows 4–5 are the ones an emulator can't stand in for. The cheapest way to get
them is Play Console's **pre-launch report**: after an upload to a test
track, Google runs the app on a set of real phones and reports crashes,
screenshots and accessibility warnings. Read it before promoting a build.

## iOS (once the Apple Developer account exists, I1)

| # | Device | How | Last run |
|---|---|---|---|
| 8 | iPhone simulator, latest iOS, on the MacBook | `npx expo run:ios`, the same steps by hand (or a Maestro flow written from `e2e/android/critical-path.mjs`) | — |
| 9 | iPhone simulator with **Larger Text** at the maximum and dark mode | As row 2 | — |
| 10 | A real iPhone through **TestFlight** | Face ID, the share sheet, Files/iCloud Drive for backups | — |

## What was found while setting this up

- **A data-loss bug.** On a fresh install the first two fields ever
  encrypted (a new person's name and private note, encrypted in parallel)
  each created their own key, and the journal stopped opening. Fixed in
  `src/platform/secureKey.ts` (U11). The critical path now adds a person
  with a note, so it would catch this again.

- Under the lock screen the journal stays mounted (so an entry in progress
  survives locking), but it is hidden from accessibility: TalkBack can't
  read it. The e2e run checks this on every lock.
- **On Android the note fields sat under the keyboard** (the log form's
  "Anything else?", a new person's private note and its "Add person"):
  edge-to-edge means the window no longer shrinks for the keyboard, and the
  scroll views relied on an iOS-only prop. Fixed (U12); the critical path
  now checks the note stays visible while typing.
- At 200 % the log form's "Reveal my result" footer covers the last rating
  row until you scroll. Expected for a pinned footer, and it scrolls clear.
- In Settings, scrolled content passes under the transparent status bar
  (edge-to-edge). Cosmetic; seen at 200 %.
