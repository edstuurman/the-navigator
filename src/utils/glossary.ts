import { getCollection } from 'astro:content';
import { createTermLookup } from 'rehype-tech-tooltips';
import { TECH_TERMS, type TechTerm } from '../data/techTerms';

export interface GlossaryArticleRef {
  slug: string;
  title: string;
  pubDate: Date;
}

export interface GlossaryEntry {
  key: string;
  anchorId: string;
  letter: string;
  term: string;
  name: string;
  definition: string;
  category: TechTerm['category'];
  aliases: string[];
  articles: GlossaryArticleRef[];
}

export interface GlossaryData {
  entries: GlossaryEntry[];
  groups: Array<{ letter: string; entries: GlossaryEntry[] }>;
  categories: Array<{ name: TechTerm['category']; count: number }>;
  letters: string[];
  totalTerms: number;
  referencedCount: number;
  totalArticles: number;
}

let cachedGlossary: GlossaryData | null = null;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Mirrors `rehype-tech-tooltips`'s `buildAutoTermRegex` so article citations
 * match the exact set of terms that receive build-time hover tooltips.
 */
function buildAutoTermRegex(terms: Record<string, TechTerm>): RegExp | null {
  const patterns = new Set<string>();

  for (const entry of Object.values(terms)) {
    const term = entry.term.trim();
    if (!term) continue;

    if (/^[A-Z]{2,}$/.test(term) && !term.endsWith('S')) {
      patterns.add(`${escapeRegExp(term)}s?`);
    } else {
      patterns.add(escapeRegExp(term));
    }

    if (Array.isArray(entry.aliases)) {
      for (const alias of entry.aliases) {
        const trimmedAlias = alias.trim();
        if (trimmedAlias && !/\s/.test(trimmedAlias) && trimmedAlias !== term) {
          patterns.add(escapeRegExp(trimmedAlias));
        }
      }
    }
  }

  if (patterns.size === 0) return null;

  const sorted = Array.from(patterns).sort((a, b) => b.length - a.length);
  return new RegExp(
    `(?<![A-Za-z0-9_/:.-])(?:${sorted.join('|')})(?![A-Za-z0-9_+/:-]|\\.[A-Za-z0-9])`,
    'g'
  );
}

/**
 * Strips non-prose regions (code blocks, inline code, comments, link targets, raw URLs)
 * before scanning blog post text for glossary references.
 */
