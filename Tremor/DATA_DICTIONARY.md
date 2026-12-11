# Tremor — Data Dictionary

In the Tremor activity, the participant holds their phone in one hand in a few positions while the phone's motion sensors record any shaking. The positions follow the hand tremor task in Apple's ResearchKit, which was used in the mPower Parkinson's study (Bot et al., 2016). Together they cover the three conditions used to classify tremor: at rest, while holding a posture, and during movement (Bhatia et al., 2018). Each recording gets summary measures of tremor strength and frequency. The raw readings can also be saved in the layout that Sage Bionetworks' mhealthtools R package reads.

This document describes `task_version: 1`. The defaults are placeholders until researchers confirm them, and the measures haven't yet been validated against clinical ratings.

## Positions

| Setting value | ResearchKit step | Tremor type | What the participant does |
|---|---|---|---|
| `in_lap` | Hand in lap | Rest | Sits with the hand holding the phone resting in their lap, relaxed and still |
| `at_shoulder` | Hand at shoulder length | Postural | Holds the arm straight out in front at shoulder height |
| `elbow_bent` | Hand at shoulder length with elbow bent | Postural | Holds the arm at shoulder height with the elbow bent and pointing out to the side, phone in front of the chest |
| `touch_nose` | Hand to nose | Kinetic | Starting with the arm straight out, repeatedly brings the phone in to touch the nose and straightens the arm again |
| `queen_wave` | Queen wave | Kinetic | Holds the phone up with the elbow bent and turns the wrist back and forth |

The defaults are `in_lap`, `at_shoulder` and `touch_nose`, one of each tremor type. Positions always run in the order above, whatever order the setting lists them in.

## Session

1. The participant reads the instructions and, on iPhones, allows motion access. On a computer, or a phone without motion sensors, the activity asks them to use a phone with motion sensors instead.
2. For each hand, a card says which hand to hold the phone in. A participant who can't use that hand can tap "I can't use this hand", which skips all of that hand's recordings.
3. For each position, a card explains it, with a picture of the position. The picture is mirrored for the right hand, so the arm holding the phone is on the same side as the participant's. After the participant taps Start (with the other hand), a 5-second countdown gives them time to get into position, with a short tick each second.
4. A tone marks the start of the recording, and two tones mark the end, so the participant doesn't need to see the screen. Android phones also vibrate. Tones may be silent if the phone's volume is off.

With both hands, `hand_order` decides which hand goes first. `"random"` (the default, as in ResearchKit) tosses a coin per session; `static_data.hands` records the order used.

If the page is hidden (the screen turns off or another app opens) or the motion sensor stops sending readings during the countdown or recording, the recording is discarded and the participant does that position again. Each recording's `retries` counts these restarts, and `static_data.interruptions` counts them by reason. The screen is kept awake during the session where the browser allows it.

## Sensor Data

Readings come from the browser's `devicemotion` events: acceleration and rotation rate around the device's axes. iPhones send about 60 readings a second; Android phones vary, often 60–100. Chrome rounds the readings slightly, which may hide very small tremors.

Raw readings and measures use the units of Apple's Core Motion, as in the mPower data:

| Quantity | Unit | Notes |
|---|---|---|
| Time `t` | seconds from the start of the recording | Taken from each reading's event timestamp |
| Acceleration | g (9.80665 m/s²) | Gravity removed. When the browser provides acceleration without gravity, that's used (`accel_source: "device"`). Otherwise the game estimates gravity by smoothing over 0.5 s and subtracts it (`"estimated"`) |
| Rotation rate | radians per second | x, y and z are rotation around the device's x, y and z axes |

Device axes: x points right and y up along the screen, and z points out of the screen toward the participant.

`gravity` is the average gravity direction during the recording, in g along x, y and z. It shows how the phone was held. For example, it's close to `[0, 0, 1]` or `[0, 0, -1]` when the screen faces up or down, depending on the platform's sign convention.

## Measures

Each recording's acceleration and rotation are analyzed separately, giving `accel_*` and `gyro_*` fields:

1. Each axis is resampled to a steady 50 Hz by linear interpolation.
2. Its power spectrum is estimated with Welch's method: 256-sample (5.12 s) Hann windows overlapping by half, each with its mean removed. Recordings shorter than 5.12 s use 128-sample windows. Recordings under about 1.3 s get no measures.
3. The three axes' spectra are added together.

| Measure | Definition |
|---|---|
| `rms` | Root mean square of the motion between 3 and 15 Hz, the tremor band. In g for acceleration and rad/s for rotation |
| `peak_hz` | Frequency with the most power between 3 and 15 Hz, refined between spectrum bins |
| `share_3_7` | Share of the 3–15 Hz power that falls between 3 and 7 Hz, the range of Parkinsonian rest tremor. Essential and physiological tremor are usually faster |
| `peak_share` | Share of the 3–15 Hz power within 0.5 Hz of the peak. Near 1 is a rhythmic tremor; low values are irregular movement or noise |

