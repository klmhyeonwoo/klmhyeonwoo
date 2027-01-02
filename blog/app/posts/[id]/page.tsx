import matter from "gray-matter";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PostArticle } from "@/components/post-article";
import { getCachedPosts } from "@/lib/post-cache";
import { getPost } from "@/lib/posts";
import { getProfile } from "@/lib/profile";
import Link from "next/link";
import { articleDates, breadcrumbs, canonicalPostId, seoDescription } from "@/lib/seo";
import { feedTypes } from "@/lib/seo-site";
import { absoluteUrl } from "@/lib/site-url";

// Public articles are prerendered at build and only change through a new
// deployment (publishing commits to GitHub), so never regenerate them on a timer.
// Hourly regeneration re-ran MDX + syntax highlighting and burned Active CPU.
export const revalidate = false;
type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  const source = getPost(id);
  if (!source) return {};

  const { data, content } = matter(source);
  if (data.private === true) {
    return {
      title: "비공개 글",
      description: "비공개 글입니다.",
      robots: { index: false, follow: false, nocache: true, noarchive: true, nosnippet: true },
    };
  }

  const canonicalId = canonicalPostId(id);
  const post = (await getCachedPosts()).find((item) => item.id === canonicalId);
  const profile = getProfile();
  const title = post?.title.trim() || String(data.title ?? "").trim() || "아티클";
  const description = seoDescription(content, post?.description ?? data.description) || title;
  const canonical = absoluteUrl(`/posts/${canonicalId}`);
  const { publishedTime, modifiedTime } = articleDates(post ?? data);
  // Social platforms cache OG images aggressively. Tie the image URL to the
  // last published revision so an edited title or description gets a fresh
  // share preview without weakening the image route's own caching.
  const image = `${canonical}/opengraph-image?v=sheep1-${encodeURIComponent(modifiedTime ?? title)}`;
  const keywords = [post?.category, post?.series].filter((value): value is string => Boolean(value));

  return {
    title,
    description,
    authors: [{ name: profile.name, url: absoluteUrl("/profile") }],
    alternates: { canonical, types: feedTypes },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
    },
    openGraph: {
      type: "article",
      locale: "ko_KR",
      title,
      description,
      url: canonical,
      siteName: "wavy studio",
      publishedTime,
      modifiedTime,
      authors: [absoluteUrl("/profile")],
      section: post?.category,
      tags: keywords,
      images: [{ url: image, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [{ url: image, alt: title }],
    },
  };
}

export async function generateStaticParams() {
  return (await getCachedPosts()).map(({ id }) => ({ id }));
}

export default async function PostPage({ params }: { params: Params }) {
  const { id } = await params;
  const source = getPost(id);
  if (!source) notFound();
  if (matter(source).data.private === true) redirect(`/private-posts/${encodeURIComponent(id)}`);
  const post = (await getCachedPosts()).find((item) => item.id === id);
  const series = post?.seriesId && post.series ? { name: post.series, path: `/series/${post.seriesId}` } : null;
  const trail = post && canonicalPostId(id) === id ? breadcrumbs([
    ...(series ? [{ name: "아티클 시리즈", path: "/series" }, series] : []),
    { name: post.title, path: `/posts/${id}` },
  ]) : null;
  return <>
    {trail && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(trail).replace(/</g, "\\u003c") }} />}
    <PostArticle id={id} source={source} />
    {series && <nav className="article-shell" aria-label="시리즈 탐색">
      <Link className="series-back" prefetch={false} href={series.path}>{series.name} 시리즈 더 보기</Link>
    </nav>}
  </>;
}
