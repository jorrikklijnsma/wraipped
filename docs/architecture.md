# Architecture

Wraipped has one rule that shapes everything: the user's chats never leave their device. So there is no backend. The website is static, the Claude versions run a local script, and the same TypeScript does the work in all of them.

```
                 ┌──────────────────────────────┐
 export zip ───▶ │ packages/core                │  parsers, metrics, story builder
                 │ pure TS, no DOM, no Node APIs│  same code in browser, worker and CLI
                 └──────────────┬───────────────┘
                                │ Wrapped (JSON: pages, metrics, custom facts)
              ┌─────────────────┴──────────────────┐
              ▼                                    ▼
 packages/player                          packages/cli
 WebGL lines, canvas text, synth score,   build / titles / count / fact / set / render
 conductor, video and image export        fills the player template with the JSON
              │                                    │
   ┌──────────┴──────────┐                         ▼
   ▼                     ▼               npm: wraipped  <- plugins/wraipped (npx)
 apps/web            standalone HTML     claude-code-kit (bundled CLI)
 wraipped.com        (player.html)       wraipped-skill.zip (bundled CLI)
```

## packages/core

- `zip.ts` reads zip central directories with random access, so a 500 MB export only loads the JSON files it needs. Inflating is injected: `DecompressionStream` in browsers, `zlib` in Node.
- `parsers/chatgpt.ts` walks the `mapping` tree from `current_node` back to the root, so regenerated branches count once and edits show up as edits. Big accounts are split over `conversations-000.json` and up.
- `parsers/claude.ts` reads `chat_messages` (or `messages`), `sender` human/assistant, text blocks, and the name from `users.json`.
- `metrics.ts` picks the year (the latest one, unless it has fewer than 21 days of chats), then counts: weeks, hours, words, streaks, thank-yous, caps, the word of the year and more.
- `story.ts` turns metrics into pages. Every page has a plain `label`, a `value` drawn into the lines, a `caption` and an optional `sub`. Custom facts from Claude replace montage cards. `set` overrides change single lines.

Tests live in `packages/core/test` and run against synthetic exports in `fixtures/` (`npm run fixtures` rebuilds them).

## packages/player

The player owns no clock. Everything is a function of time, which is what makes live play, a frozen screenshot and a frame-exact video the same code.

- `stage.ts` draws a page at time `t`: a WebGL field of 52 lines (one per week) and a 2D overlay canvas for every word on screen. Text is on canvas so the video matches the screen pixel for pixel. Sizes are relative to the canvas size, so the same page renders at 540, 1080 or 2160 pixels tall.
- `score.ts` is the soundtrack: drums, bass, pads, hooks, built from Web Audio oscillators and noise. No samples, nothing to download. Each page has an energy level and a pad cutoff.
- `conductor.ts` keeps one beat grid for the whole story. A click does not cut to the next page; it requests a change, and the change lands on the next beat at least two sixteenths ahead (or the next eighth if the beat is far off), so a page change lands 0.25 to 0.5 seconds after the point the audio is scheduled to, which is 0.3 to 0.6 seconds after the click once the scheduling lookahead is counted (measured over 13 awkwardly timed clicks). Over the last beat it plays a fill that matches the direction of the change: a snare roll and riser when energy goes up, a kick mute and reverse cymbal when it goes down, a filter sweep into the clock page. Clicking twice during a pending change moves the target without a second fill.
- `live.ts` runs the conductor against the real audio clock, with input (click right to go on, left to go back, hold to pause, arrow keys) and an `aria-live` text version of every page.
- `export.ts` runs the same conductor offline. Music renders in an `OfflineAudioContext` at 48 kHz, frames are drawn at 30 fps from the same timeline, and WebCodecs encodes H.264 plus AAC (Opus where AAC is missing) into an MP4 with mp4-muxer. Browsers without WebCodecs fall back to MediaRecorder in real time. See [video-export.md](video-export.md).
- `experience.ts` is the shell around it: the ready screen, the desktop side rail with pages, controls and downloads, the phone layout, and the export dialog.
- `parse.ts` and `parse-worker.ts` run core in a Web Worker so a big zip never freezes the page.

`standalone/` builds the player into one HTML file (fonts inlined, about 830 KB). The CLI injects the data as JSON into `<script id="wraipped-data">`. Opened without data, the file shows a small drop screen, so it doubles as an offline copy of the site.

## apps/web

Next.js 16 with the App Router, all pages static. `/make` and `/demo` load the player with a dynamic import, so the marketing pages ship no three.js. `scripts/web-prebuild.mjs` builds `public/parse-worker.js` and the two Claude download zips before every `next dev` and `next build`.

Routes: `/` home, `/make` generator, `/demo` example year, `/guide` export help, `/claude` the Claude versions, `/privacy`.

## The Claude versions

One skill template, `packages/cli/skill/SKILL.md`, ships three ways:

| Surface | What the user installs | Skill name | Command |
| --- | --- | --- | --- |
| Surface | What the user installs | Skill name | Runs the CLI | Command |
| --- | --- | --- | --- | --- |
| Claude Code plugin | `wraipped@wraipped` from this repo's marketplace or Anthropic's directory | `make` | `npx --yes wraipped@<version>` | `/wraipped:make` |
| Claude Code kit | the `claude-code-kit` folder | `wraipped` | bundled `scripts/wraipped.mjs` | `/wraipped` |
| Claude app | `wraipped-skill.zip`, uploaded in Customize > Skills | `wraipped` | bundled `scripts/wraipped.mjs` | ask for it |

The plugin holds no code because Anthropic's directory refuses scripts from publishers that aren't Verified organizations; see [claude.md](claude.md). `scripts/build-plugin.mjs` renders both skill versions, copies the CLI and player into the kit, syncs one version everywhere and writes the release zips. [claude.md](claude.md) covers what Claude can and can't see.
