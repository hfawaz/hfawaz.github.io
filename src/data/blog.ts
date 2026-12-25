import { getCollection, type CollectionEntry } from 'astro:content';
import { publications } from './publications';
import { paperImpact } from './impact';

export type BlogEntry = CollectionEntry<'blog'>;
export type PublicationItem = (typeof publications)[number];

export interface EnrichedBlogPost {
  entry: BlogEntry;
  slug: string;
  href: string;
  readingMinutes: number;
  paper?: PublicationItem;
  citations?: { count: number; url: string; title: string };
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
