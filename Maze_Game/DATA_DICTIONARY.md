# Maze — Data Dictionary

In the Maze, the participant rolls a ball through a series of grid mazes, from the start in the bottom-left corner to the goal in the top-right. Every maze is a "perfect" maze, with exactly one route between any two cells. The time to reach the goal reflects both route finding and motor control. Wall hits, and the distance rolled compared with the shortest route, show how directly the participant got there.

This document describes `task_version: 2`. Version 1 is covered at the end.

## Input

| Input | How the ball moves |
|-------|--------------------|
| `tilt` | Phones with motion sensors. The ball rolls toward the lowered side of the phone, faster the further the phone is tilted from how it was held when the maze started (averaged over 250 ms). Tilts under 1.5° are ignored, so a steady hand keeps the ball still; full speed is reached at 20° (at sensitivity 1). Tilt is measured from the direction of gravity, so it works the same at any hold angle, and it follows the screen's orientation. Tapping the maze recalibrates |
| `mouse` | Computers. The ball rolls toward the mouse while the button is held down |
| `keyboard` | Computers. The arrow keys roll the ball, diagonally when two are held |
| `touch`, `pen` | Phones without motion sensors, or where permission was denied. The ball rolls toward the finger or stylus while it touches the screen |

The input mode is fixed when the participant taps Start Game. `static_data.input` records it. On a computer, it's whichever of the mouse or keyboard was used first.

Speeds are in cells per second, so control feels the same at every maze size. The ball never goes faster than 4 cells/s (3 cells/s with the keys), and its speed eases toward the input over about 120 ms, like a rolling ball. The screen is kept awake during tilt sessions where the browser allows it.

## Mazes

Each maze is a grid of `cols × rows` cells, carved from a seed by a depth-first search, which gives long, winding corridors. The same seed always gives the same maze: `generateMaze(cols, rows, seed)` in `src/game/maze.ts` rebuilds it.

| Size (cols × rows) | Used by |
|---|---|
| 4 × 6 | progressive (first) |
| 5 × 7 | progressive, `easy` |
| 6 × 8 | progressive |
| 7 × 10 | progressive, `medium` |
| 8 × 11 | progressive |
| 9 × 13 | progressive (last), `hard` |

With `difficulty: "progressive"`, the first maze is the smallest and the last is the largest, spread evenly across the session. A single maze uses the smallest size.

Maze sets:
- `maze_set: "random"` (the default) gives new mazes every session. The session's seed is recorded in `static_data.seed`.
- Sets `"A"` to `"D"` are fixed. Every participant gets the same mazes for the same number of mazes and difficulty. Use them as alternate forms, for example set A at baseline and set B at follow-up.

Each maze's own seed is recorded in its entry in `temporal_slices`.

## Timing

The ball is simulated in fixed steps of 1/240 s on the clock of the input events. Each input (a sensor reading, a pointer or key event) takes effect at its own timestamp, so times don't depend on the screen's frame rate.

| Moment | Definition |
|--------|------------|
| Go | The ball is released: when calibration finishes (tilt), or when the participant taps Start (other inputs) |
| Onset | The first step on which the ball is more than 0.2 cells from the center of the start |
| Goal | The first step on which the ball's center is within 0.3 cells of the goal's center |

`value` = goal − go, and `reaction_time` = onset − go. Neither includes paused time. Precision is about 4 ms, plus however often the input reports.

## Pauses and Time Limit

The game pauses when:

| Reason | When |
|--------|------|
| `hidden` | The page is hidden: the screen is off, or another app or tab is open |
| `rotated` | Tilt only. The phone is turned sideways |
| `sensor` | Tilt only. The motion sensor stops sending readings |

While paused, the ball and the maze clock stop. The maze isn't restarted: when the participant taps Continue (enabled once the phone is upright and readings are arriving), tilt mode recalibrates, and the clock starts again with the ball where it was. Each maze's `pauses` counts its pauses, and `static_data.pauses` counts them by reason.

A maze not finished within `max_maze_ms` of active time ends as timed out. "Time's up" is shown, and the next maze starts.

## Settings

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `mazes` | integer | 6 | Number of mazes (1–20) |
| `difficulty` | string | `"progressive"` | `"progressive"`, `"easy"`, `"medium"` or `"hard"`. See Mazes |
| `maze_set` | string | `"random"` | `"random"`, or a fixed set: `"A"`, `"B"`, `"C"` or `"D"` |
| `tilt_sensitivity` | number | 1 | Multiplies the speed per degree of tilt (0.25–4); full speed is reached at 20° ÷ sensitivity |
| `max_maze_ms` | integer | 120000 | Active time allowed per maze (10000–600000) |
| `record_paths` | boolean | false | Save each maze's ball path |
| `level` | integer | — | Version 1's number of levels. Used as `mazes` when `mazes` isn't set |

Blank values (`null` or `""`, as forms send for a cleared field) use the default, and numbers outside a range are clamped to it. `static_data.settings` records the values actually used. The defaults are placeholders until researchers confirm them.

The dashboard doesn't have a settings form for the Maze yet, so until it does, every session uses the defaults.

## Geometry

Cells are sized to fit the game area: a margin of 4% of the smaller side (at least 12 px), plus 64 px at the bottom for the maze counter. The ball's radius is 0.28 cells and walls are 0.12 cells thick, so the ball has room to pass through every corridor. Walls act as rounded bars: the ball slides along them and rolls around their ends.

Positions in the data are in cells, measured from the maze's top-left corner, with x to the right and y down.

## Payload Structure

