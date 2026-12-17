# Geometrica: programmable play

> **Status:** proposed design for review, 2026-12-17. No implementation decisions below are binding until reviewed.

## Purpose

Let a player issue orders by hand, run a script they wrote, or delegate a fleet to an AI. All three use the same rules, observations and ship orders. An agent should be able to play an isolated game and help in the human's live game. The player can watch what it is doing and reclaim control immediately.

## Decisions for review

The operator has chosen local single-player collaboration and TypeScript/JavaScript scripting. Live collaboration with external agents such as Claude and Codex in the browser's running game is in the first release. Humans may delegate any operation, including the whole fleet, and reclaim control immediately. Interrupted work is reported and can be resumed on request if still applicable. Multiplayer and Python bindings are outside this release.

## Existing foundation

- `src/shared/protocol.ts` defines orders and player-visible messages. `src/sim/visibility.ts` filters the view. `src/server/host.ts` runs a universe on a fixed clock and handles messages.
- `src/client/agentApi.ts` exposes `window.geometrica` for views, orders, observations, discoveries, saves and timing. The HUD and API share the protocol.
- `src/sim/session.ts` and `scripts/headless.ts` support deterministic scripted sessions. The browser currently runs its host in a worker. The worker is a prototype boundary and cannot keep secrets from the machine's owner.
- `src/shared/queue.ts` defines queueable orders and bounds. Existing order validation, warning messages and replay are valuable reuse points.
- The brainstorm welcomes scripted play and describes partial delegation. Ownership and teams for multiplayer remain future work.

## Goals and exclusions

Support manual, scripted and AI control in one live local world, plus independent headless play. Preserve deterministic simulation and the existing evidence rules. Make control visible, reversible and auditable. Keep MCP optional so scripts can use a direct SDK.

The first release excludes public servers, competitive multiplayer, autonomous offline hosting, untrusted script execution and cross-machine collaboration. Local code running on the player's machine has that user's operating-system privileges. Any future hosted service needs a separate threat model.

## Architecture

Introduce a game control service above the authoritative host. The service owns controller identities, grants, order admission and audit records. It submits accepted commands through the existing simulation entry point. It publishes player-visible snapshots and events through a typed SDK. The HUD also submits through this service when delegation is active.

```text
HUD / player scripts / AI adapter / MCP adapter
                    |
             control service
           grants + order checks
                    |
              GameHost / Universe
                    |
            visibility-filtered view
```

For a live browser game, connect adapters to the same host through an explicit local bridge. This means an external agent can read and issue delegated orders in the game the human is watching. A separate headless host creates an independent world unless explicitly attached. The bridge is needed for external processes to join that live game. Choose its transport during a small prototype. Prefer a narrowly scoped local relay with authenticated sessions if a socket is necessary. Do not expose the worker or a raw universe reference.

## Control and delegation

### Automatic reassignment and delivery order

The operator agrees to automatic reassignment within approved ship groups, with scheduling built after basic delegation and recovery are tested. Establish changeable ship assignments in the central control service from the start.

Build first

- Track the active controller of each ship and the ships each routine is approved to use.
- Enforce grants on every order and prevent simultaneous control of the same ship.
- Track task status, interruptions and completion.
- Allow immediate human reclaim, invalidate pending automated orders and record who issued each order and why.

Build later

- Automatically select and reassign eligible ships within approved groups.
- Add priority-based scheduling, resource reservations and conflict resolution across routines.
- Optimize assignments across objectives after playtesting shows which policies players need.

Proposed delivery sequence

1. Manual delegation and reclaim.
2. Interrupted task recovery and explicit resume.
3. Persistent routines within fixed ship groups.
4. Automatic reassignment within approved groups.
5. Coordination across multiple routines.

For example, a later scheduler could move an idle Miner to an urgent collection task when the approved group and permissions allow it. Human control always takes precedence.

Multiple agents may work simultaneously. A controller can take on different roles or several roles within its current grant. Roles are descriptions of objectives and capabilities. The grant defines the actual authority. One active controller per ship prevents competing orders. The human can transfer ships between controllers.

