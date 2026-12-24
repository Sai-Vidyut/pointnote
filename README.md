# Pointnote

Talk through your running web app and turn each remark into a task for Claude Code.

> **Status: early.** Steps 1 and 2 of 4 work: recording what you point at and what you say. Matching them and handing tasks to Claude Code are not built yet. See the [roadmap](docs/roadmap.md).

## Try it

Needs Node 22.18 or later and [whisper.cpp](https://github.com/ggml-org/whisper.cpp).

```sh
brew install whisper-cpp   # Mac. Elsewhere, build whisper.cpp from source
npm install
npm run setup              # downloads the English speech model, 142 MB, once
npm run dev
```

Open http://127.0.0.1:4747, press **Record walkthrough**, talk while you point at things, pausing for a second between remarks, then press **Stop recording**.

## Use it in your own app

Run `npm start` and paste the script tag it prints into your app, in development only. The token in it only works on your computer, but don't commit it. Your app must be open on `localhost` or `127.0.0.1`.

The finished recording arrives as an event:

```js
window.addEventListener("pointnote:session", (event) => console.log(event.detail));
```

## Privacy

- Audio goes from your browser to a server on your own computer, and is deleted after transcription.
- Typed values, query strings and hashes are never recorded.
- No text is taken from anything inside an element marked `data-pointnote-private`. Other visible text, such as a name on a button, can appear as a label.

## Settings

All optional environment variables. None are secret.

| Variable | Default |
|---|---|
| `POINTNOTE_PORT` | `4747` |
| `POINTNOTE_HOME` | `~/.pointnote` (token and model) |
| `POINTNOTE_WHISPER` | `whisper-cli` |
| `POINTNOTE_MODEL` | `~/.pointnote/models/ggml-base.en.bin` |

## Development

`npm test` runs everything with a stand-in for whisper.cpp, so it needs no model or microphone. On the first run, install the browser with `npx playwright install chromium`. `npm run typecheck` checks types.

[Architecture](docs/architecture.md) · [Decisions](docs/decisions.md) · [Roadmap](docs/roadmap.md)
