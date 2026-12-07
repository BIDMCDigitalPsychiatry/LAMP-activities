# Gyroscope Darts — Data Dictionary

Gyroscope Darts is a visuomotor rotation task. On each trial the participant brings a dart to a start circle, holds still until a dartboard appears, then throws: moves the mouse, a finger or the tilted phone quickly toward the board. On rotated trials the dart's movement is rotated around the start by a fixed angle, so hitting the board means aiming away from it. How aim changes across rotated trials shows how participants adapt.

The task design follows OnPoint, the open-source online version of this paradigm (Tsay, Lee, Ivry & Avraham, 2021, *Moving outside the lab: The viability of conducting sensorimotor learning studies online*, https://doi.org/10.51628/001c.26985; code at https://github.com/alan-s-lee/OnPoint, MIT License, Copyright (c) 2020 alan-s-lee).

This document describes `task_version: 2`. Version 1 is covered at the end.

## Input

| Device | How the dart moves |
|--------|--------------------|
| Computer | Follows the mouse. The pointer is hidden over the game so the unrotated position isn't visible |
| Phone | Follows the phone's tilt relative to how it was held when the participant tapped Start. 15° of tilt reaches the board at sensitivity 1 |
| Phone without motion sensors, or permission denied | Follows a finger dragged on the screen |

`static_data.input` records `"mouse"` (computer or finger) or `"tilt"`.

## Settings

Researchers configure a list of blocks. Each block runs its trials in order, with a short break screen before it.

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `blocks[].name` | string | `"Block n"` | Shown in results only |
| `blocks[].trials` | integer | 20 | Number of trials (1–500) |
| `blocks[].rotation_mode` | string | `"none"` | `"none"`, `"fixed"` (one rotation for every trial) or `"interleaved"` (a mix of rotations in random order) |
| `blocks[].rotation` | number | 0 | Rotation in degrees for `"fixed"`. Counterclockwise is positive |
| `blocks[].rotations` | number[] | [] | Rotations in degrees for `"interleaved"` |
| `blocks[].repeats` | integer | 1 | Trials per interleaved rotation; the block's other trials are unrotated |
| `blocks[].targets` | integer | 4 | Number of board positions: 1, 2, 4 or 8, evenly spaced around the start. Every position is used once before any repeats |
| `blocks[].target_angle` | number | 90 | Direction of the first position in degrees: 0 = right, 90 = up |
| `blocks[].feedback` | string | `"online"` | `"online"`: the dart is visible during the throw and where it lands. `"endpoint"`: hidden during the throw, shown where it lands. `"none"`: never shown |
| `tilt_sensitivity` | number | 1 | Multiplies how far the dart moves per degree of tilt (0.25–4) |
| `hold_time_ms` | integer | 500 | How long the dart must stay in the start circle before the board appears |
| `max_movement_time_ms.mouse` / `.tilt` | integer | 600 / 1500 | Throws slower than this show "Move faster" |
| `record_paths` | boolean | false | Save each throw's trajectory |
| `level` | string | — | Legacy. If there are no `blocks`, `"Easy"`, `"Medium"` or `"Hard"` recreates the original design (below) |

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
  "static_data": { "task_version": 2, "input": "mouse", "settings": { ... }, ... },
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
| `input` | string | `"mouse"` or `"tilt"` |
| `settings` | object | The settings actually used, after defaults and limits were applied |
| `level` | string | Present only when the legacy level setting was used |
| `total_trials` | integer | Trials in the session |
| `trials_completed` | integer | Trials the participant finished |
| `hits` | integer | Trials that landed on the board |
| `hit_rate` | integer | Hits as a percentage of completed trials |
| `mean_abs_error` | number | Mean absolute angular error in degrees |
| `blocks[]` | array | Per block: `name`, `trials_completed`, `hits`, `mean_error`, `mean_abs_error` |
| `correct_answers`, `wrong_answers`, `total_questions`, `score`, `point` | integer | Standard LAMP summary fields: hits, misses, trials, hit rate and hits |

## temporal_slices — Trial Log

One entry per completed trial.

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
| `value` | number | Angular error in degrees, to 1 decimal: the landing direction minus the board's direction. Positive means counterclockwise of the board |
| `duration` | integer | ms from the board appearing to the landing |
| `target_angle` | number | The board's direction in degrees: 0 = right, 90 = up |
| `rotation` | number | Rotation applied on this trial in degrees, counterclockwise positive |
| `feedback` | string | `"online"`, `"endpoint"` or `"none"` |
| `reaction_time` | integer | ms from the board appearing until the dart left the start circle |
| `movement_time` | integer | ms from leaving the start circle to the landing |
| `path` | number[][] | Only with `record_paths`. Samples of `[ms since the board appeared, x, y]` for the participant's own (unrotated) movement, relative to the start in units of the board's distance, y up |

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

## Version 1

Events without `task_version` come from the original basketball design. Those events:
- used `level` for hit, `type` for the angular error in radians and `value` for the rotation (always `null` before LAMP-activities PR #610);
- always ran 100 trials: 50 straight up, then 50 up and to the right with interleaved rotations.

From late September 2024 until PR #610, the activity showed a blank screen inside the dashboard, so there should be no events from that period.
