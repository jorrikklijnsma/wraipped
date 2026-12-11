# Export formats

What ChatGPT and Claude put in their data exports, and what Wraipped reads from them. Both formats change without notice, so the parsers are defensive: unknown fields are ignored, missing timestamps fall back to the conversation's date, and a conversation that can't be read is skipped with a warning.

## ChatGPT

How to get it: Settings > Data controls > Export data > Confirm export. OpenAI emails a download link; it can take up to 7 days and the link works for 24 hours. Not available in Business, Enterprise or Healthcare workspaces.

The zip holds `chat.html` (a viewer), `user.json`, other account files, and the conversations: `conversations.json` for most accounts, or `conversations-000.json`, `conversations-001.json` and so on for big ones (split since early 2026). Wraipped reads every `conversations*.json` file and ignores the rest.

Each conversation:

```jsonc
{
  "title": "Is it normal that my sourdough screams",
  "create_time": 1762656720.123,        // seconds, float
  "current_node": "a1b2…",              // the leaf the user last saw
  "default_model_slug": "gpt-5",
  "mapping": {
    "a1b2…": {
      "parent": "c3d4…",
      "children": [],
      "message": {
        "author": { "role": "user" },   // user, assistant, system, tool
        "create_time": 1762656780.5,
        "content": { "content_type": "text", "parts": ["…"] },
        "recipient": "all"
      }
    }
  }
}
```

The mapping is a tree. Regenerating an answer adds a sibling under the same user message, editing a prompt adds a sibling user message. Wraipped walks from `current_node` up to the root to get the thread the user saw, and counts extra children as regenerations (under a user message) or edits (under an assistant message). System and tool messages are skipped. In user messages, `parts` that aren't strings (images, files) count as uploads.

## Claude

How to get it: Settings > Privacy > Export data, on claude.ai or Claude Desktop (not the phone apps). The email usually comes within minutes; the link works for 24 hours and may work only once. On Team and Enterprise plans it needs an owner to turn on "Allow members to export their own data".

The zip holds `conversations.json`, `users.json` and `projects.json` (sometimes more). Wraipped reads the first two.

```jsonc
// conversations.json: an array
{
  "uuid": "…",
  "name": "Lisbon trip, day by day",
  "created_at": "2026-05-02T09:14:03.000000Z",
  "chat_messages": [                    // older exports: "messages"
    {
      "sender": "human",                // human or assistant
      "created_at": "2026-05-02T09:14:03.000000Z",
      "text": "…",                      // older exports
      "content": [{ "type": "text", "text": "…" }],
      "files": [], "attachments": []
    }
  ]
}

// users.json: an array with one user
[{ "full_name": "Jorrik Klijnsma", "email_address": "…" }]
```

Text comes from `content` text blocks, or `text` when there are none. The first name from `users.json` appears on the opening page.

## Combining both

Drop both zips (or pass both paths to the CLI). Conversations are merged before counting and the year is picked from the merged set.

## Not yet

Gemini (Google Takeout, "My Activity" in HTML or JSON), Microsoft Copilot (privacy dashboard export) and Grok have exports too, but they hold less: often no reply text, or activity entries, not conversations. See [contributing.md](contributing.md) to add one.
