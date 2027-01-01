import { getCollection, type CollectionEntry } from 'astro:content';
import { publications } from './publications';
import { paperImpact } from './impact';

export type BlogEntry = CollectionEntry<'blog'>;
export type PublicationItem = (typeof publications)[number];

export interface SeriesOutlinePart {
  part: number;
  label: string;
}

export interface SeriesContext {
  id: string;
  title: string;
  part: number;
  total: number;
  repoUrl?: string;
  repoLabel?: string;
  items: Array<{
    part: number;
    label: string;
    href?: string;
    isCurrent: boolean;
  }>;
  prev?: EnrichedBlogPost;
  next?: EnrichedBlogPost;
  nextPlannedLabel?: string;
}

const SERIES_OUTLINES: Record<string, SeriesOutlinePart[]> = {
  'vllm-goodput-playbook': [
    { part: 1, label: 'Why Throughput Lies & Baseline Diagnosis' },
    { part: 2, label: 'Single-Node Tuning & Engine Upgrades' },
    { part: 3, label: 'Multi-GPU Parallelism Traps on PCIe' },
    { part: 4, label: 'Disaggregated Prefill/Decode Reality Check' },
    { part: 5, label: 'Soft Context-Length Routing with llm-d' },
    { part: 6, label: 'Production Waterfall, Soak & Physics Ceiling' },
  ],
};

export interface EnrichedBlogPost {
  entry: BlogEntry;
  slug: string;
  href: string;
  readingMinutes: number;
  paper?: PublicationItem;
  citations?: { count: number; url: string; title: string };
}

export function getSeriesContext(
  post: EnrichedBlogPost,
  allPosts: EnrichedBlogPost[],
): SeriesContext | undefined {
  const series = post.entry.data.series;
  if (!series) return undefined;

  const publishedByPart = new Map<number, EnrichedBlogPost>();
  for (const candidate of allPosts) {
    if (candidate.entry.data.series?.id === series.id) {
      publishedByPart.set(candidate.entry.data.series.part, candidate);
    }
  }

  const outline = SERIES_OUTLINES[series.id];
  const items: SeriesContext['items'] = [];
  for (let part = 1; part <= series.total; part += 1) {
    const published = publishedByPart.get(part);
    const planned = outline?.find((item) => item.part === part);
    items.push({
      part,
      label: planned?.label ?? published?.entry.data.title ?? `Part ${part}`,
      href: published?.href,
      isCurrent: part === series.part,
    });
  }

  const prev = publishedByPart.get(series.part - 1);
  const next = publishedByPart.get(series.part + 1);
  const nextPlannedLabel = !next
    ? outline?.find((item) => item.part === series.part + 1)?.label
    : undefined;

  return {
    id: series.id,
    title: series.title,
    part: series.part,
    total: series.total,
    repoUrl: series.repoUrl,
    repoLabel: series.repoLabel,
    items,
    prev,
    next,
    nextPlannedLabel,
  };
}

export function readingMinutes(body: string | undefined): number {
  if (!body) return 1;
  const words = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#>*_`[\]()-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

export async function getBlogPosts(): Promise<EnrichedBlogPost[]> {
  const entries = await getCollection('blog');
  return entries
    .map((entry) => {
      let paper: PublicationItem | undefined;
      if (entry.data.paperId) {
        paper = publications.find((item) => item.id === entry.data.paperId);
        if (!paper) {
          throw new Error(
            `Blog post "${entry.id}" references unknown paperId "${entry.data.paperId}"`,
          );
        }
      }
      const citations = paper ? paperImpact(paper.id) : undefined;
      return {
        entry,
        slug: entry.id,
        href: `/blog/${entry.id}/`,
        readingMinutes: readingMinutes(entry.body),
        paper,
        citations,
      };
    })
    .sort((a, b) => {
      const byDate = b.entry.data.publishedAt.localeCompare(
        a.entry.data.publishedAt,
      );
      if (byDate !== 0) return byDate;
      const byCitations = (b.citations?.count ?? 0) - (a.citations?.count ?? 0);
      if (byCitations !== 0) return byCitations;
      return a.entry.data.title.localeCompare(b.entry.data.title);
    });
}

export async function getPostByPaperId(): Promise<
  Map<string, EnrichedBlogPost>
> {
  const posts = await getBlogPosts();
  return new Map(
    posts
      .filter(
        (post): post is EnrichedBlogPost & { paper: PublicationItem } =>
          !!post.paper,
      )
      .map((post) => [post.paper.id, post]),
  );
}
