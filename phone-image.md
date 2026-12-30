# Show the full phone image on the download card

`download-app.png` (a full phone with a transparent background) must be in the project root.
If it is missing, stop and tell me. Do not generate or edit images.

## 1. `download-app.html`: CSS
Replace the two rules that start with `#dl-card .art{` and `#dl-card .art img{` with:

```css
#dl-card .art{flex:0 1 auto;min-height:0;display:flex;justify-content:center}
#dl-card .art img{display:block;height:min(68vh,640px);max-width:84vw;width:auto;object-fit:contain;filter:drop-shadow(0 20px 30px #000a)}
```

## 2. `download-app.html`: image
Change `src="/download-app.jpg"` to:

```html
src="/download-app.png"
```

Change nothing else.

## 3. Deploy
Delete `download-app.jpg` if it exists (include the deletion in the commit if it was tracked).

```bash
git add -A download-app.html download-app.png download-app.jpg
git commit -m "Show full phone on download card"
git push
```
If `download-app.jpg` never existed, leave it out of `git add`.

## Done when
- [ ] The card shows the whole phone, top to bottom, with no box or crop around it
- [ ] The **Download our App** button is visible without scrolling on a small phone
