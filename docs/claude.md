# The Claude versions

The website writes the story from numbers. The Claude versions add the one thing a script can't do well: notice what a year was about. Claude scans chat titles, counts what keeps coming back, and writes two or three facts that only this person has into the story ("Chats about sourdough: 41. Bread is a personality.").

## Three ways in

| | Claude app | Claude Code plugin | Claude Code kit |
| --- | --- | --- | --- |
| Install | Upload `wraipped-skill.zip` in Customize > Skills | `claude plugin marketplace add jorrikklijnsma/wraipped`, then `claude plugin install wraipped@wraipped` | Download or clone `claude-code-kit/` |
| Needs | Code execution on (Settings > Capabilities), any plan | Claude Code | Claude Code |
| The export | Attached to the chat | Found in the current folder, Downloads or Desktop | Put in `exports/` |
| Start | "Make my Wraipped" in a new chat, not in a Project | "Make my Wraipped" or `/wraipped:make <path>` | `claude "Make my Wraipped"` in the folder |
| Result | `wraipped-<year>.html` in the chat's outputs, to download | `wraipped-<year>.html`, opened in the browser | same as the plugin |

Projects in the Claude app cap files at 30 MB; a regular chat takes files up to 500 MB, which covers almost every export.

## How a run goes

1. `find` locates the export. `build` reads it into `.wraipped/` (a working copy of the chats as JSONL plus `wraipped.json`) and prints a summary: totals, top title words, every page's text.
2. Claude explores with `titles` (sample, top, grep, by month) and `count` (a regex over the user's own messages, by month and by chat).
3. `fact add` puts up to three custom facts at the front of the montage. `set` rewrites single lines where Claude can clearly do better than the default.
4. `render` fills the player template with the JSON and writes one self-contained HTML file.
5. `clean` deletes `.wraipped/`.

## What Claude sees

Through the commands: totals, chat titles, and counts with the months and chat titles they come from. Never message text. The skill tells Claude not to open `.wraipped/chats.jsonl` or the export directly, and no step needs it.

Where the data goes:

- Claude Code: the export stays on the computer. The command output (counts and titles) goes to the model like any other tool output.
- Claude app: the zip is uploaded to the chat as an attachment and opened in that chat's sandbox, under the user's Claude account and its privacy settings. People who want nothing to leave their laptop should use the website or Claude Code; the site says so.

## Rules the skill gives Claude

- Every number comes from a `titles` or `count` result it ran. No estimates.
- No facts about health, money, relationships, work conflicts, legal matters or other people's private lives, even when that is the biggest theme.
- Warm or funny, never mean.
- Field limits: label under 48 characters, value 8 characters or fewer (it is drawn into the lines), caption under 70 characters.

## Changing the skill

Edit `plugins/wraipped/skills/make/SKILL.md`, then `npm run build:plugin`. That mirrors it into the kit (renamed to `wraipped`) and rebuilds the zips. The CLI source is `packages/cli/src/wraipped.ts`; `npm run build:cli` bundles it into the plugin.

Test a change in Claude Code without publishing:

```
claude --plugin-dir ./plugins/wraipped
```
