import { getStoryblokApi } from './storyblok';
import { coerceToDoc } from './richtext';
import { linkHref, type StoryblokLink } from './vitrine';

const isPreview = () => process.env.IS_PREVIEW === 'true' || import.meta.env.IS_PREVIEW === 'true';

export interface BlogFaqItem {
  component?: string;
  _uid?: string;
  question?: string;
  answer?: unknown;
  [key: string]: unknown;
}

export interface BlogAsset {
  filename?: string;
  alt?: string;
  focus?: string;
  name?: string;
}

export interface BlogRichTextBlock {
  component: 'blog_rich_text';
  _uid?: string;
  text?: unknown;
  [key: string]: unknown;
}

export interface BlogCtaBlock {
  component: 'blog_cta';
  _uid?: string;
  eyebrow?: string;
  title?: string;
  text?: string;
  primary_label?: string;
  primary_link?: StoryblokLink | null;
  secondary_label?: string;
  secondary_link?: StoryblokLink | null;
  [key: string]: unknown;
}

export type BlogContentBlock =
  | BlogRichTextBlock
  | BlogCtaBlock
  | { component: string; [key: string]: unknown };

export interface BlogArticleContent {
  component: 'blog_article';
  title?: string;
  excerpt?: string;
  cover?: BlogAsset | null;
  published_at?: string;
  show_toc?: boolean;
  body?: unknown;
  faq_items?: BlogFaqItem[];
  author_name?: string;
  author_title?: string;
  author_url?: StoryblokLink | null;
  author_bio?: string;
  author_avatar?: BlogAsset | null;
  seo_title?: string;
  meta_description?: string;
  canonical?: StoryblokLink | null;
  robots?: string;
  og_image?: BlogAsset | null;
  schema?: string;
  _editable?: string;
  [key: string]: unknown;
}

export interface BlogArticle {
  id?: number;
  uuid: string;
  slug: string;
  full_slug: string;
  name?: string;
  published_at?: string;
  first_published_at?: string;
  created_at?: string;
  updated_at?: string;
  content: BlogArticleContent;
}

export interface TocHeading {
  id: string;
  text: string;
  level: number;
}

export interface BlogDateInfo {
  iso: string;
  full: string;
  day: string;
  monthYear: string;
}

export interface BlogAuthor {
  name: string;
  title: string;
  bio: string;
  url: string;
  external: boolean;
  initials: string;
  avatar: string;
  avatarAlt: string;
}

export interface PreparedArticleBlock {
  kind: 'rich_text' | 'cta';
  key: string;
  blok: Record<string, unknown>;
  doc?: unknown;
}

export interface BlogSeo {
  title: string;
  description: string;
  canonical: string | null;
  robots: string;
  ogImage: string | null;
  ogImageAlt: string;
  schema: string;
}

const dateFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const dayFormatter = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  timeZone: 'UTC',
});

const monthYearFormatter = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function parseDateParts(value?: string | null): { iso: string; date: Date } | null {
  if (!value) return null;

  // Storyblok date fields can be "YYYY-MM-DD HH:mm:ss" without a timezone.
  // Extracting the calendar date avoids shifting the day on the server.
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    if (!Number.isNaN(date.getTime())) return { iso: match[0], date };
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return { iso: date.toISOString().slice(0, 10), date };
}

function articleDateSource(article: BlogArticle): string | undefined {
  return (
    article.content.published_at ||
    article.first_published_at ||
    article.published_at ||
    article.created_at ||
    article.updated_at
  );
}

export function articleDate(article: BlogArticle): BlogDateInfo | null {
  const parts = parseDateParts(articleDateSource(article));
  if (!parts) return null;
  return {
    iso: parts.iso,
    full: dateFormatter.format(parts.date),
    day: dayFormatter.format(parts.date),
    monthYear: monthYearFormatter.format(parts.date),
  };
}

function articleTimestamp(article: BlogArticle): number {
  const parts = parseDateParts(articleDateSource(article));
  return parts?.date.getTime() ?? 0;
}

export function articleHref(article: Pick<BlogArticle, 'full_slug' | 'slug'>): string {
  const full = (article.full_slug || `blog/${article.slug}`).replace(/^\/+|\/+$/g, '');
  return `/${full}`;
}

export function articleCover(article: BlogArticle): BlogAsset | null {
  const filename = article.content.cover?.filename?.trim();
  if (!filename) return null;
  return article.content.cover ?? null;
}

/** Recursively collect visible text from a Storyblok richtext document. */
export function richTextText(node: unknown): string {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(richTextText).join(' ');
  if (!node || typeof node !== 'object') return '';
  const record = node as Record<string, unknown>;
  const own = typeof record.text === 'string' ? record.text : '';
  const children = record.content ? richTextText(record.content) : '';
  return [own, children].filter(Boolean).join(' ');
}

