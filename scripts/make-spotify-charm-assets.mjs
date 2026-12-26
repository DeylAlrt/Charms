// Makes the Spotify charm pictures from assets/spotify-charm/<metal>-empty.png
// (the empty double charm on a see-through background, its window white):
//
//   assets/spotify-charm/out/frame-<metal>.webp  the charm with its window cut out: the panel
//                                                 (the song's colour and Spotify code) shows through
//   assets/spotify-charm/out/metal-<metal>.png   only the metal (no shadow), for the shine when
//                                                 switching gold ↔ silver
//
// Copy the out/ files to the main site's images/spotify-charm/ (and the builder's public/spotify-charm/).
// Prints the measurements Js_Folder/spotify-charm.js (and the builder) use.
//
//   node scripts/make-spotify-charm-assets.mjs

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const SRC = path.join(process.cwd(), 'assets', 'spotify-charm');
const OUT = path.join(SRC, 'out');
const WIDTH = 1000;   // the site's pictures, in pixels
fs.mkdirSync(OUT, { recursive: true });

const geometry = {};
for (const metal of ['gold', 'silver']) {
  const { data, info } = await sharp(path.join(SRC, `${metal}-empty.png`)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;

  // The white window around the middle
  const white = k => data[k * 4 + 3] > 200 && data[k * 4] > 236 && data[k * 4 + 1] > 236 && data[k * 4 + 2] > 236;
  const mask = new Uint8Array(W * H), seen = new Uint8Array(W * H);
  const stack = [Math.round(H / 2) * W + Math.round(W / 2)];
  let x0 = W, y0 = H, x1 = 0, y1 = 0;
  while (stack.length) {
    const k = stack.pop();
    if (seen[k]) continue;
    seen[k] = 1;
    if (!white(k)) continue;
    mask[k] = 1;
    const x = k % W, y = (k - x) / W;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (x > 0) stack.push(k - 1);
    if (x < W - 1) stack.push(k + 1);
    if (y > 0) stack.push(k - W);
    if (y < H - 1) stack.push(k + W);
  }

  // Cut it out, 2 px wider so no white edge is left around the panel
  const grow = 2, cut = Buffer.from(data);
  for (let y = y0 - grow; y <= y1 + grow; y++) {
    for (let x = x0 - grow; x <= x1 + grow; x++) {
      let near = false;
      for (let dy = -grow; dy <= grow && !near; dy++) for (let dx = -grow; dx <= grow && !near; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < W && yy < H && mask[yy * W + xx]) near = true;
      }
      if (near) cut[(y * W + x) * 4 + 3] = 0;
    }
  }

  // Only what shows (the charm and its shadow), so the picture is the charm's own size
  let bx0 = W, by0 = H, bx1 = 0, by1 = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (cut[(y * W + x) * 4 + 3] > 8) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
  }
  const box = { left: bx0, top: by0, width: bx1 - bx0 + 1, height: by1 - by0 + 1 };
  const k = WIDTH / box.width;
  const raw = { raw: { width: W, height: H, channels: 4 } };
  fs.writeFileSync(path.join(OUT, `frame-${metal}.webp`),
    await sharp(cut, raw).extract(box).resize(WIDTH).webp({ quality: 90, alphaQuality: 95 }).toBuffer());

  // The metal alone: the shadow (see-through black) left out
  const metalOnly = Buffer.from(cut);
  for (let i = 0; i < W * H; i++) {
    const a = metalOnly[i * 4 + 3], lum = metalOnly[i * 4] + metalOnly[i * 4 + 1] + metalOnly[i * 4 + 2];
    if (a < 200 && lum < 60) metalOnly[i * 4 + 3] = 0;
  }
  fs.writeFileSync(path.join(OUT, `metal-${metal}.png`),
    await sharp(metalOnly, raw).extract(box).resize(Math.round(WIDTH / 2)).png({ compressionLevel: 9 }).toBuffer());

  const r = v => Math.round(v * k * 10) / 10;
  geometry[metal] = {
    size: [WIDTH, Math.round(box.height * k)],
    window: [r(x0 - grow - box.left), r(y0 - grow - box.top), r(x1 + 1 + grow - box.left), r(y1 + 1 + grow - box.top)],
  };
}
console.log(JSON.stringify(geometry, null, 2));
