import { feedTypes, siteDescription } from "@/lib/seo-site";
import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { getCachedPosts } from "@/lib/post-cache";
import { getCategories } from "@/lib/posts";
import { getProfile } from "@/lib/profile";
import { HomeFeed } from "@/components/home-feed";
import { absoluteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: { absolute: "wavy studio | 현우의 개발과 일상 기록" },
  description: siteDescription,
  alternates: { canonical: "/", types: feedTypes },
  openGraph: { title: "wavy studio", description: siteDescription, url: "/", type: "website", images: [{ url: "/opengraph-image?v=sheep1", width: 1200, height: 630, alt: "wavy studio" }] },
  twitter: { card: "summary_large_image", title: "wavy studio", description: siteDescription, images: ["/opengraph-image?v=sheep1"] },
};

// The post index is already deployment-scoped. Do not wrap it in a second,
// time-based Data Cache entry which could survive a new publication.
export const revalidate = false;

export default async function HomePage() {
  const posts = await getCachedPosts(true);
  const categories = getCategories();
  const profile = getProfile();
  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "wavy studio",
    url: absoluteUrl("/"),
    description: siteDescription,
    author: { "@type": "Person", name: profile.name, url: absoluteUrl("/profile") },
  };

  return (
    <>
      <SiteHeader />
      <main className="kb-list-page" id="top">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteSchema).replace(/</g, "\\u003c") }} />
        <HomeFeed posts={posts} categories={categories} profile={profile} />
        <footer className="kb-footer"><div><p>© 2026 wavy studio</p><small>이 제작물은 네이버 나눔스퀘어 네오 글꼴을 사용하여 디자인되었습니다.</small></div></footer>
      </main>
    </>
  );
}
