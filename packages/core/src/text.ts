/**
 * Plain-text signals. No model involved: just patterns that hold up across English, Dutch,
 * German, French and Spanish, which covers the habits worth a joke.
 */

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;
const CODE_FENCE = /```[\s\S]*?(```|$)/g;

export const countWords = (text: string): number => text.match(WORD)?.length ?? 0;

/** Lowercased words, with fenced code removed so pasted code doesn't drown the language. */
export const tokens = (text: string): string[] => (text.replace(CODE_FENCE, ' ').toLowerCase().match(WORD) ?? []);

export const THANKS = /\b(thanks|thank you|thank u|thx|tysm|cheers|bedankt|dankjewel|dank je|dank u|merci|danke|gracias|grazie|obrigad[oa])\b/i;
export const PLEASE = /\b(please|pls|plz|alsjeblieft|alsjeblief|alstublieft|bitte|por favor|s'il (?:te|vous) pla[iî]t|per favore)\b/i;
export const SORRY = /\b(sorry|my bad|apologi[sz]e|my apologies|excuses|entschuldigung|perd[oó]n|d[ée]sol[ée])\b/i;
export const QUESTION = /\?\s*$/m;
export const ERROR = /(Traceback \(most recent call last\)|\b[A-Z][A-Za-z]*(?:Error|Exception)\b|\bnpm ERR!|\berror TS\d+|\bUncaught\b|\bSegmentation fault\b|\bfatal: )/;
const ERROR_NAME = /\b([A-Z][A-Za-z]*(?:Error|Exception))\b/;

export const hasCode = (text: string) => text.includes('```');

/** Mostly capital letters, with enough letters to mean it. */
export function isShouting(text: string): boolean {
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

export const errorName = (text: string): string | null => text.match(ERROR_NAME)?.[1] ?? null;

/**
 * Verbal tics and filler words. The word of the year is the one you lean on most; these make
 * better stories than "the" or "code".
 */
export const TICS = new Set([
  'actually', 'basically', 'literally', 'honestly', 'seriously', 'obviously', 'definitely', 'totally', 'exactly',
  'perfect', 'awesome', 'amazing', 'brilliant', 'great', 'nice', 'cool', 'wow', 'lol', 'haha', 'hmm', 'hm', 'okay', 'ok', 'wait',
  'again', 'quick', 'quickly', 'simple', 'simply', 'maybe', 'probably', 'super', 'really', 'weird', 'chill', 'vibe', 'vibes',
  'eigenlijk', 'gewoon', 'echt', 'toch', 'nou', 'oké', 'misschien', 'lekker', 'prima', 'mooi',
  'eigentlich', 'halt', 'genau', 'bueno', 'vale', 'genre', 'bref', 'vraiment',
]);

/** Spellings of the same tic, counted as one. */
export const TIC_ALIAS: Record<string, string> = { ok: 'okay', 'oké': 'okay', hm: 'hmm', quickly: 'quick', simply: 'simple', vibe: 'vibes' };

/** Words too common to be a story, in the languages we cover. */
export const STOPWORDS = new Set(`
a about above after again all also am an and any are as at be because been before being below between both but by can could
did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it
its just me more most my no nor not now of off on once only or other our out over own same she should so some such than that
the their them then there these they this those through to too under until up very was we were what when where which while
who whom why will with would you your yours yourself i'm it's don't can't i've i'd let's that's what's there's
use using used make made get got want need like one two new way also how's thing things something anything
de het een en van in is dat op te met voor niet zijn je ik er aan als ook maar om wat bij dan nog wel naar uit of door over
hoe kan heb hebben mijn jij wij we ze zo die dit deze moet worden wordt was waren meer geen al
der die das und ist nicht ich du sie es ein eine zu mit auf für von den dem im wie was
le la les un une des et est pas je tu il elle en du pour que qui dans sur avec
el los las una y es no yo que en por para con del lo se
`.split(/\s+/).filter(Boolean));

/** Generic words chat titles are made of. */
export const TITLE_FILLER = new Set(`
help request question questions chat conversation new guide tips ideas overview explanation explained explain
create creating write writing summary summarize list best how what why using use vs code issue fix fixing error part
hulp vraag vragen gesprek uitleg
`.split(/\s+/).filter(Boolean));
