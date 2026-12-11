/** The parse worker, built as a plain script (public/parse-worker.js) so every host can load it. */
import { friendly, parseFiles, type WorkerIn, type WorkerOut } from './parse';

const post = (msg: WorkerOut) => (self as unknown as Worker).postMessage(msg);

self.addEventListener('message', async (e: MessageEvent<WorkerIn>) => {
  try {
    const result = await parseFiles(e.data.files, p => post({ type: 'progress', conversations: p.conversations }));
    post({ type: 'done', result });
  } catch (err) {
    post({ type: 'error', message: friendly(err), detail: err instanceof Error ? `${err.name}: ${err.message}` : String(err) });
  }
});
