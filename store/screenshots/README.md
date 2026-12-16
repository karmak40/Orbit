# Google Play screenshots

`{en,de,ru,uk}/NN-*.png` are 1080×1920 (9:16). Upload them in this order under
Store listing → Phone screenshots for each language. `../feature-graphic/{lang}.png`
(1024×500) goes into Feature graphic.

They are rendered from the running app, on the built-in sample data:

```powershell
npx expo start --web
node scripts/store-screenshots.mjs          # or: node scripts/store-screenshots.mjs de
```

Captions live in `captions.json`; the banner tagline is `splash.tagline` from the
app's locale files. After UI changes, re-run the script and look at the output.

The script puts the app into each state through a dev-only URL hook
(`src/dev/storeShots.ts`, `?storeShots=…`), which does nothing outside `__DEV__`
web builds.
