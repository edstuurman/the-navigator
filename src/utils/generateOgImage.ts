import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';
import sharp from 'sharp';
import path from 'node:path';
import {
  createOgGenerator,
  OG_THEMES,
  resolveOgTheme,
  type OgImageProps,
  type OgTheme,
  type OgThemeColors,
} from 'astro-og-satori';
import { themeConfig } from '../theme.config';

export {
  OG_THEMES,
  resolveOgTheme,
  type OgImageProps,
  type OgTheme,
  type OgThemeColors,
};

const ogGenerator = createOgGenerator({
  brand: {
    name: themeConfig.openGraph.brandLabel,
    domain: themeConfig.site.domain,
    tagline: themeConfig.openGraph.locationPinLabel || undefined,
  },
  format: 'jpeg',
  quality: 82,
  cacheDir: path.resolve(process.cwd(), '.cache/og-images'),
  photoDir: path.resolve(process.cwd(), 'src/images/photography'),
  renderers: {
    satori: satori as any,
    Resvg: Resvg as any,
    sharp,
  },
});

/**
 * Compute a deterministic SHA-256 content-addressed cache key for an OG card.
 */
export function computeOgCacheKey(props: OgImageProps): string {
  return ogGenerator.computeCacheKey(props);
}

/**
 * Generate a 1200x630 JPEG buffer for Open Graph and Twitter Card sharing,
 * backed by a persistent content-addressed disk cache in `.cache/og-images/`.
 */
export async function generateOgImage(props: OgImageProps): Promise<Buffer> {
  return ogGenerator.generate(props);
}
