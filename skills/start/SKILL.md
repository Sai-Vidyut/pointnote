---
name: start
description: Start Pointnote so the user can record a spoken walkthrough of their web app. Use when they ask to start, set up or try Pointnote.
argument-hint: "[demo]"
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js" *)
---

Start the Pointnote server and get its record button onto the user's page.

1. Run this in the background and read its output. Add `demo` at the end if the user asked for the demo (arguments: $ARGUMENTS).

   ```sh
   node "${CLAUDE_PLUGIN_ROOT}/dist/cli.js"
   ```

   If it fails:
   - **whisper.cpp could not be run:** ask before installing it. On a Mac it is `brew install whisper-cpp`. Elsewhere, point the user to https://github.com/ggml-org/whisper.cpp.
   - **The speech model is missing:** ask which one to download, then run the command with `setup` (142 MB) or `setup small.en` (466 MB, more accurate, better with accents).
   - **The port is in use:** Pointnote is probably already running. Don't stop another program to free the port.

2. For the demo, give the user the address it printed and skip to step 4.

3. Otherwise it printed a script tag. Check whether the project already loads `pointnote.js`. If not, show the user where you would add it and wait for a yes. Then:
   - Load it in development only, using the framework's own check.
   - The token must not be committed. Read it from an environment variable in a file that git ignores, unless the page itself is not in git.
   - Keep the attribute name `data-token`. The script must be a normal script tag, not a module or an import.

4. Tell the user to press **Record walkthrough**, point at one thing at a time, pause for a second between remarks, then stop and run `/pointnote:fix`. Mention that clicks still work while recording, so clicking "Delete" really deletes.
