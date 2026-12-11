/**
 * Download your Wraipped as a video you can post, or a single page as an image.
 *
 * Video: the story plays itself with fixed page lengths (about 55 s, under every story limit),
 * rendered frame by frame at 30 fps. Music is rendered offline from the same conductor as live
 * playback, so cuts land on the beat. Encoding happens on this device:
 *   1. WebCodecs H.264 + AAC in an MP4 (Chrome, Edge, Safari 26). Opus audio where AAC isn't available.
 *   2. Otherwise MediaRecorder in real time (MP4 where supported, WebM elsewhere).
 */
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { Wrapped } from '@wraipped/core';
import { Conductor } from './conductor';
import { looksFor, sectionsFor } from './looks';
import { Music, STEP } from './score';
import { Stage } from './stage';

export type Preset = 'hd' | 'chat';

export interface PresetSpec {
  id: Preset;
  label: string;
  width: number;
  height: number;
  videoBitrate: number;
  audioBitrate: number;
  /** Where this one fits. */
  fits: string;
  /** Hard ceiling. Some encoders overshoot their bitrate on the particle pages, so we check and redo smaller. */
  maxBytes: number;
}

/** HD for the feeds, Chat for apps with small upload limits. Both 9:16 at 30 fps. */
export const PRESETS: Record<Preset, PresetSpec> = {
  // 70 MB keeps TikTok's Android upload limit (72 MB) in reach; everything else allows far more.
  hd: { id: 'hd', label: 'Story HD', width: 1080, height: 1920, videoBitrate: 5_000_000, audioBitrate: 160_000, fits: 'Instagram, TikTok, YouTube Shorts, LinkedIn, X', maxBytes: 70e6 },
  // Under 10 MB: fits Discord's free limit and a WhatsApp status.
  chat: { id: 'chat', label: 'Chat', width: 720, height: 1280, videoBitrate: 1_000_000, audioBitrate: 96_000, fits: 'WhatsApp, Discord, Telegram, email', maxBytes: 9.6e6 },
};

const FPS = 30;
const SAMPLE_RATE = 48_000;
const TAIL = 0.6; // seconds of fade after the last page

export interface ExportProgress {
  /** 0 to 1. */
  done: number;
  stage: 'music' | 'frames' | 'finishing' | 'shrinking';
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  mime: string;
  seconds: number;
  width: number;
  height: number;
  /** The sound track. AAC plays everywhere; Opus in an MP4 is refused by some apps (Instagram, iOS Photos). */
  audio: 'aac' | 'opus' | 'none';
}

/** What this browser can do. */
export function exportSupport(): 'webcodecs' | 'recorder' | 'none' {
  if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined') return 'webcodecs';
  if (typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype) return 'recorder';
  return 'none';
}

/** Rough file size in MB, for the buttons. */
export function estimateMB(data: Wrapped, preset: Preset): number {
  const p = PRESETS[preset];
  return Math.round(((p.videoBitrate + p.audioBitrate) * plan(data).seconds) / 8 / 1e6);
}

/** Fixed page lengths for the video: every cut on a beat, about 55 s in total. */
export function plan(data: Wrapped) {
  const looks = looksFor(data.pages);
  const switches: number[] = [];
  let step = 0;
  for (const l of looks.slice(0, -1)) { step += l.exportSteps; switches.push(step); }
  const totalSteps = step + looks[looks.length - 1].exportSteps;
  const durations = looks.map(l => l.exportSteps * STEP);
  return { switches, totalSteps, durations, seconds: totalSteps * STEP + TAIL };
}

/** Run the conductor through the plan. With an OfflineAudioContext this renders the soundtrack. */
function conduct(data: Wrapped, music: Music | null) {
  const p = plan(data);
  const c = new Conductor(sectionsFor(data.pages), music, 0, 0);
  let next = 0;
  for (let g = 0; g < p.totalSteps; g++) {
    // Ask one beat early: the fill plays over the last beat and the page lands exactly on the switch.
    if (next < p.switches.length && g === p.switches[next] - 4) { c.request(next + 1); next++; }
    c.pump((g + 1) * STEP);
  }
  return { conductor: c, ...p };
}

async function renderMusic(data: Wrapped): Promise<AudioBuffer> {
  const { seconds } = plan(data);
  const octx = new OfflineAudioContext(2, Math.ceil(seconds * SAMPLE_RATE), SAMPLE_RATE);
  const music = new Music(octx);
  conduct(data, music);
  const end = seconds;
  music.out.gain.setValueAtTime(0.9, end - TAIL - 0.9);
  music.out.gain.linearRampToValueAtTime(0, end - 0.05);
  return octx.startRendering();
}

