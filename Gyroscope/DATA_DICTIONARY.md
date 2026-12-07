# Gyroscope — Data Dictionary

Gyroscope ("Target Practice") is a visuomotor rotation reaching task. Participants move a ball from the center of the screen to a hoop, using the mouse on a computer or by tilting the phone. In the second half, the ball's movement is rotated by a fixed angle on some trials, which measures how quickly participants adapt their aim.

## Settings

| Setting | Values | Description |
|---------|--------|-------------|
| `activity.settings.level` | `"Easy"` (default), `"Medium"`, `"Hard"` | Which rotation angles the rotated trials use |

| Level | Rotation angles | Rotated trials |
|-------|-----------------|----------------|
| Easy | ±15° | 10 |
| Medium | ±15°, ±30° | 20 |
| Hard | ±15°, ±30°, ±45° | 30 |

## Trial Structure

Every session has 100 trials, numbered 0–99.

| Trials (`item`) | Target position | Rotation |
|-----------------|-----------------|----------|
| 0–49 | Straight up from the center | None |
| 50–51 | Up and to the right | None |
| 52–99 | Up and to the right | Each angle in the level's set is used 5 times, in random order; the other trials are unrotated |

The target's distance and position are scaled to the screen and differ between computers and phones, so compare participants within one device type.

## Payload Structure

```json
{
  "timestamp": 1796600000000,
  "duration": 412000,
  "static_data": { "level": "Easy" },
  "temporal_slices": [ ... ],
  "done": true
}
```

## Top-Level Fields

| Field | Type | Description |
|-------|------|-------------|
| `timestamp` | integer | Unix epoch ms when the activity was opened. Set by the dashboard when it saves the event |
| `duration` | integer | ms from opening the activity to saving the event. Set by the dashboard; the activity's own value only covers the final trial |
| `done` | boolean | `true` when all 100 trials were completed |
| `clickBack` | boolean | Present only when the participant tapped the back arrow to leave early |
| `forward` | boolean | Present only when forward navigation is enabled |

## static_data

| Field | Type | Description |
|-------|------|-------------|
| `level` | string | Difficulty level used for the session: `"Easy"`, `"Medium"` or `"Hard"` |

The activity also sends `is_favorite`, which the dashboard removes before saving.

## temporal_slices — Trial Log

One entry per completed trial. The field names are inherited from the generic LAMP format and don't match their meaning here, so read them from this table.

```json
{
  "item": 57,
  "value": 15,
  "level": false,
  "type": 0.68,
  "duration": 812
}
```

| Field | Type | Description |
|-------|------|-------------|
| `item` | integer | Trial number, 0–99 |
| `value` | integer | Rotation applied to the ball on this trial, in degrees. `0` = unrotated |
| `level` | boolean | Hit. `true` when the ball reached the target distance within 20 px horizontally and 5–25 px vertically of the target |
| `type` | number | Angular error in radians, rounded to 2 decimals: the target's direction minus the ball's direction where it crossed the target distance. `0` on hits. Positive means the ball went counterclockwise of the target |
| `duration` | integer | ms from the target appearing until the trial was recorded, including a fixed 100 ms delay |

### Manual Exit Event

Added when the participant leaves before finishing.

```json
{
  "type": "manual_exit",
  "value": true
}
```

`value` is always `true`. Use the top-level `clickBack` or `forward` to tell back from forward.

## Key Analysis Variables

| Research Question | Primary Variable | Notes |
|---|---|---|
| Baseline accuracy | `type` and `level` on trials 0–49 | Unrotated reaches straight up |
| Adaptation to rotation | `type` on trials with `value` ≠ 0, by angle | Error that shrinks across repeats of an angle shows adaptation |
| After-effects | `type` on unrotated trials after 51 | Compare with trials 50–51, the unrotated reaches to the same target |
| Movement speed | `duration` | The activity warns "move faster" above 600 ms and "move slower" below 300 ms |

## Data Before December 2026

- Events recorded before LAMP-activities PR #610 have `value: null` on every trial and no `static_data.level`, so their rotations can't be recovered.
- From late September 2024 until that PR, the activity showed a blank screen inside the dashboard and ignored the level setting, so there should be no events from that period.
