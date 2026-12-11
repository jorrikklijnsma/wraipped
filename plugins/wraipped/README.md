# Wraipped for Claude Code

Turns your ChatGPT or Claude data export into a Spotify Wrapped-style story: 52 lines, one per week, that bend into your numbers, with music generated live in the browser. Claude reads only counts and chat titles, finds two or three facts that are about you, and writes them into the story.

## Install

From your terminal:

```
claude plugin marketplace add jorrikklijnsma/wraipped
claude plugin install wraipped@wraipped
```

Or inside Claude Code: `/plugin marketplace add jorrikklijnsma/wraipped`, then `/plugin install wraipped@wraipped`.

## Use

Say "make my Wraipped", or run `/wraipped:make` with the path to your export. Claude finds the export (the current folder, Downloads or Desktop), builds the story, adds your personal facts, and opens `wraipped-<year>.html` in your browser. From there you can download the video for Stories, Reels, TikTok, WhatsApp or Discord.

No export yet? ChatGPT: Settings > Data controls > Export data. Claude: Settings > Privacy > Export data. Both email you a download link. More help: https://wraipped.com/guide

## What's inside

| Path | What it is |
| --- | --- |
| `skills/make/SKILL.md` | The instructions Claude follows |
| `skills/make/scripts/wraipped.mjs` | The CLI that reads the export and fills the template (bundled, no install) |
| `skills/make/assets/player.html` | The player: animation, music and video export in one file |

Both generated files are built from `packages/cli` and `packages/player` with `npm run build`. Don't edit them by hand.

## Privacy

The export is read on your computer. A copy of your chats sits in `.wraipped/` in the folder you ran it from, until you ask Claude to clean up or delete the folder. Nothing talks to the network.
