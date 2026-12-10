# EARS Software Requirements Specification: Generalized Roshambo ($K_n$) Web Application

## 1. Document Purpose & EARS Syntax Guide

This document defines the functional, non-functional, architectural, and verification requirements for an extensible, static-first **Generalized Roshambo ($K_n$ Tournament Graph)** web application using **Easy Approach to Requirements Syntax (EARS)**.

* **Ubiquitous:** `The <system> shall <action>.`
* **Event-Driven:** `When <trigger>, the <system> shall <action>.`
* **State-Driven:** `While <state>, the <system> shall <action>.`
* **Unwanted Behavior:** `If <condition>, then the <system> shall <action>.`
* **Optional Feature:** `Where <feature is included>, the <system> shall <action>.`
* **Complex:** `While <state>, when <trigger>, the <system> shall <action>.`

---

## 2. Technology Stack & Architecture Constraints

* **REQ-ARCH-001 (Ubiquitous):** The application shall be built using **Astro 7** as a static-first web application with zero client-side JavaScript emitted unless explicitly declared for interactive components.
* **REQ-ARCH-002 (Ubiquitous):** The application shall use **Tailwind CSS v4** for styling and layout.
* **REQ-ARCH-003 (Ubiquitous):** Core domain logic (Markdown rule parsing, graph validation, outcome resolution, transcript encoding/decoding, and statistics calculation) and build scripts shall be written in **TypeScript**.
* **REQ-ARCH-004 (Ubiquitous):** Client-side interactivity (countdown beat, audio synthesis, graph highlighting, gameplay state transitions, and `localStorage` persistence) shall be implemented as framework-free browser scripts (Astro `<script>` blocks), authored in TypeScript so they can import the shared domain modules, and emitted by the build as plain **JavaScript** bundles. No UI framework (React, Vue, etc.) shall be used.
* **REQ-ARCH-005 (Ubiquitous):** Unit and integration tests for all TypeScript domain modules shall be implemented and executed using **Vitest**.
* **REQ-ARCH-006 (Ubiquitous):** The production artifact shall build cleanly on **Node.js 22.23.4+** (required by Astro 7 and Vitest 5; pinned via `.node-version` and the Cloudflare `NODE_VERSION` variable) with **npm 9.6.5+** and deploy as static assets to **Cloudflare Pages** (default `*.pages.dev` domain). The build command shall run the Vitest suite before building so a failing test blocks deployment.
* **REQ-ARCH-007 (Ubiquitous):** Typography shall use the **Inter** typeface loaded via **Bunny Fonts**, with standard system sans-serif fallbacks.

---

## 3. Static Game Definition Format & Validation

### 3.1 Markdown Rule Source Format

* **REQ-DATA-001 (Ubiquitous):** The system shall read all game definitions from a static Markdown source file (e.g., `src/data/games.md`) separated by horizontal rules (`---`), where each game block contains:
1. An optional level-1 heading (`# <Game Title>`),
2. A level-2 heading `## Objects` followed by an ordered bulleted list of element names, and
3. A level-2 heading `## Hierarchy` followed by a Markdown table with columns `| Winner | Verb | Loser |`.



```markdown
# Paper-Scissors-Rock-Lizard-Spock

## Objects
- Paper
- Scissors
- Rock
- Lizard
- Spock

## Hierarchy
| Winner | Verb | Loser |
| :--- | :--- | :--- |
| Paper | covers | Rock |
| Paper | disproves | Spock |
| Scissors | cuts | Paper |
| Scissors | decapitates | Lizard |
| Rock | crushes | Scissors |
| Rock | crushes | Lizard |
| Lizard | eats | Paper |
| Lizard | poisons | Spock |
| Spock | smashes | Scissors |
| Spock | vaporizes | Rock |

```

* **REQ-DATA-002 (If/Then):** If a game block omits the `# <Game Title>` heading or leaves it blank, then the parser shall assign a default title formed by joining the ordered object names with hyphens (e.g., `Paper-Scissors-Rock`).
* **REQ-DATA-004 (Ubiquitous):** Each game shall have a stable identifier (slug) derived from its title in lowercase kebab-case (e.g., `paper-scissors-rock-lizard-spock`). Where a game block includes an `id: <slug>` line directly beneath its title, the system shall use that value instead. The slug shall be used in page URLs (`/play/<slug>/`), storage keys, and asset paths. If two valid games resolve to the same slug, then the later one shall be treated as invalid (REQ-VAL-006).
* **REQ-DATA-005 (Ubiquitous):** The system shall compute a short rules hash for each game from its ordered object list and hierarchy, used to detect when stored history no longer matches the game definition (REQ-STAT-004).
* **REQ-DATA-003 (Ubiquitous):** The parser shall assign each object in `## Objects` a zero-based index $i \in \{0, 1, \dots, n-1\}$ corresponding to its listing order, mapped to uppercase letters `A`, `B`, `C`, ... (supporting up to $n = 25$ objects, `A` through `Y`).

