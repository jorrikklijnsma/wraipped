import type { Metadata } from 'next';
import { DemoPlayer } from '@/components/DemoPlayer';

export const metadata: Metadata = {
  title: 'Watch an example',
  description: 'A made-up year with ChatGPT, played as a Wraipped story. Sound on.',
  alternates: { canonical: '/demo' },
};

export default function DemoPage() {
  return <DemoPlayer />;
}
