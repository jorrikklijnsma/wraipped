#!/usr/bin/env node
// Wraipped CLI, bundled from packages/cli/src/wraipped.ts. Do not edit by hand.

// src/wraipped.ts
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { promisify } from "node:util";
import { inflateRaw } from "node:zlib";

// ../core/src/types.ts
var WrappedError = class extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "WrappedError";
  }
  code;
};

// ../core/src/zip.ts
var SIG_EOCD = 101010256;
var SIG_EOCD64 = 101075792;
var SIG_LOCATOR64 = 117853008;
var SIG_CENTRAL = 33639248;
var SIG_LOCAL = 67324752;
var MAX32 = 4294967295;
var view = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
var utf8 = new TextDecoder("utf-8");
async function looksLikeZip(src) {
  if (src.size < 4) return false;
  const head = await src.read(0, 4);
  return view(head).getUint32(0, true) === SIG_LOCAL;
}
async function listZip(src) {
  const tailLen = Math.min(src.size, 22 + 65535 + 20);
  const tail = await src.read(src.size - tailLen, tailLen);
  const dv = view(tail);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (dv.getUint32(i, true) === SIG_EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new WrappedError("not-zip", "This file is not a zip we can open. Try the original download from the email.");
  let count2 = dv.getUint16(eocd + 10, true);
  let cdSize = dv.getUint32(eocd + 12, true);
  let cdOffset = dv.getUint32(eocd + 16, true);
  if (cdOffset === MAX32 || cdSize === MAX32 || count2 === 65535) {
    const loc = eocd - 20;
    if (loc < 0 || dv.getUint32(loc, true) !== SIG_LOCATOR64) throw new WrappedError("not-zip", "This zip looks damaged. Try downloading the export again.");
    const rec = view(await src.read(Number(dv.getBigUint64(loc + 8, true)), 56));
    if (rec.getUint32(0, true) !== SIG_EOCD64) throw new WrappedError("not-zip", "This zip looks damaged. Try downloading the export again.");
    count2 = Number(rec.getBigUint64(32, true));
    cdSize = Number(rec.getBigUint64(40, true));
    cdOffset = Number(rec.getBigUint64(48, true));
  }
  const cd = await src.read(cdOffset, cdSize);
  const d = view(cd);
  const entries = [];
  let p = 0;
  for (let i = 0; i < count2 && p + 46 <= cd.length; i++) {
    if (d.getUint32(p, true) !== SIG_CENTRAL) break;
    const flags = d.getUint16(p + 8, true);
    const method = d.getUint16(p + 10, true);
    let compressedSize = d.getUint32(p + 20, true);
    let size = d.getUint32(p + 24, true);
    const nameLen = d.getUint16(p + 28, true);
    const extraLen = d.getUint16(p + 30, true);
    const commentLen = d.getUint16(p + 32, true);
    let localOffset = d.getUint32(p + 42, true);
    const name = utf8.decode(cd.subarray(p + 46, p + 46 + nameLen));
    let x = p + 46 + nameLen;
    const end = x + extraLen;
    while (x + 4 <= end) {
      const id = d.getUint16(x, true);
      const len = d.getUint16(x + 2, true);
      if (id === 1) {
        let q = x + 4;
        if (size === MAX32) {
          size = Number(d.getBigUint64(q, true));
          q += 8;
        }
        if (compressedSize === MAX32) {
          compressedSize = Number(d.getBigUint64(q, true));
          q += 8;
        }
        if (localOffset === MAX32) {
          localOffset = Number(d.getBigUint64(q, true));
        }
      }
      x += 4 + len;
    }
    entries.push({ name, method, encrypted: (flags & 1) === 1, compressedSize, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}
async function readEntry(src, entry, inflate2) {
  if (entry.encrypted) throw new WrappedError("encrypted", "This zip has a password. Use the original export from the email.");
  const head = view(await src.read(entry.localOffset, 30));
  if (head.getUint32(0, true) !== SIG_LOCAL) throw new WrappedError("not-zip", "This zip looks damaged. Try downloading the export again.");
  const start = entry.localOffset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const raw = await src.read(start, entry.compressedSize);
  if (entry.method === 0) return raw;
  if (entry.method === 8) return inflate2(raw);
  throw new WrappedError("unreadable", `This zip uses a compression we cannot read (method ${entry.method}). Try the original export from the email.`);
}

// ../core/src/parsers/chatgpt.ts
function isChatGPT(x) {
  return !!x && typeof x === "object" && "mapping" in x && typeof x.mapping === "object";
}
var secToMs = (s) => typeof s === "number" && Number.isFinite(s) && s > 0 ? Math.round(s * 1e3) : null;
function visibleThread(conv) {
  const map = conv.mapping ?? {};
  let id = conv.current_node && map[conv.current_node] ? conv.current_node : void 0;
  if (!id) {
    let root = Object.keys(map).find((k) => !map[k].parent);
    const seen2 = /* @__PURE__ */ new Set();
    while (root && !seen2.has(root)) {
      seen2.add(root);
      const kids = (map[root].children ?? []).filter((k) => map[k]);
      if (!kids.length) break;
      root = kids[kids.length - 1];
    }
    id = root;
  }
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  while (id && map[id] && !seen.has(id)) {
    seen.add(id);
    out.push(map[id]);
    id = map[id].parent ?? void 0;
  }
  return out.reverse();
}
function toMessage(m) {
  const role = m.author?.role;
  if (role !== "user" && role !== "assistant") return null;
  if (m.metadata?.is_visually_hidden_from_conversation) return null;
  if (role === "assistant" && m.recipient && m.recipient !== "all") return null;
  const type = m.content?.content_type;
  if (type !== "text" && type !== "multimodal_text") return null;
  let uploads = 0;
  const texts = [];
  for (const part of m.content?.parts ?? []) {
    if (typeof part === "string") texts.push(part);
    else if (part && typeof part === "object" && role === "user") uploads++;
  }
  const text = texts.join("\n").trim();
  if (!text && !uploads) return null;
  return { role, text, time: secToMs(m.create_time), uploads };
}
function parseChatGPT(conv, index) {
  const map = conv.mapping ?? {};
  const messages = visibleThread(conv).flatMap((n) => n.message ? [toMessage(n.message)] : []).filter((m) => m !== null);
  if (!messages.some((m) => m.role === "user")) return null;
  let regenerations = 0;
  let edits = 0;
  for (const node of Object.values(map)) {
    const kids = (node.children ?? []).filter((k) => map[k]?.message);
    if (kids.length < 2) continue;
    const role = map[kids[0]].message?.author?.role;
    if (role === "assistant") regenerations += kids.length - 1;
    else if (role === "user") edits += kids.length - 1;
  }
  const created = secToMs(conv.create_time) ?? messages.find((m) => m.time)?.time ?? 0;
  return {
    id: conv.conversation_id ?? conv.id ?? `chatgpt-${index}`,
    provider: "chatgpt",
    title: (conv.title ?? "").trim() || "Untitled chat",
    created,
    messages,
    regenerations,
    edits,
    model: conv.default_model_slug ?? null
  };
}

// ../core/src/parsers/claude.ts
function isClaude(x) {
  if (!x || typeof x !== "object") return false;
  const c = x;
  return Array.isArray(c.chat_messages) || typeof c.uuid === "string" && Array.isArray(c.messages);
}
var isoToMs = (s) => {
  if (typeof s !== "string") return null;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
};
function toMessage2(m) {
  const who = m.sender ?? m.role;
  const role = who === "human" || who === "user" ? "user" : who === "assistant" ? "assistant" : null;
  if (!role) return null;
  const blocks = (m.content ?? []).filter((b) => b?.type === "text" && typeof b.text === "string").map((b) => b.text);
  const text = (blocks.length ? blocks.join("\n\n") : m.text ?? "").trim();
  const uploads = role === "user" ? (m.files?.length ?? 0) + (m.attachments?.length ?? 0) : 0;
  if (!text && !uploads) return null;
  return { role, text, time: isoToMs(m.created_at), uploads };
}
function parseClaude(conv, index) {
  const raw = conv.chat_messages ?? conv.messages ?? [];
  const messages = raw.map(toMessage2).filter((m) => m !== null);
  if (!messages.some((m) => m.role === "user")) return null;
  let regenerations = 0;
  let edits = 0;
  const byParent = /* @__PURE__ */ new Map();
  for (const m of raw) {
    if (!m.parent_message_uuid) continue;
    const list = byParent.get(m.parent_message_uuid) ?? [];
    list.push(m);
    byParent.set(m.parent_message_uuid, list);
  }
  for (const list of byParent.values()) {
    if (list.length < 2) continue;
    if ((list[0].sender ?? list[0].role) === "assistant") regenerations += list.length - 1;
    else edits += list.length - 1;
  }
  return {
    id: conv.uuid ?? `claude-${index}`,
    provider: "claude",
    title: (conv.name ?? "").trim() || "Untitled chat",
    created: isoToMs(conv.created_at) ?? messages.find((m) => m.time)?.time ?? 0,
    messages,
    regenerations,
    edits,
    model: null
  };
}

// ../core/src/load.ts
var CONVERSATIONS_FILE = /(^|\/)conversations(-\d+)?\.json$/i;
var USERS_FILE = /(^|\/)users?\.json$/i;
var junk = (n) => n.includes("__MACOSX/") || /(^|\/)\._/.test(n);
var utf82 = new TextDecoder("utf-8");
function parseJson(bytes, label) {
  try {
    return JSON.parse(utf82.decode(bytes));
  } catch (err) {
    if (err instanceof RangeError) {
      throw new WrappedError("too-big", "This export is too large to open in one go. The Claude Code version can handle it, or try again on a computer with more memory.");
    }
    throw new WrappedError("unreadable", `${label} is not valid JSON. Try downloading the export again.`);
  }
}
function conversationsIn(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object" && Array.isArray(data.conversations)) {
    return data.conversations;
  }
  return null;
}
function firstName(data) {
  const users = Array.isArray(data) ? data : [data];
  for (const u of users) {
    if (!u || typeof u !== "object") continue;
    const full = u.full_name ?? u.name;
    if (typeof full === "string" && full.trim()) return full.trim().split(/\s+/)[0];
  }
  return null;
}
async function loadExports(files, opts) {
  const conversations = [];
  const providers = /* @__PURE__ */ new Set();
  const seen = /* @__PURE__ */ new Set();
  const used = [];
  const warnings = [];
  let name = null;
  const add = (data, label) => {
    const list = conversationsIn(data);
    if (!list) {
      warnings.push(`${label}: no conversation list inside, skipped`);
      return;
    }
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
      const entries = (await listZip(file)).filter((e) => !junk(e.name));
      const parts2 = entries.filter((e) => CONVERSATIONS_FILE.test(e.name)).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
      if (!parts2.length) {
        warnings.push(`${file.name}: no conversations file inside`);
        continue;
      }
      for (const entry of parts2) add(parseJson(await readEntry(file, entry, opts.inflate), entry.name), `${file.name} > ${entry.name}`);
      const users = entries.find((e) => USERS_FILE.test(e.name));
      if (users && !name) {
        try {
          name = firstName(parseJson(await readEntry(file, users, opts.inflate), users.name));
        } catch {
        }
      }
    } else if (/\.json$/i.test(file.name)) {
      if (USERS_FILE.test(file.name)) {
        try {
          name ??= firstName(parseJson(await file.read(0, file.size), file.name));
        } catch {
        }
      } else if (CONVERSATIONS_FILE.test(file.name) || files.length === 1) {
        add(parseJson(await file.read(0, file.size), file.name), file.name);
      }
    } else {
      warnings.push(`${file.name}: not a zip or JSON file, skipped`);
    }
  }
  if (!conversations.length) {
    throw new WrappedError("no-conversations", "We couldn't find any ChatGPT or Claude chats in this file. Use the zip from the export email.");
  }
  conversations.sort((a, b) => a.created - b.created);
  return { conversations, providers: [...providers], name, files: used, warnings };
}

// ../core/src/text.ts
var WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
var CODE_FENCE = /```[\s\S]*?(```|$)/g;
var countWords = (text) => text.match(WORD)?.length ?? 0;
var tokens = (text) => text.replace(CODE_FENCE, " ").toLowerCase().match(WORD) ?? [];
var THANKS = /\b(thanks|thank you|thank u|thx|tysm|cheers|bedankt|dankjewel|dank je|dank u|merci|danke|gracias|grazie|obrigad[oa])\b/i;
var PLEASE = /\b(please|pls|plz|alsjeblieft|alsjeblief|alstublieft|bitte|por favor|s'il (?:te|vous) pla[iî]t|per favore)\b/i;
var SORRY = /\b(sorry|my bad|apologi[sz]e|my apologies|excuses|entschuldigung|perd[oó]n|d[ée]sol[ée])\b/i;
var QUESTION = /\?\s*$/m;
var ERROR = /(Traceback \(most recent call last\)|\b[A-Z][A-Za-z]*(?:Error|Exception)\b|\bnpm ERR!|\berror TS\d+|\bUncaught\b|\bSegmentation fault\b|\bfatal: )/;
var ERROR_NAME = /\b([A-Z][A-Za-z]*(?:Error|Exception))\b/;
var hasCode = (text) => text.includes("```");
function isShouting(text) {
  let letters = 0;
  let upper = 0;
  for (const ch of text) {
    const lo = ch.toLowerCase();
    const up = ch.toUpperCase();
    if (lo === up) continue;
    letters++;
    if (ch === up) upper++;
  }
  return letters >= 8 && upper / letters >= 0.8;
}
var errorName = (text) => text.match(ERROR_NAME)?.[1] ?? null;
var TICS = /* @__PURE__ */ new Set([
  "actually",
  "basically",
  "literally",
  "honestly",
  "seriously",
  "obviously",
  "definitely",
  "totally",
  "exactly",
  "perfect",
  "awesome",
  "amazing",
  "brilliant",
  "great",
  "nice",
  "cool",
  "wow",
  "lol",
  "haha",
  "hmm",
  "hm",
  "okay",
  "ok",
  "wait",
  "again",
  "quick",
  "quickly",
  "simple",
  "simply",
  "maybe",
  "probably",
  "super",
  "really",
  "weird",
  "chill",
  "vibe",
  "vibes",
  "eigenlijk",
  "gewoon",
  "echt",
  "toch",
  "nou",
  "ok\xE9",
  "misschien",
  "lekker",
  "prima",
  "mooi",
  "eigentlich",
  "halt",
  "genau",
  "bueno",
  "vale",
  "genre",
  "bref",
  "vraiment"
]);
var TIC_ALIAS = { ok: "okay", "ok\xE9": "okay", hm: "hmm", quickly: "quick", simply: "simple", vibe: "vibes" };
var STOPWORDS = new Set(`
a about above after again all also am an and any are as at be because been before being below between both but by can could
did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it
its just me more most my no nor not now of off on once only or other our out over own same she should so some such than that
the their them then there these they this those through to too under until up very was we were what when where which while
who whom why will with would you your yours yourself i'm it's don't can't i've i'd let's that's what's there's
use using used make made get got want need like one two new way also how's thing things something anything
de het een en van in is dat op te met voor niet zijn je ik er aan als ook maar om wat bij dan nog wel naar uit of door over
hoe kan heb hebben mijn jij wij we ze zo die dit deze moet worden wordt was waren meer geen al
der die das und ist nicht ich du sie es ein eine zu mit auf f\xFCr von den dem im wie was
le la les un une des et est pas je tu il elle en du pour que qui dans sur avec
el los las una y es no yo que en por para con del lo se
`.split(/\s+/).filter(Boolean));
var TITLE_FILLER = new Set(`
help request question questions chat conversation new guide tips ideas overview explanation explained explain
create creating write writing summary summarize list best how what why using use vs code issue fix fixing error part
hulp vraag vragen gesprek uitleg
`.split(/\s+/).filter(Boolean));

// ../core/src/metrics.ts
var DAY = 864e5;
var pad = (n) => String(n).padStart(2, "0");
var dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
var dayNumber = (d) => Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
var dayOfYear = (d) => dayNumber(d) - Math.round(Date.UTC(d.getFullYear(), 0, 1) / DAY) + 1;
function pickYear(conversations) {
  const days = /* @__PURE__ */ new Map();
  for (const c of conversations) for (const m of c.messages) {
    if (m.role !== "user") continue;
    const t = m.time ?? c.created;
    if (!t) continue;
    const d = new Date(t);
    const set2 = days.get(d.getFullYear()) ?? /* @__PURE__ */ new Set();
    set2.add(dayKey(d));
    days.set(d.getFullYear(), set2);
  }
  const years = [...days.keys()].sort((a, b) => b - a);
  if (!years.length) throw new WrappedError("empty-year", "Your export has no dated messages, so there is no year to wrap.");
  if (years.length > 1 && (days.get(years[0])?.size ?? 0) < 21) return years[1];
  return years[0];
}
function top(map) {
  let best = null;
  for (const e of map) if (!best || e[1] > best[1]) best = e;
  return best;
}
function computeMetrics(conversations, year = pickYear(conversations)) {
  const hours = new Array(24).fill(0);
  const weekdays = new Array(7).fill(0);
  const months = new Array(12).fill(0);
  const weekBuckets = new Array(52).fill(0);
  const perDay = /* @__PURE__ */ new Map();
  const tics = /* @__PURE__ */ new Map();
  const words = /* @__PURE__ */ new Map();
  const errorNames = /* @__PURE__ */ new Map();
  const titleWords = /* @__PURE__ */ new Map();
  const models = /* @__PURE__ */ new Map();
  const chatCounts = /* @__PURE__ */ new Map();
  let userMessages = 0, assistantMessages = 0, wordsSent = 0, wordsReceived = 0;
  let thanks = 0, please = 0, sorry = 0, shouting = 0, questions = 0, errors = 0, codeMessages = 0, uploads = 0;
  let regenerations = 0, edits = 0;
  let last = 0;
  let latestNight = null;
  let dataAfterYear = false;
  for (const c of conversations) {
    let inYear = 0;
    let lastUserTime = c.created;
    for (const m of c.messages) {
      const t = m.time ?? (m.role === "user" ? c.created : lastUserTime);
      if (!t) continue;
      const d = new Date(t);
      if (d.getFullYear() > year) dataAfterYear = true;
      if (d.getFullYear() !== year) continue;
      if (m.role === "assistant") {
        assistantMessages++;
        wordsReceived += countWords(m.text);
        continue;
      }
      lastUserTime = t;
      inYear++;
      userMessages++;
      last = Math.max(last, t);
      wordsSent += countWords(m.text);
      uploads += m.uploads;
      hours[d.getHours()]++;
      weekdays[d.getDay()]++;
      months[d.getMonth()]++;
      weekBuckets[Math.min(51, Math.floor((dayOfYear(d) - 1) / 7))]++;
      const key = dayKey(d);
      const day2 = perDay.get(key) ?? /* @__PURE__ */ new Map();
      day2.set(c, (day2.get(c) ?? 0) + 1);
      perDay.set(key, day2);
      if (THANKS.test(m.text)) thanks++;
      if (PLEASE.test(m.text)) please++;
      if (SORRY.test(m.text)) sorry++;
      if (QUESTION.test(m.text)) questions++;
      if (isShouting(m.text)) shouting++;
      if (hasCode(m.text)) codeMessages++;
      if (ERROR.test(m.text)) {
        errors++;
        const name = errorName(m.text);
        if (name) errorNames.set(name, (errorNames.get(name) ?? 0) + 1);
      }
      for (const raw of tokens(m.text)) {
        const w = TIC_ALIAS[raw] ?? raw;
        if (TICS.has(w)) {
          const e = tics.get(w) ?? { count: 0, chats: /* @__PURE__ */ new Set() };
          e.count++;
          e.chats.add(c);
          tics.set(w, e);
        } else if (w.length >= 4 && !STOPWORDS.has(w) && new RegExp("^\\p{L}+$", "u").test(w)) {
          const e = words.get(w) ?? { count: 0, chats: /* @__PURE__ */ new Set() };
          e.count++;
          e.chats.add(c);
          words.set(w, e);
        }
      }
      const minutes = d.getHours() * 60 + d.getMinutes();
      if (minutes < 300 && (!latestNight || minutes > latestNight.minutes)) latestNight = { minutes, t, title: c.title };
    }
    if (!inYear) continue;
    chatCounts.set(c, inYear);
    regenerations += c.regenerations;
    edits += c.edits;
    if (c.model) models.set(c.model, (models.get(c.model) ?? 0) + 1);
    for (const w of new Set(tokens(c.title))) {
      if (w.length >= 3 && new RegExp("^\\p{L}+$", "u").test(w) && !STOPWORDS.has(w) && !TITLE_FILLER.has(w)) titleWords.set(w, (titleWords.get(w) ?? 0) + 1);
    }
  }
  if (!userMessages) throw new WrappedError("empty-year", `Your export has no messages from ${year}.`);
  const lastDate = new Date(last);
  const daysInRange = dataAfterYear ? dayOfYear(new Date(year, 11, 31)) : dayOfYear(lastDate);
  const dayNums = [...perDay.keys()].map((k) => {
    const [y, mo, da] = k.split("-").map(Number);
    return dayNumber(new Date(y, mo - 1, da));
  }).sort((a, b) => a - b);
  let longestStreak = 0;
  for (let i = 0, run = 0; i < dayNums.length; i++) {
    run = i && dayNums[i] === dayNums[i - 1] + 1 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
  }
  let busiestDay = null;
  for (const [date, convs] of perDay) {
    let total = 0;
    for (const n of convs.values()) total += n;
    if (!busiestDay || total > busiestDay.messages) busiestDay = { date, messages: total, title: top(convs)[0].title };
  }
  const longest = top(chatCounts);
  const first = [...chatCounts.keys()].sort((a, b) => a.created - b.created)[0];
  const peak = top(new Map(hours.map((n, h) => [h, n])));
  const max = Math.max(...weekBuckets, 1);
  const ticTop = top(new Map([...tics].map(([w, e]) => [w, e.count])));
  const wordTop = top(new Map([...words].map(([w, e]) => [w, e.count])));
  const word = ticTop && ticTop[1] >= 10 ? { word: ticTop[0], count: ticTop[1], chats: tics.get(ticTop[0]).chats.size, isTic: true } : wordTop && wordTop[1] >= 5 ? { word: wordTop[0], count: wordTop[1], chats: words.get(wordTop[0]).chats.size, isTic: false } : null;
  return {
    year,
    daysInRange,
    lastDay: dayKey(lastDate),
    conversations: chatCounts.size,
    userMessages,
    assistantMessages,
    wordsSent,
    wordsReceived,
    activeDays: perDay.size,
    longestStreak,
    weeks: weekBuckets.map((n) => Math.round(n / max * 1e3) / 1e3),
    months,
    hours,
    weekdays,
    peakHour: peak && peak[1] > 0 ? peak[0] : null,
    nightShare: (hours[0] + hours[1] + hours[2] + hours[3] + hours[4]) / userMessages,
    earlyShare: (hours[5] + hours[6] + hours[7] + hours[8]) / userMessages,
    weekendShare: (weekdays[0] + weekdays[6]) / userMessages,
    busiestDay,
    longestChat: longest ? { title: longest[0].title, messages: longest[1], date: dayKey(new Date(longest[0].created)) } : null,
    firstChat: first ? { title: first.title, date: dayKey(new Date(first.created)) } : null,
    latestNight: latestNight ? { time: `${pad(Math.floor(latestNight.minutes / 60))}:${pad(latestNight.minutes % 60)}`, date: dayKey(new Date(latestNight.t)), title: latestNight.title } : null,
    thanks,
    please,
    sorry,
    shouting,
    questions,
    errors,
    topError: top(errorNames)?.[0] ?? null,
    codeMessages,
    uploads,
    word,
    titleWords: [...titleWords].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w, count2]) => ({ word: w, count: count2 })),
    regenerations,
    edits,
    oneMessageChats: [...chatCounts.values()].filter((n) => n === 1).length,
    avgWords: wordsSent / userMessages,
    replyRatio: wordsSent ? wordsReceived / wordsSent : 0,
    topModel: top(models)?.[0] ?? null
  };
}

