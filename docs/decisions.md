# Decisions

**Script tag, not a browser extension.** Works in any browser with no store review. The cost is adding one line to the app you are working on.

**No npm runtime dependencies or UI framework.** The browser script runs inside other people's apps, so it stays small and cannot clash with their React version. TypeScript, esbuild and Playwright are development-only.

**Hovers as well as clicks.** People often point at a thing while talking without clicking it. Hovers have a start and end so they can be compared with when a sentence was spoken.

**Never read typed values.** Recording nothing is safer than trying to detect secrets and mask them.

**Clicks still reach the app.** You can use the app normally while talking. The cost is that clicking "Delete" really deletes.

**whisper.cpp, not the browser's speech recognition.** Audio stays on your computer and every word has a time. The cost is an extra install and a 142 MB model.

**The browser converts the audio.** It can already decode and resample, so nobody has to install ffmpeg.

**A token that is kept between runs.** A new token each time would mean editing your app's script tag every time you start the server.
