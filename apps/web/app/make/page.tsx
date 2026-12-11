import type { Metadata } from 'next';
import { MakeApp } from '@/components/MakeApp';

export const metadata: Metadata = {
  title: 'Make yours',
  description: 'Drop your ChatGPT or Claude export and get your year as a story with a soundtrack. Read on your device, never uploaded.',
  alternates: { canonical: '/make' },
};

export default function MakePage() {
  return <MakeApp />;
}
