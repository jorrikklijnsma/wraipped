import Link from 'next/link';
import { Lines } from '@/components/Lines';

export default function NotFound() {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-ink px-6 text-paper">
      <Lines className="absolute inset-0 h-full w-full opacity-20" />
      <div className="relative flex flex-col items-center gap-6 text-center">
        <p className="kicker text-paper/60">404</p>
        <h1 className="display text-[clamp(48px,7vw,104px)]">Nothing between these lines.</h1>
        <Link href="/" className="btn rounded-full border-0 bg-lime px-8 text-ink hover:bg-paper">Back to Wraipped</Link>
      </div>
    </main>
  );
}