// ../core/src/format.ts
var nf = new Intl.NumberFormat("en-US");
var fmt = (n) => nf.format(Math.round(n));
var SMALL = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
  "twenty"
];
var spell = (n) => n >= 0 && n <= 20 ? SMALL[Math.round(n)] : fmt(n);
var pct = (share2) => Math.round(share2 * 100);
var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
var MONTH_SHORT = MONTHS.map((m) => m.slice(0, 3).toUpperCase());
var hourLabel = (h) => h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`;
function clockLabel(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
var parts = (key) => key.split("-").map(Number);
var dayLabel = (key) => {
  const [, m, d] = parts(key);
  return `${MONTH_SHORT[m - 1]} ${d}`;
};
var longDate = (key) => {
  const [, m, d] = parts(key);
  return `${MONTHS[m - 1]} ${d}`;
};
function quote(title, max = 38) {
  const t = title.trim();
  if (t.length <= max) return `\u201C${t}\u201D`;
  const cut = t.slice(0, max).replace(/\s+\S*$/, "");
  return `\u201C${cut || t.slice(0, max)}\u2026\u201D`;
}

// ../core/src/story.ts
var share = (n, m) => n / Math.max(1, m.userMessages);
var PERSONAS = [
  { id: "night-owl", value: "NIGHT|OWL", name: "The night owl", short: "Night owl", line: "Up when the servers are quiet.", score: (m) => m.nightShare / 0.15 },
  { id: "early-bird", value: "EARLY|BIRD", name: "The early bird", short: "Early bird", line: "Ideas before coffee.", score: (m) => m.earlyShare / 0.2 },
  { id: "bug-hunter", value: "BUG|HUNTER", name: "The bug hunter", short: "Bug hunter", line: "Error in, fix out. All year.", score: (m) => share(m.errors, m) / 0.08 },
  { id: "charmer", value: "THE|CHARMER", name: "The charmer", short: "Charmer", line: "Polite to the machines. Just in case.", score: (m) => share(m.thanks + m.please, m) / 0.15 },
  { id: "novelist", value: "THE|NOVELIST", name: "The novelist", short: "Novelist", line: "Why use ten words when four hundred will do?", score: (m) => m.avgWords / 80 },
  { id: "rapid-fire", value: "RAPID|FIRE", name: "Rapid fire", short: "Rapid fire", line: "Short questions. Lots of them.", score: (m) => (m.avgWords > 0 ? 12 / m.avgWords : 0) * Math.min(1, m.userMessages / 1500) },
  { id: "perfectionist", value: "ONE|MORE|TRY", name: "The perfectionist", short: "Perfectionist", line: "First drafts are for other people.", score: (m) => (m.regenerations + m.edits) / Math.max(1, m.conversations) / 0.5 },
  { id: "weekend", value: "WEEKEND|WARRIOR", name: "The weekend warrior", short: "Weekender", line: "Weekdays are for work. Weekends are for prompts.", score: (m) => m.weekendShare / 0.4 },
  { id: "regular", value: "DAILY|RITUAL", name: "The regular", short: "Regular", line: "Some people journal. You prompt.", score: (m) => m.activeDays / Math.max(1, m.daysInRange) / 0.75 },
  { id: "deep-diver", value: "DEEP|DIVER", name: "The deep diver", short: "Deep diver", line: "Why stop at one answer when there are forty?", score: (m) => m.userMessages / Math.max(1, m.conversations) / 15 },
  { id: "curious", value: "ALWAYS|ASKING", name: "The curious one", short: "Curious one", line: "Every answer came with a new question.", score: (m) => share(m.questions, m) / 0.5 }
];
function pickPersona(m) {
  let best = PERSONAS[PERSONAS.length - 1];
  let bestScore = 1;
  for (const p of PERSONAS) {
    const s = p.score(m);
    if (Number.isFinite(s) && s > bestScore) {
      best = p;
      bestScore = s;
    }
  }
  return best;
}
function candidateFacts(m) {
  const out = [];
  const add = (ok, c) => {
    if (ok) out.push(c);
  };
  const perDay = m.userMessages / Math.max(1, m.activeDays);
  add(m.thanks >= 10, { id: "thanks", score: share(m.thanks, m) / 0.02, label: "Times you said thank you", short: "Thank yous", value: fmt(m.thanks), caption: "You never had to.", sub: `That's ${pct(share(m.thanks, m))}% of everything you sent.` });
  if (m.longestChat) add(m.longestChat.messages >= 25, { id: "longest", score: m.longestChat.messages / 80, label: "Messages in your longest chat", short: "Longest chat", value: fmt(m.longestChat.messages), caption: quote(m.longestChat.title), sub: `Started ${longDate(m.longestChat.date)}.` });
  if (m.busiestDay) add(m.busiestDay.messages >= 15, { id: "busiest", score: m.busiestDay.messages / perDay / 3, label: "Your busiest day", short: "Busiest day", value: dayLabel(m.busiestDay.date), caption: `${fmt(m.busiestDay.messages)} messages in one day.`, sub: `Mostly ${quote(m.busiestDay.title)}.` });
  add(m.regenerations >= 20, { id: "retries", score: m.regenerations / Math.max(1, m.conversations) / 0.1, label: "Times you asked for a new answer", short: "Retries", value: fmt(m.regenerations), caption: "Close, but not quite.", sub: m.edits ? `Plus ${fmt(m.edits)} prompts you rewrote.` : void 0 });
  add(m.sorry >= 5, { id: "sorry", score: m.sorry / 40, label: "Times you said sorry to an AI", short: "Sorrys", value: fmt(m.sorry), caption: "It was never mad at you." });
  add(m.shouting >= 10, { id: "caps", score: m.shouting / 40, label: "Messages in ALL CAPS", short: "All caps", value: fmt(m.shouting), caption: "Inside voice, please." });
  add(m.errors >= 10, { id: "errors", score: share(m.errors, m) / 0.03, label: "Error messages you pasted", short: "Errors", value: fmt(m.errors), caption: m.topError ? `Mostly ${m.topError}.` : "It worked on your machine.", sub: m.topError ? "It worked on your machine." : void 0 });
  if (m.latestNight) add(true, { id: "latest", score: Number(m.latestNight.time.slice(0, 2)) >= 2 ? 1.3 : 0.9, label: "Your latest message of the year", short: "Latest", value: clockLabel(m.latestNight.time), caption: quote(m.latestNight.title), sub: `${longDate(m.latestNight.date)}. Could it have waited? No.` });
  add(m.oneMessageChats >= 20, { id: "ghosted", score: m.oneMessageChats / Math.max(1, m.conversations) / 0.2, label: "Chats you left after one message", short: "Ghosted", value: fmt(m.oneMessageChats), caption: "Ghosted." });
  add(m.please >= 20 && m.thanks < 10, { id: "please", score: share(m.please, m) / 0.04, label: "Times you said please", short: "Pleases", value: fmt(m.please), caption: "Manners cost nothing. Tokens do." });
  add(m.uploads >= 20, { id: "uploads", score: m.uploads / 200, label: "Files and images you shared", short: "Uploads", value: fmt(m.uploads), caption: "Show, don't tell." });
  return out.sort((a, b) => b.score - a.score);
}
var HOUR_LINES = [
  [5, "Strictly nocturnal."],
  [9, "Up before the coffee."],
  [12, "Straight to work."],
  [14, "Lunch break, with company."],
  [18, "The afternoon slump, solved."],
  [22, "Evening thinker."],
  [24, "One more question before bed."]
];
function quietMonth(m) {
  const lastMonth = Number(m.lastDay.split("-")[1]) - 1;
  const span = m.months.slice(0, lastMonth);
  if (span.length < 4) return null;
  const sorted = [...span].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const min = Math.min(...span);
  return min < median * 0.5 ? MONTHS[span.indexOf(min)] : null;
}
var MAX_CARDS = 4;
var EDITABLE = /* @__PURE__ */ new Set(["label", "value", "caption", "sub", "reveal", "revealSub", "callout"]);
function buildStory({ metrics: m, name, custom, overrides }) {
  const pages = [];
  const persona = pickPersona(m);
  pages.push({ id: "cold", kind: "cold", label: name ? `${name}, this was your ${m.year} with AI.` : `This was your ${m.year} with AI.`, caption: "One line is one week." });
  const quiet = quietMonth(m);
  pages.push({
    id: "year",
    kind: "year",
    label: `Every week of ${m.year}`,
    caption: "Thicker line, busier week.",
    sub: `You showed up ${fmt(m.activeDays)} of ${fmt(m.daysInRange)} days.${quiet ? ` ${quiet} was suspiciously quiet.` : ""}`,
    weeks: m.weeks
  });
  const perDay = m.conversations / Math.max(1, m.daysInRange);
  pages.push({
    id: "conv",
    kind: "stat",
    label: "Conversations you started",
    value: fmt(m.conversations),
    caption: perDay >= 1.5 ? `About ${spell(Math.round(perDay))} a day.` : perDay >= 0.9 ? "About one a day." : `About ${spell(Math.max(1, Math.round(perDay * 7)))} a week.`,
    sub: m.longestStreak >= 7 ? `Longest streak: ${fmt(m.longestStreak)} days in a row.` : void 0
  });
  const novels = m.wordsSent / 9e4;
  pages.push({
    id: "words",
    kind: "words",
    label: "Words you sent",
    value: fmt(m.wordsSent),
    caption: novels >= 1.5 ? `About ${spell(Math.round(novels))} novels.` : novels >= 0.75 ? "About one novel." : `About ${fmt(Math.max(1, Math.round(m.wordsSent / 275)))} book pages.`,
    sub: m.replyRatio >= 1.5 ? `It wrote back ${Math.round(m.replyRatio * 10) / 10}\xD7 as much.` : void 0
  });
  if (m.peakHour !== null) {
    const h = m.peakHour;
    pages.push({
      id: "hour",
      kind: "hour",
      label: "Your busiest hour",
      value: hourLabel(h),
      callout: m.nightShare >= 0.08 ? `${pct(m.nightShare)}% AFTER MIDNIGHT` : m.earlyShare >= 0.12 ? `${pct(m.earlyShare)}% BEFORE 9 AM` : `${pct(m.hours[h] / m.userMessages)}% IN THIS HOUR`,
      caption: HOUR_LINES.find(([end]) => h < end)[1]
    });
  }
  if (m.word) {
    pages.push({
      id: "lens",
      kind: "lens",
      label: "Your word of the year",
      value: m.word.word,
      caption: "Look closer.",
      reveal: `${fmt(m.word.count)} times.`,
      revealSub: m.word.isTic ? `Across ${fmt(m.word.chats)} chats. You meant it every time.` : `Across ${fmt(m.word.chats)} chats.`
    });
  }
  const cards = [
    ...custom.slice(0, 3).map((c, i) => ({ ...c, id: `custom-${i + 1}` })),
    ...candidateFacts(m)
  ].slice(0, MAX_CARDS);
  for (const c of cards) pages.push({ id: c.id, kind: "card", label: c.label, value: c.value, caption: c.caption, sub: c.sub });
  pages.push({ id: "shatter", kind: "shatter", label: "Everything you said", caption: `${fmt(m.wordsSent + m.wordsReceived)} words between you.`, sub: "Read between the lines." });
  pages.push({ id: "persona", kind: "persona", label: "Your AI persona", value: persona.value, caption: `${persona.name}.`, sub: persona.line });
  const stats = [
    { label: "Conversations", value: fmt(m.conversations) },
    { label: "Words sent", value: fmt(m.wordsSent) },
    { label: "Busiest hour", value: m.peakHour === null ? "n/a" : hourLabel(m.peakHour) },
    { label: "Word of the year", value: m.word?.word ?? "n/a" },
    cards[0] ? { label: cards[0].short, value: cards[0].value } : { label: "Active days", value: fmt(m.activeDays) },
    { label: "Persona", value: persona.short }
  ];
  const final = { title: "Read between the lines.", stats };
  pages.push({ id: "final", kind: "final", label: "", caption: "" });
  for (const [key, text] of Object.entries(overrides)) {
    const [id, field] = key.split(".");
    if (id === "final" && field === "title") {
      final.title = text;
      continue;
    }
    const page = pages.find((p) => p.id === id);
    if (page && EDITABLE.has(field)) page[field] = text;
  }
  return { pages, final };
}
function makeWrapped(load, opts = {}) {
  const metrics2 = computeMetrics(load.conversations, opts.year ?? pickYear(load.conversations));
  return rebuild({
    version: 1,
    year: metrics2.year,
    name: load.name,
    providers: load.providers,
    generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    pages: [],
    final: { title: "", stats: [] },
    metrics: metrics2,
    custom: [],
    overrides: {}
  });
}
function rebuild(w) {
  return { ...w, ...buildStory({ metrics: w.metrics, name: w.name, custom: w.custom, overrides: w.overrides }) };
}