`value` is `accel_rms`, so dashboards that chart `value` show tremor strength.

Motion slower than 3 Hz, such as drift, gravity and the reaching movement in `touch_nose`, is outside the band and doesn't count. Voluntary movement can still add some power at the low end of the band in the kinetic positions.

## Recording Quality

| Field | Meaning |
|---|---|
| `samples` | Readings in the recording |
| `median_interval_ms` | Typical time between readings |
| `max_gap_ms` | Longest stretch without a reading, including the start and end of the recording |
| `low_quality` | Present, and `true`, when `max_gap_ms` is over 250 ms or there were fewer than 20 readings per second. Check these recordings before analysis |

## Settings

| Setting | Type | Default | Description |
|---------|------|---------|-------------|
| `positions` | string[] | `["in_lap", "at_shoulder", "touch_nose"]` | Any of `in_lap`, `at_shoulder`, `elbow_bent`, `touch_nose` and `queen_wave`. Unknown values are dropped; an empty list uses the default |
| `hands` | string | `"both"` | `"both"`, `"left"` or `"right"` |
| `hand_order` | string | `"random"` | With both hands: `"random"`, `"left_first"` or `"right_first"` |
| `duration_s` | integer | 10 | Length of each recording in seconds (5–30) |
| `record_raw` | boolean | true | Save every reading, not just the measures |

Blank or unknown values use the default, and durations outside 5–30 are clamped. `static_data.settings` records the values actually used. The dashboard has no settings form for this activity yet.

A session takes about (number of recordings) × (duration + 15 s), including reading the cards and the countdowns. The defaults (6 recordings of 10 s) take about 2.5 minutes.

## Payload Structure

```json
{
  "timestamp": 1796866406391,
  "duration": 151000,
  "static_data": { "task_version": 1, "input": "motion", "device": { ... }, "settings": { ... }, ... },
  "temporal_slices": [ ... ],
  "done": true
}
```

With raw readings, each 10-second recording at 60 readings a second adds about 32 KB. A default session is about 190 KB (about 310 KB on a phone sending 100 readings a second), and the largest settings (all 5 positions, both hands, 30 s) about 1 MB. Without raw readings, a session is about 5 KB.

## Top-Level Fields

| Field | Type | Description |
|-------|------|-------------|
| `timestamp` | integer | Unix epoch ms when the activity was opened. Set by the dashboard when it saves the event |
| `duration` | integer | ms from opening the activity to saving the event. Set by the dashboard |
| `done` | boolean | `true` when every recording was done or skipped |
| `clickBack` | boolean | Present when the participant tapped the back arrow to leave early |
| `forward` | boolean | Present when the participant used forward navigation |

## static_data

| Field | Type | Description |
|-------|------|-------------|
| `task_version` | integer | `1` |
| `input` | string | Always `"motion"` |
| `device` | object | `type` (`"phone"`, `"tablet"` or `"computer"`), `os`, `os_version` and `screen_width`/`screen_height` in CSS pixels, as the browser reports them. Some browsers report a fixed OS version |
| `settings` | object | The settings actually used |
| `hands` | string[] | The hands in the order they were done |
| `recordings_planned` | integer | Positions × hands |
| `recordings_completed` | integer | Recordings made |
| `recordings_skipped` | integer | Recordings skipped with "I can't use this hand" |
| `low_quality` | integer | Completed recordings marked `low_quality` |
| `retries` | integer | Recordings restarted after an interruption |
| `interruptions` | object | Interruptions by reason: `"hidden"` (screen off or another app) and `"sensor"` (readings stopped) |
| `sensor` | object | For the whole session: `samples`, `median_interval_ms` and `max_gap_ms` |
| `correct_answers`, `wrong_answers`, `total_questions`, `score`, `point` | integer | Standard LAMP summary fields: recordings completed, recordings skipped, recordings done or skipped, the percentage of planned recordings completed, and recordings completed |

## temporal_slices — Recording Log

One entry per recording that was completed or skipped. A recording the participant leaves partway through isn't recorded.

```json
{
  "item": 0,
  "level": 1,
  "type": true,
  "value": 0.01758,
  "duration": 10000,
  "hand": "left",
  "position": "in_lap",
  "retries": 0,
  "samples": 612,
  "median_interval_ms": 16.1,
  "max_gap_ms": 17.5,
  "accel_source": "device",
  "gravity": [0, 0.031, 0.989],
  "accel_rms": 0.01758,
  "accel_peak_hz": 5.48,
  "accel_share_3_7": 0.97,
  "accel_peak_share": 0.88,
  "gyro_rms": 0.3611,
  "gyro_peak_hz": 5.48,
  "gyro_share_3_7": 0.96,
  "gyro_peak_share": 0.86,
  "accel": { "t": [0.008, 0.024, ...], "x": [0.0012, -0.0031, ...], "y": [...], "z": [...] },
  "gyro": { "t": [...], "x": [...], "y": [...], "z": [...] }
}
```

