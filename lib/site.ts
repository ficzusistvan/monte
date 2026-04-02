/**
 * Canonical site URL for SEO (Open Graph, sitemap, JSON-LD).
 * Set `NEXT_PUBLIC_SITE_URL` in production, e.g. `https://your-domain.com`
 * (Vercel: add in Project → Settings → Environment Variables).
 */
export function getSiteUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, "")}`;
  return "http://localhost:3000";
}
