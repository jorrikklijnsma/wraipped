/**
 * The single-file Wraipped player. The Claude plugin bakes your data into it; opened without data
 * it falls back to a small drop screen, so the file also works as an offline copy of the site.
 */
import '@fontsource/unbounded/latin-800.css';
import '@fontsource/inter-tight/latin-400.css';
import '@fontsource/inter-tight/latin-600.css';
import '@fontsource/geist-mono/latin-400.css';
import '../src/style.css';
import './standalone.css';
import { DEMO, type Wrapped } from '@wraipped/core';
import { mountExperience, type ExperienceHandle } from '../src/experience';
import { filesFromDrop, parseInBackground, wanted } from '../src/parse';
import { localStep, Music, STEP } from '../src/score';
import { sectionsFor } from '../src/looks';
import { Conductor } from '../src/conductor';
import { exportVideo, plan, renderCard } from '../src/export';

const app = document.getElementById('app')!;
const params = new URLSearchParams(location.hash.slice(1));
let current: ExperienceHandle | null = null;

// Hooks for the repo's test scripts (offline audio render, export checks).
Object.assign(window, { __wraipped: { Music, Conductor, sectionsFor, STEP, localStep, DEMO, exportVideo, plan, renderCard } });

function embedded(): Wrapped | null {
  const text = document.getElementById('wraipped-data')?.textContent?.trim();
  if (!text) return null;
  try { return JSON.parse(text) as Wrapped; } catch { return null; }
}

function show(data: Wrapped, another: boolean) {
  current?.destroy();
  const debug = params.has('hold') ? { start: Number(params.get('slide')) || 0, freezeAt: params.has('t') ? Number(params.get('t')) : null } : undefined;
  current = mountExperience(app, data, { onAnother: another ? drop : undefined, debug });
}

function drop() {
  current?.destroy();
  current = null;
  app.className = 'sa-drop';
  app.innerHTML = `
    <section>
      <small>WRAIPPED</small>
      <h1>Read between the lines.</h1>
      <p>Drop your ChatGPT or Claude export (the zip from the export email). It is read on this device and never uploaded.</p>
      <label class="sa-zone"><input type="file" accept=".zip,.json" multiple><b>Drop your export here</b><span>CHOOSE FILE</span></label>
      <button class="sa-demo" type="button">Watch an example</button>
    </section>`;
  const zone = app.querySelector<HTMLLabelElement>('.sa-zone')!, text = zone.querySelector('b')!, input = zone.querySelector('input')!;
  const run = async (all: File[]) => {
    const files = all.filter(f => wanted(f, all.length === 1));
    if (!files.length) { text.textContent = 'That doesn’t look like an export. Use the zip from the export email.'; return; }
    text.textContent = 'Reading your export…';
    try {
      const { wrapped } = await parseInBackground(files, null, n => { text.textContent = `Reading your export… ${n} chats so far`; });
      app.className = '';
      show(wrapped, true);
    } catch (err) {
      text.textContent = (err as Error).message;
    }
  };
  input.addEventListener('change', () => { if (input.files?.length) void run([...input.files]); });
  app.ondragover = e => e.preventDefault();
  app.ondrop = async e => { e.preventDefault(); if (e.dataTransfer) void run(await filesFromDrop(e.dataTransfer)); };
  app.querySelector('.sa-demo')!.addEventListener('click', () => { app.className = ''; show(DEMO, true); });
}

const data = embedded();
if (data) show(data, false);
else if (params.has('demo') || params.has('hold')) show(DEMO, true);
else drop();
