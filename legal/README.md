# Legal pages

Sources for the privacy policy and terms of use, in the app's four languages.
The app links to the published pages from Settings → About and from the last
onboarding step (`src/platform/legal.ts`).

| File | What |
|---|---|
| `privacy.{en,de,ru,uk}.md` | Privacy policy |
| `terms.{en,de,ru,uk}.md` | Terms of use |
| `operator.json` | Who publishes the app, the date, governing law, base URL |

## Publishing

1. Fill every `TODO` in `operator.json` (legal name and postal address as
   declared on the Play Console account; governing law, in each language's
   grammatical form).
2. `node scripts/build-legal.mjs` — refuses to build while a TODO is left.
   `--draft` builds a preview with the gaps highlighted.
3. Upload `legal/site/orbit/` to the web root of onyxsystems.ch, so that
   `https://onyxsystems.ch/orbit/privacy/` and `/orbit/terms/` (plus
   `/de/`, `/ru/`, `/uk/` under each) resolve.
4. Paste `https://onyxsystems.ch/orbit/privacy/` into Play Console →
   App content → Privacy policy.

## Keeping it true

These texts make factual promises about the code. When a change touches any
of the following, update all four languages in the same commit:

- network access (the Android release build has no INTERNET permission),
  analytics, crash reporting, ads;
- what is stored, how it is encrypted, backup behaviour (`allowBackup`);
- calendar access, notifications, export, passcode/biometrics, screenshot
  protection;
- the support address.

Quoted button names (“Export my data”, …) must match the strings in
`src/i18n/locales/*.json`.

These texts were drafted carefully, but they are not legal advice. Have them
reviewed if the app starts charging money or processing anything off-device.
