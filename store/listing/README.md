# Google Play listing texts

`{en,de,ru,uk}.json` hold the app name (≤ 30), short description (≤ 80) and
full description (≤ 4000, one array item per line) for each listing language.
`store/__tests__/listing.test.ts` checks the limits and Play's metadata rules
(no "best"/"#1"/"free", no emoji in the title, no testimonials), so
`npm test` fails before Play would.

To paste into Play Console (Grow → Store presence → Main store listing, then
"Manage translations" for de-DE, ru-RU, uk):

```
node scripts/export-listing.mjs
```

and copy from `store/listing/out/{lang}.txt`.

## Keep it true

Every line is a promise about the build that ships. If one of these changes,
update all four files:

- **No internet permission** — true only for the `production` EAS profile
  (`app.config.ts`). Don't publish a build from another profile with this text.
- Score "out of 100" (actual range 8–99), verdict names, goal names — copied
  from `src/i18n/locales`.
- Reminders, calendar pre-fill (yesterday/today), export, hide names,
  screenshot blocking while locked.
- Biometrics are described as "fingerprint or face unlock", never "Face ID":
  Android has no Face ID (see audit item U4).
