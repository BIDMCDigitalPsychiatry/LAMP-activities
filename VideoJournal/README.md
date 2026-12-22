# LAMP Video Recording Activity

React-based LAMP activity for recording video and uploading to AWS S3 via multipart upload.

## Features

- Record video using browser camera (MediaRecorder)
- Configurable limits: max duration, resolution, bitrate, frame rate
- Metadata extraction: duration, resolution, file size, timestamp
- S3 multipart upload with presigned URLs (session from backend)
- Upload progress and retry on failure
- Activity response submission via LAMP postMessage (videoKey + metadata)

## Configuration (from dashboard)

Activity settings can include:

- `maxDurationInSec` (number, seconds, default 60)
- `resolution` (number, height in pixels, e.g. 360 | 480 | 720 | 1080, default 720)
- `maxBitrateMbps` (number, Mbps, e.g. 2, default 2)
- `frameRate` (number, default 30)
- `metadataCapture` (boolean, default true)

## Backend API

The activity expects a backend that provides (under `REACT_APP_UPLOAD_API_URL`):

1. **POST /participant/{participantId}/video/upload/initiate**  
   Body: `{ metadata: { contentType, size, duration, … } }` — no `activityId`; upload fields live in `metadata`.  
   Response: `{ uploadId, parts: [{ partNumber, range: { start, end }, presignedUrl, expiresAt? }] }` — inclusive byte `range` per part; `expiresAt` is per-part (epoch ms), not top-level.

2. **POST /participant/{participantId}/video/upload/refresh-urls**  
   Body: `{ uploadId, partNumbers: number[] }` — returns the same `parts[]` shape as initiate.

3. **POST /participant/{participantId}/video/upload/complete**  
   Body: `{ uploadId, parts: [{ partNumber, etag }] }`  
   Completes the multipart upload on S3.

Set `REACT_APP_UPLOAD_API_URL` to your API base URL if not same origin.

## Build

```bash
npm install
npm run build
```

Output is in `build/` (static HTML + JS for LAMP dashboard to load).

## Activity response format

Submitted via `parent.postMessage`:

```json
{
  "static_data": {
    "videoKey": "s3-object-key",
    "metadata": {
      "duration": "...",
      "resolution": "...",
      "fileSize": "...",
      "timestamp": "..."
    }
  },
  "timestamp": 1234567890,
  "done": true
}
```
