/**
 * Test helpers: a tiny zip writer and builders that produce the same shapes as the real
 * ChatGPT and Claude exports (field names checked against public format write-ups, 2026).
 */
import { crc32, deflateRawSync, inflateRawSync } from 'node:zlib';
import type { InputFile } from '../src/load';
import type { Inflate } from '../src/zip';
import type { GptConversation } from '../src/parsers/chatgpt';
import type { ClaudeConversation } from '../src/parsers/claude';

export const inflate: Inflate = async raw => new Uint8Array(inflateRawSync(raw));

export function memoryFile(name: string, bytes: Uint8Array): InputFile {
  return { name, size: bytes.length, read: async (o, l) => bytes.subarray(o, o + l) };
}

/** Write a zip. `store: true` keeps an entry uncompressed, like some exporters do for small files. */
export function makeZip(entries: { name: string; data: string | Uint8Array; store?: boolean }[]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const e of entries) {
    const raw = typeof e.data === 'string' ? enc.encode(e.data) : e.data;
    const body = e.store ? raw : new Uint8Array(deflateRawSync(raw));
    const name = enc.encode(e.name);
    const crc = crc32(raw);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x800, true);
    local.setUint16(8, e.store ? 0 : 8, true); local.setUint32(14, crc, true);
    local.setUint32(18, body.length, true); local.setUint32(22, raw.length, true); local.setUint16(26, name.length, true);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true); cd.setUint16(4, 20, true); cd.setUint16(6, 20, true); cd.setUint16(8, 0x800, true);
    cd.setUint16(10, e.store ? 0 : 8, true); cd.setUint32(16, crc, true); cd.setUint32(20, body.length, true);
    cd.setUint32(24, raw.length, true); cd.setUint16(28, name.length, true); cd.setUint32(42, offset, true);
    chunks.push(new Uint8Array(local.buffer), name, body);
    central.push(new Uint8Array(cd.buffer), name);
    offset += 30 + name.length + body.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let p = 0;
  for (const c of all) { out.set(c, p); p += c.length; }
  return out;
}

export interface Turn {
  user: string;
  /** Epoch seconds. */
  at: number;
  reply?: string;
  /** Extra answers the user threw away. */
  regenerated?: number;
  /** Earlier versions of this prompt the user edited. */
  edited?: number;
  image?: boolean;
  /** The reply first runs code, like Advanced Data Analysis. */
  tool?: boolean;
}

/** A ChatGPT conversation with a real mapping tree. */
export function gptConversation(id: string, title: string, turns: Turn[], opts: { dropCurrentNode?: boolean } = {}): GptConversation {
  const mapping: Record<string, { id: string; message: unknown; parent: string | null; children: string[] }> = {};
  let n = 0;
  const node = (parent: string | null, message: unknown) => {
    const nid = `${id}-n${n++}`;
    mapping[nid] = { id: nid, message, parent, children: [] };
    if (parent) mapping[parent].children.push(nid);
    return nid;
  };
  const msg = (role: string, at: number, content: unknown, extra: Record<string, unknown> = {}) => ({ id: `m${n}`, author: { role }, create_time: at, content, metadata: {}, recipient: 'all', ...extra });
  const text = (s: string) => ({ content_type: 'text', parts: [s] });

  const root = node(null, null);
  let leaf = node(root, msg('system', turns[0].at - 1, text(''), { metadata: { is_visually_hidden_from_conversation: true } }));
  for (const t of turns) {
    for (let e = 0; e < (t.edited ?? 0); e++) node(leaf, msg('user', t.at - 30, text(`${t.user} (draft ${e + 1})`)));
    const content = t.image ? { content_type: 'multimodal_text', parts: [{ content_type: 'image_asset_pointer', asset_pointer: 'file-service://x' }, t.user] } : text(t.user);
    leaf = node(leaf, msg('user', t.at, content));
    for (let r = 0; r < (t.regenerated ?? 0); r++) node(leaf, msg('assistant', t.at + 5, text(`old answer ${r + 1}`)));
    if (t.tool) {
      leaf = node(leaf, msg('assistant', t.at + 2, { content_type: 'code', text: 'print(1)' }, { recipient: 'python' }));
      leaf = node(leaf, msg('tool', t.at + 3, { content_type: 'execution_output', text: '1' }));
    }
    if (t.reply) leaf = node(leaf, msg('assistant', t.at + 10, text(t.reply)));
  }
  return { id, conversation_id: id, title, create_time: turns[0].at, update_time: turns[turns.length - 1].at, current_node: opts.dropCurrentNode ? undefined : leaf, mapping, default_model_slug: 'gpt-5' } as unknown as GptConversation;
}

/** A Claude conversation. `key: 'messages'` mimics the variant some exports use. */
export function claudeConversation(uuid: string, name: string, turns: Turn[], opts: { key?: 'chat_messages' | 'messages'; blocks?: boolean } = {}): ClaudeConversation {
  const iso = (s: number) => new Date(s * 1000).toISOString();
  const list = turns.flatMap(t => {
    const user = { uuid: `${uuid}-u${t.at}`, sender: 'human', text: t.user, content: opts.blocks ? [{ type: 'text', text: t.user }] : [], created_at: iso(t.at), attachments: [], files: t.image ? [{ file_name: 'photo.png' }] : [] };
    const reply = t.reply ? [{ uuid: `${uuid}-a${t.at}`, sender: 'assistant', text: opts.blocks ? '' : t.reply, content: opts.blocks ? [{ type: 'thinking', thinking: 'hmm' }, { type: 'text', text: t.reply }] : [], created_at: iso(t.at + 10), attachments: [], files: [] }] : [];
    return [user, ...reply];
  });
  return { uuid, name, created_at: iso(turns[0].at), updated_at: iso(turns[turns.length - 1].at), account: { uuid: 'acc' }, [opts.key ?? 'chat_messages']: list } as ClaudeConversation;
}

/** Epoch seconds for a UTC wall-clock time (tests run with TZ=UTC). */
export const at = (y: number, mo: number, d: number, h = 12, mi = 0) => Date.UTC(y, mo - 1, d, h, mi) / 1000;
