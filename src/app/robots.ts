import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://patmus-quays.vercel.app";
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/shop", "/apply/seller", "/apply/wholesaler", "/track"],
        disallow: ["/dashboard", "/api/", "/auth/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
