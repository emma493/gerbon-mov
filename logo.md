# Switch the site to the new logo

The new icon files are already copied into the project. Do NOT run `scripts/make-icons.mjs`
(if it exists, delete it): it would overwrite them.

## 1. Check the files exist
`icon.png`, `favicon.ico`, and in `icons/`: `icon-192.png`, `icon-512.png`, `maskable-512.png`,
`app-192.png`, `app-512.png`, `app-maskable-512.png`, `apple-180.png`.
If one is missing, stop and tell me. Do not generate or edit images.

## 2. `manifest.json`: replace the whole `"icons"` list
```json
  "icons": [
    { "src": "/icons/app-192.png", "type": "image/png", "sizes": "192x192", "purpose": "any" },
    { "src": "/icons/app-512.png", "type": "image/png", "sizes": "512x512", "purpose": "any" },
    { "src": "/icons/app-maskable-512.png", "type": "image/png", "sizes": "512x512", "purpose": "maskable" }
  ],
```
Do not change anything else in the manifest.

## 3. `index.html`
Change the `apple-touch-icon` link to:
```html
<link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-180.png" />
```

## 4. `logo.png`
If `logo.png` shows the same play-triangle mark, replace it with a copy of `icon.png`:
```bash
cp icon.png logo.png
```
If it is a different design, leave it and tell me.

## 5. `sw.js`, so returning visitors get the new files
Raise the `CACHE` version by one (for example `v20` to `v21`), and add these to the `SHELL` list if missing:
```js
  "/favicon.ico",
  "/icons/app-192.png",
  "/icons/app-512.png",
  "/icons/apple-180.png",
```

## 6. Deploy
```bash
git add icon.png logo.png favicon.ico icons manifest.json index.html sw.js
git commit -m "Update logo and app icons"
git push
```
If you deleted `scripts/make-icons.mjs` and it was committed, include that in the commit.

## Done when
- [ ] The browser tab and the homepage show the new logo after a hard refresh
- [ ] A freshly installed app shows the new icon