| Field | Type | Description |
|-------|------|-------------|
| `item` | integer | Recording number in the session, from 0 |
| `level` | integer | Recording number in the session, from 1 |
| `type` | boolean | Recorded; `false` when skipped |
| `value` | number or null | `accel_rms`; `null` when skipped or too short to measure |
| `duration` | integer | Length of the recording in ms; 0 when skipped |
| `hand` | string | `"left"` or `"right"` |
| `position` | string | See Positions |
| `retries` | integer | Times this recording was restarted after an interruption |
| `skipped` | string | Present, as `"hand"`, when the participant skipped the hand |
| `samples`, `median_interval_ms`, `max_gap_ms`, `low_quality` | | See Recording Quality |
| `accel_source` | string | `"device"` or `"estimated"`. See Sensor Data |
| `gravity` | number[3] | See Sensor Data |
| `accel_rms`, `accel_peak_hz`, `accel_share_3_7`, `accel_peak_share` | number or null | Measures from acceleration. See Measures |
| `gyro_rms`, `gyro_peak_hz`, `gyro_share_3_7`, `gyro_peak_share` | number or null | Measures from rotation; `null` on phones without a gyroscope |
| `accel` | object | Only with `record_raw`. Columns `t`, `x`, `y`, `z` in the units under Sensor Data, to 4 decimals (time to 3) |
| `gyro` | object or null | Only with `record_raw`. Same layout; `null` without a gyroscope |

### Manual Exit Event

Added when the participant leaves early with the back or forward arrow.

```json
{ "type": "manual_exit", "value": true }
```

## Using the Raw Readings

`accel` and `gyro` load directly as data frames with the columns mhealthtools expects (`t`, `x`, `y`, `z`, time in seconds). In R:

```r
library(jsonlite)
library(mhealthtools)

event <- fromJSON("event.json", simplifyVector = FALSE)
recording <- event$temporal_slices[[1]]
frame <- function(s) data.frame(t = unlist(s$t), x = unlist(s$x), y = unlist(s$y), z = unlist(s$z))
features <- get_tremor_features(frame(recording$accel), frame(recording$gyro), frequency_filter = c(3, 15))
```

In Python, `pandas.DataFrame(recording["accel"])` gives the same frame. mhealthtools doesn't apply a frequency filter by default, so pass one; `c(3, 15)` matches the band used here.

## Key Analysis Variables

| Research Question | Primary Variable | Notes |
|---|---|---|
| Rest tremor | `accel_rms`, `accel_share_3_7` for `in_lap` | Parkinsonian rest tremor is typically 3–7 Hz |
| Postural tremor | `accel_rms`, `accel_peak_hz` for `at_shoulder` and `elbow_bent` | Essential and enhanced physiological tremor are typically faster than 7 Hz |
| Kinetic tremor | `accel_rms`, `accel_peak_share` for `touch_nose` and `queen_wave` | The movement itself adds some low-band power, so compare within a position |
| Asymmetry | Left vs right for the same position | Parkinsonian tremor often starts on one side |
| Rhythmicity | `peak_share` | Distinguishes a regular tremor from irregular movement |
| Change over time | Any measure, within a participant, position and hand | Phones differ in sensors and rates, so compare within the same device where possible (`device`) |

Leave out `low_quality` recordings, or check them first. Compare `rms` values within the same position, since holding a posture and moving produce different baseline motion.

## References

1. Bhatia, K. P. et al. (2018) Consensus Statement on the classification of tremors, from the task force on tremor of the International Parkinson and Movement Disorder Society. *Movement Disorders*, 33(1), 75–87. DOI: [10.1002/mds.27121](https://doi.org/10.1002/mds.27121)
2. Bot, B. M. et al. (2016) The mPower study, Parkinson disease mobile data collected using ResearchKit. *Scientific Data*, 3, 160011. DOI: [10.1038/sdata.2016.11](https://doi.org/10.1038/sdata.2016.11)
3. Lipsmeier, F. et al. (2018) Evaluation of smartphone-based testing to generate exploratory outcome measures in a phase 1 Parkinson's disease clinical trial. *Movement Disorders*, 33(8), 1287–1297. DOI: [10.1002/mds.27376](https://doi.org/10.1002/mds.27376)
4. mhealthtools: A Modular R Package for Extracting Features from Mobile and Wearable Sensor Data (2020). *Journal of Open Source Software*. DOI: [10.21105/joss.02106](https://doi.org/10.21105/joss.02106)
5. Apple ResearchKit, hand tremor task (`tremorTestTaskWithIdentifier`), [github.com/ResearchKit/ResearchKit](https://github.com/ResearchKit/ResearchKit)
