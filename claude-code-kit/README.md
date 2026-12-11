# Wraipped kit for Claude Code

A ready-made folder: put your exports in, open it in Claude Code, ask for your Wraipped. No plugin install needed.

1. Get your export. ChatGPT: Settings > Data controls > Export data. Claude: Settings > Privacy > Export data. Both email you a download link.
2. Put the zip (or two, one per app) in `exports/`.
3. In a terminal:

   ```
   cd wraipped-claude-code-kit
   claude "Make my Wraipped"
   ```

Claude reads only counts and chat titles, adds two or three facts that are about you, and writes `wraipped-<year>.html` here. Open it in Chrome, Edge or Safari, sound on.

Prefer the plugin? See https://wraipped.com/claude. Nothing to install at all? https://wraipped.com/make.

## Files

| Path | What it is |
| --- | --- |
| `CLAUDE.md` | Tells Claude what this folder is for and what not to read |
| `.claude/skills/wraipped/` | The skill, its CLI and the player (generated, see the main repo) |
| `exports/` | Where your exports go. Ignored by git |
