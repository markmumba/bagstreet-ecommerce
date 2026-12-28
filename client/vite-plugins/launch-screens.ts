import type { Plugin } from 'vite';

/**
 * iPhones show a picture the moment the home screen icon is tapped, but only one made for their
 * exact screen; any other phone gets a blank screen. Sizes are in points: width, height, scale.
 * After adding one, run `bun scripts/make-splash.ts`.
 */
export const SCREENS: [width: number, height: number, scale: number][] = [
  [375, 667, 2], // SE
  [414, 896, 2], // XR, 11
  [375, 812, 3], // X, XS, 11 Pro, 12 mini, 13 mini
  [414, 896, 3], // XS Max, 11 Pro Max
  [390, 844, 3], // 12, 13, 14, 16e
  [428, 926, 3], // 12 Pro Max, 13 Pro Max, 14 Plus
  [393, 852, 3], // 14 Pro, 15, 16
  [430, 932, 3], // 14 Pro Max, 15 Plus, 16 Plus
  [402, 874, 3], // 16 Pro, 17
  [420, 912, 3], // Air
  [440, 956, 3], // 16 Pro Max, 17 Pro Max
];

export const ICON_SIZE = 96;
export const splashFile = (width: number, height: number, scale: number) => `splash/${width * scale}x${height * scale}.png`;

/** Adds the pictures to index.html, and puts the page's own splash (index.html) in the same spot. */
export function launchScreens(): Plugin {
  // The page can start below the clock while the picture covers the whole screen, so the icon is
  // placed from the bottom, which both share.
  const heights = [...new Set(SCREENS.map(([, height]) => height))];
  const sameSpot = heights
    .map((height) => `@media (display-mode: standalone) and (device-height: ${height}px) { .splash > img { top: auto; bottom: ${height / 2 - ICON_SIZE / 2}px; } }`)
    .join('\n');
  return {
    name: 'launch-screens',
    transformIndexHtml: () => [
      ...SCREENS.map(([width, height, scale]) => ({
        tag: 'link',
        attrs: {
          rel: 'apple-touch-startup-image',
          media: `screen and (device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: portrait)`,
          href: `/${splashFile(width, height, scale)}`,
        },
      })),
      { tag: 'style', children: sameSpot, injectTo: 'head' as const },
    ],
  };
}
