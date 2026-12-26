# MapDoctor

[简体中文](README.zh-CN.md) · [MIT](LICENSE)

## Can you get the key?

**[Play Sealed Vault ↗](https://lttlin.github.io/MapDoctor/)**

In **Sealed Vault**, the only gold key is two tiles right and one tile down from the door that needs it. A flood fill that ignores locks will happily send you through. A player will get stuck.

Open the level menu, choose **Sealed Vault** and select **Self-locked gold door** in the report. Try moving the key from `(12, 9)` to `(9, 7)`. The shortest route takes **32 steps**. Reset the level and see if you can keep the key where it was.

![MapDoctor showing a shortest route and two reachable-level warnings](docs/workspace.png)

<details>
<summary>View the worked example</summary>

![Twin Key Gallery with a 66-step path through (2, 2) and the 56-step direct route](docs/practice.png)

</details>

## Try a repair

Open the level menu next to the logo. All examples can be edited, played and reset.

| Example | What to try |
| --- | --- |
| [Mosslight Ruins](examples/ruins.json) | The 40-step solution skips a sealed room. Select the unreachable chest in the report. Change the wall at **(16, 2)** to Floor. Both findings disappear and coverage reaches 100%. |
| [Twin Key Gallery](examples/gallery.json) | A clean 56-step solution. Collect gold first, then blue. Switch to Heatmap to see where the path doubles back. |
| [Sealed Vault](examples/vault.json) | The gold door at **(10, 8)** blocks its own key at **(12, 9)**. Erase the key and put it at **(13, 2)**. Replay becomes available. |

- **Edit** with tools 1–8. Drag to paint, right-click to erase. Floor also erases objects. Choose a color for keys and doors. Placing Spawn or Exit moves the existing one. With the board focused, use arrows and Enter to paint by keyboard.
- **Inspect** by hovering over a tile or selecting an issue. The origin is the top left, with x increasing rightward and y downward. Use +/− to zoom, drag with Select to pan, click the percentage to fit, or press F for focus mode.
- **Replay** with play/pause, step buttons, the timeline and 0.5×–4× speed. Reachability shades reachable cells green and inaccessible ones red. Heatmap counts visits along the selected shortest solution, including the start and exit. The highest color groups three or more visits.
- **Playtest** with arrow keys, WASD or touch controls. Pick up keys by stepping on them. Doors require the matching color and never consume a key. Chests are optional by default. Entering the exit ends the run. Restart to try again or press Esc to leave.
- **Save** with Export. The browser stores one current draft and its reset point locally when storage is available. Switching levels replaces that draft. Undo with Cmd/Ctrl+Z and redo with Cmd/Ctrl+Shift+Z. Up to 100 changes, including resets and level switches, can be undone in the current session. Export before clearing browser data or moving between devices.

### Compare routes through one tile

Select **Via tile** (the pin next to the map layers) or press **V**. Tap a tile, or move the cursor from spawn with the arrow keys and press Enter. Choose another tile to replace the waypoint. Drag to pan without picking a new tile.

In **Twin Key Gallery**, select the chest at **(2, 2)**. The original route takes **56 steps**. Going via the chest takes **66 (+10)**. Select the coordinates to jump to the first visit at step **34**. Switch between **Original** and **Via** to replay each route from its own saved step. The heatmap follows the displayed route. Enable full collection to recalculate both routes through the same level. Both now take **72** steps because the chest is already required.

Try **(19, 2)** in **Mosslight Ruins** to see an isolated tile. The comparison explains the barrier and leaves the 40-step original available. Esc or the close button clears the waypoint and restores the original timeline. Changing tools, editing or loading a map also clears it. Playtests and hints keep the regular exit or full-collection goal.

The search tracks position, keys, the waypoint visit and each required chest together. A tile already on the shortest route needs no extra search. Otherwise the waypoint uses one of the 6–12 visit bits available on this map, within the same 2,097,152-state limit. Hitting the limit leaves feasibility unknown.

### Get a hint in a playtest

Press **H** or tap **Hint** to see the next direction and the number of steps left on a shortest route, including that move. The map outlines the next tile and the matching arrow lights up. You still make each move. H or the same button hides the hint.

Try **Twin Key Gallery** with **Collect every chest before exiting** enabled. Press H at spawn to see **Right · 72 steps left**. Walk left with A and the count rises to 73. Press Z to return to 72. With the default goal, the same start takes 56 steps.

While hints are on, each move or step back recalculates from your current position, held keys and opened chests. Finishing, restarting or leaving turns hints off. You can step back from the exit and request a hint again. Hints leave the saved draft, editor history, report and replay untouched.

Each hint has a separate budget of **524,288 state slots** across the direct and collection searches, counted before allocation. The collection search also has the chest limit described below. If a search hits a limit, the route is unknown. Try collecting a chest to reduce the remaining search. A confirmed blocked goal gets a separate message.

### Step back in a playtest

Use **Step back** beside the movement buttons or press **Z** once per move. You can back out of the exit after clearing a level, undo pickups and try another branch. Undoing the first pickup of a key locks its matching doors again. A blocked move, an early exit attempt or an unrelated key creates no history entry.

Try **Twin Key Gallery** with **Collect every chest before exiting** enabled. Start a fresh playtest for each row.

| Keys | Expected result |
| --- | --- |
| `D D W W W W A A` | Step 8 opens the chest at (2, 2). Press Z to return to (3, 2) with 7 steps and 0/2 chests. Press A to collect it again. |
| `D D S S` | The gold door blocks the last move. Z takes you from step 3 to step 2 at (4, 6). |
| `D × 9, W × 4, D × 3` | Step 16 picks up the gold key. Z returns to step 15 and restores the key to (14, 2). |

The current run keeps the last **256 successful moves** in memory. Each entry stores the prior position, the key mask and whether this move opened a chest. Restarting or leaving discards the history. The map, draft, editor undo/redo and repair suggestions stay unchanged. Replay pauses when you start a test and keeps its position when you leave.

### Compare two goals

Turn on **Collect every chest before exiting** below the report. In **Twin Key Gallery**, the default 56-step route becomes a 72-step route. Chests disappear on pickup during replay and return when you scrub backward. During a playtest you must collect all of them to enter the exit. Turn the option off to compare routes. The option lasts for this session and does not change the saved map.

In **Mosslight Ruins**, the sealed chest blocks full collection even though the exit is reachable. Opening **(16, 2)** gives a 68-step collection route. The statistics still show the ordinary exit distance.

### Preview a one-tile fix

If the selected goal is blocked, look for **One-tile fix** in the report. Try **Sealed Vault** with the default goal. Opening **(12, 7)** yields a 32-step route. With full collection enabled, the suggestion moves to **(20, 10)** and the route takes 58 steps.

1. Choose **Preview fix**. The outlined tile shows the proposed wall-to-floor change. The dotted line follows the verified route. The verdict, saved draft and exports still describe the original map.
2. Press Esc or Cancel to discard the preview. Changing the objective or map also closes it.
3. Choose **Apply fix** to change exactly one tile and recompute the report. A single Undo restores the original map. Review the route before applying as a new passage can bypass a door you intended to require.

Only interior walls between reachable and unreached tiles are tried. The outermost rows and columns, keys, doors, chests, spawn and exit stay intact. Each trial starts with empty inventory and follows the current goal. The shortest verified route wins, with ties resolved top to bottom, then left to right.

A repair search tries at most **64 walls** in row order and reserves at most **524,288 state slots** across trials. Each ordinary check costs `width × height × 8` slots. An extra collection check costs that amount multiplied by `2^chestCount`. The full table is charged before allocation. A limited search can miss a better opening or any opening at all. No suggestion means no verified one-wall fix was found in the checks performed. Other edits may work.

## Level files

Import a JSON file up to 64 KiB or paste the JSON. The example below takes seven steps and requires a return trip to the junction.

```json
{
  "name": "Detour",
  "rows": [
    "S.AT.E",
    "#a####"
  ]
}
```

| Symbol | Meaning |
| --- | --- |
| `.` / `#` | Floor / solid wall |
| `S` / `E` | Spawn / exit |
| `T` | Optional chest |
| `a` / `A` | Gold key / door |
| `b` / `B` | Blue key / door |
| `c` / `C` | Purple key / door |

Use a name of 1–48 characters and 1–64 equal-length rows, each 1–64 cells wide. New maps in the editor start at 5×5 or larger to allow a perimeter. Each tile holds one symbol. Duplicate spawns or exits are rejected. Missing endpoints are allowed as drafts and reported. Unknown JSON fields are discarded. Export writes `name` and `rows` only.

## Diagnostic reports and command line

Use **JSON** beside Test report to download `mapdoctor.report.json`. Keep the separate **Export** file for editing. The report includes the verdict, metrics, issue codes, suggested repairs and one shortest route. Coordinates start at (0, 0) in the upper left. The spawn is step zero. Each route entry lists the `keys` held after arrival. Unknown measurements are `null` when the spawn is missing. Reports omit names, file paths and map rows, but the coordinates still reveal part of the layout.

With a tile selected, browser reports add a `waypoint` object containing `position`, `status`, `steps`, `delta`, `viaStep` (first visit, counting from zero) and `route`. An unavailable route has a `reason` code, null counts and an empty route. The top-level verdict, metrics and route describe the original goal even during the detour replay. Level JSON and CLI output do not store waypoints.

For a blocked goal, the optional `repair` object records `candidates`, `tested` (ordinary checks run), `reservedStates` and `limited`. Its `status` is `verified`, `not-found` or `limited`. A verified suggestion adds `position`, `from` (`#`), `to` (`.`) and `steps`. It can coexist with `limited: true` when other candidates remain unchecked. The original verdict, route and CLI exit code remain unchanged. Solved, incomplete and planner-limited maps skip repair search.

The command line uses Node.js alone, with no dependency installation required.

~~~sh
node scripts/check.js --lang en examples/gallery.json
node scripts/check.js --all-chests examples/gallery.json
node scripts/check.js --strict examples/*.json
~~~

With `--all-chests`, `metrics.steps` is the length of the shortest full route. `exitSteps` preserves the ordinary distance and `objective` is `all-chests`. A first pickup is marked `chest: true` in the route. Inaccessible chests become errors. The browser and CLI share these collection fields. If planning exceeds the state budget, the status is `limited`, `chestLimit` gives the supported count for that board and the CLI returns 2.

One JSON object is printed per line in input order. English is the default. Use `--lang` with any of the six UI language codes. Issue codes and coordinates stay stable. Exit 0 means all levels are solvable. Exit 1 indicates an incomplete or unsolvable level. With `--strict`, any reported issue also returns 1, including an isolated chest. Exit 2 takes precedence for invalid arguments or unreadable or invalid input. The third example intentionally returns 1 because the sample set includes broken levels.

## What the checks prove

[The solver](src/solver.js) uses breadth-first search over **(cell, key mask)**. A return to a junction with another key is a distinct state. All moves cost one and go right, down, left or up, in that tie-breaking order. The first exit state gives a minimum-step solution. The queue continues exploring other branches, with exit states terminal. Manual play shares the movement rules.

- Coverage counts distinct reachable non-wall tiles divided by all non-wall tiles. The displayed percentage is rounded with 100% reserved for complete coverage. A state count includes different inventories at the same location.
- Unreachable tiles are grouped by four-way adjacency. Closed doors count as non-wall tiles. A single isolated object with a specific finding may have no separate area warning.
- For each door color without a reachable key, a second search grants only that color at spawn. If a matching key becomes reachable, the report points to the first matching door on a witness path and gives the key coordinates. Missing and still-inaccessible keys are reported separately. A finding is evidence for that route and color. It does not identify every blocking door or a unique minimum repair.
- Each ordinary or diagnostic search uses at most `width × height × 8` states (32,768 at the limit). There is one normal search and up to three diagnostic searches. This model assumes static tiles, permanent keys, a single player and one exit. It does not model consumables, toggles, enemies, timing, physics or engine-specific collision. Reachability is individual per tile. Heat is one route, independent of actual player analytics.
- Full collection first reuses a shortest route if it visits all chests, and immediately reports any unreachable chest. Otherwise, a second breadth-first search tracks which chests have already been opened. It reserves at most 2,097,152 states, allowing 6 to 12 chests depending on board area. The limit only applies to this extra search. A limited result leaves manual play and the ordinary route available.

## Languages and tests

The globe menu supports English, 简体中文, 繁體中文, 日本語, 한국어 and Español. Automatic selection follows the browser's ordered preferences. Chinese script tags take priority over regions, with TW, HK and MO using traditional characters by default. Unsupported lists and missing strings fall back to English. A manual choice persists independently of the map. When the browser reports a language change, **Auto** refreshes the labels and diagnostics for the current map. A manual choice stays in effect until you switch back to Auto. Translations live in [six JSON catalogs](src/locales/) and use `{0}` for substitutions.

```sh
npm test
npm run build
```

The Node tests cover file validation, editing, translations, examples, replay, search limits and 300 deterministic maps checked against a separate search. Repair tests compare the candidate filter against every interior wall on 160 generated boards under both objectives. For optional end-to-end checks with Chrome and Playwright CLI installed, start the app and run the following in a second terminal from the project root. The scripts create fresh browser contexts. The workflow check saves its test export under the ignored `output/playwright/` directory.

```sh
mkdir -p output/playwright
playwright-cli --session=mapdoctor4314 open http://127.0.0.1:4314 --browser=chrome
playwright-cli --session=mapdoctor4314 run-code --filename=tests/locales.pw.js
playwright-cli --session=mapdoctor4314 run-code --filename=tests/workflow.pw.js
playwright-cli --session=mapdoctor4314 run-code --filename=tests/repair.pw.js
playwright-cli --session=mapdoctor4314 run-code --filename=tests/playtest.pw.js
playwright-cli --session=mapdoctor4314 close
```

Contributions are welcome. Include a small JSON reproduction for solver issues and update the regression tests for behavior changes. The editor concept was inspired by [HD2D World Builder](https://github.com/Return7-T/hd2d-world-builder). MapDoctor uses its own file format, code and artwork.

[MIT License](LICENSE) © MapDoctor contributors

## Run the solver and editor locally

Use Node.js 20.19+ on the 20.x line or 22.12+ and npm.

```sh
npm ci
npm run dev
```

Open [127.0.0.1:4314](http://127.0.0.1:4314). The server binds to loopback and stops if that port is busy. Run `npm run build` to create the static site in `dist/`. Stop the dev server before `npm run preview` on the same port. No account, server database, API key or external artwork is required.

---

[Field guide](https://lttlin.github.io/tools/mapdoctor/) · [Other projects](https://lttlin.github.io/)
