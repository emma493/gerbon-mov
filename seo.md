# Homepage SEO fix: visible "About" panel instead of hidden text

## Rules
- Change only the files below.
- Do NOT touch `js/features/popunder.js` or any ad URL.
- Do NOT create new pages.

## 1. `index.html`: remove the hidden text
Delete the whole block from `<section class="seo-intro" ...>` to its closing `</section>`.
This also removes the broken `about.html` link.

In its place, add:

```html
<dialog id="about-panel" aria-labelledby="about-title"
    style="margin:auto;max-width:340px;width:90%;background:#18181b;color:#fff;border:1px solid #2a2a30;border-radius:12px;padding:20px;">
    <h2 id="about-title" style="font-size:18px;font-weight:700;margin-bottom:8px;">About Gerbon Movies</h2>
    <p style="font-size:14px;line-height:1.6;">Gerbon Movies is a short-video feed made for phones and tablets. Swipe to watch trending clips and daily entertainment, then share the ones you like.</p>
    <form method="dialog">
        <button style="margin-top:16px;width:100%;padding:10px;border-radius:8px;background:#FF2B55;color:#fff;">Close</button>
    </form>
</dialog>
```

The text must stay in `index.html` itself, so search engines can read it.

## 2. `js/lib/side-menu.js`: add the menu item
In `getMenuHTML()`, find:

```js
    installRow +
```

Add this line directly above it:

```js
    '<button class="sidebar-link" data-act="about"><i class="fas fa-info-circle"></i><span>About Gerbon Movies</span></button>' +
```

In `wireMenu()`, add this directly above `const installEl = ...`:

```js
  const aboutEl = root.querySelector('[data-act="about"]');
  if (aboutEl) {
    aboutEl.addEventListener("click", () => {
      close();
      document.getElementById("about-panel")?.showModal();
    });
  }
```

## 3. Mark the sponsor links
In `index.html` (the Dating, Live Cams and "More" links) and `js/lib/side-menu.js` (Live Cams), change only the `rel` value on links to `apiguinee.org`:

```html
rel="sponsored nofollow noopener noreferrer"
```

## 4. `sitemap.xml`

```xml
<lastmod>2026-12-26</lastmod>
```

## 5. Deploy
```bash
git add index.html js/lib/side-menu.js sitemap.xml
git commit -m "Replace hidden SEO text with visible About panel"
git push
```

## Done when
- [ ] `index.html` has no `seo-intro` and no `about.html`
- [ ] Tapping More, then About Gerbon Movies, opens the panel, and Close shuts it
- [ ] Dating, Live Cams and the popunder work as before