### 3.2 Mathematical & Structural Graph Validation ($K_n$ Tournament Rules)

* **REQ-VAL-001 (Ubiquitous):** For every parsed game definition, the validator shall verify that the number of objects $n$ satisfies $n \ge 3$ and $n \bmod 2 = 1$ ($n$ is odd).
* **REQ-VAL-002 (Ubiquitous):** For every parsed game definition, the validator shall verify that all object names within `## Objects` are unique (case-insensitive) and non-empty.
* **REQ-VAL-003 (Ubiquitous):** For every parsed game definition, the validator shall verify that every `Winner` and `Loser` referenced in `## Hierarchy` exists in `## Objects`, that no self-matchups (`Winner == Loser`) exist, and that every `Verb` is non-empty.
* **REQ-VAL-004 (Ubiquitous):** For every parsed game definition, the validator shall verify that the `## Hierarchy` table defines a complete, antisymmetric directed tournament graph $K_n$ containing **exact** $\frac{n(n-1)}{2}$ directed edges, where every unordered pair $\{u, v\}$ appears **exactly once** (no missing pairs and no duplicate or contradictory edges).
* **REQ-VAL-005 (Ubiquitous):** For every parsed game definition, the validator shall verify that every object has out-degree and in-degree equal to $\frac{n-1}{2}$ (balance is mandatory for all games).
* **REQ-VAL-006 (If/Then):** If a game definition fails any validation rule (`REQ-VAL-001` through `REQ-VAL-005`, or a duplicate slug per `REQ-DATA-004`), then the system shall exclude that game from the playable game menu, log a descriptive diagnostic reason in the build output, and show a subtle notice at the bottom of the landing page listing each skipped game and its reason(s).
* **REQ-VAL-007 (Ubiquitous):** The Vitest suite shall include a test asserting that every game in the shipped `src/data/games.md` is valid, so an invalid shipped game fails the build and blocks deployment.

---

## 4. Landing Screen, Navigation & Asset Handling

* **REQ-UI-001 (When):** When a user loads the root landing page (`/`), the system shall display static explanatory text (maintained in a separate editable Markdown file, `src/content/intro.md`) introducing the generalized roshambo concept, how rules work across odd-$n$ element sets, and how to play or inspect statistics.
* **REQ-UI-002 (Ubiquitous):** The landing page shall present valid games as a group of selectable **buttons** (not a `<select>` dropdown), sorted primarily by ascending element count $n$ ($n=3$, then $n=5$, etc.) and secondarily by definition order. Each button shall link to that game's static play page at `/play/<slug>/`.
* **REQ-UI-003 (Ubiquitous):** Every primary page shall include a clear **"View Stats"** navigation link leading to the dedicated statistics view.
* **REQ-ASSET-001 (Ubiquitous):** At build time, the system shall look up custom element artwork first in `public/images/objects/<game-slug>/<object-slug>.{svg,png,webp}` and then in the shared `public/images/objects/<object-slug>.{svg,png,webp}`, so artwork can be reused across games. The MVP ships with no artwork (text badges only).
* **REQ-ASSET-002 (If/Then):** If an image asset for an object is missing or fails to load, then the UI shall gracefully fall back to rendering the object's text name styled in a crisp, high-contrast **Inter** / system sans-serif badge without broken image icons.

---

## 5. Interactive $K_n$ Complete Graph Visualization

* **REQ-GRAPH-001 (While):** While viewing an active game screen (before, during, and after round play), the system shall display an interactive $K_n$ directed circular graph within the same standard viewport alongside the play controls.
* **REQ-GRAPH-002 (Ubiquitous):** The $K_n$ graph shall position all $n$ objects evenly spaced around a circle and draw $\frac{n(n-1)}{2}$ directional arcs with arrowheads pointing from `Winner` to `Loser`. Whenever the graph is shown, all arcs shall be drawn, with layout chosen to minimize overlap. At rest, arcs shall show no verb labels.
* **REQ-GRAPH-007 (If/Then):** If the graph would be too crowded to read for the current $n$ and viewport width (thresholds determined during implementation), then the system shall hide the graph and rely on the rule list (REQ-GRAPH-005). On desktop the graph shall be shown whenever it is legible; on mobile it shall fit as well as possible, stacked below the play controls.
* **REQ-GRAPH-008 (When):** When a node is selected by tap on a touch device, the system shall apply the same highlighting as hover (REQ-GRAPH-003); tapping elsewhere shall clear it.
* **REQ-GRAPH-003 (When):** When a user hovers over or keyboard-focuses an object node $X$ in the $K_n$ graph, the system shall:
1. Highlight all outgoing arcs ($X \rightarrow Y$, objects $X$ beats) in a distinct "Beats" visual style and display each arc's win verb,
2. Highlight all incoming arcs ($Z \rightarrow X$, objects that beat $X$) in a distinct "Beaten by" visual style and display each arc's win verb, and
3. Low-light (dim opacity/contrast) all remaining arcs not incident to $X$.


