import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://patmus-quays.vercel.app";
  const now = new Date();
  return [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: "daily", priority: 1.0 },
    { url: `${baseUrl}/shop`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${baseUrl}/apply/seller`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: `${baseUrl}/apply/wholesaler`, lastModified: now, changeFrequency: "weekly", priority: 0.85 },
    { url: `${baseUrl}/track`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${baseUrl}/signup`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/login`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];
}