const pick = async <T>(candidates: T[], test: (c: T) => Promise<boolean>): Promise<T | null> => {
  for (const c of candidates) if (await test(c).catch(() => false)) return c;
  return null;
};

const tick = () => new Promise<void>(r => setTimeout(r, 0));

/** A stage at video size, plus a function that draws frame i into a 2D canvas. */
function videoStage(data: Wrapped, width: number, height: number, durations: number[], conductor: Conductor) {
  const stage = new Stage({ data, mode: 'export', durations });
  stage.setSize(width, height, 1);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  let entry = 0, leave = 0;
  const draw = (now: number) => {
    while (leave < conductor.leaves.length && conductor.leaves[leave].from <= now) { const l = conductor.leaves[leave++]; stage.leave(l.from, l.until); }
    while (entry < conductor.entries.length && conductor.entries[entry].at <= now + 1e-6) { const e = conductor.entries[entry++]; stage.enter(e.n, e.at); }
    stage.frame(now);
    stage.composite(ctx);
  };
  return { stage, canvas, draw };
}

export async function exportVideo(data: Wrapped, preset: Preset, onProgress: (p: ExportProgress) => void, signal?: AbortSignal): Promise<ExportResult> {
  const spec = PRESETS[preset];
  const mode = exportSupport();
  if (mode === 'none') throw new Error('This browser can’t make videos. Try Chrome, Edge or Safari on a computer.');
  onProgress({ done: 0, stage: 'music' });
  const audio = await renderMusic(data);
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  const filename = `wraipped-${data.year}-${preset}`;
  const encode = (s: PresetSpec, report: (p: ExportProgress) => void) => mode === 'webcodecs'
    ? encodeWebCodecs(data, s, audio, filename, report, signal)
    : encodeRecorder(data, s, audio, filename, report, signal);
  const first = await encode(spec, onProgress);
  if (first.blob.size <= spec.maxBytes) return first;
  // Too big: one more pass, smaller. The chat size also drops to 540 x 960, which compresses far better.
  const scale = spec.id === 'chat' ? 0.75 : 1;
  const smaller: PresetSpec = {
    ...spec,
    width: Math.round((spec.width * scale) / 2) * 2,
    height: Math.round((spec.height * scale) / 2) * 2,
    videoBitrate: Math.round(spec.videoBitrate * Math.min(1, (spec.maxBytes / first.blob.size) * 0.9)),
  };
  return encode(smaller, p => onProgress({ ...p, stage: p.stage === 'frames' ? 'shrinking' : p.stage }));
}

async function encodeWebCodecs(data: Wrapped, spec: PresetSpec, audio: AudioBuffer, filename: string, onProgress: (p: ExportProgress) => void, signal?: AbortSignal): Promise<ExportResult> {
  const { width, height } = spec;
  const videoCodec = await pick(['avc1.640028', 'avc1.4d0028', 'avc1.42e028'], async codec =>
    (await VideoEncoder.isConfigSupported({ codec, width, height, bitrate: spec.videoBitrate, framerate: FPS })).supported === true);
  if (!videoCodec) return encodeRecorder(data, spec, audio, filename, onProgress, signal);
  const audioCodec = typeof AudioEncoder === 'undefined' ? null : await pick(['mp4a.40.2', 'opus'], async codec =>
    (await AudioEncoder.isConfigSupported({ codec, sampleRate: SAMPLE_RATE, numberOfChannels: 2, bitrate: spec.audioBitrate })).supported === true);

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: { codec: 'avc', width, height, frameRate: FPS },
    audio: audioCodec ? { codec: audioCodec === 'opus' ? 'opus' : 'aac', numberOfChannels: 2, sampleRate: SAMPLE_RATE } : undefined,
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });
  let failure: Error | null = null;
  const venc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: e => { failure = e as Error; } });
  venc.configure({ codec: videoCodec, width, height, bitrate: spec.videoBitrate, framerate: FPS, latencyMode: 'quality', avc: { format: 'avc' } });

  // Audio first: it's quick, and the muxer interleaves by timestamp.
  if (audioCodec) {
    const aenc = new AudioEncoder({ output: (chunk, meta) => muxer.addAudioChunk(chunk, meta), error: e => { failure = e as Error; } });
    aenc.configure({ codec: audioCodec, sampleRate: SAMPLE_RATE, numberOfChannels: 2, bitrate: spec.audioBitrate });
    const L = audio.getChannelData(0), R = audio.getChannelData(1), block = 4800;
    for (let i = 0; i < audio.length; i += block) {
      const n = Math.min(block, audio.length - i);
      const planar = new Float32Array(n * 2);
      planar.set(L.subarray(i, i + n), 0);
      planar.set(R.subarray(i, i + n), n);
      const ad = new AudioData({ format: 'f32-planar', sampleRate: SAMPLE_RATE, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round((i / SAMPLE_RATE) * 1e6), data: planar });
      aenc.encode(ad);
      ad.close();
    }
    await aenc.flush();
    aenc.close();
  }

  const { conductor, durations, seconds } = conduct(data, null);
  const { stage, canvas, draw } = videoStage(data, width, height, durations, conductor);
  const frames = Math.ceil(seconds * FPS);
  try {
    for (let i = 0; i < frames; i++) {
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      if (failure) throw failure;
      draw(i / FPS);
      const vf = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) });
      venc.encode(vf, { keyFrame: i % (FPS * 5) === 0 });
      vf.close();
      while (venc.encodeQueueSize > 4) await new Promise(r => setTimeout(r, 4));
      if (i % 3 === 0) { onProgress({ done: 0.05 + (0.9 * i) / frames, stage: 'frames' }); await tick(); }
    }
    onProgress({ done: 0.96, stage: 'finishing' });
    await venc.flush();
    if (failure) throw failure;
  } finally {
    if (venc.state !== 'closed') venc.close();
    stage.dispose();
  }
  muxer.finalize();
  onProgress({ done: 1, stage: 'finishing' });
  return {
    blob: new Blob([target.buffer], { type: 'video/mp4' }), filename: `${filename}.mp4`, mime: 'video/mp4', seconds, width, height,
    audio: audioCodec === 'mp4a.40.2' ? 'aac' : audioCodec === 'opus' ? 'opus' : 'none',
  };
}

