/** Draws public/splash/*.png, one per iPhone screen size: `bun scripts/make-splash.ts` from client/. */
import sharp from 'sharp';
import { ICON_SIZE, SCREENS, splashFile } from '../vite-plugins/launch-screens';

for (const [width, height, scale] of SCREENS) {
  const size = ICON_SIZE * scale;
  // The same rounding as `.splash > img` in index.html.
  const mask = Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * 0.225}"/></svg>`);
  const icon = await sharp('public/icon-512.png').resize(size, size).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  await sharp({ create: { width: width * scale, height: height * scale, channels: 3, background: '#ffffff' } })
    .composite([{ input: icon }])
    // Full colour, no transparency: the plainest kind of PNG, as iPhones are picky about these.
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(`public/${splashFile(width, height, scale)}`);
}
console.log(`${SCREENS.length} splash pictures drawn`);
