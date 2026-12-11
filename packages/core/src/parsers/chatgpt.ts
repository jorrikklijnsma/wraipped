/**
 * ChatGPT export (conversations.json, or conversations-000.json, -001.json... since early 2026).
 * Each conversation is a tree in `mapping`: edits and regenerations create branches, and
 * `current_node` is the leaf the user last saw. We read that visible thread and count the branches.
 */
import type { Conversation, Message } from '../types';

interface GptContent { content_type?: string; parts?: unknown[]; text?: string }
interface GptMessage {
  author?: { role?: string };
  create_time?: number | null;
  content?: GptContent;
  metadata?: Record<string, unknown>;
  recipient?: string;
}
interface GptNode { message?: GptMessage | null; parent?: string | null; children?: string[] }
export interface GptConversation {
  id?: string;
  conversation_id?: string;
  title?: string | null;
  create_time?: number | null;
  current_node?: string;
  mapping?: Record<string, GptNode>;
  default_model_slug?: string | null;
}

export function isChatGPT(x: unknown): x is GptConversation {
  return !!x && typeof x === 'object' && 'mapping' in x && typeof (x as GptConversation).mapping === 'object';
}

const secToMs = (s: unknown): number | null => (typeof s === 'number' && Number.isFinite(s) && s > 0 ? Math.round(s * 1000) : null);

/** The thread the user saw: walk up from the active leaf, then reverse. */
function visibleThread(conv: GptConversation): GptNode[] {
  const map = conv.mapping ?? {};
  let id = conv.current_node && map[conv.current_node] ? conv.current_node : undefined;
  if (!id) {
    // No usable pointer: start at the root and keep taking the newest child.
    let root = Object.keys(map).find(k => !map[k].parent);
    const seen = new Set<string>();
    while (root && !seen.has(root)) {
      seen.add(root);
      const kids = (map[root].children ?? []).filter(k => map[k]);
      if (!kids.length) break;
      root = kids[kids.length - 1];
    }
    id = root;
  }
  const out: GptNode[] = [];
  const seen = new Set<string>();
  while (id && map[id] && !seen.has(id)) {
    seen.add(id);
    out.push(map[id]);
    id = map[id].parent ?? undefined;
  }
  return out.reverse();
}

function toMessage(m: GptMessage): Message | null {
  const role = m.author?.role;
  if (role !== 'user' && role !== 'assistant') return null;
  if (m.metadata?.is_visually_hidden_from_conversation) return null;
  if (role === 'assistant' && m.recipient && m.recipient !== 'all') return null; // a tool call, not a reply
  const type = m.content?.content_type;
  if (type !== 'text' && type !== 'multimodal_text') return null; // code, thoughts, browsing, custom instructions
  let uploads = 0;
  const texts: string[] = [];
  for (const part of m.content?.parts ?? []) {
    if (typeof part === 'string') texts.push(part);
    else if (part && typeof part === 'object' && role === 'user') uploads++;
  }
  const text = texts.join('\n').trim();
  if (!text && !uploads) return null;
  return { role, text, time: secToMs(m.create_time), uploads };
}

export function parseChatGPT(conv: GptConversation, index: number): Conversation | null {
  const map = conv.mapping ?? {};
  const messages = visibleThread(conv).flatMap(n => (n.message ? [toMessage(n.message)] : [])).filter((m): m is Message => m !== null);
  if (!messages.some(m => m.role === 'user')) return null;

  // Branches: a node with several children means the user regenerated an answer or edited a prompt.
  let regenerations = 0;
  let edits = 0;
  for (const node of Object.values(map)) {
    const kids = (node.children ?? []).filter(k => map[k]?.message);
    if (kids.length < 2) continue;
    const role = map[kids[0]].message?.author?.role;
    if (role === 'assistant') regenerations += kids.length - 1;
    else if (role === 'user') edits += kids.length - 1;
  }

  const created = secToMs(conv.create_time) ?? messages.find(m => m.time)?.time ?? 0;
  return {
    id: conv.conversation_id ?? conv.id ?? `chatgpt-${index}`,
    provider: 'chatgpt',
    title: (conv.title ?? '').trim() || 'Untitled chat',
    created,
    messages,
    regenerations,
    edits,
    model: conv.default_model_slug ?? null,
  };
}
