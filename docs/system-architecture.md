# System Architecture

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        User (CLI)                               │
│                    $ vid2hls -i input.mp4 \                     │
│                     -o ./hls --qualities 360,720                │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│                      CLI Layer (cli.ts)                         │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ Parse & validate: input file, output dir, format,       │   │
│  │ segment duration, quality list, master flag, verbose    │   │
│  └──────────────────────────────────────────────────────────┘   │
└────────────────────────┬────────────────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────────────────┐
│               Orchestration Layer (converter.ts)                │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │ Step 1: Probe source video (metadata extraction)         │   │
│  │ Step 2: Parse & filter qualities (no upscaling)         │   │
│  │ Step 3: Encode each quality sequentially                │   │
│  │ Step 4: Generate master.m3u8 playlist                   │   │
│  └──────────────────────────────────────────────────────────┘   │
└────────────────────────┬────────────────────────────────────────┘
         ┌───────────────┼───────────────┐
         │               │               │
┌────────▼──┐  ┌────────▼──┐  ┌────────▼──┐  ┌──────────────┐
│ FFmpeg    │  │ Quality   │  │ Playlist  │  │ Quality      │
│ Wrapper   │  │ Ladder    │  │ Generator │  │ Filtering    │
└────────────┘  └───────────┘  └───────────┘  └──────────────┘
     │              │              │               │
┌────▼─────────┐    │              │               │
│ probeVideo() │    │              │               │
│ encodeToHls()│    │              │               │
└────┬─────────┘    │              │               │
     │         ┌─────▼──────────┐  │               │
     │         │ QUALITY_PRESETS│  │               │
     │         │ parseQualities │  │               │
     │         │ filterBySource │  │               │
     │         └────────────────┘  │               │
     │                             │               │
     │         ┌───────────────────▼──┐            │
     │         │ generateMasterPlaylist│            │
     │         └───────────────────────┘            │
     │                                              │
     └──────────────────────────────────────────────┘
                        │
┌───────────────────────▼──────────────────────────┐
│           FFmpeg/ffprobe (Bundled)              │
│  ffmpeg-static + @ffprobe-installer/ffprobe     │
│  ┌────────────────────────────────────────────┐ │
│  │ ffprobe: Metadata extraction (ffmpeg)      │ │
│  │ ffmpeg:  Video encoding (libx264 + aac)   │ │
│  └────────────────────────────────────────────┘ │
└───────────────────────▼──────────────────────────┘
                        │
┌───────────────────────▼──────────────────────────┐
│             Output (HLS Package)                │
│  ┌────────────────────────────────────────────┐ │
│  │ master.m3u8 (adaptive playlist)            │ │
│  │ 360p/index.m3u8 + segments (ts/m4s)       │ │
│  │ 480p/index.m3u8 + segments (ts/m4s)       │ │
│  │ 720p/index.m3u8 + segments (ts/m4s)       │ │
│  │ 1080p/index.m3u8 + segments (ts/m4s)      │ │
│  └────────────────────────────────────────────┘ │
└───────────────────────────────────────────────────┘
```

## Module Organization

### Layer 1: CLI Interface (cli.ts)
**Responsibility:** User input parsing and validation
**Technology:** Commander.js
**Dependencies:** converter module

**Tasks:**
1. Define command-line options (required: -i, -o; optional: -q, -s, --format, --no-master, -v)
2. Validate input file existence
3. Validate format (ts | fmp4)
4. Validate segment duration range (1-60 seconds)
5. Delegate conversion to converter module
6. Format and display output summary

**Error Handling:**
- File not found → exit(1) with clear message
- Invalid format → exit(1) with error
- Invalid duration → exit(1) with error
- Conversion error → exit(1) with error details

### Layer 2: Orchestration (converter.ts)
**Responsibility:** Pipeline coordination and state management
**Technology:** Node.js fs, path modules
**Dependencies:** ffmpeg-wrapper, quality-ladder, playlist-generator

**Process:**
```
convert(options) → Promise<ConvertResult>
  1. mkdirSync(output, { recursive: true })
  2. probe = probeVideo(input)
  3. requestedKeys = parseQualities(options.qualities) || allQualityKeys()
  4. filteredKeys = filterBySourceResolution(requestedKeys, probe.height)
  5. For each key in filteredKeys:
       playlistPath = encodeToHls({ ...preset... })
       streams.push({ preset, playlistPath })
  6. if (master && streams.length > 0):
       masterPlaylist = generateMasterPlaylist(output, streams)
  7. Return { outputDir, masterPlaylist, qualitiesEncoded, skippedQualities }