export function readingMinutes(article: BlogArticle): number {
  const words = `${articleBodyText(article.content.body)} ${article.content.excerpt ?? ''}`
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/** Visible text from the article body, supporting both block lists and legacy richtext. */
export function articleBodyText(raw: unknown): string {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (!item || typeof item !== 'object') return '';
        const block = item as Record<string, unknown>;
        if (!block.component || block.component === 'blog_rich_text') {
          return richTextText(block.text ?? block.body ?? block.content);
        }
        if (block.component === 'blog_cta') {
          return [block.title, block.text]
            .filter((value): value is string => typeof value === 'string')
            .join(' ');
        }
        return '';
      })
      .filter(Boolean)
      .join(' ');
  }
  return richTextText(raw);
}

function slugifyHeading(text: string): string {
  const slug = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'section';
}

/**
 * Adds stable anchor ids to every heading of a richtext document and returns
 * the matching table of contents. The body is cloned so the original payload
 * is left untouched.
 */
export function prepareArticleBody(raw: unknown): { doc: unknown; headings: TocHeading[] } {
  const headings: TocHeading[] = [];
  const used = new Map<string, number>();
  return { doc: prepareRichTextDoc(raw, headings, used), headings };
}

function prepareRichTextDoc(
  raw: unknown,
  headings: TocHeading[],
  used: Map<string, number>
): unknown {
  const doc = coerceToDoc(raw);

  const visit = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(visit);
    if (!node || typeof node !== 'object') return node;

    const source = node as Record<string, unknown>;
    const copy: Record<string, unknown> = { ...source };
    if (Array.isArray(source.content)) copy.content = source.content.map(visit);

    if (copy.type === 'heading') {
      const text = richTextText(copy).replace(/\s+/g, ' ').trim();
      if (text) {
        const base = slugifyHeading(text);
        const seen = used.get(base) ?? 0;
        const id = seen === 0 ? base : `${base}-${seen + 1}`;
        used.set(base, seen + 1);

        const attrs = (copy.attrs && typeof copy.attrs === 'object' ? copy.attrs : {}) as Record<
          string,
          unknown
        >;
        const rawLevel = Number(attrs.level ?? 2);
        const level = Math.min(3, Math.max(2, Number.isFinite(rawLevel) ? rawLevel : 2));
        copy.attrs = { ...attrs, id };
        headings.push({ id, text, level });
      }
    }

    return copy;
  };

  return visit(doc);
}

function normalizeBodyBlocks(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) {
    return raw.filter(
      (item): item is Record<string, unknown> => !!item && typeof item === 'object'
    );
  }
  // Backward-compatible fallback for articles still storing a bare richtext doc.
  if (raw && typeof raw === 'object') {
    return [{ component: 'blog_rich_text', text: raw }];
  }
  return [];
}

/**
 * Prepares the article content blocks (rich text + inline CTAs), assigning
 * heading ids across all rich text blocks and building the table of contents.
 */
export function prepareArticleContent(raw: unknown): {
  blocks: PreparedArticleBlock[];
  headings: TocHeading[];
} {
  const headings: TocHeading[] = [];
  const used = new Map<string, number>();
  const blocks: PreparedArticleBlock[] = [];

  normalizeBodyBlocks(raw).forEach((blok, index) => {
    const component = typeof blok.component === 'string' ? blok.component : 'blog_rich_text';
    const key = typeof blok._uid === 'string' && blok._uid ? blok._uid : `${component}-${index}`;

    if (component === 'blog_cta') {
      blocks.push({ kind: 'cta', key, blok });
      return;
    }

    if (component === 'blog_rich_text' || !blok.component) {
      const source = blok.text ?? blok.body ?? blok.content;
      const doc = prepareRichTextDoc(source, headings, used);
      blocks.push({ kind: 'rich_text', key, blok, doc });
    }
  });

  return { blocks, headings };
}

export function articleAuthor(article: BlogArticle): BlogAuthor | null {
  const content = article.content;
  const name = content.author_name?.trim() ?? '';
  const title = content.author_title?.trim() ?? '';
  const bio = content.author_bio?.trim() ?? '';
  const url = linkHref(content.author_url);
  const avatar = content.author_avatar?.filename?.trim() ?? '';
  const avatarAlt = content.author_avatar?.alt?.trim() || name || 'Avatar de l’auteur';
  if (!name && !title && !url && !bio && !avatar) return null;

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');

  return {
    name,
    title,
    bio,
    url,
    external: /^https?:\/\//i.test(url),
    initials,
    avatar,
    avatarAlt,
  };
}

