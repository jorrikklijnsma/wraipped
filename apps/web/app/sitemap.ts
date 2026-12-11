import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['', '/make', '/demo', '/guide', '/claude', '/privacy'].map((path, i) => ({
    url: `${SITE.url}${path}`,
    changeFrequency: 'monthly',
    priority: i === 0 ? 1 : 0.7,
  }));
}
