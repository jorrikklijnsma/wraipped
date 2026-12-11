import Link from 'next/link';
import { Wordmark } from './Wordmark';

const NAV = [
  { href: '/demo', label: 'Example' },
  { href: '/guide', label: 'Get your export' },
  { href: '/claude', label: 'With Claude' },
];

export function Header() {
  return (
    <header className="sticky top-0 z-30 border-b border-ink/10 bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center gap-8 px-6 lg:px-10">
        <Link href="/" className="w-[132px] shrink-0" aria-label="Wraipped home"><Wordmark /></Link>
        <nav aria-label="Main" className="ml-auto hidden items-center gap-7 md:flex">
          {NAV.map(n => <Link key={n.href} href={n.href} className="kicker hover:underline underline-offset-4">{n.label}</Link>)}
        </nav>
        <Link href="/make" className="btn btn-primary btn-sm ml-auto rounded-full px-5 md:ml-0">Make yours</Link>
      </div>
    </header>
  );
}
