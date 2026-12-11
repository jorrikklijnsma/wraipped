/**
 * Turn whatever the user dropped (zip, extracted folder, or a loose conversations.json) into
 * normalised conversations. Works the same in the browser and in Node: the caller supplies
 * random access to each file and a raw-deflate function.
 */
import { isChatGPT, parseChatGPT } from './parsers/chatgpt';
import { isClaude, parseClaude } from './parsers/claude';
import { listZip, looksLikeZip, readEntry, type Inflate, type RandomAccess } from './zip';
import { WrappedError, type Conversation, type LoadResult, type Provider } from './types';

export interface InputFile extends RandomAccess {
  /** File name, or its path inside a dropped folder. */
  name: string;
}

export interface Progress {
  file: string;
  conversations: number;
}

export interface LoadOptions {
  inflate: Inflate;
  onProgress?: (p: Progress) => void;
}

/** conversations.json, or the numbered parts ChatGPT has used since early 2026. */
export const CONVERSATIONS_FILE = /(^|\/)conversations(-\d+)?\.json$/i;
export const USERS_FILE = /(^|\/)users?\.json$/i;
const junk = (n: string) => n.includes('__MACOSX/') || /(^|\/)\._/.test(n);

const utf8 = new TextDecoder('utf-8');

function parseJson(bytes: Uint8Array, label: string): unknown {
  try {
    return JSON.parse(utf8.decode(bytes));
  } catch (err) {
    if (err instanceof RangeError) {
      throw new WrappedError('too-big', 'This export is too large to open in one go. The Claude Code version can handle it, or try again on a computer with more memory.');
    }
    throw new WrappedError('unreadable', `${label} is not valid JSON. Try downloading the export again.`);
  }
}

function conversationsIn(data: unknown): unknown[] | null {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object' && Array.isArray((data as { conversations?: unknown }).conversations)) {
    return (data as { conversations: unknown[] }).conversations;
  }
  return null;
}

function firstName(data: unknown): string | null {
  const users = Array.isArray(data) ? data : [data];
  for (const u of users) {
    if (!u || typeof u !== 'object') continue;
    const full = (u as { full_name?: unknown; name?: unknown }).full_name ?? (u as { name?: unknown }).name;
    if (typeof full === 'string' && full.trim()) return full.trim().split(/\s+/)[0];
  }
  return null;
}

export async function loadExports(files: InputFile[], opts: LoadOptions): Promise<LoadResult> {
  const conversations: Conversation[] = [];
  const providers = new Set<Provider>();
  const seen = new Set<string>();
  const used: string[] = [];
  const warnings: string[] = [];
  let name: string | null = null;

  const add = (data: unknown, label: string) => {
    const list = conversationsIn(data);
    if (!list) { warnings.push(`${label}: no conversation list inside, skipped`); return; }
    let found = 0;
    list.forEach((raw, i) => {
      const conv = isChatGPT(raw) ? parseChatGPT(raw, i) : isClaude(raw) ? parseClaude(raw, i) : null;
      if (!conv) return;
      const key = `${conv.provider}:${conv.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      conversations.push(conv);
      providers.add(conv.provider);
      found++;
    });
    if (found) used.push(label);
    else warnings.push(`${label}: no ChatGPT or Claude conversations recognised`);
    opts.onProgress?.({ file: label, conversations: conversations.length });
  };

  for (const file of files) {
    if (await looksLikeZip(file)) {
      const entries = (await listZip(file)).filter(e => !junk(e.name));
      const parts = entries.filter(e => CONVERSATIONS_FILE.test(e.name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
      if (!parts.length) { warnings.push(`${file.name}: no conversations file inside`); continue; }
      for (const entry of parts) add(parseJson(await readEntry(file, entry, opts.inflate), entry.name), `${file.name} > ${entry.name}`);
      const users = entries.find(e => USERS_FILE.test(e.name));
      if (users && !name) {
        try { name = firstName(parseJson(await readEntry(file, users, opts.inflate), users.name)); } catch { /* a name is a bonus */ }
      }
    } else if (/\.json$/i.test(file.name)) {
      if (USERS_FILE.test(file.name)) {
        try { name ??= firstName(parseJson(await file.read(0, file.size), file.name)); } catch { /* a name is a bonus */ }
      } else if (CONVERSATIONS_FILE.test(file.name) || files.length === 1) {
        add(parseJson(await file.read(0, file.size), file.name), file.name);
      }
    } else {
      warnings.push(`${file.name}: not a zip or JSON file, skipped`);
    }
  }

  if (!conversations.length) {
    throw new WrappedError('no-conversations', "We couldn't find any ChatGPT or Claude chats in this file. Use the zip from the export email.");
  }
  conversations.sort((a, b) => a.created - b.created);
  return { conversations, providers: [...providers], name, files: used, warnings };
}
