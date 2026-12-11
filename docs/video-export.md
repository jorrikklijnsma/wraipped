# Video export

The video is the part people post, so it follows the platforms, not the screen. Everything is rendered and encoded in the visitor's browser.

## Presets

| Preset | Size | Video | Audio | Cap | For |
| --- | --- | --- | --- | --- | --- |
| Story HD (`hd`) | 1080 × 1920, 9:16, 30 fps | H.264 High, 5 Mbps | AAC 160 kbps | 70 MB | Instagram Stories and Reels, TikTok, YouTube Shorts, LinkedIn, X |
| Chat size (`chat`) | 720 × 1280, 9:16, 30 fps | H.264, 1 Mbps | AAC 96 kbps | 9.6 MB | WhatsApp, Discord, Telegram, iMessage, Slack |
| Page image | 1080 × 1920 PNG | | | | Any story, feed or chat |

Both videos run 55 seconds for the example year (a little more or less with other card counts): a fixed cut of all pages, changing on the beat, plus a 0.6 second fade out. That stays under Instagram's 60 seconds per Story clip and WhatsApp's 90 second status limit, so nothing gets split or trimmed.

Keyframes every 5 seconds keep files small and scrubbing usable. The MP4 is written with `fastStart` (moov atom first), so it plays while it downloads.

## The size guard

Hardware encoders follow the bitrate closely; the software encoder Chrome uses on Linux (OpenH264) can overshoot by up to 80%. After encoding, if the file is over the preset's cap, Wraipped encodes once more with the bitrate scaled down to fit. The chat preset also drops to 540 × 960 on that second pass, which compresses much better at low bitrates. Measured in headless Chromium with OpenH264 on the example year: the chat preset came out at 13.3 MB on the first pass and 8.6 MB at 540 × 960 after the guard. Story HD came out at 35.9 MB in one pass.

## Codecs per browser

| Browser | Expected path | Video | Audio |
| --- | --- | --- | --- |
| Chrome, Edge on Mac or Windows | WebCodecs | H.264 (hardware) | AAC |
| Safari 17+ on Mac | WebCodecs | H.264 (hardware) | AAC |
| Chrome on Linux | WebCodecs | H.264 (OpenH264) | Opus |
| Firefox | WebCodecs | H.264 | Opus |
| Older browsers without WebCodecs | MediaRecorder, real time | H.264 or VP9 | AAC or Opus |

AAC in MP4 plays everywhere. Opus in MP4 is valid, but some apps (Instagram uploads, iPhone Photos) refuse it, so the done dialog tells the user when the file has Opus sound and which browser to use. WebM files get the same note.

Only the Chrome on Linux row was measured for this release (headless Chromium: H.264 yes, AAC no, Opus yes). The other rows are the expected paths; confirm on the machine in front of you with `VideoEncoder.isConfigSupported` and `AudioEncoder.isConfigSupported` in the browser console, and add what you find here.

## Platform limits (checked December 2026)

| Platform | Ratio | Length | File size |
| --- | --- | --- | --- |
| Instagram Stories | 9:16, 1080 × 1920 | 60 s per clip | 4 GB |
| Instagram Reels | 9:16, 1080 × 1920 | well over 55 s | 4 GB |
| TikTok | 9:16 | well over 55 s | about 287 MB (iOS), 72 MB (Android) |
| X | 9:16 works | 2 min 20 s on free accounts | 512 MB |
| LinkedIn | 9:16 works | well over 55 s | 5 GB |
| WhatsApp status | 9:16 | 90 s | the chat size is safest |
| Discord | any | any | 10 MB on free accounts for years, check the current limit |

Limits change. If a platform tightens one, adjust `PRESETS` in `packages/player/src/export.ts`.

## How a frame is made

1. `conduct()` lays out the fixed export plan: each page gets a number of steps on the beat grid (cold 40, year 36, stat 28, words 36, hour 28, lens 56, card 24, shatter 24, persona 48, final 44; one step is a sixteenth note).
2. `renderMusic()` plays the same conductor into an `OfflineAudioContext` at 48 kHz, with the same fills and transitions as live play.
3. For every frame at 30 fps, the stage draws the page at that exact time into a WebGL canvas plus the text overlay, both composited into one 2D canvas, which becomes a `VideoFrame`.
4. `mp4-muxer` interleaves video and audio chunks into the MP4 in memory.

Because the stage has no clock of its own, frame 1,000 of the export looks exactly like second 33.3 of live play.

## Testing

`packages/player/test/conductor.test.ts` covers the beat grid. For a full export, open the standalone build in Chrome and run in the console:

```js
const r = await window.__wraipped.exportVideo(window.__wraipped.DEMO, 'chat', p => console.log(p.stage, p.done));
console.log(r.width, r.height, r.audio, (r.blob.size / 1e6).toFixed(1), 'MB');
```
