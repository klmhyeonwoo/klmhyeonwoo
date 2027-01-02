import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { SeriesWriteGate } from "@/components/series-admin-tools";
import { SeriesPostList } from "@/components/series-post-list";
import { SeriesMetadataEditor } from "@/components/series-metadata-editor";
import { getCachedPosts } from "@/lib/post-cache";
import { getSeries } from "@/lib/series";
import { breadcrumbs, canonicalPostId } from "@/lib/seo";
import { feedTypes } from "@/lib/seo-site";
import { absoluteUrl } from "@/lib/site-url";
import { cache } from "react";

export const revalidate = false;
type Props = { params: Promise<{ id: string }> };

export function generateStaticParams() {
  return getSeries().map(({ id }) => ({ id }));
}

const collection = cache(async (id: string) => {
  const series = getSeries().find((item) => item.id === id);
  if (!series) notFound();
  const posts = (await getCachedPosts()).filter((post) => post.seriesId === id);
  const items = posts.filter((post) => canonicalPostId(post.id) === post.id);
  const featured = items.slice(0, 2).map(({ title }) => `「${title}」`).join(", ");
  const description = series.description.trim().length >= 25
    ? series.description.trim().slice(0, 140)
    : featured ? `${series.name} 시리즈의 글 ${items.length}편. ${featured}` : series.name;
  return { series, posts, items, description, canonical: absoluteUrl(`/series/${id}`) };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { series, items, description, canonical } = await collection(id);
  const title = series.name;
  const image = { url: `${canonical}/opengraph-image?v=sheep1`, width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    alternates: { canonical, types: feedTypes },
    ...(items.length ? {} : { robots: { index: false, follow: true } }),
    openGraph: { title, description, url: canonical, locale: "ko_KR", siteName: "wavy studio", type: "website", images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export default async function SeriesDetailPage({ params }: Props) {
  const { id } = await params;
  const { series, posts, items, description, canonical } = await collection(id);
  const seriesSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: series.name,
    description,
    url: canonical,
    inLanguage: "ko-KR",
    breadcrumb: breadcrumbs([{ name: "아티클 시리즈", path: "/series" }, { name: series.name, path: `/series/${id}` }]),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((post, index) => ({
        "@type": "ListItem", position: index + 1, url: absoluteUrl(`/posts/${post.id}`), name: post.title,
      })),
    },
  };

  return <><SiteHeader /><main className="series-page series-detail">
    <Link className="series-back" href="/series">아티클 시리즈</Link>
    <header className="series-page-header">
      <p className="series-page-eyebrow">COLLECTION</p>
      <h1>{series.name}</h1>
      {series.description && <p>{series.description}</p>}
      <SeriesWriteGate seriesId={series.id} />
      <SeriesMetadataEditor series={series} />
    </header>
    {items.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(seriesSchema).replace(/</g, "\\u003c") }} />}
    <SeriesPostList posts={posts} />
  </main></>;
}