* **REQ-GRAPH-004 (When):** When the user moves pointer hover and keyboard focus away from all nodes, the system shall restore all nodes and arcs to their default resting visual state.
* **REQ-GRAPH-005 (Ubiquitous):** The rule list shall always be shown, for every $n$ and viewport, whether or not the graph is shown; when a node is highlighted, the matching rules in the list shall be highlighted too. Directly beneath the $K_n$ graph (or in its place), the system shall render a compact legend explaining the visual encoding ("Beats" vs. "Beaten by") alongside the complete hierarchical rule list in plain text (e.g., *"Paper covers Rock; Scissors cuts Paper; Rock crushes Scissors"*).
* **REQ-GRAPH-006 (While):** While the user is viewing the dedicated statistics page, the $K_n$ graph shall be omitted to prioritize data readability.

---

## 6. Gameplay Flow, Timing, Audio & Anti-Cheat

### 6.1 Countdown Cadence & Web Audio Synthesis

* **REQ-PLAY-001 (When):** When the user clicks **"Play"** on a selected game of size $n$, the system shall initiate an $n + 1$ beat rhythmic countdown at **250 ms intervals** consisting of:
1. One beat displaying each object name in `## Objects` order (`Object[0]`, `Object[1]`, ..., `Object[n-1]`), followed immediately by
2. One final cue beat displaying **"SHOOT!"**.


* **REQ-PLAY-002 (While):** While audio is unmuted, when each countdown beat fires (each object beat and the `"SHOOT!"` beat), the system shall synthesize an audible percussive pulse via the browser **Web Audio API** (using a distinct higher pitch or accent on `"SHOOT!"`) without requiring external audio files.
* **REQ-PLAY-003 (Ubiquitous):** The play screen shall provide an accessible **Mute / Unmute** toggle button that immediately silences or restores Web Audio playback and persists the user's mute preference across rounds and visits in `localStorage`. First-time visitors shall start **muted**.
* **REQ-PLAY-004 (Where):** Where the user's operating system or browser advertises `prefers-reduced-motion: reduce`, the system shall replace rapid text animations during the countdown with static high-contrast step transitions while preserving the 250 ms cadence and choice availability.

### 6.2 Player Selection, Abort & Outcome Resolution

* **REQ-PLAY-005 (When):** When the `"SHOOT!"` beat completes, the system shall enable all $n$ object choice buttons for the player with **no shot-clock expiration**, allowing the player unlimited time to decide.
* **REQ-PLAY-006 (While):** While a round is in the countdown or awaiting-choice state, the system shall display an **"Abort"** button; when clicked, the system shall cancel the active round without recording any result to the transcript or statistics and return to the game's ready state.
* **REQ-PLAY-007 (When):** When the player clicks an object choice $P$, the system shall invoke its random selection function to pick the computer's choice $C \in \{0, \dots, n-1\}$ at that moment, evaluate the matchup against the validated hierarchy rules, and display:
1. Both the player's choice and the computer's choice (with artwork or styled label),
2. The directional outcome sentence (e.g., *"Paper covers Rock — You Win!"*, *"Lizard poisons Spock — You Lose!"*, or *"Tie on Scissors!"*), and
3. A **"Play Again"** button to start another round immediately.


* **REQ-SEC-001 (Ubiquitous):** The system shall never encode pending computer selections, RNG seeds, or round outcomes in URL paths, query parameters, hash fragments, or `data-*` DOM attributes prior to player selection.
* **REQ-SEC-002 (Ubiquitous):** Client-side gameplay state shall be encapsulated inside module/closure scope (not attached to `window`), and production randomness shall use `crypto.getRandomValues` rather than predictable state exposed in the DOM.
* **REQ-TEST-001 (Ubiquitous):** The TypeScript round-resolution engine shall accept an injected RNG source (`() => number`) and injectable timer/scheduler interfaces so **Vitest** suites can test every $n=3$ and $n=5+$ matchup deterministically.

---

## 7. Compressed Transcript Encoding & Local Storage Persistence

