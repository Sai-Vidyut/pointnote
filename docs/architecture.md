# Architecture

## Today

```
browser                                       your computer
pointer -> recorder.ts --------------------------> Session -> "pointnote:session"
mic -> audio.ts -> WAV -> POST /transcribe -> cut at pauses -> whisper.cpp -> remarks --^
```

| File | Responsibility |
|---|---|
| `src/types.ts` | The `Session` format, shared by browser and server |
| `src/describe.ts` | Turns an element into a selector and label, and leaves private text out |
| `src/recorder.ts` | Logs clicks and hovers |
| `src/audio.ts` | Records the microphone and converts it to 16 kHz WAV |
| `src/api.ts` | Calls the local server |
| `src/ui.ts` | The record button and its states |
| `src/server/http.ts` | Endpoints and access checks |
| `src/server/speech.ts` | Finds speech and cuts it at pauses |
| `src/server/whisper.ts` | Runs whisper.cpp on each cut |
| `src/server/model.ts` | Downloads and verifies the speech model |
| `src/server/cli.ts`, `config.ts` | Commands, settings and the token |

The pointer log starts as soon as the audio does, so remarks and clicks share one clock. In the tests a sound lands about 70 ms after its click.

## API

`POST /transcribe` takes `Authorization: Bearer <token>`, `Content-Type: audio/wav` and up to 20 MB, and returns `{ "remarks": [{ "text", "startMs", "endMs" }] }`. Errors return `{ "error": "message" }` with 400, 401, 403, 413, 415, 429 or 500.

## Access checks

Any website you visit can try to reach a server on your computer, so:

- it listens on 127.0.0.1 only
- the `Host` and `Origin` must be local
- transcription needs the token
- one recording is processed at a time

## Planned

```
Session -> matcher -> tasks -> MCP -> Claude Code
```

The matcher will be a pure function, `Session -> Task[]`, so it can be tested without a browser or audio.
