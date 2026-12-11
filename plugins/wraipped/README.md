# Wraipped

Turns your ChatGPT or Claude data export into a Spotify Wrapped-style story: 52 lines, one per week, that bend into your numbers, with music generated live in the browser. Claude reads only counts and chat titles, finds two or three facts that are about you, and writes them into the story. You get one HTML file that plays offline and exports a 9:16 video for Stories, Reels, TikTok, WhatsApp or Discord.

## Use

Say "make my Wraipped", or run `/wraipped:make` with the path to your export. Claude finds the export in the current folder, Downloads or Desktop, builds the story, adds your personal facts, and opens `wraipped-<year>.html` in your browser.

No export yet? In ChatGPT: Settings, Data controls, Export data. In Claude: Settings, Privacy, Export data. Both email you a download link.

## What it runs

The plugin is one skill: instructions for Claude, no bundled code. The reading and counting is done by one open-source package, `wraipped`, which the skill runs with `npx` at a pinned version, the same version as this plugin. Its source is in `packages/cli` of this plugin's repository. The first run fetches the package once from the npm registry. Claude asks your permission before each command. It needs Node.js 18 or newer.

## Privacy

The tool reads your export on your computer and never touches the network. Nothing is sent anywhere. A working copy of your chats stays in a `.wraipped` folder where you ran it, until you ask Claude to clean up or delete the folder. Claude sees only counts and chat titles, never your messages.
