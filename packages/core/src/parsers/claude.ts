/**
 * Claude export (conversations.json from Settings > Privacy > Export data).
 * A flat list per conversation in `chat_messages` (some exports use `messages`), with `sender`
 * "human" or "assistant" and the text in `content` blocks or in `text`.
 */
import type { Conversation, Message } from '../types';

interface ClaudeBlock { type?: string; text?: string }
interface ClaudeMessage {
  uuid?: string;
  sender?: string;
  role?: string;
  text?: string;
  content?: ClaudeBlock[];
  created_at?: string;
  attachments?: unknown[];
  files?: unknown[];
  parent_message_uuid?: string;
}
export interface ClaudeConversation {
  uuid?: string;
  name?: string;
  created_at?: string;
  chat_messages?: ClaudeMessage[];
  messages?: ClaudeMessage[];
}

export function isClaude(x: unknown): x is ClaudeConversation {
  if (!x || typeof x !== 'object') return false;
  const c = x as ClaudeConversation;
  return Array.isArray(c.chat_messages) || (typeof c.uuid === 'string' && Array.isArray(c.messages));
}

const isoToMs = (s: unknown): number | null => {
  if (typeof s !== 'string') return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
};

function toMessage(m: ClaudeMessage): Message | null {
  const who = m.sender ?? m.role;
  const role = who === 'human' || who === 'user' ? 'user' : who === 'assistant' ? 'assistant' : null;
  if (!role) return null;
  const blocks = (m.content ?? []).filter(b => b?.type === 'text' && typeof b.text === 'string').map(b => b.text as string);
  const text = (blocks.length ? blocks.join('\n\n') : m.text ?? '').trim();
  const uploads = role === 'user' ? (m.files?.length ?? 0) + (m.attachments?.length ?? 0) : 0;
  if (!text && !uploads) return null;
  return { role, text, time: isoToMs(m.created_at), uploads };
}

export function parseClaude(conv: ClaudeConversation, index: number): Conversation | null {
  const raw = conv.chat_messages ?? conv.messages ?? [];
  const messages = raw.map(toMessage).filter((m): m is Message => m !== null);
  if (!messages.some(m => m.role === 'user')) return null;

  // Newer exports link messages to a parent; several answers on one parent are retries.
  let regenerations = 0;
  let edits = 0;
  const byParent = new Map<string, ClaudeMessage[]>();
  for (const m of raw) {
    if (!m.parent_message_uuid) continue;
    const list = byParent.get(m.parent_message_uuid) ?? [];
    list.push(m);
    byParent.set(m.parent_message_uuid, list);
  }
  for (const list of byParent.values()) {
    if (list.length < 2) continue;
    if ((list[0].sender ?? list[0].role) === 'assistant') regenerations += list.length - 1;
    else edits += list.length - 1;
  }

  return {
    id: conv.uuid ?? `claude-${index}`,
    provider: 'claude',
    title: (conv.name ?? '').trim() || 'Untitled chat',
    created: isoToMs(conv.created_at) ?? messages.find(m => m.time)?.time ?? 0,
    messages,
    regenerations,
    edits,
    model: null,
  };
}
