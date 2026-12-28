# Pointnote

**Point at your web app, say what's wrong, and get a task list in Claude Code.**

![Pointing at three elements while talking, then a list of three tasks, each linked to its element](docs/demo.gif)

*The speech in this recording is scripted. Everything else is the real app.*

You press record and walk through your running app: "this button needs more padding", "make this heading bigger". Pointnote works out which element you were pointing at for each remark, and Claude Code picks up the tasks with the selector, label and size already attached.

Speech recognition runs on your computer with [whisper.cpp](https://github.com/ggml-org/whisper.cpp).

## Install

You need Node 20.19 or later, whisper.cpp and [Claude Code](https://code.claude.com/docs).

```sh
brew install whisper-cpp       # Mac. Elsewhere, build whisper.cpp from source
git clone https://github.com/Sai-Vidyut/pointnote.git
cd pointnote
npm install
npm link                       # adds the pointnote command
pointnote setup                # downloads a speech model, 142 MB, once
claude mcp add --scope user pointnote -- pointnote mcp
```

## Use it

1. Run `pointnote demo` to try it on a sample page. For your own app, run `pointnote` and paste the script tag it prints into your page, in development only.
2. Press **Record walkthrough**. Point at something and say what should change. Pause for a second between remarks.
3. Press **Stop recording** and check the list.
4. In Claude Code, say **"do my Pointnote tasks"**.

Clicks still reach your app while you record, so clicking "Delete" really deletes.

If it mishears you, try the larger model with `pointnote setup small.en` (466 MB). It is used automatically once installed. Restart `pointnote` afterwards.

## Privacy and safety

- Audio goes from your browser to a server on your own computer, and is deleted after transcription.
- The text of your remarks and the matched elements are stored in `~/.pointnote/tasks` until they are done. Claude Code sends them to Anthropic when it reads them.
- Typed values, query strings and hashes are never recorded. Nor is text inside an element marked `data-pointnote-private`. Other visible text, such as a name on a button, can appear as a label.
- The server only accepts pages on `localhost` or `127.0.0.1` that have its token. The token is in the script tag, so don't commit it.

## Limits

- English only, and up to ten minutes per recording.
- A full page load ends the recording. In-page route changes are fine.
- Elements inside iframes and web components are not identified individually.
- This is an early version. It has been tried by one person on a Mac, and the automated tests run in Chromium on Linux. Speech accuracy depends on your voice and microphone.

## Settings

Optional environment variables. None are secret.

| Variable | Default |
|---|---|
| `POINTNOTE_PORT` | `4747` |
| `POINTNOTE_HOME` | `~/.pointnote` (token, models and tasks) |
| `POINTNOTE_WHISPER` | `whisper-cli` |
| `POINTNOTE_MODEL` | Path to a model file. By default, the most accurate one installed |

## Development

`npm test` runs everything with a stand-in for whisper.cpp, so it needs no model or microphone. On the first run, install the browser with `npx playwright install chromium`.

[Architecture](docs/architecture.md) · [Decisions](docs/decisions.md) · [Roadmap](docs/roadmap.md)

MIT licensed. Not affiliated with Anthropic.
