import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/agent", "/pay", "/receipt", "/api", "/unsubscribe", "/alerts"],
    },
    sitemap: "https://fut-homes.name.ng/sitemap.xml",
  };
}
