import Image from 'next/image';
import Link from 'next/link';
import { Faq } from '@/components/Faq';
import { Icon, type IconName } from '@/components/Icon';
import { Lines } from '@/components/Lines';
import { PAGES } from '@/lib/pages';
import { SITE } from '@/lib/site';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'mail', title: 'Ask for your export', text: 'ChatGPT and Claude both email you a zip with every chat. It takes three clicks in Settings.' },
  { icon: 'drop', title: 'Drop the zip here', text: 'Your browser opens it on your own computer. Nothing is uploaded, there is no server to upload to.' },
  { icon: 'play', title: 'Watch your year', text: '13 pages with their own soundtrack. You click to go on, so every number gets the time it needs.' },
  { icon: 'story', title: 'Post the video', text: 'A 9:16 MP4 sized for Stories, Reels and TikTok, or a small one that fits WhatsApp and Discord.' },
];

const PRIVACY: { icon: IconName; title: string; text: string }[] = [
  { icon: 'laptop', title: 'Read on your device', text: 'The zip is opened with JavaScript in your browser tab. Close the tab and it is gone.' },
  { icon: 'no-track', title: 'No account, no tracking', text: 'No sign-up, no cookies, no analytics, no third-party scripts. Fonts are served from this site.' },
  { icon: 'story', title: 'Video made locally', text: 'Your browser renders and encodes the MP4 frame by frame. It goes to your downloads folder, nowhere else.' },
  { icon: 'code', title: 'Open source', text: 'Every line is on GitHub under the MIT license. Read it, fork it, run it yourself.' },
];

const SPECS = [
  { name: 'Story video, HD', size: '1080 × 1920 · 9:16', file: 'MP4, H.264 and AAC, 55 s, about 36 MB', where: 'Instagram Stories and Reels, TikTok, YouTube Shorts, LinkedIn, X' },
  { name: 'Story video, chat size', size: '720 × 1280 · 9:16', file: 'MP4, H.264, under 9.6 MB (540 × 960 when it must)', where: 'WhatsApp, Discord, Telegram, iMessage, Slack' },
  { name: 'Page image', size: '1080 × 1920 · 9:16', file: 'PNG of the page you are on', where: 'Any story or feed, or your group chat' },
];

const FAQ = [
  { q: 'Which AI apps work?', a: <>ChatGPT and Claude, from their official data export. Drop both zips at once to see them as one year. Gemini, Copilot and Grok are on the roadmap.</> },
  { q: 'Is it really private?', a: <>Yes. wraipped.com is a static site: there is no backend that could receive your file. The zip is read by your browser, the numbers are counted in your browser, and the video is encoded in your browser. You can check it in your browser’s network tab, or read the code on <a className="link" href={SITE.github}>GitHub</a>.</> },
  { q: 'Do I need a laptop?', a: <>It works best on one: the export arrives by email as a big zip, and the video renders faster on a laptop. Phones work too, as long as you can get the zip into the browser.</> },
  { q: 'What do the lines mean?', a: <>There are 52 of them, one for every week of your year. They bend into your numbers, swell in your busiest weeks and go thin when you took a break.</> },
  { q: 'Can I change the words or add my own facts?', a: <>On the website the story is written from your numbers. With Claude, it goes further: Claude reads your chat titles, finds two or three facts only you have and writes them into your story. See <Link className="link" href="/claude">Wraipped with Claude</Link>.</> },
  { q: 'Which browser makes the best video?', a: <>Chrome or Edge on a Mac or Windows laptop. They write the MP4 with AAC sound, which every app accepts. Some browsers (Firefox, anything on Linux) write Opus sound, which Instagram and iPhones may refuse. The page tells you when that happens.</> },
  { q: 'What does it cost?', a: <>Nothing. No account, and no watermark beyond a small wraipped.com line at the bottom of the video.</> },
];