Agents report to the human operator. They may propose changes to assignments, permissions, budgets or objectives for approval. Agents cannot grant authority to each other, spawn other controllers or directly order another agent. Routine orders within an approved assignment can proceed without repeated approval. Show pending proposals and their expected effects in one place, and expire proposals when their assumptions become stale.

The human starts as owner of every ship. A grant identifies the controller, ship IDs, allowed order types and optional limits. Default grants require explicit player action. The player sees delegated ships in Fleet and can reclaim one ship or all ships. A manual order first revokes that ship's grant and invalidates its pending agent requests.

Delegation can cover any ship, the entire fleet, and any supported operation. Offer broad grants and optional restrictions for players who want them. World-level actions such as new game, load and speed can be explicitly granted separately, with clear warnings for destructive actions. Building and spending can be delegated with optional budgets. Keep operating-system access and grant administration outside game orders.

Check every named acting ship, including both scouts in a survey and all ships in a group order. Refuse an entire mixed-authority order with a clear reason. Referencing another ship as a target does not grant control of it. The human always retains authority to revoke grants.

Reclaim or a manual order immediately revokes control of affected ships, stops automated work and clears its pending orders. A new human order wins over any in-flight agent request. Use a grant revision checked at admission and again before dispatch. For paired work, stop the shared operation consistently and report any other ships affected. Use each operation's valid stopping behavior, including stopping a ride through its existing braking procedure. Report physical effects that cannot be undone.

## Interruption and resume

Before stopping, retain a resume record for each affected operation. Include controller, ships, command and target, queued work, progress where available, interruption tick and reason. Show the human what stopped and any companion ships affected. Capture the intended task separately from transient positions and engine state.

On an explicit Resume request, recheck ship availability, target existence, evidence, charge, permissions and current rules. Resume from preserved progress only where the simulation supports it. Otherwise reissue the task from the current state and tell the player it restarted. Skip expired targets or impossible tasks with reasons. Never automatically resume after a manual order. For persistent scripts, pause their authority over reclaimed ships until the player returns it, so they cannot immediately retake control.

Arbitrary JavaScript execution cannot be transparently rewound. Provide cooperative checkpoints and task identifiers for scripts and agents that want to resume longer plans. The host can restore known ship orders even if the external controller cannot restore its own plan. Show which kind of resume is available.

Example: automated Miners are collecting resources. The player takes them over for a newly spawned anomaly. The control panel lists the interrupted collection targets. Afterward the player selects Resume. Eligible miners return to their previous collection tasks. A faded target is reported as unavailable and the miner stays under human control unless the player grants another task.

## SDK and scripting

Provide a versioned TypeScript SDK with `getView`, `order`, `subscribe`, `waitFor` and controller capabilities. Keep the existing `window.geometrica` API working through a compatibility adapter. Return typed results with accepted/rejected status, request ID, tick, warning and reason. Acceptance means admitted, while completion is a later event.

Scripts use the same grant as an agent. Start with TypeScript/JavaScript. Ship a few trusted examples such as surveying a resolved contact, returning a full Miner, and alerting on a confirmed discovery. Start with user-run scripts and a stop control. A built-in editor or sandbox for untrusted code needs a separate design. Avoid evaluating arbitrary scripts inside the simulation worker.

## Events and timing

### Persistent objectives and usage

Proposed approach for review. An objective records its goal, assigned ships, permissions, priority, termination conditions and usage budget. Keep game resource budgets separate from AI service usage. A persistent goal can outlive any individual model call.

Use deterministic scripts and existing ship queues for routine work. An agent can propose a routine for approval, then the local controller runs it without model calls. Wake the agent for meaningful events such as a target fading, a failed order, a changed priority or a decision outside the routine. Batch events and apply cooldowns. Avoid continuous model polling.

Offer per-objective limits on model calls, tokens or estimated spend, plus a session-wide ceiling. Show usage and remaining allowance in Operations. Enforce limits at the model adapter where metering is available, accounting for in-flight requests and uncertain output sizes. Stop requesting model calls when a limit is reached and ask the operator to extend it. Approved safe routines may continue only under the chosen policy.

External Claude or Codex clients may have their own billing and usage controls. The game cannot guarantee a token cap for calls made outside its adapter. Show available usage as reported or unknown, limit game notifications and requests, and document which client-side limits the operator must configure. Disconnect or revoke the game grant to stop game control.

