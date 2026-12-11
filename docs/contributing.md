# Contributing

Issues and pull requests are welcome. Three rules first:

1. Never commit a real export, not even your own. Use the synthetic fixtures (`npm run fixtures` writes them from `scripts/make-fixtures.ts`).
2. Nothing may send export data over the network. No analytics, no error reporting with payloads, no remote fonts on the player.
3. Run `npm test` and `npm run typecheck` before you push.

## Add a parser (Gemini, Copilot, Grok)

1. Get a real export of your own and write down its structure in [export-formats.md](export-formats.md). Then build a synthetic copy in `scripts/make-fixtures.ts`, with no real text in it.
2. Add `packages/core/src/parsers/<app>.ts` exporting `is<App>(x)` (shape check) and `parse<App>(x): Conversation[]`. Map roles to `user` and `assistant`, times to milliseconds, and drop system and tool messages.
3. Register it in `packages/core/src/load.ts`: which file names to read from the zip, and which parser to try.
4. Add the provider to the `Provider` type in `types.ts` and to `wanted()` in `packages/player/src/parse.ts` if the file names differ.
5. Tests in `packages/core/test/`: parse the fixture, check counts, check one edge case (an empty conversation, a missing timestamp).
6. Add the export steps to `apps/web/components/ExportSteps.tsx` and the CLI's `find` hints.

## Add a page or a card

Cards are the cheapest: add an `add(condition, {...})` line to `candidateFacts()` in `packages/core/src/story.ts`. The `score` ranks it against the others; the top four make the montage, after any custom facts. Keep `value` at 8 characters or fewer and the caption under 70.

A new page kind touches the player: a look in `looks.ts` (colours, export length in steps), drawing in `stage.ts`, an entry in `ENERGY` and `PAD_CUT` in `score.ts` so the music knows how to move into it. Check it in the standalone build with `#hold&slide=<n>`.

## Style

TypeScript strict, functional, comments that say why. Copy is plain and short: no em dashes, no hype words, real numbers.
