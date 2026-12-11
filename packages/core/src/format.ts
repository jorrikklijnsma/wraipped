/** Formatting for the story. Copy is English, so numbers use en-US grouping everywhere. */

const nf = new Intl.NumberFormat('en-US');
export const fmt = (n: number) => nf.format(Math.round(n));

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
/** "seventeen" reads better than "17" in a sentence; big numbers stay digits. */
export const spell = (n: number) => (n >= 0 && n <= 20 ? SMALL[Math.round(n)] : fmt(n));

export const pct = (share: number) => Math.round(share * 100);

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTH_SHORT = MONTHS.map(m => m.slice(0, 3).toUpperCase());

/** 13 gives "1 PM": unambiguous everywhere, unlike "13:00" or "1:00". */
export const hourLabel = (h: number) => (h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`);

/** "04:12" gives "4:12 AM". */
export function clockLabel(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

const parts = (key: string) => key.split('-').map(Number);
/** "2026-03-14" gives "MAR 14", short enough to draw into the lines. */
export const dayLabel = (key: string) => { const [, m, d] = parts(key); return `${MONTH_SHORT[m - 1]} ${d}`; };
/** "2026-03-14" gives "March 14". */
export const longDate = (key: string) => { const [, m, d] = parts(key); return `${MONTHS[m - 1]} ${d}`; };

/** A chat title in curly quotes, cut at a word boundary. */
export function quote(title: string, max = 38): string {
  const t = title.trim();
  if (t.length <= max) return `“${t}”`;
  const cut = t.slice(0, max).replace(/\s+\S*$/, '');
  return `“${cut || t.slice(0, max)}…”`;
}
