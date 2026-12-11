'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Wrapped } from '@wraipped/core';
import { Experience } from './Experience';
import { ExportSteps, PROVIDERS } from './ExportSteps';
import { Icon } from './Icon';
import { Wordmark } from './Wordmark';

type State =
  | { kind: 'idle'; error?: string; warnings?: string[] }
  | { kind: 'reading'; count: number }
  | { kind: 'ready'; data: Wrapped; warnings: string[] };

/** Loads the player package (parser, synth, three.js) on first use. Cached by the browser after. */
const player = () => import('@wraipped/player');

/**
 * The generator. Desktop: export instructions on the left, one big drop target on the right.
 * The zip is parsed in a worker (/parse-worker.js, built by scripts/web-prebuild.mjs) and never leaves the tab.
 */
export function MakeApp() {
  const [state, setState] = useState<State>({ kind: 'idle' });
  const [tab, setTab] = useState(PROVIDERS[0].id);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Warm the cache while the visitor reads the steps.
  useEffect(() => { const t = setTimeout(() => void player(), 1500); return () => clearTimeout(t); }, []);

  const run = useCallback(async (all: File[]) => {
    const { wanted, parseInBackground } = await player();
    const files = all.filter(f => wanted(f, all.length === 1));
    if (!files.length) {
      setState({ kind: 'idle', error: 'That doesn’t look like an export. Drop the zip from the export email, or the conversations.json inside it.' });
      return;
    }
    setState({ kind: 'reading', count: 0 });
    try {
      const { wrapped, warnings } = await parseInBackground(files, '/parse-worker.js', n => setState({ kind: 'reading', count: n }));
      if (warnings.length) console.warn('Wraipped:', warnings);
      setState({ kind: 'ready', data: wrapped, warnings });
    } catch (err) {
      setState({ kind: 'idle', error: (err as Error).message });
    }
  }, []);

  // The whole window is a drop target, so nobody has to aim.
  useEffect(() => {
    if (state.kind === 'ready') return;
    const onOver = (e: DragEvent) => { e.preventDefault(); setOver(true); };
    const onLeave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); };
    const onDrop = async (e: DragEvent) => {
      e.preventDefault();
      setOver(false);
      if (!e.dataTransfer) return;
      const { filesFromDrop } = await player();
      void run(await filesFromDrop(e.dataTransfer));
    };
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [run, state.kind]);

  const another = useCallback(() => setState(s => ({ kind: 'idle', warnings: s.kind === 'ready' ? s.warnings : undefined })), []);

  if (state.kind === 'ready') return <Experience data={state.data} onAnother={another} />;

  const reading = state.kind === 'reading';
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between px-6 lg:px-10">
        <Link href="/" className="w-[132px]" aria-label="Wraipped home"><Wordmark /></Link>
        <Link href="/demo" className="kicker hover:underline underline-offset-4">Watch an example</Link>
      </header>

      {/* Phone: heading, drop zone, steps. Desktop: heading and steps left, drop zone right. */}
      <main className="mx-auto grid w-full max-w-[1280px] flex-1 content-center gap-x-12 gap-y-8 px-6 pb-16 pt-6 lg:grid-cols-[0.9fr_1.1fr] lg:grid-rows-[auto_auto] lg:px-10">
        <section className="flex flex-col gap-7 lg:col-start-1 lg:row-start-1">
          <p className="kicker">Make yours</p>
          <h1 className="display text-[clamp(52px,6.4vw,104px)]">Drop your export.</h1>
          <p className="lede max-w-[36ch] text-xl text-ink/75">The zip from your ChatGPT or Claude export email. Drop both to see them as one year.</p>
        </section>

        <section aria-live="polite" className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center">
          <label
            className={`group relative flex min-h-[360px] w-full cursor-pointer lg:aspect-[4/3] lg:min-h-0 flex-col items-center justify-center gap-5 overflow-hidden rounded-[28px] p-10 text-center transition-colors ${over ? 'bg-lime text-ink' : 'bg-ink text-paper'} ${reading ? 'pointer-events-none' : ''}`}
          >
            <span aria-hidden="true" className={`lines ${reading ? 'lines-drift' : ''} absolute inset-x-0 inset-y-[14%] opacity-[.13]`} />
            <input
              ref={input} type="file" accept=".zip,.json,application/zip,application/json" multiple className="sr-only"
              onChange={e => { const f = e.currentTarget.files; if (f?.length) void run([...f]); e.currentTarget.value = ''; }}
            />
            {reading ? (
              <>
                <span className="loading loading-ring loading-lg relative" />
                <span className="relative text-3xl font-semibold tracking-[-0.035em]">Reading your year…</span>
                <span className="kicker relative opacity-70">{state.count ? `${state.count.toLocaleString('en-US')} chats so far` : 'Opening the zip'}</span>
              </>
            ) : (
              <>
                <Icon name="drop" size={56} className="relative" />
                <span className="relative text-[clamp(28px,2.6vw,40px)] font-semibold tracking-[-0.04em]">{over ? 'Let go' : 'Drop the zip here'}</span>
                <span className="btn relative rounded-full border-0 bg-paper px-6 text-ink group-hover:bg-lime">or choose a file</span>
                <span className="kicker relative opacity-60">Read on this device · never uploaded</span>
              </>
            )}
          </label>
          {state.kind === 'idle' && state.error && (
            <div role="alert" className="alert alert-error mt-5 rounded-[var(--radius-box)]">
              <span>{state.error} <Link href="/guide#trouble" className="link">Help</Link></span>
            </div>
          )}
          {state.kind === 'idle' && state.warnings?.length ? (
            <ul className="mt-5 flex flex-col gap-1 font-mono text-sm text-ink/70">{state.warnings.map(w => <li key={w}>{w}</li>)}</ul>
          ) : null}
          <p className="mt-6 text-ink/70">
            Mac unzipped it into a folder? Drop the folder. Big export? Fine, only the chat files get read. <Link href="/guide" className="link">More help</Link>
          </p>
        </section>

        <section className="lg:col-start-1 lg:row-start-2">
          <div className="rounded-[var(--radius-box)] bg-base-200 p-7">
            <p className="font-semibold">No export yet? Ask for it now, it arrives by email.</p>
            <div role="tablist" aria-label="Export steps per app" className="tabs tabs-box mt-4 w-fit bg-base-300">
              {PROVIDERS.map(p => (
                <button key={p.id} role="tab" type="button" aria-selected={tab === p.id} className={`tab ${tab === p.id ? 'tab-active' : ''}`} onClick={() => setTab(p.id)}>{p.name}</button>
              ))}
            </div>
            <div role="tabpanel" className="mt-5"><ExportSteps id={tab} compact /></div>
          </div>
        </section>
      </main>
    </div>
  );
}