```json
{
  "timestamp": 1796600000000,
  "duration": 312000,
  "static_data": { "task_version": 2, "input": "tilt", "settings": { ... }, "seed": 1849201733, ... },
  "temporal_slices": [ ... ],
  "done": true
}
```

## Top-Level Fields

| Field | Type | Description |
|-------|------|-------------|
| `timestamp` | integer | Unix epoch ms when the activity was opened. Set by the dashboard when it saves the event |
| `duration` | integer | ms from opening the activity to saving the event. Set by the dashboard |
| `done` | boolean | `true` when every maze was played |
| `clickBack` | boolean | Present when the participant tapped the back arrow to leave early |
| `forward` | boolean | Present when the participant used forward navigation |

## static_data

| Field | Type | Description |
|-------|------|-------------|
| `task_version` | integer | `2` |
| `input` | string | `"tilt"`, `"mouse"`, `"keyboard"`, `"touch"` or `"pen"` |
| `settings` | object | The settings actually used, after defaults and limits were applied |
| `seed` | integer | The session's seed. Each maze's seed is derived from it |
| `total_mazes` | integer | Mazes in the session |
| `mazes_played` | integer | Mazes finished or timed out |
| `mazes_completed` | integer | Mazes where the ball reached the goal |
| `timed_out` | integer | Mazes that timed out |
| `mean_time_ms` | integer or null | Mean `value` of the completed mazes |
| `mean_wall_hits` | number or null | Mean `wall_hits` per maze played, to 1 decimal |
| `pauses` | object | Pauses by reason, for example `{ "hidden": 1 }` |
| `sensor` | object | Tilt only. See below |
| `correct_answers`, `wrong_answers`, `total_questions`, `score`, `point` | integer | Standard LAMP summary fields: mazes completed, mazes timed out, mazes played, the percentage of played mazes completed, and mazes completed |

`sensor` describes the orientation readings, so tilt data can be checked for quality:

| Field | Type | Description |
|-------|------|-------------|
| `calibrations[]` | array | Each time the hold position was measured: `t` (ms since the page loaded, when the measurement finished), `x` and `y` (the hold position's side-to-side and front-to-back tilt in degrees, relative to the screen; tilted right and top raised are positive) and `reason` (`"maze"` at the start of a maze, `"recenter"` after a tap, `"resume"` after a pause) |
| `samples` | integer | Orientation readings received |
| `median_interval_ms` | number or null | Median time between readings |
| `max_gap_ms` | number or null | Longest time between readings |

## temporal_slices — Maze Log

One entry per maze that was finished or timed out. A maze the participant leaves partway through isn't recorded.

```json
{
  "item": 2,
  "level": 3,
  "type": true,
  "value": 18342,
  "duration": 18342,
  "cols": 6,
  "rows": 8,
  "seed": 1180937221,
  "route_length": 27,
  "distance": 31.4,
  "wall_hits": 4,
  "reaction_time": 412,
  "pauses": 0
}
```

| Field | Type | Description |
|-------|------|-------------|
| `item` | integer | Maze number in the session, from 0 |
| `level` | integer | Maze number in the session, from 1 |
| `type` | boolean | The ball reached the goal |
| `value` | integer or null | ms from go to the goal, excluding pauses. `null` when the maze timed out |
| `duration` | integer | ms of active time on the maze: `value`, or the time limit if it timed out |
| `cols`, `rows` | integer | The maze's size |
| `seed` | integer | The maze's seed |
| `route_length` | integer | Cell-to-cell moves on the shortest route from start to goal |
| `distance` | number | Distance the ball rolled, in cells, to 2 decimals |
| `wall_hits` | integer | Times the ball hit a wall at more than 0.5 cells/s after not touching one. Sliding along a wall doesn't count |
| `reaction_time` | integer or null | ms from go to movement onset. `null` if the ball never moved |
| `pauses` | integer | Times the game paused during this maze |
| `timed_out` | boolean | Present, and `true`, only when the maze timed out |
| `path` | number[][] | Only with `record_paths`. One `[ms since go, x, y]` every 50 ms of active time, in cells |

### Manual Exit Event

Added when the participant leaves early with the back or forward arrow.

```json
{ "type": "manual_exit", "value": true }
```

## Key Analysis Variables

| Research Question | Primary Variable | Notes |
|---|---|---|
| Speed of solving | `value` | Compare within a maze size and input type, or per route cell (`value ÷ route_length`) |
| Directness | `route_length ÷ distance` | Near 1 means the ball rolled straight along the route. Corners cut short can push it slightly above 1; lower values mean wrong turns or backtracking. With `record_paths`, the path shows where |
| Motor control | `wall_hits`, `reaction_time` | Tilt makes the ball harder to control than a finger or the mouse |
| Practice effects | `value` across sessions | Fixed sets repeat the same mazes, so later sessions may be faster from memory. With `"random"`, compare mazes of the same size |

Leave timed-out mazes out of time analyses. Many pauses, few sensor samples or long sensor gaps suggest a session to check before analysis.

## Version 1

Events without `task_version` come from the first design. It had concentric rings with random gaps over 12 levels (levels 7–12 had two balls), and a different data format:
- `item` was the number of rings and `level` the level (1–12).
- `type` was always `true`.
- `value` and `duration` were the same time in ms, measured from when the level loaded. Level 1's time included reading the instructions and the motion permission tap.
- A `manual_exit` entry with `value: false` marked a normal finish. Declining "Continue to next level?" also ended the session this way.
- There was no `static_data`.

Tilt in version 1 was measured from a phone lying flat, so a phone held at a normal angle pushed the ball toward the bottom of the screen. Version 1 times aren't comparable with version 2.
