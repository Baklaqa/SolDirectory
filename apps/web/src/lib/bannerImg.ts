/** The smaller WebP copies of the banner photos, made by scripts/build-banner-variants.mjs (keep the widths the same there). */
const WIDTHS = [480, 800, 1200, 1600];
const BANNER = /^\/images\/banners\/([a-z0-9-]+)\.jpg$/;

/** srcset for a banner photo; undefined for any other picture. */
export function bannerSrcSet(src: string): string | undefined {
  const name = BANNER.exec(src)?.[1];
  return name ? WIDTHS.map((w) => `/images/banners/w/${name}-${w}.webp ${w}w`).join(', ') : undefined;
}

/** How wide a full-width hero photo is drawn. On a phone the tall frame crops the picture, so it is drawn wider than the screen.
 *  The home page's preload (registerShell.controller.ts) must use the same value. */
export const HERO_SIZES = '(max-width: 700px) 130vw, 100vw';
