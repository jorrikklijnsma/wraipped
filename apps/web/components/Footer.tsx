import Link from 'next/link';
import { SITE } from '@/lib/site';
import { Wordmark } from './Wordmark';

export function Footer() {
  return (
    <footer className="bg-ink text-paper">
      <div className="mx-auto grid max-w-[1280px] gap-12 px-6 py-16 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-10">
        <div className="flex flex-col gap-5">
          <Wordmark className="w-[220px]" />
          <p className="max-w-[34ch] text-paper/70">{SITE.description}</p>
        </div>
        <FooterCol title="Make" links={[['/make', 'Make yours'], ['/demo', 'Watch an example'], ['/guide', 'Get your export']]} />
        <FooterCol title="Claude" links={[['/claude', 'Claude app and Claude Code'], ['/claude#plugin', 'Plugin install'], ['/claude#kit', 'Claude Code kit']]} />
        <FooterCol title="About" links={[['/privacy', 'Privacy'], [SITE.github, 'Source on GitHub'], [SITE.author.url, `Made by ${SITE.author.name}`]]} />
      </div>
      <div className="mx-auto flex max-w-[1280px] flex-wrap justify-between gap-4 border-t border-paper/15 px-6 py-6 text-paper/55 lg:px-10">
        <p className="kicker">Not affiliated with OpenAI, Anthropic or Spotify.</p>
        <p className="kicker">MIT licensed · {new Date().getFullYear()}</p>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="kicker text-paper/50">{title}</h2>
      {links.map(([href, label]) => href.startsWith('http')
        ? <a key={href} href={href} className="hover:underline underline-offset-4" rel="noopener">{label}</a>
        : <Link key={href} href={href} className="hover:underline underline-offset-4">{label}</Link>)}
    </div>
  );
}
