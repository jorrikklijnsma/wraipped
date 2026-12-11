import type { Metadata, Viewport } from 'next';
import '@fontsource/unbounded/latin-800.css';
import '@fontsource/inter-tight/latin-400.css';
import '@fontsource/inter-tight/latin-600.css';
import '@fontsource/geist-mono/latin-400.css';
import '@wraipped/player/style.css';
import './globals.css';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name}: your year with AI, read between the lines`, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  authors: [{ name: SITE.author.name, url: SITE.author.url }],
  keywords: ['AI wrapped', 'ChatGPT wrapped', 'Claude wrapped', 'year in review', 'ChatGPT stats', 'Claude Code plugin'],
  openGraph: { type: 'website', siteName: SITE.name, url: SITE.url, title: `${SITE.name}: your year with AI`, description: SITE.description },
  twitter: { card: 'summary_large_image', title: `${SITE.name}: your year with AI`, description: SITE.description },
  alternates: { canonical: '/' },
};

export const viewport: Viewport = { themeColor: '#e2dcce', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="wraipped">
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
