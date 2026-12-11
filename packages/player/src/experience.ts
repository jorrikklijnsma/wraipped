/**
 * The Wraipped experience around the story: a ready screen with one big play button, the player
 * with a side rail on desktop (pages, controls, downloads), full screen on phones, and the dialog
 * that makes the video. The website and the Claude plugin's HTML file both use this.
 */
import { fmt, type Wrapped } from '@wraipped/core';
import { estimateMB, exportSupport, exportVideo, PRESETS, renderCard, type Preset } from './export';
import { mountLive, type LiveHandle } from './live';

export interface ExperienceOptions {
  /** Shows "Use another file" and calls this. */
  onAnother?: () => void;
  /** Skip the ready screen and play silently from page n (screenshots, tests). */
  debug?: { start: number; freezeAt: number | null };
}

export interface ExperienceHandle {
  destroy(): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Canvas text needs the fonts before the first frame. */
export const fontsReady = () => Promise.race([
  Promise.all([document.fonts.load('800 100px Unbounded'), document.fonts.load('600 40px "Inter Tight"'), document.fonts.load('400 20px "Geist Mono"')]),
  new Promise(r => setTimeout(r, 3000)),
]);

/** Must run inside the click, or browsers keep the sound muted. */
function newAudio(): AudioContext | null {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AC();
    void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const canShareFile = (file: File) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

export function mountExperience(root: HTMLElement, data: Wrapped, opts: ExperienceOptions = {}): ExperienceHandle {
  root.classList.add('wx-root');
  let live: LiveHandle | null = null;
  const m = data.metrics;
  const support = exportSupport();

  /* ---------- ready ---------- */
  const showReady = () => {
    root.innerHTML = `
      <section class="wx-ready">
        <div class="wx-ready-copy">
          <small class="wx-kicker">WRAIPPED · ${data.year}</small>
          <h1>${data.name ? `${esc(data.name)}, your` : 'Your'} ${data.year} is ready.</h1>
          <p class="wx-lede">${fmt(m.conversations)} conversations over ${fmt(m.activeDays)} days. ${data.pages.length} pages, one soundtrack.</p>
          <button class="wx-play" type="button"><i aria-hidden="true"></i><span>Play</span></button>
          <p class="wx-hint">Sound on for the full thing. Click or press space to go on, hold to pause.</p>
          <div class="wx-row">
            <button class="wx-link wx-silent" type="button">Play without sound</button>
            ${opts.onAnother ? '<button class="wx-link wx-again" type="button">Use another file</button>' : ''}
          </div>
        </div>
        <div class="wx-ready-art" aria-hidden="true"><span></span></div>
      </section>`;
    root.querySelector('.wx-play')!.addEventListener('click', () => void play(newAudio()));
    root.querySelector('.wx-silent')!.addEventListener('click', () => void play(null));
    root.querySelector('.wx-again')?.addEventListener('click', () => opts.onAnother?.());
  };

  /* ---------- player ---------- */
  const pageName = (i: number) => {
    const p = data.pages[i];
    if (p.kind === 'final') return 'Your poster';
    if (p.kind === 'cold') return 'Your year in lines';
    return p.label;
  };

  const play = async (audio: AudioContext | null, start = 0, freezeAt: number | null = null) => {
    root.innerHTML = `
      <section class="wx-player">
        <div class="wx-screen">
          <button class="wx-snd" type="button" data-notap>${audio ? 'SOUND ON' : 'SOUND OFF'}</button>
          <div class="wx-endbar" data-notap>
            <button class="wx-btn wx-btn-solid wx-open-save" type="button">Save and share</button>
            <button class="wx-btn wx-replay" type="button">Replay</button>
          </div>
        </div>
        <aside class="wx-rail">
          <header class="wx-rail-head"><b>Wraipped</b><span>${data.year}${data.name ? ` · ${esc(data.name)}` : ''}</span></header>
          <ol class="wx-pages">${data.pages.map((_, i) => `<li><button type="button" data-page="${i}"><span>${String(i + 1).padStart(2, '0')}</span>${esc(pageName(i))}</button></li>`).join('')}</ol>
          <div class="wx-nav">
            <button class="wx-btn wx-prev" type="button">Back</button>
            <button class="wx-btn wx-btn-solid wx-next" type="button">Next</button>
            <button class="wx-btn wx-mute" type="button" ${audio ? '' : 'disabled'}>${audio ? 'Sound on' : 'No sound'}</button>
          </div>
          <div class="wx-save">
            <h2>Post it</h2>
            ${saveButtons()}
          </div>
          <p class="wx-keys">Right arrow or space: next. Left arrow: back. Hold the screen to pause.</p>
          ${opts.onAnother ? '<button class="wx-link wx-again" type="button">Use another file</button>' : ''}
        </aside>
      </section>
      <dialog class="wx-dialog"></dialog>`;
    const screen = root.querySelector<HTMLElement>('.wx-screen')!;
    const pageButtons = [...root.querySelectorAll<HTMLButtonElement>('.wx-pages button')];
    await fontsReady();
    try {
      live = mountLive(screen, data, {
        audio, start, freezeAt,
        onChange: n => {
          pageButtons.forEach((b, i) => { b.classList.toggle('is-current', i === n); b.classList.toggle('is-seen', i < n); });
          pageButtons[n]?.scrollIntoView({ block: 'nearest' });
        },
      });
    } catch {
      screen.insertAdjacentHTML('beforeend', '<p class="wx-err">This browser can’t draw the animation (WebGL is off). Try Chrome, Edge, Safari or Firefox with hardware acceleration on.</p>');
      return;
    }
    // Keyboard users land on the story; mouse users never see a focus ring here.
    screen.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    const sndBtns = [root.querySelector<HTMLButtonElement>('.wx-snd')!, root.querySelector<HTMLButtonElement>('.wx-mute')!];
    const toggleMute = () => {
      if (!live || !audio) return;
      live.setMuted(!live.muted());
      sndBtns[0].textContent = live.muted() ? 'SOUND OFF' : 'SOUND ON';
      sndBtns[1].textContent = live.muted() ? 'Sound off' : 'Sound on';
    };
    sndBtns.forEach(b => b.addEventListener('click', toggleMute));
    root.querySelector('.wx-prev')!.addEventListener('click', () => live?.prev());
    root.querySelector('.wx-next')!.addEventListener('click', () => live?.next());
    root.querySelector('.wx-replay')!.addEventListener('click', () => live?.goTo(0));
    pageButtons.forEach(b => b.addEventListener('click', () => live?.goTo(Number(b.dataset.page))));
    root.querySelector('.wx-again')?.addEventListener('click', () => { live?.destroy(); live = null; opts.onAnother?.(); });
    root.querySelector('.wx-open-save')!.addEventListener('click', () => openSaveSheet());
    wireSave(root.querySelector('.wx-save')!);
  };

  /* ---------- save: video presets and the current page as an image ---------- */
  const saveButtons = () => {
    if (support === 'none') return '<p class="wx-note">Video downloads need Chrome, Edge or Safari. You can still save each page as an image.</p><button class="wx-btn wx-card" type="button">Save this page as an image<small>1080 × 1920 PNG</small></button>';
    const video = (id: Preset, solid: boolean) => {
      const p = PRESETS[id], mb = estimateMB(data, id);
      return `<button class="wx-btn ${solid ? 'wx-btn-solid' : ''}" type="button" data-preset="${id}">Download video · ${p.label}<small>${p.width} × ${p.height} · ${id === 'chat' ? 'under 10' : `about ${mb}`} MB · ${p.fits}</small></button>`;
    };
    return `${video('hd', true)}${video('chat', false)}<button class="wx-btn wx-card" type="button">Save this page as an image<small>1080 × 1920 PNG · Stories and status</small></button>`;
  };

  const wireSave = (box: HTMLElement) => {
    box.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach(b => b.addEventListener('click', () => void makeVideo(b.dataset.preset as Preset)));
    box.querySelector('.wx-card')?.addEventListener('click', () => void makeCard());
  };

  const dialog = () => root.querySelector<HTMLDialogElement>('.wx-dialog')!;

  const openSaveSheet = () => {
    const d = dialog();
    d.innerHTML = `<form method="dialog" class="wx-sheet"><h2>Save and share</h2>${saveButtons()}<button class="wx-link" value="close">Close</button></form>`;
    wireSave(d);
    d.showModal();
  };

  const finish = (file: File, note: string) => {
    const d = dialog();
    const share = canShareFile(file);
    d.innerHTML = `
      <form method="dialog" class="wx-sheet">
        <h2>Ready to post</h2>
        <p class="wx-note">${esc(note)}</p>
        ${share ? '<button class="wx-btn wx-btn-solid wx-share" type="button">Share</button>' : ''}
        <button class="wx-btn ${share ? '' : 'wx-btn-solid'} wx-dl" type="button">Download ${esc(file.name)}</button>
        <button class="wx-link" value="close">Close</button>
      </form>`;
    d.querySelector('.wx-dl')!.addEventListener('click', () => download(file, file.name));
    d.querySelector('.wx-share')?.addEventListener('click', () => {
      navigator.share({ files: [file], title: 'My Wraipped', text: `My ${data.year} with AI. Made with wraipped.com` }).catch(() => { /* closed the share sheet */ });
    });
    if (!d.open) d.showModal();
  };

  const makeVideo = async (preset: Preset) => {
    const d = dialog();
    const ctrl = new AbortController();
    d.innerHTML = `
      <div class="wx-sheet">
        <h2>Making your video</h2>
        <p class="wx-note">${PRESETS[preset].label}, ${PRESETS[preset].width} × ${PRESETS[preset].height}. Everything happens on this device. Keep this tab open while it renders.</p>
        <progress class="wx-progress" max="1" value="0"></progress>
        <p class="wx-status">Writing the music…</p>
        <button class="wx-link wx-cancel" type="button">Cancel</button>
      </div>`;
    d.querySelector('.wx-cancel')!.addEventListener('click', () => ctrl.abort());
    if (!d.open) d.showModal();
    live?.pause();
    const bar = d.querySelector<HTMLProgressElement>('.wx-progress')!, status = d.querySelector<HTMLElement>('.wx-status')!;
    try {
      const res = await exportVideo(data, preset, p => {
        bar.value = p.done;
        status.textContent = p.stage === 'music' ? 'Writing the music…' : p.stage === 'frames' ? `Drawing frames… ${Math.round(p.done * 100)}%` : p.stage === 'shrinking' ? `Making it smaller for chat apps… ${Math.round(p.done * 100)}%` : 'Putting it together…';
      }, ctrl.signal);
      const file = new File([res.blob], res.filename, { type: res.mime });
      const facts = `${Math.round(res.seconds)} seconds, ${res.width} × ${res.height}, ${(res.blob.size / 1e6).toFixed(1)} MB, ${res.mime === 'video/mp4' ? 'MP4' : 'WebM'}.`;
      // Some apps refuse Opus sound or WebM files. Say so, with the fix, so nobody finds out at upload time.
      const caveat = res.mime !== 'video/mp4'
        ? ' This browser can only make WebM, which some apps won’t take. For Instagram and TikTok, make it in Chrome or Edge on a Mac or Windows laptop.'
        : res.audio === 'opus'
          ? ' This browser stored the sound as Opus, which Instagram and iPhones may not play. For those, make it in Chrome or Edge on a Mac or Windows laptop.'
          : ' Post it as a Story, a Reel or a status.';
      finish(file, facts + caveat);
    } catch (err) {
      if ((err as DOMException).name === 'AbortError') { d.close(); return; }
      console.error('Wraipped export:', err);
      d.innerHTML = `<form method="dialog" class="wx-sheet"><h2>That didn’t work</h2><p class="wx-note">${esc((err as Error).message || 'The video could not be made in this browser.')} Saving pages as images still works.</p><button class="wx-btn wx-btn-solid" value="close">Close</button></form>`;
    } finally {
      live?.resume();
    }
  };

  const makeCard = async () => {
    const n = Math.max(0, live?.current() ?? 0);
    try {
      const blob = await renderCard(data, n);
      const file = new File([blob], `wraipped-${data.year}-page-${String(n + 1).padStart(2, '0')}.png`, { type: 'image/png' });
      if (canShareFile(file)) finish(file, 'A 1080 × 1920 image, sized for Stories and status updates.');
      else download(file, file.name);
    } catch (err) {
      console.error('Wraipped card:', err);
    }
  };

  if (opts.debug) void play(null, opts.debug.start, opts.debug.freezeAt);
  else showReady();

  return {
    destroy() {
      live?.destroy();
      live = null;
      root.innerHTML = '';
      root.classList.remove('wx-root');
    },
  };
}
