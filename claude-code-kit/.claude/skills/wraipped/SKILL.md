---
name: wraipped
description: Make the user's Wraipped, a Spotify Wrapped-style animated story of their year with ChatGPT or Claude, from their data export. Use when the user asks for their Wraipped, AI Wrapped, ChatGPT or Claude wrapped, a year recap or stats of their AI use, or shares a ChatGPT or Claude export zip.
argument-hint: "[path to the export zip or folder]"
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/scripts/wraipped.mjs" *)
---

# Make a Wraipped

The user wants their year with ChatGPT or Claude as a short animated story with music: 52 lines, one per week, that bend into their numbers. The Wraipped CLI does all the reading and counting. Your part is what a script can't do: find two or three facts that belong to this person, word them well, and hand over the finished page. Keep the user's effort at zero: don't ask anything you can find out with the commands below.

## The command

Every step runs the bundled script with Node:

```
node "${CLAUDE_SKILL_DIR}/scripts/wraipped.mjs" <command>
```

Below, `W` stands for that whole prefix. If `${CLAUDE_SKILL_DIR}` was not replaced with a real path (the Claude app does not replace it), use the folder this SKILL.md is in, for example `node /mnt/skills/user/wraipped/scripts/wraipped.mjs`.

If `node` is missing, say that this needs Node.js 18 or newer (nodejs.org), or point to wraipped.com, which does the same in the browser with nothing to install. Stop there.

## 1. Find the export

- A path the user gave, or a file they attached, wins. In the Claude app, attached files are in `/mnt/user-data/uploads`.
- Otherwise run `W find`. It checks the current folder (and its `exports` folder), the Claude app uploads, Downloads and Desktop.
- One export: use it. Several: take the newest of each app (a ChatGPT and a Claude export can be combined in one build) and say which ones you used.
- None: give the user the two-line instructions `find` printed and stop. Exports arrive by email, so there is nothing more to do until it lands.

## 2. Build

Run `W build <path>`, or `W build <path> <second path>` for two exports. It prints a summary: totals, the top words in chat titles, and every page with its text. Read it.

## 3. Find personal facts (the reason this skill exists)

The standard pages cover totals, the busiest hour, the word of the year, thank-yous and more. Look for 2 or 3 facts they don't cover, that only this person has: a topic they keep coming back to, a project, a pet or a place, a habit in how they ask.

- `W titles --sample 60` gives an overview of the year. `W titles --top --limit 20` lists the biggest chats. `W titles --grep "<word>"` checks a theme.
- `W count "<regex>"` counts a word or phrase in their own messages, by month and by chat. Add `--role any` to include the AI's replies.

Rules:

- Every number you use comes from a `titles` or `count` result you ran. Never estimate or round up.
- Skip anything about health, money, relationships, work conflicts, legal matters or another person's private life, even when it is the biggest theme. When in doubt, leave it out.
- Pick facts that are true and warm or funny: "Chats about sourdough: 41" beats "Messages that mention 'the'".

## 4. Add them

```
W fact add --label "Chats about sourdough" --short "Sourdough" --value "41" --caption "Bread is a personality." --sub "Your starter has a name. Probably."
```

- label: what the number is, in plain words, under 48 characters. Shown big above the lines.
- value: the number, or one very short word, 8 characters or fewer. Drawn into the lines.
- caption: the punchline, under 70 characters. Playful, never mean.
- short: two words for the final poster.
- sub (optional): one quiet extra line.

Up to 3 facts. They come first in the montage. `W fact list` and `W fact remove <n>` manage them.

Where you can clearly beat a default line with what you learned, rewrite it, for example `W set persona.caption "The sourdough night owl."`. `W set --list` shows every line you can change. Leave lines alone when the default is fine.

## 5. Render and hand over

Run `W render`.

- Claude Code: it writes `wraipped-<year>.html` in the current folder and opens it in the browser.
- Claude app: it writes the file to `/mnt/user-data/outputs`. Share that file so the user can download it, and tell them to open it in Chrome, Edge or Safari on their computer.

Then tell the user, in three lines or fewer: where the file is, that it plays best with sound on (click to go on, hold to pause, the side panel makes the video), and which personal facts you added. In Claude Code, mention that `.wraipped/` holds a copy of their chats and `W clean` deletes it.

## Privacy

Through these commands you only see counts and chat titles. Never open `.wraipped/chats.jsonl` or the export files yourself, and never print message text: they hold the user's full conversations.
