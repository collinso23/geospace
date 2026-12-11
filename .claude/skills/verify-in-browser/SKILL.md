---
name: verify-in-browser
description: Check a change in the running game or the force lab in the desktop app's browser pane without touching the operator's world. Use after any change the browser can show (HUD, rendering, input, the agent API, the lab), before saying it works.
---

# Verify in the browser

The operator plays in the browser pane while you work, on their own `game` server (port 5173),
and their world is the autosave in that tab's origin. Every check here runs on a **separate
server and tab**: `game-test`, port 5174, at `http://test.localhost:5174`, which has storage of
its own. The two servers run side by side.

## 0. Is the browser the right place?

A change only to the sim (`src/sim/`), its numbers or its rules is checked faster and more
precisely without a browser: `npm test`, a scenario in `lab/scenarios/`, or
`npm run probe -- <scenario>`. Use this skill when the change is something you see or do: the
HUD, rendering, input, `window.geometrica`, the lab panel.

## 1. The server

1. `tabs_context`: note the **operator's tab**, if any (the active one), by its tabId. It stays in
   front while you work (`CLAUDE.md` › *The operator watches*).
2. `preview_list`. Never start, stop or restart the operator's `game` server.

## 2. A test tab

- **`game-test` running:** `tabs_create` (it opens behind; no `foreground`), then `navigate` the
  new tab to `http://test.localhost:5174`.
- **Not running:** `preview_start` with `{ name: "game-test" }`. It starts the server and opens a
  new tab at `http://test.localhost:5174`, returning its tabId. If the operator had a tab in front,
  `tabs_select` theirs again.

That tab is the **test tab**: pass its tabId to every call, and `navigate` it to
`http://test.localhost:5174/?lab` for the force lab. It works behind the operator's tab, who
watches from a `?watch` tab of their own. Bring it to the front only to measure the frame rate,
then put theirs back. Never `navigate`, reload or run scripts in the operator's tab, or in a
watching tab (`?watch`, theirs too), and never copy storage values between tabs. Never ask the
operator to close a tab of theirs, a watching tab included.

## 3. The helpers

`Read` [helpers.js](helpers.js) and pass its whole text to `javascript_tool` in the test tab.
It installs `window.__t` (it reloads with the page, so install it again after a navigate):

| Helper | What it does |
|---|---|
| `__t.screenOf(id)` | a ship's or sighting's point on screen `{x, y, visible}`, or null |
| `__t.click(pt, {button, shift})` | press and release at a point |
| `__t.drag(from, to, {button, shift, steps})` | press, move in steps, release (box-select is button 0) |
| `__t.waitTicks(n)` | waits n game ticks (10 a second at speed 1) |
| `__t.until(fn, {ms})` | waits until `fn()` is true, up to 40 s; says whether it got there |

## 4. Set up

- **Lab:** `await __lab.load('sandbox')` (or any name in `lab/scenarios/`), then
  `__lab.select(id)` or `__lab.frame()`.
- **Game:** the test origin keeps its own world. `geometrica.setSpeed(8)` to hurry it, and
  `geometrica.order({...})` with the commands in `geometrica.help()`.

## 5. Check: text first, a picture for proof

1. `geometrica.getView()` (ships, sightings, orders, recent events), `read_page` or
   `get_page_text` for the HUD, and `read_console_messages` with `onlyErrors: true`.
2. One `computer` screenshot once the text says it works, as proof for the operator.

## 6. Known limits

- **Each script call stops at 45 s.** Split long waits: `__t.until` gives up at 40 s and returns
  `{ ok: false }`, so call it again.
- **A real mouse move over the pane cancels a synthetic drag.** If a drag comes out wrong while
  the operator is busy in the pane, try again.
- **A code edit hot-reloads the test tab too:** a running script is cut off and `window.__t` is
  gone. Install the helpers again before using them.
- **Labels:** ship labels show only when the ship is selected or the view is zoomed out, so find
  points with `screenOf`, not by reading labels.
- `__geoDebug.input()` lists the input the game saw, which is useful when a click or drag did
  nothing.
- **Test tabs can vanish between turns.** Check `tabs_context` before reusing one.
- **Behind another tab, the test tab draws slower** (measured 2026-12-10): about 21 frames a second
  against 60 in front. The world, timers, `wait`, the HUD and screenshots run as in front, so only
  a frame-rate measurement needs it in front.
- **A real hover needs a scaled point.** The `computer` tool's frame is not in CSS pixels (once
  the frame was 800 wide and `innerWidth` 874). Multiply a `getBoundingClientRect` point by frame
  width ÷ `innerWidth` before hovering, or the hover lands on the wrong control.
- **Pause before reading positions.** The lab acts on the running world, so
  `geometrica.setSpeed(0)` first. `getView()` leaves the lab's truth holograms out by design:
  check those on screen.
- **After a multi-file write, check the dev server's log** (`preview_logs`). Its watcher once
  missed 3 of 6 files and the worker ran old code; `touch` the missed files. A lab test acting
  oddly may be a stale worker.

## 7. Clean up and report

1. `tabs_close` the test tab. If the operator's tab isn't in front, `tabs_select` it. (Closing the
   last tab closes the pane; if the test tab was the only one, that is how it was.)
2. If you started `game-test` in step 1, `preview_stop` it, unless a tab of the operator's is on it
   (a watching tab): stopping it cuts that tab off, and starting it again reloads it.
3. Report what you checked and what you saw, with the screenshot. Say plainly what you couldn't
   check.
