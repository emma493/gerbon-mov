# Install page at gerbonmovies.site/app

## Rules
- Create and change only the files below.
- Do not add the popunder or ads to `/app/`. Do not change them elsewhere.
- Keep `start_url` and `scope` in `manifest.json` as they are, so installed apps keep working.

## 1. Create `scripts/make-icons.mjs`
The current icons are 465x537 but declared as square, which can stop installation.
```js
// Makes square app icons from the current logo
import sharp from "sharp";

const clear = { r: 0, g: 0, b: 0, alpha: 0 };
const dark = "#16171D";

async function icon(file, size, scale, background) {
  const inner = Math.round(size * scale);
  const logo = await sharp("icons/icon-512.png").resize(inner, inner, { fit: "contain", background: clear }).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: logo, gravity: "centre" }])
    .png()
    .toFile(`icons/${file}`);
  console.log("made icons/" + file);
}

await icon("app-192.png", 192, 1, clear);
await icon("app-512.png", 512, 1, clear);
await icon("app-maskable-512.png", 512, 0.66, dark);
await icon("apple-180.png", 180, 0.75, dark);
```
Run it once and commit the four new icons:
```bash
npm i --no-save sharp
node scripts/make-icons.mjs
```

## 2. `manifest.json`: replace the whole `"icons"` list
```json
  "icons": [
    { "src": "/icons/app-192.png", "type": "image/png", "sizes": "192x192", "purpose": "any" },
    { "src": "/icons/app-512.png", "type": "image/png", "sizes": "512x512", "purpose": "any" },
    { "src": "/icons/app-maskable-512.png", "type": "image/png", "sizes": "512x512", "purpose": "maskable" }
  ],
```

