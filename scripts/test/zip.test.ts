/**
 * The release zips are written by scripts/lib/zip.mjs and read back here with the same zip
 * reader the website uses, plus Node's own CRC-32 as a cross-check.
 */
import { crc32 as nodeCrc } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { listZip, readEntry } from '../../packages/core/src/zip';
import { inflate, memoryFile } from '../../packages/core/test/helpers';
// @ts-expect-error plain ESM script without types
import { crc32, zip } from '../lib/zip.mjs';

describe('release zip writer', () => {
  it('computes the same CRC-32 as zlib', () => {
    const data = Buffer.from('Read between the lines. '.repeat(50));
    expect(crc32(data)).toBe(nodeCrc(data));
    expect(crc32(Buffer.alloc(0))).toBe(0);
  });

  it('writes archives the core zip reader can open, deflated and stored', async () => {
    const big = Buffer.from('line '.repeat(4000));
    const tiny = Buffer.from([1]);
    const bytes: Buffer = zip([
      { name: 'wraipped/SKILL.md', data: big },
      { name: 'wraipped/scripts/x.mjs', data: tiny, mode: 0o755 },
    ]);
    const file = memoryFile('skill.zip', new Uint8Array(bytes));
    const entries = await listZip(file);
    expect(entries.map(e => e.name)).toEqual(['wraipped/SKILL.md', 'wraipped/scripts/x.mjs']);
    expect(Buffer.from(await readEntry(file, entries[0], inflate)).equals(big)).toBe(true);
    expect(Buffer.from(await readEntry(file, entries[1], inflate)).equals(tiny)).toBe(true);
    // Deflate made the repetitive file far smaller; the one-byte file was stored as is.
    expect(bytes.length).toBeLessThan(big.length / 10);
  });

  it('is reproducible byte for byte', () => {
    const entries = [{ name: 'a.txt', data: Buffer.from('same') }];
    expect(zip(entries).equals(zip(entries))).toBe(true);
  });
});