* **REQ-STAT-001 (Ubiquitous):** Each completed round for a game with $n$ objects indexed `0` through `n-1` (mapped to letters `A` through `Y`) shall be encoded as a **2-character token** representing `(PlayerChoice, ComputerChoice)` with outcome case encoding:
* **Player Win ($P$ beats $C$):** Uppercase player letter + lowercase computer letter (e.g., `Ac` = Player played `A` [Paper] and beat Computer `c` [Rock]).
* **Player Loss ($C$ beats $P$):** Lowercase player letter + uppercase computer letter (e.g., `aB` = Player played `a` [Paper] and lost to Computer `B` [Scissors]).
* **Tie ($P = C$):** Uppercase player letter + `0` (e.g., `A0` = Player played `A` [Paper] and tied Computer `A` [Paper]).


* **REQ-STAT-002 (Ubiquitous):** The system shall persist a rolling transcript of up to the **most recent 100 completed rounds per game** in browser `localStorage` (not a cookie), stored per game under key `roshambo:tx:<slug>` as `<rules-hash>:<tokens>` with tokens concatenated without separators in play order (e.g., `roshambo:tx:paper-scissors-rock` → `3f9a:AccAB0`). Example tokens for Paper-Scissors-Rock (A=Paper, B=Scissors, C=Rock): `Ac` (Paper covers Rock, win), `cA` (Rock covered by Paper, loss), `B0` (Scissors tie). For PSRLS: `Ec` (Spock vaporizes Rock, win), `aD` (Lizard eats Paper, loss).
* **REQ-STAT-003 (If/Then):** If a game's transcript already contains 100 round tokens when a new round completes, then the system shall evict the oldest token (FIFO) before appending the newest token so stored history remains compact and bounded.
* **REQ-STAT-004 (If/Then):** If stored history is absent, empty, or contains malformed tokens (wrong length, letters outside the game's range, or a case pattern contradicting the game's hierarchy), then the decoder shall safely ignore those tokens without throwing runtime errors and treat missing games as having zero recorded rounds. If the stored rules hash differs from the current game's hash, the stored history for that game shall be discarded. If `localStorage` is unavailable, gameplay shall continue without persistence.

---

## 8. Statistics Calculation & Dedicated Stats Page

* **REQ-STAT-005 (When):** When the user navigates to the **"View Stats"** page (`/stats`), the system shall read the stored transcripts and compute all metrics on the fly in TypeScript/JavaScript.
* **REQ-STAT-006 (Ubiquitous):** The statistics page shall display:
1. **Overall Summary:** Total rounds played, total wins, total losses, total ties, and overall win rate across all games,
2. **Per-Game Breakdown:** For each defined game (grouped/ordered by $n$), rounds played, wins, losses, ties, and game win rate (e.g., *"Paper-Scissors-Rock ($n=3$): 62.5% win rate"*),
3. **Per-Game, Per-Option Breakdown:** For every object within a game, times played, win rate when choosing that object (e.g., *"When playing Scissors in Paper-Scissors-Rock: 90.0% win rate"*), and top Nemesis / Prey breakdown derived from the 2-character `(player, opponent)` transcript tokens. For each object X the player chose: **Nemesis** = the computer object that beat X most often; **Prey** = the computer object X beat most often. Each game shall also show an overall Nemesis (computer object the player lost to most) and Prey (computer object the player beat most). Ties are broken by object order; `—` is shown when there is no data. And
4. **Decoded Recent Transcript:** A human-readable view of the stored rolling rounds (up to 100 per game), newest first.


* **REQ-STAT-007 (Ubiquitous):** Win rate percentages shall be calculated as $\frac{\text{Wins}}{\text{Total Rounds}} \times 100$ (formatted to one decimal place) and display `—` or `0.0%` cleanly when zero rounds have been played.
* **REQ-STAT-008 (When):** When the user clicks the global **"Reset Stats"** button on the statistics page and confirms the action, the system shall clear all stored transcripts and immediately update all displayed statistics to zero.
* **REQ-STAT-009 (When):** When the user clicks a per-game **"Reset"** button and confirms, the system shall clear only that game's transcript and update the display.
* **REQ-STAT-010 (Ubiquitous):** Reset confirmations shall be presented in-page (not via `window.confirm`).

---

## 9. Verification & Vitest Acceptance Criteria

* **REQ-QA-001 (Ubiquitous):** Automated Vitest unit tests shall verify Markdown parsing for default unnamed titles, $n=3$, $n=5$, and $n \ge 7$ valid rule sets.
* **REQ-QA-002 (Ubiquitous):** Automated Vitest unit tests shall verify rejection and warning flagging for even-$n$ games, missing pairs ($< \frac{n(n-1)}{2}$), duplicate/contradictory pairs, asymmetric degree distributions, and unknown object references.
* **REQ-QA-003 (Ubiquitous):** Automated Vitest unit tests shall verify round-trip serialization, 100-round FIFO truncation, `Ac` / `aB` / `A0` token decoding, rejection of hierarchy-inconsistent tokens, rules-hash mismatch handling, and on-the-fly per-game and per-option win-rate math.