import type { MetadataRoute } from "next";
import { getPosts, type PostMeta } from "@/lib/posts";
import { getSeries } from "@/lib/series";
import { articleDates, canonicalPostId } from "@/lib/seo";
import { absoluteUrl } from "@/lib/site-url";

function latest(posts: PostMeta[]) {
  return posts.map((post) => articleDates(post).modifiedTime).filter(Boolean).sort().at(-1);
}

export default function sitemap(): MetadataRoute.Sitemap {
  const posts = getPosts().filter((post) => canonicalPostId(post.id) === post.id);
  const series = getSeries().flatMap(({ id }) => {
    const items = posts.filter((post) => post.seriesId === id);
    return items.length ? [{ url: absoluteUrl(`/series/${id}`), lastModified: latest(items) }] : [];
  });

  // Omit lastmod for pages without an editorial date. A deployment is not an edit.
  return [
    { url: absoluteUrl("/"), lastModified: latest(posts.filter((post) => post.showInList)) },
    { url: absoluteUrl("/profile") },
    { url: absoluteUrl("/listening") },
    { url: absoluteUrl("/series"), lastModified: latest(posts.filter((post) => post.seriesId)) },
    ...series,
    ...posts.map((post) => ({ url: absoluteUrl(`/posts/${post.id}`), lastModified: articleDates(post).modifiedTime })),
  ];
}