export async function fetchBlogArticles(): Promise<BlogArticle[]> {
  const api = getStoryblokApi();
  const version = isPreview() ? 'draft' : 'published';
  const stories: BlogArticle[] = [];

  for (let page = 1; ; page += 1) {
    const { data } = await api.get('cdn/stories', {
      version,
      token: import.meta.env.STORYBLOK_TOKEN,
      starts_with: 'blog/',
      per_page: 100,
      page,
    });
    const batch = (data.stories ?? []) as BlogArticle[];
    stories.push(...batch.filter((story) => story.content?.component === 'blog_article'));
    if (batch.length < 100) break;
  }

  return stories.sort((a, b) => articleTimestamp(b) - articleTimestamp(a));
}

export async function fetchBlogArticle(slug: string): Promise<BlogArticle> {
  const cleaned = slug.replace(/^\/+|\/+$/g, '');
  const fullSlug = cleaned.startsWith('blog/') ? cleaned : `blog/${cleaned}`;
  const api = getStoryblokApi();

  const { data } = await api.get(`cdn/stories/${fullSlug}`, {
    version: isPreview() ? 'draft' : 'published',
    token: import.meta.env.STORYBLOK_TOKEN,
  });
  const story = data.story as BlogArticle | undefined;
  if (!story || story.content?.component !== 'blog_article') {
    throw new Error(`Blog article not found: ${fullSlug}`);
  }
  return story;
}

export function buildArticleSchema(article: BlogArticle, url: string): string {
  const content = article.content;
  const title = content.title?.trim() || article.name || 'Article';
  const description =
    content.excerpt?.trim() ||
    articleBodyText(content.body).replace(/\s+/g, ' ').trim().slice(0, 160);
  const cover = content.cover?.filename?.trim();
  const datePublished = parseDateParts(articleDateSource(article))?.date.toISOString();
  const dateModified = parseDateParts(article.updated_at)?.date.toISOString() || datePublished;
  const author = articleAuthor(article);

  const origin = (() => {
    try {
      return new URL(url).origin;
    } catch {
      return undefined;
    }
  })();

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'BlogPosting',
      '@id': `${url}#article`,
      headline: title,
      description,
      ...(datePublished ? { datePublished } : {}),
      ...(dateModified ? { dateModified } : {}),
      ...(cover ? { image: cover } : {}),
      ...(author?.name
        ? {
            author: {
              '@type': 'Person',
              name: author.name,
              ...(author.title ? { jobTitle: author.title } : {}),
              ...(author.url ? { url: author.url } : {}),
              ...(author.avatar ? { image: author.avatar } : {}),
            },
          }
        : {}),
      publisher: {
        '@type': 'Organization',
        name: 'Pragma',
        ...(origin ? { url: origin } : {}),
      },
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      inLanguage: 'fr-FR',
    },
  ];

  const faqItems = (content.faq_items ?? []).filter(
    (item) => item.question?.trim() && richTextText(item.answer).trim()
  );
  if (faqItems.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      mainEntity: faqItems.map((item) => ({
        '@type': 'Question',
        name: item.question!.trim(),
        acceptedAnswer: {
          '@type': 'Answer',
          text: richTextText(item.answer).replace(/\s+/g, ' ').trim(),
        },
      })),
    });
  }

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(
    /</g,
    '\\u003c'
  );
}

function normalizeSchema(value?: string | null): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return '';
  const match = trimmed.match(/^<script[^>]*>([\s\S]*?)<\/script>$/i);
  return match ? match[1].trim() : trimmed;
}

/** SEO overrides from Storyblok, with article-title/excerpt/cover fallbacks. */
export function articleSeo(article: BlogArticle, url: string): BlogSeo {
  const content = article.content;
  const title = content.title?.trim() || article.name || 'Article';
  const excerpt = content.excerpt?.trim() ?? '';
  const cover = content.cover ?? null;

  const description =
    content.meta_description?.trim() ||
    excerpt ||
    articleBodyText(content.body).replace(/\s+/g, ' ').trim().slice(0, 160);

  const customOgImage = content.og_image?.filename?.trim();
  const ogImage = customOgImage || cover?.filename?.trim() || null;
  const ogImageAlt = content.og_image?.alt?.trim() || cover?.alt?.trim() || title;

  return {
    title: content.seo_title?.trim() || `${title} — Blog Pragma`,
    description,
    canonical: linkHref(content.canonical) || null,
    robots: content.robots?.trim() || 'all',
    ogImage,
    ogImageAlt,
    schema: normalizeSchema(content.schema) || buildArticleSchema(article, url),
  };
}
