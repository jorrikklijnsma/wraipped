# wraipped

Your year with ChatGPT or Claude, read between the lines. This CLI turns a ChatGPT or Claude data export into a Wrapped-style story: 52 lines, one per week, that bend into your numbers, with a soundtrack generated in the browser and a video export for Stories, Reels, TikTok and WhatsApp.

It's the engine behind the [Wraipped Claude Code plugin](https://wraipped.com/claude). You can run it on its own too:

```
npx wraipped find
npx wraipped build ~/Downloads/your-export.zip
npx wraipped render
```

`render` writes `wraipped-<year>.html`, one self-contained file that plays offline. Open it in Chrome, Edge or Safari.

## Commands

| Command | What it does |
| --- | --- |
| `find [paths...]` | Looks for exports in the current folder, Downloads and Desktop |
| `build <paths...> [--year 2026]` | Reads one or two exports into `.wraipped/` and prints a summary |
| `summary` | Prints the summary again |
| `titles [--grep re] [--month n] [--top] [--sample n] [--limit n]` | Lists chat titles |
| `count <regex> [--role user\|assistant\|any]` | Counts a word or phrase, by month and by chat |
| `fact add --label --value --caption [--short] [--sub]` | Adds a personal fact (up to 3) |
| `fact list`, `fact remove <n>` | Manages them |
| `set <page.field> "<text>"`, `set --list`, `set --clear <key>` | Rewrites one line of the story |
| `render [--out file.html] [--no-open]` | Writes the finished page and opens it |
| `clean` | Deletes `.wraipped/` |

## Privacy

Everything runs on your computer and nothing talks to the network. `.wraipped/` holds a copy of your chats until you run `clean`.

No export yet? ChatGPT: Settings > Data controls > Export data. Claude: Settings > Privacy > Export data. More help on [wraipped.com/guide](https://wraipped.com/guide).

MIT licensed. Source: [github.com/jorrikklijnsma/wraipped](https://github.com/jorrikklijnsma/wraipped).
