import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/ykk", "/admin", "/manage", "/api/", "/private-posts/", "/posts/*/status"] },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
