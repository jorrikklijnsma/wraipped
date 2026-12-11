/**
 * A small zip reader that reads only what it needs: the central directory at the end of the file,
 * then the entries we ask for. A 3 GB ChatGPT export with images costs us only the few MB of JSON.
 * Supports stored and deflated entries and ZIP64. Decompression is injected so the same code runs
 * in the browser (DecompressionStream) and in Node (zlib).
 */
import { WrappedError } from './types';

export interface RandomAccess {
  size: number;
  read(offset: number, length: number): Promise<Uint8Array>;
}

export type Inflate = (raw: Uint8Array) => Promise<Uint8Array>;

export interface ZipEntry {
  name: string;
  method: number;
  encrypted: boolean;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const SIG_EOCD = 0x06054b50;
const SIG_EOCD64 = 0x06064b50;
const SIG_LOCATOR64 = 0x07064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;
const MAX32 = 0xffffffff;

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const utf8 = new TextDecoder('utf-8');

/** True when the first bytes look like a zip ("PK\x03\x04"). */
export async function looksLikeZip(src: RandomAccess): Promise<boolean> {
  if (src.size < 4) return false;
  const head = await src.read(0, 4);
  return view(head).getUint32(0, true) === SIG_LOCAL;
}

export async function listZip(src: RandomAccess): Promise<ZipEntry[]> {
  const tailLen = Math.min(src.size, 22 + 0xffff + 20);
  const tail = await src.read(src.size - tailLen, tailLen);
  const dv = view(tail);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (dv.getUint32(i, true) === SIG_EOCD) { eocd = i; break; }
  }
  if (eocd < 0) throw new WrappedError('not-zip', 'This file is not a zip we can open. Try the original download from the email.');

  let count = dv.getUint16(eocd + 10, true);
  let cdSize = dv.getUint32(eocd + 12, true);
  let cdOffset = dv.getUint32(eocd + 16, true);

  // ZIP64: big archives keep the real numbers in a second record, found through a locator.
  if (cdOffset === MAX32 || cdSize === MAX32 || count === 0xffff) {
    const loc = eocd - 20;
    if (loc < 0 || dv.getUint32(loc, true) !== SIG_LOCATOR64) throw new WrappedError('not-zip', 'This zip looks damaged. Try downloading the export again.');
    const rec = view(await src.read(Number(dv.getBigUint64(loc + 8, true)), 56));
    if (rec.getUint32(0, true) !== SIG_EOCD64) throw new WrappedError('not-zip', 'This zip looks damaged. Try downloading the export again.');
    count = Number(rec.getBigUint64(32, true));
    cdSize = Number(rec.getBigUint64(40, true));
    cdOffset = Number(rec.getBigUint64(48, true));
  }

  const cd = await src.read(cdOffset, cdSize);
  const d = view(cd);
  const entries: ZipEntry[] = [];
  let p = 0;
  for (let i = 0; i < count && p + 46 <= cd.length; i++) {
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

    // ZIP64 extra field: only the values that overflowed are present, in this order.
    let x = p + 46 + nameLen;
    const end = x + extraLen;
    while (x + 4 <= end) {
      const id = d.getUint16(x, true);
      const len = d.getUint16(x + 2, true);
      if (id === 0x0001) {
        let q = x + 4;
        if (size === MAX32) { size = Number(d.getBigUint64(q, true)); q += 8; }
        if (compressedSize === MAX32) { compressedSize = Number(d.getBigUint64(q, true)); q += 8; }
        if (localOffset === MAX32) { localOffset = Number(d.getBigUint64(q, true)); }
      }
      x += 4 + len;
    }
    entries.push({ name, method, encrypted: (flags & 1) === 1, compressedSize, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export async function readEntry(src: RandomAccess, entry: ZipEntry, inflate: Inflate): Promise<Uint8Array> {
  if (entry.encrypted) throw new WrappedError('encrypted', 'This zip has a password. Use the original export from the email.');
  const head = view(await src.read(entry.localOffset, 30));
  if (head.getUint32(0, true) !== SIG_LOCAL) throw new WrappedError('not-zip', 'This zip looks damaged. Try downloading the export again.');
  const start = entry.localOffset + 30 + head.getUint16(26, true) + head.getUint16(28, true);
  const raw = await src.read(start, entry.compressedSize);
  if (entry.method === 0) return raw;
  if (entry.method === 8) return inflate(raw);
  throw new WrappedError('unreadable', `This zip uses a compression we cannot read (method ${entry.method}). Try the original export from the email.`);
}