// ../core/src/demo.ts
var weeks = (() => {
  const month = [0.07, 0.065, 0.085, 0.08, 0.085, 0.075, 0.07, 0.03, 0.085, 0.1, 0.145, 0.11];
  let seed = 9;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const w = Array.from({ length: 52 }, (_, i) => month[Math.min(11, Math.floor(i / 4.34))] * (0.7 + rnd() * 0.6));
  for (const i of [31, 32, 33]) w[i] *= 0.18;
  const max = Math.max(...w);
  return w.map((v) => Math.round(v / max * 1e3) / 1e3);
})();
var metrics = {
  year: 2026,
  daysInRange: 365,
  lastDay: "2026-12-31",
  conversations: 6118,
  userMessages: 48210,
  assistantMessages: 48210,
  wordsSent: 412880,
  wordsReceived: 3190400,
  activeDays: 341,
  longestStreak: 64,
  weeks,
  months: [3400, 3100, 4100, 3900, 4100, 3600, 3400, 1300, 4100, 4800, 7e3, 5410],
  hours: [5200, 4900, 3100, 1900, 1100, 400, 300, 600, 1200, 1700, 1900, 1800, 1500, 1600, 1700, 1800, 1700, 1500, 1400, 1600, 2100, 2600, 3200, 4100],
  weekdays: [7900, 6200, 6100, 6e3, 6300, 6400, 9310],
  peakHour: 1,
  nightShare: 0.38,
  earlyShare: 0.05,
  weekendShare: 0.36,
  busiestDay: { date: "2026-03-14", messages: 212, title: "Surprise party for Sam" },
  longestChat: { title: "Lisbon trip, day by day", messages: 312, date: "2026-05-02" },
  firstChat: { title: "New year resolutions that stick", date: "2026-01-01" },
  latestNight: { time: "04:12", date: "2026-11-09", title: "Is it normal that my sourdough screams" },
  thanks: 1284,
  please: 2210,
  sorry: 34,
  shouting: 41,
  questions: 21e3,
  errors: 230,
  topError: "TypeError",
  codeMessages: 900,
  uploads: 120,
  word: { word: "actually", count: 1906, chats: 1140, isTic: true },
  titleWords: [{ word: "sourdough", count: 41 }, { word: "lisbon", count: 33 }, { word: "resume", count: 28 }],
  regenerations: 418,
  edits: 160,
  oneMessageChats: 610,
  avgWords: 8.6,
  replyRatio: 7.7,
  topModel: "gpt-5"
};
var DEMO = rebuild({
  version: 1,
  year: 2026,
  name: null,
  providers: ["chatgpt"],
  generatedAt: "2026-12-31T12:00:00.000Z",
  pages: [],
  final: { title: "", stats: [] },
  metrics,
  custom: [],
  overrides: {}
});

