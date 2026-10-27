# Geometrica · game 01 · prototype 1

The first playable piece of the Geometrica universe. Fly instrument ships through a
sector, find distortions, gather three kinds of evidence, and let deterministic rules
decide what you found. Each classification reveals the hidden object and draws a
field-guide plate from your own measurements.

This repo is the **game plane (C)**: it reads Geometrica canon but never writes to it.
Design record and open questions live in the idea home:
`../geometrica-idea-home/GAME_01_BRAINSTORM.md`.

## Run

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # determinism, math oracles, masking, replay, rules
npm run headless -- scripts/demo-session.json   # scripted session, no browser
npm run build
```

## What's in prototype 1

- **One sector, four ships, two hidden objects.**
  - A 24-cell rotating in 4D.
  - A Lorenz-96 chaotic attractor in 5D (N=5, F=8).
- **Three instruments, each a different sense** (details in [docs/INSTRUMENTS.md](docs/INSTRUMENTS.md)):
  - **Witness Frame / Spatial Analyzer:** how many directions the object spans. Also senses bearing-only signals.
  - **Parallax Scouts (a pair):** a 3D shadow whose shape depends on the pair's baseline.
  - **Flow Probe:** the Lyapunov exponent and rigidity.
- **Rules decide, the companion narrates.**
  - Classification is a pure function of the evidence (`src/sim/classify.ts`).
  - The companion ("Lens") only speaks about data the player has earned, and cites it.
- **Plates are procedural.** Each is an SVG built from observations plus the revealed discovery (`src/client/plates/`).
- **Humans and AI play the same game.** Agents use `window.geometrica` and see exactly the HUD's masked view ([docs/PROTOCOL.md](docs/PROTOCOL.md)).
- **Saves are replays:** `{seed, rulesVersion, commandLog}`.

## Architecture

```
src/shared/   protocol.ts (the only client↔server contract), version.ts (RULES_VERSION, 10 Hz tick)
src/sim/      pure TypeScript, no DOM: world, units, anomalies, instruments, classify, visibility (masking)
src/server/   host.ts (transport-agnostic), worker.ts (prototype 1's stand-in server)
src/content/  sector01.ts (hidden specs — sim side only), companionLines.ts
src/client/   store + interpolation, three.js render layers, input, HUD, plates, agent API
```

- **Server-authoritative, fixed tick.** The simulation runs at 10 Hz inside a Web Worker.
  The page only sends commands and receives masked snapshots, so moving the sim to a Node
  WebSocket server later means swapping the transport, not rewriting it.
- **The worker boundary isn't security.** It separates the code, but devtools can inspect the
  worker. Real enforcement arrives with the server.
- **Patterns carried over from `../emergence-world`:** the phased tick (observers never
  mutate), an honest record versus masked views, "transitions, not ticks" events, and a
  golden determinism harness.
