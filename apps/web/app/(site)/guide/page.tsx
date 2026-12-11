import type { Metadata } from 'next';
import Link from 'next/link';
import { ExportSteps, PROVIDERS } from '@/components/ExportSteps';
import { Faq } from '@/components/Faq';
import { Icon } from '@/components/Icon';

export const metadata: Metadata = {
  title: 'Get your export',
  description: 'Where ChatGPT and Claude hide the data export, how long the email takes, and what to do when something goes wrong.',
  alternates: { canonical: '/guide' },
};

const TROUBLE = [
  { q: 'The email never came.', a: <>Check spam and promotions first. Claude usually sends it within minutes. OpenAI says a ChatGPT export can take up to 7 days, and asking again while one is pending doesn’t speed it up.</> },
  { q: 'The download link has expired.', a: <>Both links work for 24 hours, and Claude’s sometimes only once. Request a new export the same way, then download it right away.</> },
  { q: 'My Mac unzipped it into a folder.', a: <>Drop the whole folder on the page. Wraipped finds conversations.json (and the numbered files from big ChatGPT accounts) inside it.</> },
  { q: '“That doesn’t look like an export.”', a: <>Use the zip from the email, not chat.html or a single file from inside it. If you only have the JSON, drop conversations.json (plus users.json for Claude).</> },
  { q: 'I have years of chats. Which year do I get?', a: <>The most recent calendar year in your export. Made your export in early January, with fewer than 21 days of chats in the new year? Then you get the year before.</> },
  { q: 'There’s no sound.', a: <>Check that the tab isn’t muted and the volume is up. On an iPhone, flip the silent switch off. You can also press Play without sound and add music in the app you post to.</> },
  { q: 'The video won’t upload to Instagram or TikTok.', a: <>Make it in Chrome or Edge on a Mac or Windows laptop: those write MP4 with AAC sound, which every app accepts. The done screen tells you when a file has Opus sound instead. Use the Story HD size for Instagram and TikTok, and the chat size for WhatsApp and Discord.</> },
  { q: 'I’m on ChatGPT Business or Enterprise.', a: <>Self-service export isn’t available in those workspaces. Ask your workspace owner, or use a personal account’s export.</> },
];

export default function GuidePage() {
  return (
    <>
      <section className="mx-auto max-w-[1280px] px-6 pb-16 pt-16 lg:px-10">
        <p className="kicker">Get your export</p>
        <h1 className="display mt-5 max-w-[14ch] text-[clamp(52px,7vw,112px)]">Three clicks and an email.</h1>
        <p className="lede mt-6 max-w-[44ch] text-xl text-ink/75">Every AI app lets you download your own chats. Ask for the export, wait for the email, download the zip, and drop it on <Link href="/make" className="link">wraipped.com/make</Link>. Use a laptop or desktop: the buttons aren’t in every phone app.</p>
      </section>

      <section className="mx-auto grid max-w-[1280px] gap-6 px-6 pb-24 lg:grid-cols-2 lg:px-10">
        {PROVIDERS.map(p => (
          <article key={p.id} id={p.id} className="flex scroll-mt-24 flex-col gap-6 rounded-[var(--radius-box)] bg-base-200 p-10">
            <div className="flex items-center gap-3"><Icon name="chat" size={30} /><h2 className="text-4xl font-semibold tracking-[-0.04em]">{p.name}</h2></div>
            <ExportSteps id={p.id} />
          </article>
        ))}
      </section>

      <section className="bg-ink text-paper">
        <div className="mx-auto grid max-w-[1280px] items-center gap-10 px-6 py-20 lg:grid-cols-[1.2fr_0.8fr] lg:px-10">
          <div className="flex flex-col gap-5">
            <h2 className="display text-[clamp(40px,5vw,72px)]">Got the zip?</h2>
            <p className="lede max-w-[40ch] text-xl text-paper/70">Drop it on the make page. Have both? Drop both zips at once and they become one year.</p>
          </div>
          <div className="flex flex-wrap gap-4 lg:justify-end">
            <Link href="/make" className="btn btn-lg rounded-full border-0 bg-lime px-8 text-ink hover:bg-paper">Make yours <Icon name="arrow-right" size={20} /></Link>
            <Link href="/claude" className="btn btn-lg btn-ghost rounded-full px-6 text-paper hover:bg-paper/10">Or use Claude</Link>
          </div>
        </div>
      </section>

      <section id="trouble" className="mx-auto grid max-w-[1280px] scroll-mt-20 gap-12 px-6 py-24 lg:grid-cols-[0.8fr_1.2fr] lg:px-10">
        <h2 className="display text-[clamp(40px,5vw,72px)]">When it doesn’t work.</h2>
        <Faq items={TROUBLE} />
      </section>
    </>
  );
}