```

**State:**
- Input probe result (dimensions, duration, fps, audio)
- Parsed quality requests
- Filtered quality list
- Array of stream entries (preset + relative path)

**Error Scenarios:**
- Probe failure → throw error with message
- No valid qualities → throw "No valid qualities to encode"
- Encode failure → error propagates from ffmpeg-wrapper
- Master generation failure → error propagates

### Layer 3: FFmpeg Integration (ffmpeg-wrapper.ts)
**Responsibility:** FFmpeg command construction and execution
**Technology:** fluent-ffmpeg, ffmpeg-static, @ffprobe-installer/ffprobe
**Dependencies:** quality-ladder (for QualityPreset type)

**probeVideo(inputPath): Promise<ProbeResult>**
```
ffmpeg.ffprobe(inputPath, (err, data) => {
  Extract videoStream from data.streams
  Parse r_frame_rate string (e.g., "30000/1001") to fps number
  Detect audio stream presence
  Return { width, height, durationSeconds, fps, hasAudio }
})
```

**encodeToHls(options): Promise<string>**
```
Build FFmpeg command:
  - Input: inputPath
  - Scale filter: scale={width}:{height}:force_original_aspect_ratio=decrease,pad=...
  - Video: libx264, {videoBitrate}k, -g {keyframeInterval}, -keyint_min {keyframeInterval}, -sc_threshold 0
  - Audio: aac {audioBitrate}k (or -an if no audio)
  - Format: hls, hls_time {segmentDuration}, hls_playlist_type vod
  - Segments: hls_segment_filename {segmentPattern} (ts or m4s)
  - Output: {playlistPath}
Execute and return playlistPath on success
```

**Keyframe Calculation:**
```
keyframeInterval = segmentDuration × Math.max(1, Math.round(sourceFps))
Example: 6 sec × 30 fps = 180 frames between keyframes
Ensures I-frame at each segment boundary for clean adaptive switching
```

**Security Guards:**
- Validate segmentDuration is integer in 1-60 range
- Prevent path traversal via preset.name validation

### Layer 4: Quality Management (quality-ladder.ts)
**Responsibility:** Quality preset definitions and filtering logic
**Technology:** Pure TypeScript
**Dependencies:** None

**Data Structures:**
```typescript
interface QualityPreset {
  name: string                  // "360p", "480p", etc.
  width: number                 // Target width
  height: number                // Target height
  videoBitrateKbps: number      // H.264 bitrate
  audioBitrateKbps: number      // AAC bitrate (128 for all)
}

QUALITY_PRESETS: {
  "360": { name: "360p", width: 640, height: 360, video: 800, audio: 128 }
  "480": { name: "480p", width: 854, height: 480, video: 1500, audio: 128 }
  "720": { name: "720p", width: 1280, height: 720, video: 4000, audio: 128 }
  "1080": { name: "1080p", width: 1920, height: 1080, video: 8000, audio: 128 }
}
```

**Key Functions:**
- `parseQualities(input: string): string[]` - Validates comma-separated keys, deduplicates
- `filterBySourceResolution(keys: string[], sourceHeight: number): string[]` - Filters by height
- `allQualityKeys(): string[]` - Returns sorted ["360", "480", "720", "1080"]

**Rationale:**
- Industry-standard bitrate ladder (Netflix/YouTube inspired)
- 128 kbps audio constant across all (acceptable for streaming)
- Heights chosen for common breakpoints (mobile, tablet, desktop, 4K preview)

### Layer 5: Playlist Generation (playlist-generator.ts)
**Responsibility:** Master m3u8 playlist construction
**Technology:** Node.js fs
**Dependencies:** quality-ladder (for QualityPreset type)

**generateMasterPlaylist(outputDir, streams): string**
```
const lines = [
  "#EXTM3U",
  "#EXT-X-VERSION:3",
  "",
  // For each stream:
  "#EXT-X-STREAM-INF:BANDWIDTH={total},RESOLUTION={w}x{h},CODECS=\"avc1.42e01e,mp4a.40.2\"",
  "{relative_path_to_quality_playlist}",
  ""
]
Write lines to master.m3u8
Return absolute path to master.m3u8
```

**HLS v3 Compliance:**
- EXTM3U header
- EXT-X-VERSION:3 tag
- EXT-X-STREAM-INF with BANDWIDTH (video+audio in bits), RESOLUTION, CODECS
- Relative paths to variant playlists
- No NAME= attribute (non-standard, may fail validators)

**CODEC String:**
- avc1.42e01e = H.264 Baseline Profile
- mp4a.40.2 = AAC-LC

## Data Flow Sequences

### Conversion Pipeline

```
1. User invokes: vid2hls -i video.mp4 -o ./hls -q 360,720
                 │
2. CLI validates: File exists? Format valid? Duration 1-60? Qualities known?
                 │
3. Converter calls probeVideo("video.mp4")
                 ├─→ ffprobe extracts: 1280x720@25fps, 120sec, has audio
                 └─→ Returns ProbeResult
                 │
4. Converter parses "-q 360,720" → ["360", "720"]
                 │
5. Converter filters: source height 720, request ["360", "720"]
                 ├─→ 360p height 360 ≤ 720 ✓ include
                 ├─→ 720p height 720 ≤ 720 ✓ include
                 └─→ Filtered result: ["360", "720"]
                 │
6. For quality "360":
                 ├─→ ffmpeg scales 1280x720 → 640x360 (aspect ratio preserved)
                 ├─→ Video: libx264 @ 800k
                 ├─→ Audio: aac @ 128k
                 ├─→ Segments: 6 sec each (1280 byte for 25fps)
                 ├─→ Keyframes: every 150 frames (6×25)
                 ├─→ Output: hls/360p/index.m3u8 + segments
                 └─→ Return path
                 │
