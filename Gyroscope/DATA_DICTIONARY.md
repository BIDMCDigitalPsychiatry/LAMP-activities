# Gyroscope Darts — Data Dictionary

Gyroscope Darts is a visuomotor rotation task. On each trial the participant brings a dart to a start circle, holds still until a dartboard appears, then throws: moves the mouse, a finger or the tilted phone quickly toward the board. On rotated trials the dart's movement is rotated around the start by a fixed angle, so hitting the board means aiming away from it. How aim changes across rotated trials shows how participants adapt.

The task design follows OnPoint, the open-source online version of this paradigm (Tsay, Lee, Ivry & Avraham, 2021, *Moving outside the lab: The viability of conducting sensorimotor learning studies online*, https://doi.org/10.51628/001c.26985; code at https://github.com/alan-s-lee/OnPoint, MIT License, Copyright (c) 2020 alan-s-lee).

This document describes `task_version: 2`. Version 1 is covered at the end.

## Input

| Input | How the dart moves |
|-------|--------------------|
| `tilt` | Phones with motion sensors. The dart follows the phone's tilt relative to how it was held when the block started, averaged over 250 ms. 15° of tilt reaches the board at sensitivity 1. Tilt is measured from the direction of gravity, so a tilt in any direction moves the dart the same amount whatever angle the phone is held at, and it follows the screen's orientation. Tapping the screen before a throw re-centers |
| `mouse` | Computers. The dart follows the mouse. The pointer is hidden over the game so the unrotated position isn't visible |
| `touch`, `pen` | Phones without motion sensors, or where permission was denied. The dart follows a finger or stylus dragged on the screen |

The input is fixed when the participant taps Start Game and recorded in `static_data.input`. For `mouse`, `touch` and `pen` it is the type of the first pointer event.

On every input, the dart stays at the start until the hand moves, so a rotated trial can't be told apart before the throw begins. The screen is kept awake during tilt sessions where the browser allows it.

## Timing

Times come from the timestamps of the input events themselves (pointer events, including coalesced ones, and sensor readings), not from screen refreshes.

| Moment | Definition |
|--------|------------|
| Go | The frame on which the board is drawn, after `hold_time_ms` in the start circle |
| Onset | The first input sample more than the start circle's radius from where the hand was at go |
| Landing | Where the dart reaches the board's distance from the start, interpolated in position and time between the samples on either side |

`reaction_time` = onset − go, `movement_time` = landing − onset, `duration` = landing − go. Precision is limited by how often the input reports: the mouse or touch rate, or the sensor rate recorded in `static_data.sensor`.

## Interruptions and Timeouts

A throw is dropped, and the same trial runs again, when:

| Reason | When |
|--------|------|
| `hidden` | The page is hidden: screen off, another app or another tab. The game pauses |
| `rotated` | Tilt only. The phone is turned sideways. The game pauses |
| `sensor` | Tilt only. The motion sensor stops sending readings. The game pauses |
| `resize` | The game area changes size |
| `input_lost` | The finger or stylus is lifted, or the mouse leaves the game area |
| `jump` | The position jumps more than half the board's distance between two samples, as when a finger is lifted and put down elsewhere |

A pause ends when the participant taps Continue, which is enabled once the phone is upright and readings are arriving. In tilt mode the game then recalibrates. `static_data.aborted_trials` counts throws dropped after the board appeared, by reason.

A throw that hasn't reached the board `max_trial_ms` after the board appeared ends as a timed-out miss: `type` is `false`, `value` and `movement_time` are `null`, `timed_out` is `true`, and "Move faster" is shown.

## Settings

Researchers configure a list of blocks. Each block runs its trials in order, with a short break screen before it.

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `blocks[].name` | string | `"Block n"` | Shown in results only. Up to 100 characters |
| `blocks[].trials` | integer | 20 | Number of trials (1–500) |
| `blocks[].rotation_mode` | string | `"none"` | `"none"`, `"fixed"` (one rotation for every trial) or `"interleaved"` (a mix of rotations in random order) |
| `blocks[].rotation` | number | 0 | Rotation in degrees for `"fixed"` (−90 to 90). Counterclockwise is positive |
| `blocks[].rotations` | number[] | [] | Rotations in degrees for `"interleaved"`. Up to 16, each −90 to 90 |
| `blocks[].repeats` | integer | 1 | Trials per interleaved rotation; the block's other trials are unrotated. If they don't all fit, each rotation is used about equally |
| `blocks[].targets` | integer | 4 | Number of board positions: 1, 2, 4 or 8, evenly spaced around the start. Every position is used once before any repeats |
| `blocks[].target_angle` | number | 90 | Direction of the first position in degrees: 0 = right, 90 = up |
| `blocks[].feedback` | string | `"online"` | `"online"`: the dart is visible during the throw and where it lands. `"endpoint"`: hidden during the throw, shown where it lands. `"none"`: never shown |
| `tilt_sensitivity` | number | 1 | Multiplies how far the dart moves per degree of tilt (0.25–4) |
| `hold_time_ms` | integer | 500 | How long the dart must stay in the start circle before the board appears (0–3000) |
| `max_movement_time_ms.mouse` / `.tilt` | integer | 600 / 1500 | Throws slower than this show "Move faster". Touch and pen use the mouse value |
| `max_trial_ms` | integer | 5000 | Time from the board appearing until an unfinished throw times out (1000–60000) |
| `record_paths` | boolean | false | Save each throw's trajectory |
| `level` | string | — | Legacy. If there are no `blocks`, `"Easy"`, `"Medium"` or `"Hard"` recreates the original design (below) |

Blank values (`null` or `""`, as forms send for a cleared field) use the default, and numbers outside a range are clamped to it. A session has at most 20 blocks and 2000 trials; blocks past the trial limit are shortened or dropped. `static_data.settings` records the values actually used.

### Presets

The dashboard's preset buttons fill in the blocks; researchers can then edit them. The numbers are placeholders until researchers confirm them.

| Preset | Blocks |
|--------|--------|
| Adaptation | Baseline: 20 trials, no rotation → Rotation: 60 trials, fixed 30° → Washout: 20 trials, no rotation, no feedback (measures the after-effect) |
| Correction | Baseline: 20 trials, no rotation → Perturbation: 80 trials, ±15° and ±30° interleaved, 10 each, plus 40 unrotated |
| Current Gyroscope | Baseline: 50 trials, 1 board straight up → Rotation: 50 trials, 1 board up and to the right (45°), interleaved by level (Easy ±15°, Medium adds ±30°, Hard adds ±45°), 5 each |

## Geometry

Distances scale with the smaller screen dimension (`unit`). The start is the center of the game area, the board's center is `0.32 × unit` from it, and the board's radius is `0.065 × unit` (at least 18 px). A throw ends when the dart reaches the board's distance from the start. The landing point is where it crosses that circle, and a hit means the landing point is on the board, from any direction.

## Payload Structure

```json
{
  "timestamp": 1796600000000,
  "duration": 312000,
  "static_data": { "task_version": 2, "input": "tilt", "settings": { ... }, ... },
  "temporal_slices": [ ... ],
  "done": true
}
```

## Top-Level Fields

| Field | Type | Description |
|-------|------|-------------|
| `timestamp` | integer | Unix epoch ms when the activity was opened. Set by the dashboard when it saves the event |
| `duration` | integer | ms from opening the activity to saving the event. Set by the dashboard |
| `done` | boolean | `true` when every trial was completed |
| `clickBack` | boolean | Present when the participant tapped the back arrow to leave early |
| `forward` | boolean | Present when the participant used forward navigation |

## static_data

| Field | Type | Description |
|-------|------|-------------|
| `task_version` | integer | `2` |
| `input` | string | `"tilt"`, `"mouse"`, `"touch"` or `"pen"` |
| `settings` | object | The settings actually used, after defaults and limits were applied |
| `level` | string | Present only when the legacy level setting was used |
| `total_trials` | integer | Trials in the session |
| `trials_completed` | integer | Trials the participant finished, including timed-out ones |
| `hits` | integer | Trials that landed on the board |
| `hit_rate` | integer | Hits as a percentage of completed trials |
| `timed_out` | integer | Trials that timed out |
| `mean_abs_error` | number or null | Mean absolute angular error in degrees, leaving out timed-out trials |
| `blocks[]` | array | Per block: `name`, `trials_completed`, `hits`, `mean_error`, `mean_abs_error` (errors leave out timed-out trials) |
| `aborted_trials` | object | Dropped throws by reason, for example `{ "hidden": 1, "jump": 2 }`. See Interruptions and Timeouts |
| `sensor` | object | Tilt only. See below |
| `correct_answers`, `wrong_answers`, `total_questions`, `score`, `point` | integer | Standard LAMP summary fields: hits, misses, trials, hit rate and hits |

`sensor` describes the orientation readings, so tilt data can be checked for quality:

| Field | Type | Description |
|-------|------|-------------|
| `calibrations[]` | array | Each time the hold position was measured: `t` (ms since the page loaded, when the measurement finished), `x` and `y` (the hold position's side-to-side and front-to-back tilt in degrees, relative to the screen; tilted right and top raised are positive) and `reason` (`"block"` at the start of a block, `"recenter"` after a tap, `"resume"` after a pause) |
| `samples` | integer | Orientation readings received |
| `median_interval_ms` | number or null | Median time between readings |
| `max_gap_ms` | number or null | Longest time between readings |

## temporal_slices — Trial Log

One entry per completed or timed-out trial.

```json
{
  "item": 23,
  "level": 2,
  "type": false,
  "value": 27.4,
  "duration": 512,
  "target_angle": 180,
  "rotation": 30,
  "feedback": "online",
  "reaction_time": 231,
  "movement_time": 281
}
```

| Field | Type | Description |
|-------|------|-------------|
| `item` | integer | Trial number in the session, from 0 |
| `level` | integer | Block number, from 1 |
| `type` | boolean | Hit |
| `value` | number or null | Angular error in degrees, to 1 decimal: the landing direction minus the board's direction. Positive means counterclockwise of the board. `null` when the throw timed out |
| `duration` | integer | ms from the board appearing to the landing, or to the timeout |
| `target_angle` | number | The board's direction in degrees: 0 = right, 90 = up |
| `rotation` | number | Rotation applied on this trial in degrees, counterclockwise positive |
| `feedback` | string | `"online"`, `"endpoint"` or `"none"` |
| `reaction_time` | integer or null | ms from the board appearing to movement onset. `null` if the throw timed out before the hand moved |
| `movement_time` | integer or null | ms from movement onset to the landing. `null` when the throw timed out |
| `timed_out` | boolean | Present, and `true`, only when the throw timed out |
| `path` | number[][] | Only with `record_paths`. One `[ms since the board appeared, x, y]` per input sample, for the participant's own (unrotated) movement, relative to the start in units of the board's distance, y up |

On a rotated trial, the participant's aim relative to the board is `value − rotation`. A participant who has fully compensated for a 30° rotation aims at −30° and lands at 0°.

### Manual Exit Event

Added when the participant leaves early with the back or forward arrow.

```json
{ "type": "manual_exit", "value": true }
```

## Key Analysis Variables

| Research Question | Primary Variable | Notes |
|---|---|---|
| Baseline accuracy | `value` on unrotated trials in the first block | Should center on 0° |
| Adaptation | Aim (`value − rotation`) across a fixed-rotation block | Aim moving toward −rotation shows learning; fit a learning curve per participant |
| After-effect | `value` in a no-feedback block after a rotation block | Aim that stays shifted after the rotation is removed reflects implicit adaptation |
| Trial-by-trial correction | Change in aim on the trial after a rotated trial, in interleaved blocks | Measures single-trial learning rather than accumulated adaptation |
| Movement speed | `reaction_time`, `movement_time` | Compare within an input type; tilt is slower than the mouse |

Leave timed-out trials out of error analyses. Many aborted throws, few sensor samples or long sensor gaps suggest a session to check before analysis.

## Version 1

Events without `task_version` come from the original basketball design. Those events:
- used `level` for hit, `type` for the angular error in radians and `value` for the rotation (always `null` before LAMP-activities PR #610);
- always ran 100 trials: 50 straight up, then 50 up and to the right with interleaved rotations.

From late September 2024 until PR #610, the activity showed a blank screen inside the dashboard, so there should be no events from that period.
