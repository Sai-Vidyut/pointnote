# Pointnote

**Point at your web app, say what's wrong, and get a task list in Claude Code.**

![Pointing at three elements while talking, then a list of three tasks, each linked to its element](docs/demo.gif)

*The speech in this recording is scripted. Everything else is the real app.*

You press record and walk through your running app: "this button needs more padding", "make this heading bigger". Pointnote works out which element you were pointing at for each remark, and Claude Code picks up the tasks with the selector, label and size already attached.

Speech recognition runs on your computer with [whisper.cpp](https://github.com/ggml-org/whisper.cpp).

## Install

You need [Claude Code](https://code.claude.com/docs) 2.1.275 or later, Node 18.17 or later, and whisper.cpp (`brew install whisper-cpp` on a Mac, [from source](https://github.com/ggml-org/whisper.cpp) elsewhere).

In Claude Code:

```
/plugin install pointnote --marketplace Sai-Vidyut/pointnote
```

If Claude Code asks you to reload plugins, do that first.

## Use it

1. Run `/pointnote:start demo` to try it on a sample page, or `/pointnote:start` in your own project. The first time, it offers to download a speech model. In your own project, it asks before adding the script tag.
2. Press **Record walkthrough** on the page. Point at something and say what should change. Pause for a second between remarks.
3. Press **Stop recording** and check the list.
4. Run `/pointnote:fix`. For the demo, the tasks are listed but there is no code of yours to change.

Clicks still reach your app while you record, so clicking "Delete" really deletes.

If it mishears you, ask Claude Code to set up the `small.en` model (466 MB). It is used automatically after Pointnote restarts.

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

## Without the plugin

```sh
git clone https://github.com/Sai-Vidyut/pointnote.git
cd pointnote
node dist/cli.js setup     # download the speech model
node dist/cli.js demo      # or no argument, to get a script tag for your app
claude mcp add --scope user pointnote -- node "$PWD/dist/cli.js" mcp
```

## Development

Needs Node 20 or later. Run `npm install`, then `npm run dev`. `dist` is committed because the plugin runs from it, so commit it together with your source changes.

`npm test` runs everything with a stand-in for whisper.cpp, so it needs no model or microphone. On the first run, install the browser with `npx playwright install chromium`.

[Architecture](docs/architecture.md) · [Decisions](docs/decisions.md) · [Roadmap](docs/roadmap.md)

MIT licensed, with [third-party code](THIRD_PARTY_LICENSES.txt) bundled in `dist`. Not affiliated with Anthropic.
