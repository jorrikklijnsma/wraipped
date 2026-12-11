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

## How it works

The plugin is one skill: instructions for Claude, nothing else. The reading and counting is done by the `wraipped` CLI, which the skill runs with npx at a pinned version (the same version as this plugin). Its source is in this repository under `packages/cli`, and the package is on npmjs.com/package/wraipped. It needs Node.js 18 or newer.

## Privacy

The CLI reads your export on your computer and never touches the network. npx downloads the package once from npm. A copy of your chats sits in `.wraipped/` in the folder you ran it from, until you ask Claude to clean up or delete the folder.
