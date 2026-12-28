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