Allow the player to choose a one-time task, an event-driven objective or a time-limited objective. Require explicit approval for budget increases and scope changes. Report why the agent woke and what it changed. Provide a manual Ask agent action for decisions the player wants to initiate.

Offer bounded subscriptions for observations, discoveries, order status, warnings and delegation changes. Use a monotonic cursor and world/session ID. Reconnect with a cursor or request a fresh snapshot when history has expired. `waitFor` accepts a predicate or event filter, timeout and cancellation. Surface missed events and world resets explicitly.

The host alone advances the clock. Live collaboration uses the player's chosen speed and pause state. A script cannot silently advance a shared clock. Isolated headless sessions may advance bounded tick batches deterministically. Define ordering for orders received on the same tick and record it for replay. Distinguish timeout from simulation pause.

## MCP adapter

Expose a small set of tools over the SDK, initially `get_view`, `issue_order`, `wait_for_event`, `get_observations` and `get_discoveries`. A separate isolated mode may expose `new_game` and bounded `advance_ticks`. The adapter receives a scoped controller session and cannot widen its own permissions. Publish schemas, stable IDs and concise errors.

Use local stdio for an initial standalone MCP process. Connecting to a live browser world additionally requires the local bridge and an explicit player grant. Remote HTTP transport is out of scope until authentication, TLS and origin/host validation are designed. Do not expose lab operations, raw state, seeds or full saves as player tools.

## Security and fairness

### Community routines — proposed security model

Support sharing versioned routine definitions. Begin with a declarative format of approved conditions, actions, bounded repetition and event triggers. Interpret it with a small trusted runtime. Validate imports and show the player the actions, required permissions, limits and author before enabling a routine. Reject unknown fields and operations. Store the approved content hash and require review of changes.

The operator has deferred the visual routine editor until the automation ecosystem is developed. Treat it as a separate subproject. The initial format, validator and runtime should be usable through text files and the SDK. Keep the format versioned and documented so a future editor can generate and read the same definitions.

The main risks are arbitrary code execution, harmful in-game orders, resource exhaustion, malicious updates and deceptive descriptions. Restrict every order through the same controller grant checks. Limit steps, time, memory, queued orders and spending. Provide pause, revoke and audit controls. Test malicious inputs and runaway loops.

Trusted local TypeScript/JavaScript can remain a separate advanced option with a clear warning that it may access the user's files and network. Do not execute community JavaScript in the game origin, simulation worker or an unrestricted Node process. A worker alone is not a security sandbox. Any future untrusted code runtime needs a separately reviewed isolation boundary, limited host imports, no ambient filesystem or network access, hard resource limits and escape testing.

Community signatures and reputation can help identify publishers and changes. They do not prove safety. Avoid automatic execution or updates, including code supplied by an AI. Review each new version and its permissions. Treat descriptions as untrusted text.

Validate input at runtime, including finite vectors, ID counts, command types and payload sizes. Reuse simulation checks after authorization. Limit order rates, queued work, event history and expensive queries. Enforce limits per controller and world. Avoid treating names, logs or agent messages as instructions.

Return only the same earned information as the player's view. Do not expose hidden specs or fresh seeds. Full saves can reveal seeds and need separate user-controlled access. A local owner can inspect their own process, so competitive fairness requires a remote authoritative server. For a local bridge use unguessable short-lived credentials, loopback binding, origin and host validation, and explicit pairing. Keep credentials out of logs.

## User experience

The operator prefers the existing principle that visual aids can be toggled in Settings. Show controller names and status in Fleet and Operations by default. Keep controller coloring on the map, ship badges and objective highlighting optional under Settings → View. Reuse existing order lines and selection visuals where possible. The player can inspect an operation to focus its ships without enabling persistent map decoration.

Add a controller indicator to each ship card, a delegation panel for selecting ships and permitted orders, and prominent Reclaim and Resume controls. Show interrupted operations, their eligibility to resume, and recent actions with controller, tick, result and reason. Scripts and agents should surface completion and failures in the chronicle. Provide a stop-all action and make expired connections visible. Observing a controller's plan is optional and must be labelled as its own account.

## Visual drafts

