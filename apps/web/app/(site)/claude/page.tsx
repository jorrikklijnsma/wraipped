import type { Metadata } from 'next';
import Link from 'next/link';
import { Faq } from '@/components/Faq';
import { Icon, type IconName } from '@/components/Icon';
import { SITE } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Wraipped with Claude',
  description: 'Let Claude find the facts only you have and write them into your Wraipped. A skill for the Claude app, a plugin for Claude Code, and a ready-made Claude Code folder.',
  alternates: { canonical: '/claude' },
};

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-[var(--radius-field)] bg-ink px-5 py-4 font-mono text-[15px] leading-relaxed text-paper"><code>{children}</code></pre>;
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[36px_1fr] gap-4">
      <span className="grid h-9 w-9 place-items-center rounded-full bg-ink font-mono text-sm text-paper">{n}</span>
      <div className="flex flex-col gap-3 pt-1 text-lg">{children}</div>
    </li>
  );
}

const WAYS: { id: string; icon: IconName; title: string; text: string }[] = [
  { id: 'app', icon: 'chat', title: 'Claude app', text: 'Upload one skill, attach your export in a chat. Works on claude.ai and Claude Desktop, any plan.' },
  { id: 'plugin', icon: 'plugin', title: 'Claude Code plugin', text: 'Two commands to install. Then “make my Wraipped” from any folder.' },
  { id: 'kit', icon: 'terminal', title: 'Claude Code kit', text: 'A ready-made folder. Put your exports in, open it in Claude Code, ask.' },
];

const FAQ = [
  { q: 'What does Claude see?', a: <>Counts and chat titles. The Wraipped CLI reads the export and answers questions like “how many of your messages mention sourdough, per month”. The skill tells Claude never to open the chats themselves, and it never needs to.</> },
  { q: 'Which facts does it skip?', a: <>Anything about health, money, relationships, work conflicts, legal matters or other people’s private lives, even when it is your biggest theme. Every number comes from a count Claude ran, never an estimate.</> },
  { q: 'Does my export go to Anthropic?', a: <>In Claude Code, no: the CLI runs on your computer and Claude only sees what the commands print. In the Claude app, the zip is uploaded to your chat like any attachment and opened in that chat’s sandbox, under your Claude account’s privacy settings. Prefer nothing leaves your laptop? Use the website or Claude Code.</> },
  { q: 'What do I get?', a: <>A single HTML file, wraipped-2026.html, with your story and soundtrack inside. Open it in Chrome, Edge or Safari. It has the same buttons as the website for the video and page images, and works offline.</> },
  { q: 'Does it need Node.js?', a: <>For Claude Code, yes: Node.js 18 or newer, from <a className="link" href="https://nodejs.org">nodejs.org</a>. The plugin runs the <a className="link" href="https://www.npmjs.com/package/wraipped">wraipped</a> CLI with npx, which downloads it once (under 1 MB); the kit has the CLI inside. The Claude app’s sandbox already has Node.</> },
];