/** Real-time fallback: plays the story into a MediaRecorder. Takes as long as the video. */
async function encodeRecorder(data: Wrapped, spec: PresetSpec, audio: AudioBuffer, filename: string, onProgress: (p: ExportProgress) => void, signal?: AbortSignal): Promise<ExportResult> {
  const mime = ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  if (!mime) throw new Error('This browser can’t make videos. Try Chrome, Edge or Safari on a computer.');
  const { conductor, durations, seconds } = conduct(data, null);
  const { stage, canvas, draw } = videoStage(data, spec.width, spec.height, durations, conductor);
  const actx = new AudioContext({ sampleRate: SAMPLE_RATE });
  const dest = actx.createMediaStreamDestination();
  const src = actx.createBufferSource();
  src.buffer = audio;
  src.connect(dest);
  const stream = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: spec.videoBitrate, audioBitsPerSecond: spec.audioBitrate });
  const chunks: Blob[] = [];
  rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  const stopped = new Promise<void>(r => { rec.onstop = () => r(); });
  await actx.resume();
  rec.start(1000);
  const t0 = actx.currentTime + 0.05;
  src.start(t0);
  await new Promise<void>((resolve, reject) => {
    const loop = () => {
      if (signal?.aborted) { reject(new DOMException('Cancelled', 'AbortError')); return; }
      const now = actx.currentTime - t0;
      if (now >= seconds) { resolve(); return; }
      draw(Math.max(0, now));
      onProgress({ done: 0.05 + 0.95 * Math.min(1, now / seconds), stage: 'frames' });
      requestAnimationFrame(loop);
    };
    loop();
  }).finally(() => { rec.stop(); src.stop(); });
  await stopped;
  await actx.close();
  stage.dispose();
  const type = mime.split(';')[0];
  return {
    blob: new Blob(chunks, { type }), filename: `${filename}.${type === 'video/mp4' ? 'mp4' : 'webm'}`, mime: type, seconds, width: spec.width, height: spec.height,
    audio: type === 'video/mp4' ? 'aac' : 'opus',
  };
}

/** One page as a 1080 x 1920 PNG, drawn at the moment it has said everything. */
export async function renderCard(data: Wrapped, n: number, width = 1080, height = 1920): Promise<Blob> {
  const looks = looksFor(data.pages);
  const p = data.pages[n];
  const settle = p.kind === 'lens' ? 6 : p.kind === 'persona' ? 5 : p.kind === 'final' ? 3 : Math.max(looks[n].read, looks[n].capD + 0.9) + 0.4;
  const stage = new Stage({ data, mode: 'export', durations: looks.map(() => settle), card: true });
  stage.setSize(width, height, 1);
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  try {
    stage.enter(n, 0);
    // Step through the page so every animation reaches its resting state.
    for (let t = 0; t <= settle; t += 1 / 15) stage.frame(t);
    stage.frame(settle);
    stage.composite(ctx);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not draw the image.'))), 'image/png'));
  } finally {
    stage.dispose();
  }
}
