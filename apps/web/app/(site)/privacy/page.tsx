import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'Wraipped reads your export in your browser. No uploads, no account, no cookies, no analytics.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <article className="mx-auto flex max-w-[760px] flex-col gap-6 px-6 pb-28 pt-16 text-lg leading-relaxed [&_h2]:mt-8 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:tracking-[-0.02em]">
      <p className="kicker">Privacy</p>
      <h1 className="display text-[clamp(48px,6vw,88px)]">We never see your chats.</h1>
      <p className="lede text-xl">Short version: wraipped.com is a static website. It has no server that could receive your export, no account system, no cookies, no analytics and no third-party scripts.</p>

      <h2>Your export</h2>
      <p>When you drop a zip on <Link href="/make" className="link">the make page</Link>, your browser opens it on your computer. A background script (a Web Worker in the same tab) counts your messages, words and hours. The result lives in the tab’s memory. Close the tab and it is gone. Nothing is stored and nothing is sent.</p>

      <h2>Your video and images</h2>
      <p>The MP4 and the page images are drawn and encoded by your browser and saved to your downloads folder. When you press Share on a phone, your phone’s own share sheet takes over; Wraipped is not involved after that.</p>

      <h2>What the server does see</h2>
      <p>The site is hosted on Vercel. Like any web host, Vercel handles the requests for the pages, fonts and scripts, which includes your IP address and browser, and keeps standard logs for running the service. See <a href="https://vercel.com/legal/privacy-policy" className="link">Vercel’s privacy policy</a>. Wraipped adds no tracking of its own.</p>

      <h2>The Claude versions</h2>
      <p>The Claude Code plugin and kit run the Wraipped CLI on your computer: the plugin downloads it once from npm, the kit has it inside. The CLI keeps a working copy of your chats in a .wraipped folder where you ran it, until you ask Claude to clean up or delete the folder. Claude only sees the counts and chat titles the CLI prints, and those reach Anthropic as part of your Claude conversation. In the Claude app, the export you attach is uploaded to that chat under your Claude account, like any other attachment. Details on <Link href="/claude" className="link">the Claude page</Link>.</p>

      <h2>Check it yourself</h2>
      <p>Open your browser’s developer tools, go to the Network tab and drop your export: no request carries it. Or read the code on <a href={SITE.github} className="link">GitHub</a>.</p>

      <h2>Contact</h2>
      <p>Questions go to <a href={SITE.author.url} className="link">{SITE.author.name}</a> or a GitHub issue.</p>
    </article>
  );
}
