# Instructions for opencode.ai: 3D Download element for gerbonmovies.site

## What you are getting
`download-3d.html` is the **3D Download element only**. It is a transparent page with no backend logic and no site code. It has no dependencies and no external requests. CSS 3D plus a small inline script.

Your job (senior dev): put it on https://gerbonmovies.site/, wire the click action, and make it appear at **random coordinates beside the right-hand side icon rail** (Share, Let's Chat, Sound, Install, on the "For You" feed).

## The element
- Glossy extruded rounded-square slab, orange -> coral -> pink (`#FF9A1F -> #FF5A3C -> #FF2B55 -> #D4136F`). The pink matches the site's `theme-color` `#FF2B55`.
- A raised white 3D arrow lands on a raised tray (the download motion, looping).
- Idle float/sway, pointer tilt, pulsing glow plus ripple ring, press-down effect, and a "Download" label (matches the rail's icon-plus-caption style).
- Respects `prefers-reduced-motion`, keyboard focus-visible, and has `aria-label="Download the app"`.
- Default size 64px. Change with `GerbonDownload.setSize(56)`. Everything scales.

## Integration: pick one

**Mode B (recommended): inline.** Copy the `<style>`, the `<svg>` defs, the `<button id="gmDl">` and the `<script>` into the site. Add `data-center="off"` on the button (otherwise it auto-centers like the standalone preview). It is `position:fixed`, so it floats above the feed. Give it a z-index above the video and below modals.

**Mode A: iframe.** Load `download-3d.html` in a transparent iframe (`allowtransparency`, `background:transparent`) sized about 96x112 for the 64px size. The parent moves the iframe with CSS `transform`. After each move, call `iframe.contentWindow.postMessage({type:'gm-hop'},'*')` for the spin-hop. The element centers itself inside the iframe. Clicks reach the parent as `postMessage({type:'gm-download-click'})`.

## API (`window.GerbonDownload`)
| Member | Purpose |
|---|---|
| `moveTo(x, y, hop=true)` | Viewport px of the element's top-left. Animates (0.85s) with a spin-hop. |
| `hop()` | Spin-hop animation only. |
| `setSize(px)` | Resize (default 64). |
| `onClick = fn` | Assign your handler. Also fires `window` event `gm:download`. |

## Random placement spec
Zone: a **vertical band parallel to the side rail**, directly inward (left) of it, running the rail's full height.
1. Find the rail container (the element holding Share / Let's Chat / Sound / Install). Do not hardcode selectors from this doc; inspect the live DOM.
2. Band: `xMax = rail.left - GAP - S`, `xMin = xMax - BAND` (GAP ~14, BAND ~90). `yMin = rail.top`, `yMax = rail.bottom - S - 24`.
3. Never overlap a rail icon, the bottom nav (Home / Discover / Live Cams / More), the creator caption (bottom-left), or the top "For You" bar. Clamp to safe areas (`env(safe-area-inset-*)`).
4. Pick a random point, re-roll if it is within 90px of the last position, and call `moveTo`. Re-pick every 6-10s.
5. Pause while the user is pressing it or when `document.hidden`. Recompute on `resize` and `orientationchange`.
6. If "parallel side" meant something different to the owner (for example the opposite edge), keep the same logic and just change the band.

Reference:
```js
const rail = document.querySelector('/* rail container */');
const dl = window.GerbonDownload, S = 64, GAP = 14, BAND = 90;
let last = { x: 0, y: 0 }, pressed = false;
function pick() {
  const r = rail.getBoundingClientRect();
  const xMax = r.left - GAP - S, xMin = Math.max(8, xMax - BAND);
  const yMin = r.top, yMax = Math.min(r.bottom - S - 24, innerHeight - S - 90);
  for (let i = 0; i < 8; i++) {
    const x = xMin + Math.random() * (xMax - xMin), y = yMin + Math.random() * (yMax - yMin);
    if (Math.hypot(x - last.x, y - last.y) > 90) return (last = { x, y });
  }
  return last;
}
dl.el.addEventListener('pointerdown', () => (pressed = true));
addEventListener('pointerup', () => (pressed = false));
setInterval(() => { if (!document.hidden && !pressed) { const p = pick(); dl.moveTo(p.x, p.y); } }, 7000);
```

## Click action
Set `GerbonDownload.onClick` to a **real download/install action**. The site already has an "Install" button, so reuse its handler (PWA `beforeinstallprompt`, or the APK link if there is one). Do not route this button to an unrelated ad link. Label and destination must match, or users bounce and ad networks can flag it as deceptive. Track clicks (`gm:download`) so the CTR is measured, not guessed.

## Conversion notes
- Warm orange-to-pink on a dark feed gives strong contrast, and the motion draws the eye without covering the video.
- A 98% CTR is not a realistic target for any button. Do A/B tests instead (random movement vs. fixed position, label text, size 56 vs. 64 vs. 72) and keep the winner.
- Keep the element small and out of the way of swipe gestures and the rail's tap targets (min 44px hit area).

## Test checklist
- Transparent background (open with `?bg=dark` to preview on dark).
- Mobile Safari + Chrome Android: no scroll jank, tilt/idle animation smooth.
- Never covers rail icons or the swipe area. Hit area >= 44px.
- Click fires `gm:download` and the real install/download flow.