export default function ClaudePage() {
  return (
    <>
      <section className="bg-ultra text-paper">
        <div className="mx-auto max-w-[1280px] px-6 pb-20 pt-16 lg:px-10">
          <p className="kicker text-paper/70">Wraipped with Claude</p>
          <h1 className="display mt-5 max-w-[13ch] text-[clamp(52px,7vw,112px)]">Let Claude read between the lines.</h1>
          <p className="lede mt-6 max-w-[46ch] text-xl text-paper/80">The website writes your story from numbers. Claude goes one step further: it scans your chat titles, counts what keeps coming back, and adds two or three facts that are only yours. “Chats about sourdough: 41. Bread is a personality.”</p>
          <ul className="mt-12 grid gap-4 md:grid-cols-3">
            {WAYS.map(w => (
              <li key={w.id}>
                <a href={`#${w.id}`} className="flex h-full flex-col gap-3 rounded-[var(--radius-box)] bg-paper/10 p-6 transition-colors hover:bg-paper/20">
                  <Icon name={w.icon} size={28} />
                  <span className="text-xl font-semibold tracking-[-0.02em]">{w.title}</span>
                  <span className="text-paper/75">{w.text}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="app" className="mx-auto grid max-w-[1280px] scroll-mt-20 gap-12 px-6 py-24 lg:grid-cols-[0.8fr_1.2fr] lg:px-10">
        <div className="flex flex-col gap-5">
          <Icon name="chat" size={36} />
          <h2 className="display text-[clamp(40px,4.6vw,64px)]">In the Claude app</h2>
          <p className="text-lg text-ink/75">claude.ai or Claude Desktop. Skills work on every plan, with code execution switched on.</p>
          <a href="/downloads/wraipped-skill.zip" download className="btn btn-primary self-start rounded-full px-6"><Icon name="download" size={20} /> Download the skill</a>
        </div>
        <ol className="flex flex-col gap-8">
          <Step n={1}><p>Download <span className="font-mono">wraipped-skill.zip</span>. Don’t unzip it.</p></Step>
          <Step n={2}><p>In Claude, open Settings › Capabilities and switch on Code execution and file creation (on Team and Enterprise an owner does this).</p></Step>
          <Step n={3}><p>Go to Customize › Skills, click +, then Create skill › Upload a skill, and pick the zip.</p></Step>
          <Step n={4}><p>Start a new chat (not inside a Project), attach your ChatGPT or Claude export zip and say:</p><Code>Make my Wraipped</Code></Step>
          <Step n={5}><p>Claude hands you <span className="font-mono">wraipped-2026.html</span>. Download it and open it in your browser.</p></Step>
        </ol>
      </section>

      <section id="plugin" className="border-t border-ink/15">
        <div className="mx-auto grid max-w-[1280px] scroll-mt-20 gap-12 px-6 py-24 lg:grid-cols-[0.8fr_1.2fr] lg:px-10">
          <div className="flex flex-col gap-5">
            <Icon name="plugin" size={36} />
            <h2 className="display text-[clamp(40px,4.6vw,64px)]">In Claude Code</h2>
            <p className="text-lg text-ink/75">A plugin from the Wraipped marketplace on GitHub. It finds the export in your Downloads, so most people never type a path. Needs Node.js 18 or newer.</p>
          </div>
          <ol className="flex flex-col gap-8">
            <Step n={1}><p>Add the marketplace and install the plugin, from your terminal:</p><Code>{`claude plugin marketplace add ${SITE.githubRepo}\nclaude plugin install wraipped@wraipped`}</Code><p className="text-ink/70">Or inside Claude Code: <span className="font-mono">/plugin marketplace add {SITE.githubRepo}</span>, then <span className="font-mono">/plugin install wraipped@wraipped</span>.</p></Step>
            <Step n={2}><p>Start Claude Code anywhere and ask:</p><Code>Make my Wraipped</Code><p className="text-ink/70">Or point it at a file: <span className="font-mono">/wraipped:make ~/Downloads/your-export.zip</span></p></Step>
            <Step n={3}><p>Your story opens in the browser as <span className="font-mono">wraipped-2026.html</span>. Ask for changes in plain words: “add a card about my coffee chats” or “make the persona line funnier”.</p></Step>
          </ol>
        </div>
      </section>

      <section id="kit" className="bg-base-200">
        <div className="mx-auto grid max-w-[1280px] scroll-mt-20 gap-12 px-6 py-24 lg:grid-cols-[0.8fr_1.2fr] lg:px-10">
          <div className="flex flex-col gap-5">
            <Icon name="terminal" size={36} />
            <h2 className="display text-[clamp(40px,4.6vw,64px)]">The Claude Code kit</h2>
            <p className="text-lg text-ink/75">No plugin install. A folder with the skill and instructions inside, for people who like to see every file.</p>
            <a href="/downloads/wraipped-claude-code-kit.zip" download className="btn btn-primary self-start rounded-full px-6"><Icon name="download" size={20} /> Download the kit</a>
          </div>
          <ol className="flex flex-col gap-8">
            <Step n={1}><p>Unzip the kit, or take the <span className="font-mono">claude-code-kit</span> folder from <a href={SITE.github} className="link">GitHub</a>.</p></Step>
            <Step n={2}><p>Put your export zips in its <span className="font-mono">exports</span> folder.</p></Step>
            <Step n={3}><p>Open the folder in Claude Code and ask:</p><Code>{'cd wraipped-claude-code-kit\nclaude "Make my Wraipped"'}</Code></Step>
          </ol>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1280px] gap-12 px-6 py-24 lg:grid-cols-[0.8fr_1.2fr] lg:px-10">
        <div className="flex flex-col gap-5">
          <h2 className="display text-[clamp(40px,5vw,72px)]">Good to know.</h2>
          <p className="text-lg text-ink/75">Rather not install anything? <Link href="/make" className="link">The website</Link> does everything except the personal facts.</p>
        </div>
        <Faq items={FAQ} />
      </section>
    </>
  );
}
