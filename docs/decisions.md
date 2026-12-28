# Decisions

**Script tag, not a browser extension.** Works in any browser with no store review. The cost is adding one line to the app you are working on.

**Nothing extra on your page, and one bundled server file.** The browser script runs inside other people's apps, so it has no dependencies and cannot clash with their React version. The server uses the official MCP SDK and Zod, bundled at build time.

**Hovers as well as clicks.** People often point at a thing while talking without clicking it. Hovers have a start and end so they can be compared with when a sentence was spoken.

**Never read typed values.** Recording nothing is safer than trying to detect secrets and mask them.

**Clicks still reach the app.** You can use the app normally while talking. The cost is that clicking "Delete" really deletes.

**whisper.cpp, not the browser's speech recognition.** Audio stays on your computer. The cost is an extra install and a 142 MB model.

**Times come from pauses in the audio, not from whisper.cpp.** Its word times are estimated from word length: in a real test it said one word lasted nine seconds. The cost is that two remarks without a pause of about 0.7 seconds between them count as one.

**The browser converts the audio.** It can already decode and resample, so nobody has to install ffmpeg.

**A token that is kept between runs.** A new token each time would mean editing your app's script tag every time you start the server.

**Tasks are files, one each.** The server that adds tasks and the process Claude Code starts are separate. With one file per task they need no locking, and Claude Code can read tasks while the server is off.

**Simple weights, not a language model, for matching.** It is instant, free and explainable, and close calls are passed to Claude Code, which can read the code before deciding.

**The repository is the plugin, with `dist` committed.** Claude Code copies a plugin without building it, so the built files have to be there. The cost is that `dist` must be rebuilt and committed with every source change.
