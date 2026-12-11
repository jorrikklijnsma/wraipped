/**
 * Browser side of the core: read dropped Files lazily (only the bytes we need) and inflate with the
 * built-in DecompressionStream. Used by the parse worker, and on the page if a worker can't start.
 */
import { loadExports, makeWrapped, WrappedError, type InputFile, type Progress, type Wrapped } from '@wraipped/core';

export const inflateRaw = async (raw: Uint8Array): Promise<Uint8Array> => {
  const stream = new Blob([raw as unknown as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

const asInput = (f: File): InputFile => ({
  name: f.name,
  size: f.size,
  read: async (offset, length) => new Uint8Array(await f.slice(offset, offset + length).arrayBuffer()),
});

export interface ParseResult {
  wrapped: Wrapped;
  warnings: string[];
}

export async function parseFiles(files: File[], onProgress?: (p: Progress) => void): Promise<ParseResult> {
  const res = await loadExports(files.map(asInput), { inflate: inflateRaw, onProgress });
  return { wrapped: makeWrapped(res), warnings: res.warnings };
}

/** A message a non-technical person can act on, whatever went wrong. */
export const friendly = (err: unknown) =>
  err instanceof WrappedError ? err.message : 'Something went wrong while reading this file. Try the original zip from the export email.';

export type WorkerIn = { files: File[] };
export type WorkerOut =
  | { type: 'progress'; conversations: number }
  | { type: 'done'; result: ParseResult }
  | { type: 'error'; message: string; detail: string };

/** Only the files we read: zips, the conversation files and the user file. */
export const wanted = (f: File, single: boolean) =>
  /\.zip$/i.test(f.name) || /^(conversations(-\d+)?|users?)\.json$/i.test(f.name) || (single && /\.json$/i.test(f.name));

/**
 * Parse in a worker (a plain script at `workerUrl`), falling back to this page if the browser
 * refuses to start one. The page stays responsive on a 500 MB zip either way.
 */
export function parseInBackground(files: File[], workerUrl: string | null, onCount: (n: number) => void): Promise<ParseResult> {
  return new Promise((resolve, reject) => {
    const onPage = () => parseFiles(files, p => onCount(p.conversations)).then(resolve, err => {
      console.error('Wraipped:', err);
      reject(new Error(friendly(err)));
    });
    if (!workerUrl || typeof Worker === 'undefined') { void onPage(); return; }
    let worker: Worker;
    try { worker = new Worker(workerUrl); } catch { void onPage(); return; }
    let heard = false;
    worker.onmessage = (e: MessageEvent<WorkerOut>) => {
      heard = true;
      const m = e.data;
      if (m.type === 'progress') { onCount(m.conversations); return; }
      worker.terminate();
      if (m.type === 'done') resolve(m.result);
      else { console.error('Wraipped:', m.detail); reject(new Error(m.message)); }
    };
    worker.onerror = () => {
      worker.terminate();
      if (!heard) { void onPage(); return; }
      reject(new Error(friendly(null)));
    };
    worker.postMessage({ files } satisfies WorkerIn);
  });
}

/** Dropped folders (Safari unzips downloads) are walked for the files we need. */
export async function filesFromDrop(dt: DataTransfer): Promise<File[]> {
  const entries = [...dt.items].map(i => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return [...dt.files];
  const out: File[] = [];
  const walk = async (entry: FileSystemEntry): Promise<void> => {
    if (entry.isFile) {
      out.push(await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej)));
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        const batch = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const e of batch) if (!e.name.startsWith('.') && e.name !== '__MACOSX') await walk(e);
      }
    }
  };
  for (const e of entries) await walk(e);
  return out;
}