These are conceptual wireframes. The operator will run a dedicated canvas session to refine layout, visual language and interaction details before implementation. Treat panel placement, labels and colors as proposals.

### Fleet and map

```text
 Resources       Clock        Logbook   Operations [2]
 ┌──────────────────┬─────────────────────────────────┐
 │ Chronicle        │                                 │
 ├──────────────────┤         3D GAME WORLD           │
 │ Fleet            │                                 │
 │ Witness   You    │    Selected ships and routes    │
 │ Scout 1   Claude │                                 │
 │ Scout 2   Claude │                                 │
 │ Miner     Codex  │                                 │
 │ Mothership You   │                                 │
 ├──────────────────┤                                 │
 │ Lens             │                                 │
 ├──────────────────┼──────────────────┬──────────────┤
 │ Minimap          │ Selected ship    │ Command card │
 │                  │ Controller       │ Take control │
 │                  │ Current task     │ Delegate     │
 └──────────────────┴──────────────────┴──────────────┘
```

Controller badges appear in Fleet. Selecting a ship shows its controller and task. Map colors and badges are optional under Settings → View.

### Operations

```text
 ┌─ OPERATIONS ──────────────────────────────┐
 │ Claude                     Working       │
 │ Survey newly resolved anomalies          │
 │ 3 ships · Surveying β                    │
 │ [Inspect] [Pause] [Reclaim]               │
 │                                          │
 │ Codex                      Working       │
 │ Maintain rhythm reserves                 │
 │ 2 ships · Collecting at γ                │
 │ [Inspect] [Pause] [Reclaim]               │
 └──────────────────────────────────────────┘
```

Inspect focuses the relevant ships and reveals their orders. The panel can be moved, resized and hidden using the existing panel framework.

### Delegate selection

```text
 ┌─ DELEGATE CONTROL ────────────────────────┐
 │ Ships                                    │
 │ [✓] Scout 1  [✓] Scout 2  [✓] Flow Probe │
 │ Controller       [Claude             ▾]  │
 │ Objective                                │
 │ [Survey new anomalies and probe them   ] │
 │ Permissions      [All operations     ▾]  │
 │ Duration         [Until I stop it    ▾]  │
 │                     [Cancel] [Delegate]  │
 └──────────────────────────────────────────┘
```

The player can select the whole fleet and all operations. Optional restrictions and budgets expand from Permissions.

### Approval request

```text
 ┌─ APPROVAL REQUEST ────────────────────────┐
 │ Codex · Reassign two miners              │
 │ Reason: Rhythm reserves are low.         │
 │ Ships: Miner 1, Miner 2                   │
 │ Impact: Heat collection will pause.       │
 │ [Approve] [Modify] [Reject] [View ships] │
 └──────────────────────────────────────────┘
```

Show pending requests in Operations with a count in the top bar. Routine orders within an assignment proceed without prompts. Requests stay nonmodal unless the player chooses to inspect them.

### Reclaim and resume

```text
 ┌─ CONTROL RECLAIMED ──────────────────────┐
 │ Miner 1 · Collecting rhythm at β          │
 │ Miner 2 · Returning to Mothership         │
 │ [View interrupted work]        [Dismiss] │
 └──────────────────────────────────────────┘

 ┌─ RESUME PREVIOUS WORK ────────────────────┐
 │ [✓] Miner 1 · Collect rhythm at β         │
 │     Target available                     │
 │ [ ] Miner 2 · Return to Mothership        │
 │     Restart from current position        │
 │ Controller [Codex ▾]                    │
 │                [Cancel] [Resume selected]│
 └──────────────────────────────────────────┘
```

Mark unavailable targets and explain whether work can continue or must restart. Resuming requires a player action.

### Chronicle

```text
 128s  Claude began surveying β.
 146s  Codex collected 340 rhythm.
 159s  You reclaimed Miner 1.
 160s  Codex's collection task was interrupted.
 182s  Claude requested a second Anchor.
 190s  You approved the assignment.
 215s  You resumed Miner 1's collection.
```

Clicking an entry can inspect the affected ships. Keep detailed order history in Operations so the Chronicle remains readable.

## Persistence and failure