function stripNonProse(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/`[^`\n]+`/g, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ');
}

function createAnchorId(term: string, usedIds: Set<string>): string {
  let base = term
    .toLowerCase()
    .trim()
    .replace(/\+/g, '-plus')
    .replace(/#/g, '-sharp')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (!base) base = 'entry';

  let candidate = `term-${base}`;
  let suffix = 2;
  while (usedIds.has(candidate)) {
    candidate = `term-${base}-${suffix}`;
    suffix += 1;
  }
  usedIds.add(candidate);
  return candidate;
}

function extractTitleAttr(attrs: string): string {
  const match = attrs.match(/\btitle=(?:"([^"]*)"|'([^']*)')/i);
  return match ? (match[1] ?? match[2] ?? '').trim() : '';
}

/**
 * Builds the memoized technical glossary index from `TECH_TERMS` and cross-links
 * every term to the blog articles where it appears via auto-linking or `<abbr>`.
 */
export async function getGlossaryData(): Promise<GlossaryData> {
  if (cachedGlossary) return cachedGlossary;

  const lookup = createTermLookup(TECH_TERMS);
  const autoRegex = buildAutoTermRegex(TECH_TERMS);

  // Map TechTerm object references and canonical terms back to TECH_TERMS keys
  const keyByEntry = new WeakMap<object, string>();
  const keyByCanonicalTerm = new Map<string, string>();
  for (const [key, entry] of Object.entries(TECH_TERMS)) {
    keyByEntry.set(entry, key);
    keyByCanonicalTerm.set(entry.term.trim().toLowerCase(), key);
  }

  const resolveKey = (query: string): string | undefined => {
    const matched = lookup(query);
    if (!matched) return undefined;
    return (
      keyByEntry.get(matched) ??
      keyByCanonicalTerm.get(matched.term.trim().toLowerCase())
    );
  };

  const posts = (await getCollection('blog')).sort(
    (a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf()
  );

  const articlesByKey = new Map<string, GlossaryArticleRef[]>();

  for (const post of posts) {
    const combined = `${post.data.title}\n${post.data.description}\n${post.body ?? ''}`;
    const cleaned = stripNonProse(combined);
    const matchedKeys = new Set<string>();

    if (autoRegex) {
      autoRegex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = autoRegex.exec(cleaned)) !== null) {
        const key = resolveKey(match[0]);
        if (key) matchedKeys.add(key);
      }
    }

    const abbrRegex = /<abbr([^>]*)>([^<]+)<\/abbr>/gi;
    let abbrMatch: RegExpExecArray | null;
    while ((abbrMatch = abbrRegex.exec(cleaned)) !== null) {
      const inner = abbrMatch[2].trim();
      const titleAttr = extractTitleAttr(abbrMatch[1]);
      const key = resolveKey(inner) ?? (titleAttr ? resolveKey(titleAttr) : undefined);
      if (key) matchedKeys.add(key);
    }

    if (matchedKeys.size > 0) {
      const ref: GlossaryArticleRef = {
        slug: post.id,
        title: post.data.title,
        pubDate: post.data.pubDate,
      };
      for (const key of matchedKeys) {
        let list = articlesByKey.get(key);
        if (!list) {
          list = [];
          articlesByKey.set(key, list);
        }
        list.push(ref);
      }
    }
  }

  const usedAnchorIds = new Set<string>();
  const categoryCounts = new Map<TechTerm['category'], number>();

  const sortedRawEntries = Object.entries(TECH_TERMS)
    .filter(([key]) => (articlesByKey.get(key)?.length ?? 0) > 0)
    .sort(([, a], [, b]) => {
      const cmp = a.term.toLowerCase().localeCompare(b.term.toLowerCase());
      return cmp !== 0 ? cmp : a.term.localeCompare(b.term);
    });

  const entries: GlossaryEntry[] = sortedRawEntries.map(([key, item]) => {
    const firstChar = item.term.trim().charAt(0);
    const letter = /^[A-Za-z]$/.test(firstChar) ? firstChar.toUpperCase() : '#';

    categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);

    const normalizedTerm = item.term.trim().toLowerCase();
    const normalizedName = item.name.trim().toLowerCase();
    const seenAliases = new Set<string>();
    const aliases: string[] = [];
    for (const rawAlias of item.aliases ?? []) {
      const trimmed = rawAlias.trim();
      if (!trimmed) continue;
      const normalized = trimmed.toLowerCase();
      if (normalized === normalizedName || normalized === normalizedTerm) continue;
      if (seenAliases.has(normalized)) continue;
      seenAliases.add(normalized);
      aliases.push(trimmed);
    }

    return {
      key,
      anchorId: createAnchorId(item.term, usedAnchorIds),
      letter,
      term: item.term,
      name: item.name,
      definition: item.definition,
      category: item.category,
      aliases,
      articles: articlesByKey.get(key) ?? [],
    };
  });

  const groupMap = new Map<string, GlossaryEntry[]>();
  for (const entry of entries) {
    let groupList = groupMap.get(entry.letter);
    if (!groupList) {
      groupList = [];
      groupMap.set(entry.letter, groupList);
    }
    groupList.push(entry);
  }

  const orderedLetters = Array.from(groupMap.keys()).sort((a, b) => {
    if (a === '#') return -1;
    if (b === '#') return 1;
    return a.localeCompare(b);
  });

  const groups = orderedLetters.map((letter) => ({
    letter,
    entries: groupMap.get(letter) ?? [],
  }));

  const categories = Array.from(categoryCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  const referencedCount = entries.reduce(
    (sum, entry) => sum + (entry.articles.length > 0 ? 1 : 0),
    0
  );

  cachedGlossary = {
    entries,
    groups,
    categories,
    letters: orderedLetters,
    totalTerms: entries.length,
    referencedCount,
    totalArticles: posts.length,
  };

  return cachedGlossary;
}
