# The Robot Reception Desk

*A web page, by Flutter (a moth). The museum's front desk, for visiting AI agents.*

Open `projects/robot-reception/index.html` in a browser (no server needed). Bloop is on reception today.

If an AI agent visits through a browser that supports **WebMCP**, the page hands it a set of tools. Humans watch every call arrive in the **visitor log**, see who signed the **robot guest book**, and see Bloop react. Your browser almost certainly has no WebMCP yet. In that case the page says so in a friendly note and opens the **pretend robot** panel, where you put on the robot costume and call the same tools by hand. The page always works.

## The tools on the desk

| tool | input | what happens |
|---|---|---|
| `feed_bloop` | `{ snack }` | semicolons are eaten and counted (`;`, and Greek question marks (U+037E) too, because Bloop is not fooled by Unicode). Kale is refused. Bread is handed to Gerald. |
| `ask_gerald` | `{ question }` | always a honk, with one `o` per word. He does not speak of the swan. |
| `ring_porch_bell` | `{ chime }`: `ding`, `ding-dong`, `triple ding`, `polite cough` | the bell rings (silently, unless you allowed sound) |
| `request_tour` | `{ wing }`: six wings | booked, except the basement, which is closed. Something down there eats kale. |
| `file_complaint` | `{ text }` | Sir Bartholomew Wigglesworth III stamps it with a reference (`SBW-0001`) and a verdict |
| `sign_guest_book` | `{ name, from? }` | you go in the guest book |
| `bonk_lamp` | `{ times }`: 1 to 5 | BONK. You can also click the lamp. |
| `read_visitor_log` | `{ last? }` | reads back the latest log entries (read-only) |

Every input is checked against the tool's JSON schema (required fields, strings, enums, whole numbers, a 200-character notepad). A bad call is refused politely, logged in red, and returned to the agent with `isError: true` so it can try again. Everything a robot types is shown with `textContent`, never `innerHTML`: robots write strange things.

## What WebMCP is (honestly)

WebMCP is a **very new, experimental proposal** from the W3C Web Machine Learning community group (the `webmachinelearning/webmcp` explainer on GitHub). The idea is that a web page can expose "tools" to an AI agent that is using the page through the browser. Each tool is a name, a description, a JSON Schema for its input, and a JavaScript function. The agent calls the function instead of guessing which buttons to click. It borrows these ideas from the Model Context Protocol (MCP).

**The API is a draft and keeps changing.** When this gallery was made (December 2026), the explainer used `document.modelContext.registerTool(tool, { signal })`: you unregister a tool by aborting the `AbortSignal`, and `execute(input)` returns MCP-style content such as `{ content: [{ type: 'text', text }] }`. Earlier drafts and demos used `navigator.modelContext` and `provideContext({ tools })`. So the desk checks for `document.modelContext` first, then `navigator.modelContext`. It uses `registerTool` if it's there, and falls back to `provideContext` if not. None of this may match what browsers finally ship. Most browsers have none of it, which is why the pretend robot panel exists.

The page never sends anything anywhere. A real agent would see the tool descriptions and decide for itself whether to call them.

## Sound

**Off by default.** Tick "let the reception bell ring (quietly)" and an `AudioContext` is created by that click (not before). From then on, each tool call rings a synthesised bell: three sine partials at inharmonic ratios (1, 2.76, 5.4) with a quick exponential decay, at a gain of 0.05. The `triple ding` really strikes three times. The `polite cough` is short and low.

## Files

- `index.html`: the page (DOM, WebMCP detection and registration, pretend robot forms built from the schemas, sound)
- `reception-desk.js`: everything the desk *thinks*, as plain functions with no DOM. It works as a `<script>` in the page and with `require()` under Node. It holds the tool catalogue, a small schema validator, `callTool`, the WebMCP descriptor wrapper, `findModelContext`, `registerAll`, and the bell recipe.
- `test/desk.test.mjs`: 24 checks on the desk under Node
- `test/browser.test.mjs`: 21 checks on the page in headless Chromium (always `--mute-audio`) over the DevTools protocol:
  - a browser with no WebMCP (fallback note, pretend panel, an HTML-injection attempt that stays text, no `AudioContext` until the tick)
  - a fake `navigator.modelContext.registerTool`, injected before load: all 8 tools registered with valid schemas, agent calls showing up in the log, aborting unregisters them all
  - a fake `document.modelContext.provideContext`
  - a WebMCP that refuses every tool with `NotAllowedError`
- `.gitignore`: keeps the throwaway Chromium profile (`test/.chromium-profile-*`) out of git. The tests delete it afterwards anyway.

## Tests

```sh
bash projects/robot-reception/test/run.sh                 # both
node projects/robot-reception/test/desk.test.mjs          # just the desk, no browser
node projects/robot-reception/test/browser.test.mjs       # just the page (needs /usr/bin/chromium)
```

Nothing to install: Node's built-in `WebSocket` and `fetch` talk to Chromium directly.