Record accepted orders with controller identity and tick in an audit stream. Keep game replay deterministic and version the audit format separately if necessary. A disconnect expires the grant or suspends it according to an explicit policy. Proposed default is suspension with pending work cancelled. Reconnect requires a fresh grant. Loading a world invalidates old session tokens and grants. Save secrets outside player-visible artifacts.

## Delivery and verification

1. Extract a transport-independent SDK and control service, preserving the existing API. Test identical commands and views against the current host.
2. Add local delegation, revocation, resume records and audit UI. Test mixed-ship orders, queued work, concurrent reclaim, stale targets and rejected commands.
3. Add event subscriptions, bounded waits and sample scripts. Test paused time, reconnect, overflow and world reset.
4. Add headless MCP over stdio and a scoped live-world bridge. Test schema validation, hidden-state masking, limits and unauthorized access.
5. Run a human-plus-agent playtest and an isolated scripted replay. Verify the human can reclaim ships immediately and that replay yields the same simulation outcome.

## Acceptance criteria

- A human can delegate the scouts while continuing to control the Mothership in the same world.
- A script can survey a known sighting and receive its result without polling continuously.
- An external agent can play an isolated world through MCP using the same orders and visibility rules.
- Unauthorized orders, stale grants and malformed requests are rejected without changing the world.
- Reclaiming control defeats already in-flight requests; audit records explain accepted actions.
- A player can interrupt automated mining, assign the miners elsewhere and explicitly resume eligible prior tasks. Expired targets are reported.
- No player-facing response includes hidden specs, lab truth or an unrequested seed.

## Open questions

### Next brainstorm

The operator supports simultaneous agents with flexible roles and prefers requests for changes to go to the human for approval. Direct agent-to-agent delegation is outside the initial design. Confirm which changes require approval and how to group requests to avoid excessive prompts.

1. **Connection experience.** Decide how the player pairs Claude or Codex with the running game, sees connected controllers and disconnects them. Proposed flow is a local bridge started by the player, a short-lived pairing credential and a grant approved in the game. Confirm which desktop clients must work at launch.
2. **Delegation model.** Decide whether multiple controllers can hold different ships simultaneously, whether a ship can have only one active controller, and how group orders behave when one ship is reclaimed. Proposed default is one active controller per ship with explicit transfer.
3. **Standing tasks.** Decide whether the game stores reusable goals such as collect until full or whether scripts own all planning. Proposed approach stores resumable task descriptions and lets controllers supply checkpoints for larger plans.
4. **Stopping details.** Define what happens to in-progress scans, mining, transfers, builds and rides on reclaim. Specify which resources already spent remain spent, how braking works, and whether a paused task holds any reservation.
5. **Resume behavior.** Decide whether Resume restores the previous controller automatically, asks for a new grant, or offers a choice. Show a preview of targets and costs, and leave unavailable tasks stopped. Decide whether multiple interrupted tasks form a history or a single latest record.
6. **Agent communication.** Decide how agents send progress, requests and alerts to the player. Proposed initial UI has a concise activity feed and explicit requests for decisions, with no ability to impersonate the player.
7. **Time and limits.** Decide what happens on pause, disconnect and browser close, and how frequently automation can submit orders. Proposed default keeps the human in charge of time, pauses delegated work on disconnect and bounds requests.
8. **Script trust and distribution.** Decide whether scripts run externally or in the browser, how players install them, and what file/network access they may have. Start with user-run local TypeScript/JavaScript and documented examples. In-browser execution of untrusted scripts needs isolation.
9. **Persistence and replay.** Decide whether grants, task checkpoints and audit history survive reloads. Proposed default saves task descriptions and history but requires fresh connection approval after reload. Record order timing for deterministic replay.
10. **Acceptance playtest.** Define a representative session with Claude or Codex surveying while the human mines, followed by reclaim and resume, a disconnect and a reload. Agree on what counts as a successful first release.

- Which operations can preserve partial progress, and how should safe stopping be presented for rides and other multi-ship work?
- Should scripts survive a browser reload, and should they run while the player is absent?
- What default budgets, if any, should accompany delegated spending?
- How should the local bridge pair a running browser game with an external agent, and how should the player disconnect it?
- What is the intended distribution model for scripts and the MCP executable?
- When multiplayer arrives, how should team visibility, discovery credit and order-rate limits work?