// src/wraipped.ts
var inflate = async (raw) => new Uint8Array(await promisify(inflateRaw)(raw));
var DIR = resolve(".wraipped");
var WRAPPED = join(DIR, "wraipped.json");
var CHATS = join(DIR, "chats.jsonl");
var HELP = `Wraipped CLI. The Claude plugin drives it (in Claude Code and in the Claude app), and it works on its own too.

  find [paths...]                      look for ChatGPT or Claude exports (zip or unzipped folder)
  build <paths...> [--year 2026]       read the export(s), write .wraipped/, print the summary
  summary                              print the summary again
  titles [--grep re] [--month 1-12] [--top] [--sample n] [--limit n]
  count <regex> [--role user|assistant|any]   how often something comes up, by month and by chat
  fact add --label "..." --value "41" --caption "..." [--short "..."] [--sub "..."]
  fact list | fact remove <n>
  set <page.field> "<text>" | set --list | set --clear <page.field>
  render [--out file.html] [--no-open]  write the finished page and open it
  clean                                delete .wraipped (your copied chats)

Nothing here talks to the network. Your chats stay in .wraipped/ on this computer.`;
var CLAUDE_UPLOADS = "/mnt/user-data/uploads";
var CLAUDE_OUTPUTS = "/mnt/user-data/outputs";
var MONTHS2 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function args(argv) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== void 0 && !next.startsWith("--")) {
        opt[key] = next;
        i++;
      } else opt[key] = true;
    } else pos.push(a);
  }
  return { pos, opt };
}
var str = (v) => typeof v === "string" ? v : void 0;
var tilde = (p) => p.startsWith(homedir()) ? `~${p.slice(homedir().length)}` : p;
var mb = (n) => n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${Math.round(n / 1e6)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`;
async function fileInput(path, name = basename(path)) {
  const fh = await open(path, "r");
  const { size } = await fh.stat();
  return {
    name,
    size,
    read: async (offset, length) => {
      const buf = new Uint8Array(length);
      await fh.read(buf, 0, length, offset);
      return buf;
    },
    close: () => fh.close()
  };
}
function loadWrapped() {
  if (!existsSync(WRAPPED)) throw new WrappedError("unreadable", "No .wraipped/wraipped.json here yet. Run `build <export.zip>` first.");
  return JSON.parse(readFileSync(WRAPPED, "utf8"));
}
function saveWrapped(w) {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(WRAPPED, JSON.stringify(rebuild(w), null, 2));
}
function* chats() {
  if (!existsSync(CHATS)) throw new WrappedError("unreadable", "No .wraipped/chats.jsonl here yet. Run `build <export.zip>` first.");
  for (const line of readFileSync(CHATS, "utf8").split("\n")) if (line) yield JSON.parse(line);
}
var yearOf = (t, fallback) => new Date(t ?? fallback).getFullYear();
var day = (t) => new Date(t).toISOString().slice(0, 10);
async function inspectZip(path) {
  const f = await fileInput(path);
  try {
    if (!await looksLikeZip(f)) return null;
    const names = (await listZip(f)).map((e) => e.name);
    if (!names.some((n) => CONVERSATIONS_FILE.test(n))) return null;
    const kind = names.some((n) => /(^|\/)(chat\.html|export_manifest\.json|message_feedback\.json|user\.json)$/.test(n)) ? "ChatGPT" : names.some((n) => /(^|\/)(users|projects|memories)\.json$/.test(n)) ? "Claude" : "ChatGPT or Claude";
    const st = statSync(path);
    return { path, kind, size: st.size, mtime: st.mtimeMs };
  } catch {
    return null;
  } finally {
    await f.close();
  }
}
async function find(paths) {
  const roots = paths.length ? paths : [process.cwd(), CLAUDE_UPLOADS, join(homedir(), "Downloads"), join(homedir(), "Desktop")].filter((p) => existsSync(p));
  const found = [];
  const seen = /* @__PURE__ */ new Set();
  const consider = async (p, depth) => {
    let st;
    try {
      st = statSync(p);
    } catch {
      return;
    }
    if (seen.has(p)) return;
    seen.add(p);
    if (st.isFile() && /\.zip$/i.test(p) && st.size > 1e3) {
      const z = await inspectZip(p);
      if (z) found.push(z);
      return;
    }
    if (st.isFile() && CONVERSATIONS_FILE.test(p)) {
      found.push({ path: p, kind: "ChatGPT or Claude", size: st.size, mtime: st.mtimeMs });
      return;
    }
    if (!st.isDirectory() || depth > 1) return;
    let names;
    try {
      names = readdirSync(p);
    } catch {
      return;
    }
    if (names.some((n) => CONVERSATIONS_FILE.test(n))) {
      const kind = names.includes("chat.html") || names.includes("user.json") ? "ChatGPT" : names.includes("users.json") ? "Claude" : "ChatGPT or Claude";
      found.push({ path: p, kind, size: st.size, mtime: st.mtimeMs });
      return;
    }
    for (const n of names.slice(0, 400)) if (!n.startsWith(".") && n !== "node_modules") await consider(join(p, n), depth + 1);
  };
  for (const r of roots) await consider(resolve(r.replace(/^~(?=$|\/)/, homedir())), 0);
  found.sort((a, b) => b.mtime - a.mtime);
  if (!found.length) {
    console.log(`No ChatGPT or Claude export found in ${roots.map(tilde).join(", ")}.

Get one:
  ChatGPT: Settings > Data controls > Export data
  Claude:  Settings > Privacy > Export data
You get an email with a download link. Then run this again, or pass the path: find <path>`);
    return;
  }
  console.log(`Found ${found.length} export${found.length > 1 ? "s" : ""} (newest first):`);
  found.forEach((f, i) => console.log(`  ${i + 1}. ${tilde(f.path)}  (${f.kind}, ${mb(f.size)}, ${new Date(f.mtime).toDateString().slice(4)})`));
}
async function build(paths, year) {
  if (!paths.length) throw new WrappedError("unreadable", "Pass the export: build <export.zip or folder>. Run `find` to look for one.");
  const inputs = [];
  try {
    for (const p of paths) {
      const abs = resolve(p.replace(/^~(?=$|\/)/, homedir()));
      if (!existsSync(abs)) throw new WrappedError("unreadable", `Can't find ${p}.`);
      if (statSync(abs).isDirectory()) {
        const walk = (dir, depth) => readdirSync(dir).flatMap((n) => {
          const full = join(dir, n);
          if (n.startsWith(".") || n === "__MACOSX") return [];
          if (statSync(full).isDirectory()) return depth < 3 ? walk(full, depth + 1) : [];
          return CONVERSATIONS_FILE.test(n) || USERS_FILE.test(n) || /\.zip$/i.test(n) ? [full] : [];
        });
        for (const f of walk(abs, 0)) inputs.push(await fileInput(f, f.slice(abs.length + 1)));
      } else inputs.push(await fileInput(abs));
    }
    const tty = process.stderr.isTTY;
    const res = await loadExports(inputs, { inflate, onProgress: (p) => {
      if (tty) process.stderr.write(`\rReading\u2026 ${fmt(p.conversations)} chats`);
    } });
    if (tty) process.stderr.write("\n");
    const w = makeWrapped(res, { year });
    mkdirSync(DIR, { recursive: true });
    writeFileSync(join(DIR, ".gitignore"), "*\n");
    writeFileSync(CHATS, res.conversations.map((c) => JSON.stringify({
      id: c.id,
      title: c.title,
      provider: c.provider,
      created: c.created,
      m: c.messages.map((m) => [m.role === "user" ? 0 : 1, m.time, m.text])
    })).join("\n"));
    saveWrapped(w);
    for (const warn of res.warnings) console.log(`note: ${warn}`);
    summary();
  } finally {
    await Promise.all(inputs.map((i) => i.close()));
  }
}
function summary() {
  const w = loadWrapped();
  const m = w.metrics;
  const providers = w.providers.map((p) => p === "chatgpt" ? "ChatGPT" : "Claude").join(" + ");
  const busiest = m.months.map((n, i) => [MONTHS2[i], n]).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([mo, n]) => `${mo} ${fmt(n)}`).join(", ");
  console.log(`
Wraipped ${w.year} \xB7 ${providers}${w.name ? ` \xB7 ${w.name}` : ""}
${fmt(m.conversations)} conversations \xB7 ${fmt(m.userMessages)} messages sent \xB7 ${fmt(m.wordsSent)} words \xB7 active ${fmt(m.activeDays)} of ${fmt(m.daysInRange)} days
Busiest months: ${busiest}. Peak hour: ${m.peakHour ?? "n/a"}:00. Night share ${Math.round(m.nightShare * 100)}%.
Title words: ${m.titleWords.slice(0, 10).map((t) => `${t.word} (${t.count})`).join(", ") || "none"}

Pages (id: what it says):`);
  for (const p of w.pages) {
    if (p.kind === "final") {
      console.log(`  final: "${w.final.title}" \xB7 ${w.final.stats.map((s) => `${s.label} ${s.value}`).join(" \xB7 ")}`);
      continue;
    }
    console.log(`  ${p.id}: ${p.label}${p.value ? ` [${p.value}]` : ""} / ${p.caption}${p.sub ? ` / ${p.sub}` : ""}${p.reveal ? ` / ${p.reveal}` : ""}`);
  }
  console.log(`
Custom facts: ${w.custom.length ? w.custom.map((c, i) => `${i + 1}. ${c.label} [${c.value}]`).join("; ") : "none yet (up to 3, shown first in the montage)"}
Text edits: ${Object.keys(w.overrides).length ? Object.entries(w.overrides).map(([k, v]) => `${k}="${v}"`).join("; ") : "none"}`);
}
function titles(opt) {
  const w = loadWrapped();
  const grep = str(opt.grep) ? new RegExp(str(opt.grep), "i") : null;
  const month = str(opt.month) ? Number(opt.month) - 1 : null;
  let rows = [...chats()].map((c) => {
    const own = c.m.filter(([r, t]) => r === 0 && yearOf(t, c.created) === w.year);
    return { c, n: own.length, first: own[0]?.[1] ?? c.created };
  }).filter((r) => r.n && (!grep || grep.test(r.c.title)) && (month === null || new Date(r.first).getMonth() === month));
  const total = rows.length;
  if (opt.top) rows.sort((a, b) => b.n - a.n);
  else rows.sort((a, b) => a.first - b.first);
  const sample = Number(str(opt.sample) ?? 0);
  if (sample > 0 && rows.length > sample) rows = Array.from({ length: sample }, (_, i) => rows[Math.floor(i * rows.length / sample)]);
  const limit = Number(str(opt.limit) ?? 80);
  console.log(`${fmt(total)} chats${grep ? ` matching /${grep.source}/i` : ""}${month !== null ? ` in ${MONTHS2[month]}` : ""}. Showing ${Math.min(limit, rows.length)}:`);
  for (const r of rows.slice(0, limit)) console.log(`  ${day(r.first)}  ${String(r.n).padStart(4)} msgs  ${r.c.title}`);
}
function count(pattern, opt) {
  if (!pattern) throw new WrappedError("unreadable", 'Pass a pattern: count "sourdough|starter"');
  const w = loadWrapped();
  const re = new RegExp(pattern, "gi");
  const role = str(opt.role) ?? "user";
  const months = new Array(12).fill(0);
  const perChat = /* @__PURE__ */ new Map();
  let messages = 0, hits = 0, first = Infinity, last = -Infinity;
  for (const c of chats()) {
    for (const [r, t, text] of c.m) {
      if (role === "user" && r !== 0 || role === "assistant" && r !== 1) continue;
      if (yearOf(t, c.created) !== w.year) continue;
      const n = text.match(re)?.length ?? 0;
      if (!n) continue;
      messages++;
      hits += n;
      const ts = t ?? c.created;
      months[new Date(ts).getMonth()]++;
      first = Math.min(first, ts);
      last = Math.max(last, ts);
      const e = perChat.get(c.id) ?? { title: c.title, n: 0 };
      e.n += n;
      perChat.set(c.id, e);
    }
  }
  console.log(`/${pattern}/i in ${role === "any" ? "all" : role === "user" ? "your" : "the AI\u2019s"} messages, ${w.year}:`);
  if (!messages) {
    console.log("  no matches");
    return;
  }
  console.log(`  ${fmt(hits)} times in ${fmt(messages)} messages across ${fmt(perChat.size)} chats (${day(first)} to ${day(last)})`);
  console.log(`  by month: ${months.map((n, i) => `${MONTHS2[i]} ${n}`).join(" \xB7 ")}`);
  console.log("  top chats:");
  for (const { title, n } of [...perChat.values()].sort((a, b) => b.n - a.n).slice(0, 8)) console.log(`    ${String(n).padStart(5)}  ${title}`);
}
function fact(sub, pos, opt) {
  const w = loadWrapped();
  if (sub === "add") {
    const label = str(opt.label), value = str(opt.value), caption = str(opt.caption);
    if (!label || !value || !caption) throw new WrappedError("unreadable", "fact add needs --label, --value and --caption.");
    if (w.custom.length >= 3) throw new WrappedError("unreadable", "Already 3 custom facts. Remove one first: fact remove <n>.");
    if (value.length > 10) throw new WrappedError("unreadable", `--value "${value}" is ${value.length} characters. Keep it to 8 or fewer so it reads in the lines, e.g. "41" or "MAR 14".`);
    if (label.length > 48) throw new WrappedError("unreadable", "--label is too long. Keep it under 48 characters.");
    if (caption.length > 70) throw new WrappedError("unreadable", "--caption is too long. Keep it under 70 characters.");
    const card = { label, value, caption, short: str(opt.short) ?? label.split(/\s+/).slice(-2).join(" "), sub: str(opt.sub) };
    w.custom.push(card);
    saveWrapped(w);
    console.log(`Added custom-${w.custom.length}: ${label} [${value}] / ${caption}`);
  } else if (sub === "remove") {
    const n = Number(pos[0]);
    if (!(n >= 1 && n <= w.custom.length)) throw new WrappedError("unreadable", `No custom fact ${pos[0] ?? ""}. Run: fact list`);
    const [gone] = w.custom.splice(n - 1, 1);
    for (const k of Object.keys(w.overrides)) if (k.startsWith("custom-")) delete w.overrides[k];
    saveWrapped(w);
    console.log(`Removed: ${gone.label}`);
  } else {
    if (!w.custom.length) console.log("No custom facts yet.");
    w.custom.forEach((c, i) => console.log(`  ${i + 1}. ${c.label} [${c.value}] / ${c.caption}${c.sub ? ` / ${c.sub}` : ""}`));
  }
}
var FIELDS = ["label", "value", "caption", "sub", "reveal", "revealSub", "callout"];
function set(pos, opt) {
  const w = loadWrapped();
  if (opt.list) {
    for (const p of w.pages) {
      if (p.kind === "final") {
        console.log(`  final.title = ${w.final.title}`);
        continue;
      }
      for (const f of FIELDS) {
        const v = p[f];
        if (typeof v === "string") console.log(`  ${p.id}.${f} = ${v}`);
      }
    }
    return;
  }
  const clear = str(opt.clear);
  if (clear) {
    delete w.overrides[clear];
    saveWrapped(w);
    console.log(`Back to default: ${clear}`);
    return;
  }
  const [key, ...rest] = pos;
  const text = rest.join(" ").trim();
  const [id, field] = (key ?? "").split(".");
  const valid = id === "final" && field === "title" || w.pages.some((p) => p.id === id) && FIELDS.includes(field);
  if (!valid || !text) throw new WrappedError("unreadable", `Usage: set <page.field> "<text>". Valid keys: set --list`);
  if (field === "value" && text.replace(/\|/g, "").length > 16) throw new WrappedError("unreadable", 'Values are drawn into the lines: keep them short (use "|" to break into two lines).');
  w.overrides[key] = text;
  saveWrapped(w);
  console.log(`${key} = ${text}`);
}
function template() {
  for (const rel of ["../assets/player.html", "../../../plugins/wraipped/skills/make/assets/player.html", "../../player/dist/standalone/index.html"]) {
    const p = new URL(rel, import.meta.url);
    if (existsSync(p)) return readFileSync(p, "utf8");
  }
  throw new WrappedError("unreadable", "The player template is missing. Reinstall the plugin, or run `npm run build` in the repo.");
}
function render(opt) {
  const w = rebuild(loadWrapped());
  const html = template();
  const slot = '<script type="application/json" id="wraipped-data"></script>';
  if (!html.includes(slot)) throw new WrappedError("unreadable", "The player template has no data slot. Rebuild it with `npm run build`.");
  const json = JSON.stringify(w).replace(/</g, "\\u003c");
  const inClaudeApp = existsSync(CLAUDE_OUTPUTS);
  const out = resolve(str(opt.out) ?? join(inClaudeApp ? CLAUDE_OUTPUTS : process.cwd(), `wraipped-${w.year}.html`));
  writeFileSync(out, html.replace(slot, `<script type="application/json" id="wraipped-data">${json}</script>`));
  console.log(`Wrote ${tilde(out)} (${mb(statSync(out).size)}). Open it in a browser, turn the sound on, click through. The page has buttons to download the video for Instagram, TikTok or WhatsApp.`);
  if (opt["no-open"] || inClaudeApp) return;
  const [cmd, argv] = process.platform === "darwin" ? ["open", [out]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", out]] : ["xdg-open", [out]];
  execFile(cmd, argv, (err) => {
    if (err) console.log("Could not open a browser from here. Open the file above yourself.");
  });
}
async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { pos, opt } = args(rest);
  switch (cmd) {
    case "find":
      return find(pos);
    case "build":
      return build(pos, str(opt.year) ? Number(opt.year) : void 0);
    case "summary":
      return summary();
    case "titles":
      return titles(opt);
    case "count":
      return count(pos[0], opt);
    case "fact":
      return fact(pos[0], pos.slice(1), opt);
    case "set":
      return set(pos, opt);
    case "render":
      return render(opt);
    case "clean":
      rmSync(DIR, { recursive: true, force: true });
      console.log("Deleted .wraipped (your copied chats).");
      return;
    default:
      console.log(HELP);
  }
}
main().catch((err) => {
  console.error(err instanceof WrappedError ? err.message : `Something went wrong: ${err.message}`);
  process.exit(1);
});