## 3. Create `app/index.html`
```html
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Get the Gerbon Movies App</title>
<meta name="description" content="Install the Gerbon Movies app on your phone, tablet or computer.">
<link rel="canonical" href="https://gerbonmovies.site/app/">
<link rel="manifest" href="/manifest.json">
<meta name="theme-color" content="#16171D">
<link rel="apple-touch-icon" href="/icons/apple-180.png">
<link rel="icon" href="/favicon.ico">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:radial-gradient(700px 500px at 50% -10%,#4a1c3a,transparent),#16171D;color:#fff;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:100vh;padding:env(safe-area-inset-top) 16px env(safe-area-inset-bottom)}
main{max-width:960px;margin:auto;padding:24px 0 40px}
nav a{color:#c9cad1;text-decoration:none;font-size:14px}
.hero{display:grid;gap:40px;align-items:center;text-align:center;margin-top:32px}
.logo{width:96px;height:96px}
h1{font-size:clamp(32px,7vw,52px);line-height:1.1;margin:16px 0 12px}
.sub{color:#b9bac2;max-width:420px;margin:0 auto 24px}
.btn{display:inline-block;border:0;border-radius:999px;background:linear-gradient(90deg,#FF2B55,#d43fa0);color:#fff;font:700 18px system-ui,sans-serif;padding:16px 36px;cursor:pointer;text-decoration:none;box-shadow:0 10px 30px #ff2b5555}
.btn:focus-visible{outline:3px solid #fff;outline-offset:3px}
.note{color:#b9bac2;font-size:13px;margin-top:12px;min-height:20px}
.steps{display:none;text-align:left;background:#1E1F27;border:1px solid #2e303a;border-radius:16px;padding:20px 20px 20px 40px;margin:20px auto 0;max-width:420px}
.steps li{margin:6px 0}
.phone{width:230px;aspect-ratio:9/18.5;margin:auto;border:8px solid #2b2d37;border-radius:38px;background:linear-gradient(160deg,#FF2B55,#7b4dd6 55%,#262a55);position:relative;box-shadow:0 30px 60px #0008}
.phone img{position:absolute;inset:0;margin:auto;width:90px;filter:drop-shadow(0 8px 16px #0006)}
.phone b{position:absolute;bottom:18px;left:16px;font-size:13px}
.cards{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));margin-top:48px}
.cards div{background:#1E1F27;border-radius:16px;padding:18px}
.cards p{color:#b9bac2;font-size:14px}
@media(min-width:760px){.hero{grid-template-columns:1.2fr 1fr;text-align:left}.sub,.steps{margin-left:0}}
</style>
<script>
window.deferred=null;
addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.deferred=e;dispatchEvent(new Event('can-install'))});
</script>
</head>
<body>
<main>
<nav><a href="/">← Back to videos</a></nav>
<section class="hero">
<div>
<img class="logo" src="/icons/app-192.png" alt="">
<h1>Gerbon Movies,<br>on your home screen</h1>
<p class="sub">Open in one tap and watch full screen. No app store needed.</p>
<button class="btn" id="install">Install app</button>
<p class="note" id="note" role="status"></p>
<ol class="steps" id="steps"></ol>
</div>
<div class="phone" aria-hidden="true"><img src="/icons/app-192.png" alt=""><b>Swipe for more</b></div>
</section>
<section class="cards">
<div><h3>Full screen</h3><p>No address bar, just the videos.</p></div>
<div><h3>Light</h3><p>Takes very little space on your device.</p></div>
<div><h3>Always current</h3><p>Updates itself, with nothing to download again.</p></div>
</section>
</main>
<script>
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(function(){});
(function(){
var ua=navigator.userAgent,btn=document.getElementById('install'),note=document.getElementById('note'),list=document.getElementById('steps');
var ios=/iphone|ipad|ipod/i.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
var android=/android/i.test(ua),firefox=/firefox|fxios/i.test(ua);
var inApp=/FBAN|FBAV|Instagram|TikTok|musical_ly|Bytedance|Line\/|Telegram|Snapchat|; wv\)/i.test(ua);
var safari=/safari/i.test(ua)&&!/chrome|chromium|edg|android|firefox/i.test(ua);
var installed=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;

function steps(items){list.innerHTML=items.map(function(t){return '<li>'+t+'</li>'}).join('');list.style.display='block'}
function openApp(msg){btn.textContent='Open Gerbon Movies';btn.onclick=function(){location.href='/'};note.textContent=msg;list.style.display='none'}
function guide(){
  if(ios)steps(['Tap the <b>Share</b> button in your browser.','Scroll down and tap <b>Add to Home Screen</b>.','Tap <b>Add</b>.']);
  else if(android)steps(['Open the browser menu <b>⋮</b>.','Tap <b>Install app</b> or <b>Add to Home screen</b>.','Confirm with <b>Install</b>.']);
  else if(safari)steps(['Open the <b>File</b> menu.','Choose <b>Add to Dock</b>.','Click <b>Add</b>.']);
  else if(firefox)steps(['This browser may not install web apps.','Open this page in <b>Chrome</b> or <b>Edge</b>.']);
  else steps(['Click the install icon in the address bar,','or open the browser menu and choose <b>Install Gerbon Movies</b>.','Already installed? Open it from your apps.']);
}

if(installed){openApp('You are using the app.');return}
if(inApp){
  btn.textContent='Copy link';
  note.textContent='This in-app browser cannot install apps.';
  steps(['Copy the link with the button.','Open '+(ios?'<b>Safari</b>':'<b>Chrome</b>')+' and paste it.','Tap <b>Install app</b> there.']);
  btn.onclick=function(){
    var link='https://gerbonmovies.site/app/';
    (navigator.clipboard?navigator.clipboard.writeText(link):Promise.reject()).then(function(){note.textContent='Link copied.'},function(){note.textContent=link});
  };
  return;
}
btn.onclick=function(){
  var d=window.deferred;
  if(!d){guide();return}
  window.deferred=null;d.prompt();
  d.userChoice.then(function(c){note.textContent=c.outcome==='accepted'?'Installing…':'You can install any time.'});
};
if(ios)guide();
addEventListener('can-install',function(){list.style.display='none'});
addEventListener('appinstalled',function(){openApp('Installed. Find it on your home screen or in your apps.')});
})();
</script>
</body>
</html>
```

## 4. `sw.js`
Without this, visiting `/app/` would replace the offline homepage with the install page.
In the navigation handler, change `if (res && res.ok) {` to:
```js
          if (res && res.ok && (url.pathname === "/" || url.pathname === "/index.html")) {
```
Change only the one inside `if (req.mode === "navigate")`.
Then raise the `CACHE` version by one (for example `gerbon-movies-v20` to `gerbon-movies-v21`), and in the `SHELL` list add:
```js
  "/icons/app-192.png",
  "/icons/app-512.png",
```

## 5. Small updates
In `index.html`, change the `apple-touch-icon` link to:
```html
<link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-180.png" />
```
In `sitemap.xml`, add inside `<urlset>`:
```xml
<url><loc>https://gerbonmovies.site/app/</loc></url>
```

## 6. Deploy
```bash
git add app scripts/make-icons.mjs icons manifest.json sw.js index.html sitemap.xml
git commit -m "Add app install page"
git push
```

## Done when
- [ ] `gerbonmovies.site/app` opens the install page
- [ ] Android Chrome and desktop Chrome or Edge: **Install app** shows the install prompt
- [ ] iPhone: the Add to Home Screen steps show
- [ ] The installed app opens full screen with a square icon
- [ ] The homepage still works as before
