import { createHash } from "node:crypto";
import matter from "gray-matter";
import { postExcerpt } from "./post-excerpt";
import { postPublishedAtValue } from "./post-date";
import { getPost } from "./posts";
import { absoluteUrl } from "./site-url";
import { articleSummaries } from "./seo-summaries";

function concise(source: string) {
  const text = postExcerpt(source, Infinity)?.replace(/https?:\/\/\S+/g, "").replace(/\s+/g, " ").trim();
  if (!text || text.length <= 140) return text;
  const prefix = Array.from(text.slice(0, 280)).slice(0, 139).join("");
  const sentence = prefix.match(/^.{30,}[.!?。](?=\s|$)/u)?.[0];
  if (sentence) return sentence;
  const space = prefix.lastIndexOf(" ");
  return `${space > 90 ? prefix.slice(0, space) : prefix}…`;
}

export function seoDescription(content: string, description?: string) {
  const authored = typeof description === "string" && concise(description);
  if (authored) return authored;
  // The editorial summary is valid only for the reviewed body. If it changes,
  // fall back to the new prose rather than publishing stale search snippets.
  const key = createHash("sha256").update(content.trim()).digest("hex").slice(0, 16);
  return articleSummaries[key] ?? concise(content
    .replace(/^ {0,3}#{1,6}\s+.*$/gm, "")
    .replace(/^\s*(?:import |export |\||>\s*(?:원문|출처|참고)).*$/gm, "")
    .replace(/\\\n/g, " "));
}

// A migrated .env entry contains the entire submodule article. Keep both URLs
// accessible, but consolidate only while the bodies are identical and public.
export function canonicalPostId(id: string) {
  if (id !== "e20cfaa6-7059-4d29-8ac4-272c999d8b85") return id;
  const original = "bd123802-07fa-4b31-b280-307139aaf25c";
  const first = matter(getPost(original) ?? "");
  const second = matter(getPost(id) ?? "");
  return !first.data.private && !second.data.private && first.content.trim() && first.content.trim() === second.content.trim() ? original : id;
}

export function articleDates(data: { date?: unknown; publishedAt?: unknown; updatedAt?: unknown }) {
  const publishedTime = postPublishedAtValue(data.publishedAt) ?? postPublishedAtValue(data.date);
  const updated = postPublishedAtValue(data.updatedAt);
  const modifiedTime = updated && (!publishedTime || updated > publishedTime) ? updated : publishedTime;
  return { publishedTime, modifiedTime };
}

export function breadcrumbs(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ name: "wavy studio", path: "/" }, ...items].map(({ name, path }, index) => ({
      "@type": "ListItem", position: index + 1, name, item: absoluteUrl(path),
    })),
  };
}