7. For quality "720":
                 ├─→ ffmpeg scales 1280x720 → 1280x720 (no downscale)
                 ├─→ Video: libx264 @ 4000k
                 ├─→ Audio: aac @ 128k
                 ├─→ Segments: 6 sec each
                 ├─→ Keyframes: every 150 frames
                 ├─→ Output: hls/720p/index.m3u8 + segments
                 └─→ Return path
                 │
8. Converter calls generateMasterPlaylist:
                 ├─→ Builds playlist referencing 360p/index.m3u8 @ 928k
                 ├─→ Adds 720p/index.m3u8 @ 4128k
                 ├─→ Writes master.m3u8
                 └─→ Return path
                 │
9. CLI prints summary:
                 ├─→ Output: ./hls
                 ├─→ Qualities: 360p, 720p
                 └─→ Master: ./hls/master.m3u8
```

### Error Path: Unsupported Quality

```
User: vid2hls -i video.mp4 -o ./hls -q 360,999
      │
CLI passes to convert()
      │
Converter calls parseQualities("360,999")
      │
parseQualities checks: "360" in QUALITY_PRESETS ✓, "999" in QUALITY_PRESETS ✗
      │
Throws: "Unknown quality values: 999. Valid options: 360, 480, 720, 1080"
      │
convert() catch block propagates error
      │
CLI catch block prints: "Error: Unknown quality values..."
      └─→ exit(1)
```

## Integration Points

### CLI ↔ Converter
- **Input:** ConvertOptions (input, output, qualities, segmentDuration, segmentFormat, master, verbose)
- **Output:** ConvertResult (outputDir, masterPlaylist, qualitiesEncoded, skippedQualities)
- **Error:** Error thrown on validation/execution failure

### Converter ↔ FFmpeg Wrapper
- **probeVideo:** Input path → ProbeResult (dimensions, duration, fps, audio)
- **encodeToHls:** EncodeOptions (input, output, preset, segment params) → playlist path

### Converter ↔ Quality Ladder
- **parseQualities:** String → validated keys
- **filterBySourceResolution:** Keys + source height → filtered keys
- **allQualityKeys:** None → sorted keys

### Converter ↔ Playlist Generator
- **generateMasterPlaylist:** Output dir + streams → master path

## Concurrency & Ordering

**Sequential Design:**
- Qualities encoded one-at-a-time (not parallel)
- Rationale: Avoid memory exhaustion on low-resource systems; acceptable for typical use
- Future optimization: Could parallelize if memory constraints relaxed

**Order of Operations (Fixed):**
1. Probe (required for filtering)
2. Parse qualities (required for encoding)
3. Filter qualities (required for iteration)
4. Encode qualities (sequential)
5. Generate master (requires encoded list)

## Performance Considerations

### Memory Profile
- Probe: ~5-10 MB (single frame analysis)
- Per-quality encode: ~100-500 MB (FFmpeg process isolation)
- Playlist generation: Negligible

### Time Complexity
- Probe: O(1) - constant time metadata read
- Parsing/filtering: O(k) where k = number of qualities (4 in preset)
- Encoding: O(n × s) where n = source file size, s = segment duration ratio
- Master generation: O(k) where k = encoded qualities

### Optimization Opportunities
- Parallel encoding (memory trade-off)
- Two-pass encoding for better quality
- Preset customization via config files
- Caching of probe results

## Security Architecture

### Input Validation
1. **CLI Parameters:**
   - Input file existence check
   - Format whitelist (ts | fmp4)
   - Segment duration range validation (1-60)

2. **Quality Names:**
   - Preset key whitelist only
   - Path traversal prevention via preset.name validation

3. **FFmpeg Commands:**
   - Safe parameter passing via fluent-ffmpeg API
   - No shell injection vectors
   - Array-form segment filename to handle spaces

### Output Safety
- Master.m3u8 written via Node.js fs (safe)
- Segment naming via FFmpeg pattern (safe)
- Directory creation with recursive flag (idempotent)

## Deployment & Runtime

### Build Pipeline
```
src/ (TypeScript)
  └─→ tsup transpiles
      └─→ dist/ (ES modules, JavaScript)
          └─→ bin entry: dist/cli.js
              └─→ Executable: node dist/cli.js
```

### Runtime Dependencies
- Node >=18.0.0
- ffmpeg-static bundle (~100 MB)
- @ffprobe-installer/ffprobe bundle (~30 MB)

### Installation
```bash
npm install -g vid2hls    # Global
npm install vid2hls       # Local
```

### Execution
```bash
vid2hls -i input.mp4 -o output/
```

## Extensibility Points

1. **Quality Ladder:** Modify QUALITY_PRESETS in quality-ladder.ts
2. **Codec:** Change videoCodec/audioCodec in encodeToHls
3. **Segment Format:** Already supports ts/fmp4; easy to add others
4. **CLI Options:** Add to program.option() in cli.ts
5. **Playlist Format:** Modify generateMasterPlaylist for custom attributes