export default function Home() {
  return (
    <>
      {/* ---------- hero ---------- */}
      <section className="mx-auto grid max-w-[1280px] items-center gap-12 px-6 pb-20 pt-14 lg:grid-cols-[1.15fr_0.85fr] lg:px-10 lg:pt-20">
        <div className="flex flex-col items-start gap-7">
          <p className="kicker">Your 2026 with AI</p>
          <h1 className="display text-[clamp(56px,8.4vw,132px)]">Read between the lines.</h1>
          <p className="lede max-w-[34ch] text-[clamp(20px,1.8vw,26px)]">
            Drop your ChatGPT or Claude export. Get your year as a 13-page story with its own soundtrack, and a video to post.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/make" className="btn btn-primary btn-lg rounded-full px-8">Make yours <Icon name="arrow-right" size={20} /></Link>
            <Link href="/demo" className="btn btn-ghost btn-lg rounded-full px-6"><Icon name="play" size={20} /> Watch an example</Link>
          </div>
          <p className="kicker text-ink/60">Free · No account · Never uploaded · Open source</p>
        </div>
        <div className="relative mx-auto w-full max-w-[380px]">
          <video
            className="aspect-[9/16] w-full rounded-[22px] bg-ink shadow-[0_40px_90px_rgba(0,0,0,.28)]"
            src="/demo/hero.mp4" poster="/demo/hero.jpg" autoPlay muted loop playsInline preload="metadata"
            aria-label="An example Wraipped story: lines bending into numbers, page after page"
          />
          <p className="kicker mt-4 text-center text-ink/55">Example year · sound off</p>
        </div>
      </section>

      {/* ---------- how it works ---------- */}
      <section className="border-t border-ink/15">
        <div className="mx-auto max-w-[1280px] px-6 py-24 lg:px-10">
          <h2 className="display max-w-[16ch] text-[clamp(40px,5vw,72px)]">Four steps, about five minutes of your time.</h2>
          <ol className="mt-14 grid gap-10 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex flex-col gap-4 border-t-[3px] border-ink pt-6">
                <div className="flex items-center justify-between"><Icon name={s.icon} size={32} /><span className="kicker">0{i + 1}</span></div>
                <h3 className="text-2xl font-semibold tracking-[-0.03em]">{s.title}</h3>
                <p className="text-lg text-ink/75">{s.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-12 text-lg">No export yet? <Link href="/guide" className="link">Here is where to find it</Link>.</p>
        </div>
      </section>

      {/* ---------- what's inside ---------- */}
      <section className="bg-ink text-paper">
        <div className="mx-auto max-w-[1280px] px-6 pt-24 lg:px-10">
          <p className="kicker text-paper/60">What’s inside</p>
          <h2 className="display mt-5 max-w-[18ch] text-[clamp(40px,5vw,72px)]">One line per week. Every page bends them a new way.</h2>
          <p className="lede mt-6 max-w-[46ch] text-xl text-paper/70">Totals for the people who love numbers, and the stuff you’ll screenshot: your 1 AM habit, how often you said thank you, the word you can’t stop typing.</p>
        </div>
        <ul className="mt-14 flex snap-x scroll-px-6 gap-5 overflow-x-auto px-6 pb-24 lg:scroll-px-10 lg:px-10 [scrollbar-width:thin]">
          {PAGES.map(p => (
            <li key={p.file} className="w-[220px] shrink-0 snap-start lg:w-[250px]">
              <Image src={`/pages/${p.file}`} alt={p.alt} width={540} height={960} className="aspect-[9/16] w-full rounded-[14px] bg-paper/10" />
              <p className="mt-3 font-semibold tracking-[-0.02em]">{p.name}</p>
              <p className="text-sm text-paper/60">{p.note}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------- privacy ---------- */}
      <section id="privacy" className="mx-auto max-w-[1280px] px-6 py-24 lg:px-10">
        <div className="grid gap-14 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="flex flex-col gap-6">
            <Icon name="lock" size={40} />
            <h2 className="display text-[clamp(40px,5vw,72px)]">Your chats never leave your computer.</h2>
            <p className="lede text-xl text-ink/75">An AI export holds your most private conversations. So Wraipped was built to never see them.</p>
          </div>
          <ul className="grid gap-x-10 gap-y-12 sm:grid-cols-2">
            {PRIVACY.map(p => (
              <li key={p.title} className="flex flex-col gap-3">
                <Icon name={p.icon} size={28} />
                <h3 className="text-xl font-semibold tracking-[-0.02em]">{p.title}</h3>
                <p className="text-lg text-ink/75">{p.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- two ways ---------- */}
      <section className="border-t border-ink/15">
        <div className="mx-auto max-w-[1280px] px-6 py-24 lg:px-10">
          <h2 className="display max-w-[18ch] text-[clamp(40px,5vw,72px)]">Two ways to make it.</h2>
          <div className="mt-14 grid gap-6 lg:grid-cols-2">
            <article className="flex flex-col gap-5 rounded-[var(--radius-box)] bg-base-200 p-10">
              <Icon name="globe" size={36} />
              <h3 className="text-3xl font-semibold tracking-[-0.035em]">On this website</h3>
              <p className="text-lg text-ink/75">Drop the zip, watch your story, download the video. Nothing to install. The story is written from your numbers.</p>
              <Link href="/make" className="btn btn-primary mt-auto self-start rounded-full px-6">Make yours</Link>
            </article>
            <article className="flex flex-col gap-5 rounded-[var(--radius-box)] bg-ultra p-10 text-paper">
              <Icon name="spark" size={36} />
              <h3 className="text-3xl font-semibold tracking-[-0.035em]">With Claude</h3>
              <p className="text-lg text-paper/80">Claude reads your chat titles and counts, finds the facts only you have (“Chats about sourdough: 41”) and writes them into your story. In the Claude app as a skill, or in Claude Code as a plugin.</p>
              <Link href="/claude" className="btn mt-auto self-start rounded-full border-0 bg-paper px-6 text-ink hover:bg-lime">Set it up with Claude</Link>
            </article>
          </div>
        </div>
      </section>

      {/* ---------- made for posting ---------- */}
      <section className="bg-base-200">
        <div className="mx-auto grid max-w-[1280px] gap-14 px-6 py-24 lg:grid-cols-[0.8fr_1.2fr] lg:px-10">
          <div className="flex flex-col gap-6">
            <p className="kicker">Made for posting</p>
            <h2 className="display text-[clamp(40px,5vw,72px)]">Sized for every feed and every group chat.</h2>
            <p className="lede text-xl text-ink/75">Watch it on your laptop, post it from anywhere. The exports follow each platform’s format, so nothing gets cropped or squashed.</p>
          </div>
          <div className="flex flex-col">
            {SPECS.map(s => (
              <div key={s.name} className="grid gap-2 border-t border-ink/20 py-7 sm:grid-cols-[1fr_1.3fr]">
                <div>
                  <h3 className="text-xl font-semibold tracking-[-0.02em]">{s.name}</h3>
                  <p className="kicker mt-2 text-ink/60">{s.size}</p>
                </div>
                <div className="text-lg">
                  <p>{s.file}</p>
                  <p className="text-ink/65">{s.where}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- FAQ ---------- */}
      <section className="mx-auto grid max-w-[1280px] gap-12 px-6 py-24 lg:grid-cols-[0.8fr_1.2fr] lg:px-10">
        <h2 className="display text-[clamp(40px,5vw,72px)]">Questions.</h2>
        <Faq items={FAQ} />
      </section>

      {/* ---------- CTA ---------- */}
      <section className="relative overflow-hidden bg-lime">
        <Lines className="absolute inset-y-0 right-[-12%] hidden h-full w-[50%] text-ink/90 lg:block" lens="var(--color-ultra)" />
        <div className="relative mx-auto flex max-w-[1280px] flex-col items-start gap-8 px-6 py-28 lg:px-10">
          <h2 className="display max-w-[12ch] text-[clamp(48px,7vw,112px)]">Your year is already written.</h2>
          <Link href="/make" className="btn btn-primary btn-lg rounded-full px-8">Go read it <Icon name="arrow-right" size={20} /></Link>
        </div>
      </section>
    </>
  );
}
