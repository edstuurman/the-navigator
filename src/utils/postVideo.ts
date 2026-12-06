import { ensureYouTubeThumbnail } from 'remark-youtube-facade/thumbnails';
import { parseYouTubeId } from 'remark-youtube-facade';

const YOUTUBE_BLOCK_RE = /^```youtube[ \t]*\r?\n([\s\S]*?)^```/m;
const YOUTUBE_BLOCK_GLOBAL_RE = /^```youtube[ \t]*\r?\n([\s\S]*?)^```/gm;

export interface PostVideoInfo {
  videoId: string;
  title: string;
  thumbUrl: string;
}

function parseYouTubeBlock(blockContent: string): { videoId: string; title: string } | null {
  const [rawSource = '', ...titleLines] = blockContent.split(/\r?\n/);
  const videoId = parseYouTubeId(rawSource);
  if (!videoId) return null;

  return {
    videoId,
    title: titleLines.join(' ').trim() || 'Embedded video',
  };
}

/**
 * Returns true when a markdown body contains at least one fenced ```youtube block.
 */
export function hasVideoEmbed(body?: string): boolean {
  if (!body) return false;
  return YOUTUBE_BLOCK_RE.test(body);
}

/**
 * Extracts the first ```youtube block from a markdown body and resolves its
 * build-time cached WebP thumbnail URL (soft-failing to the remote URL).
 */
export async function getFirstVideoEmbed(body?: string): Promise<PostVideoInfo | null> {
  if (!body) return null;
  const match = body.match(YOUTUBE_BLOCK_RE);
  if (!match) return null;

  const parsed = parseYouTubeBlock(match[1]);
  if (!parsed) return null;

  const thumbUrl = await ensureYouTubeThumbnail(parsed.videoId);

  return { videoId: parsed.videoId, title: parsed.title, thumbUrl };
}

/**
 * Extracts all unique ```youtube blocks from a markdown body in document order
 * and resolves their build-time cached WebP thumbnail URLs.
 */
export async function getAllVideoEmbeds(body?: string): Promise<PostVideoInfo[]> {
  if (!body) return [];
  const seen = new Set<string>();
  const parsed: { videoId: string; title: string }[] = [];

  for (const match of body.matchAll(YOUTUBE_BLOCK_GLOBAL_RE)) {
    const item = parseYouTubeBlock(match[1]);
    if (!item || seen.has(item.videoId)) continue;
    seen.add(item.videoId);
    parsed.push(item);
  }

  if (parsed.length === 0) return [];

  return Promise.all(
    parsed.map(async ({ videoId, title }) => ({
      videoId,
      title,
      thumbUrl: await ensureYouTubeThumbnail(videoId),
    }))
  );
}
