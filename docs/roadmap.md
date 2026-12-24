# Roadmap

## MVP

- [x] **1. Record** clicks and hovers. Check: 10 clicks, 10 correct elements.
- [x] **2. Transcribe** speech locally with a time for each remark. Still to check with a real voice: technical words come through.
- [ ] **3. Match** each remark to an element. Check: at least 8 of 10 remarks match.
- [ ] **4. Export** tasks to Claude Code over MCP. Check: it fixes three tasks in the demo.

## Before launch

- [ ] README GIF: talk, click, fixes appear
- [ ] One-command install, tested on a fresh machine. The published package needs compiled JavaScript, because Node does not run TypeScript from `node_modules`

## Known gaps

- A full page load ends the recording. In-page route changes are fine.
- Elements inside shadow roots and iframes are not identified individually.
- Selectors depend on page structure, so they can go stale after the code changes.
- English only.
- Apps on custom local domains, such as `myapp.test`, are refused.

## Later

- React component names and source locations
- Screenshots
