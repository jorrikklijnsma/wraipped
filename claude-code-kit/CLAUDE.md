# Wraipped kit

This folder makes a Wraipped: the user's year with ChatGPT or Claude as an animated story with music, made from their data export.

When the user asks for their Wraipped, a wrapped, a year recap or stats of their AI use, use the `wraipped` skill in `.claude/skills/wraipped`. Exports go in `exports/` (zip files or unzipped folders); the skill's `find` command looks there first.

Rules for this folder:

- Never read the files in `exports/` or `.wraipped/` directly. They hold the user's private conversations. Use the skill's commands, which print only counts and chat titles.
- The finished file is `wraipped-<year>.html` in this folder. Open it in a browser.
- `.wraipped/` holds a working copy of the chats. Remind the user that the skill's `clean` command deletes it.
