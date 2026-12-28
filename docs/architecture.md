# Architecture

```
browser                                  pointnote server (127.0.0.1)
mic -> audio.ts -> WAV ---------------> cut at pauses -> whisper.cpp -> remarks
pointer -> recorder.ts + remarks -----> matcher -> ~/.pointnote/tasks
                                                          |
Claude Code <---------- pointnote mcp (stdio) <-----------+
```

| File | Responsibility |
|---|---|
| `src/types.ts` | The data shared by browser and server |
| `src/describe.ts` | Turns an element into a selector and label, and leaves private text out |
| `src/recorder.ts` | Logs clicks and hovers |
| `src/audio.ts` | Records the microphone and converts it to 16 kHz WAV |
| `src/api.ts` | Calls the local server |
| `src/ui.ts` | The record button and the task list |
| `src/server/http.ts` | Endpoints and access checks |
| `src/server/session.ts` | What the server accepts from a page |
| `src/server/speech.ts` | Finds speech and cuts it at pauses |
| `src/server/whisper.ts` | Runs whisper.cpp on each cut |
| `src/server/match.ts` | Links each remark to an element |
| `src/server/store.ts` | Keeps open tasks, one file each |
| `src/server/mcp.ts` | The tools Claude Code sees |
| `src/server/model.ts` | Downloads and verifies speech models |
| `src/server/cli.ts`, `config.ts` | Commands, settings and the token |
| `skills/`, `.claude-plugin/` | The Claude Code plugin: `/pointnote:start` and `/pointnote:fix` |

## Matching

The pointer log starts as soon as the audio does, so remarks and pointer events share one clock. In the tests a sound lands about 50 ms after its click.

`matchRemarks` is a pure function. For each remark it scores every element the pointer touched within 1.5 seconds:

| Clue | Score |
|---|---|
| Pointed at while speaking | Up to 1, by share of the remark |
| Pointed at just before or after | Up to 0.2 |
| Clicked | 0.5 |
| The remark says its name, such as "apply coupon" | Up to 0.4 |
| The remark says its kind, such as "button" | 0.3 |
| It is a container, such as a section | Total halved |

The highest score wins. Runners-up with at least 60% of that score are passed on as alternatives, so Claude Code knows when a match is a close call. `tests/match.spec.ts` checks it on ten remarks, four of them with pointer times from a real recording. The weights were tuned by hand on those ten, so treat the result as a regression test, not a measure of accuracy.

## API

| Endpoint | Takes | Returns |
|---|---|---|
| `POST /transcribe` | `audio/wav`, up to 20 MB | `{ "remarks": [{ "text", "startMs", "endMs" }] }` |
| `POST /sessions` | The recorded session as JSON | `{ "tasks": [...] }` |

Both need `Authorization: Bearer <token>`. Errors return `{ "error": "message" }`.

MCP tools: `list_tasks` and `complete_task`.

## Security

Any website you visit can try to reach a server on your computer, so:

- it listens on 127.0.0.1 only
- the `Host` and `Origin` must be local
- both endpoints need the token and validate their input
- one recording is processed at a time

Text copied from a page could contain instructions aimed at Claude Code. The tool output labels it as page content to be used only for finding the element. That lowers the risk but does not remove it, so keep Claude Code's permission prompts on.
