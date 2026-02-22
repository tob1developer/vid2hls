# Codebase Summary

vid2hls is a CLI tool that converts video files to HLS (HTTP Live Streaming) format with adaptive bitrate ladder support. Built with Node.js/TypeScript, it orchestrates FFmpeg-based encoding across multiple quality levels.

## Project Overview

**Name:** vid2hls
**Type:** Node.js/TypeScript CLI tool
**Version:** 0.1.0
**License:** MIT
**Node Requirement:** >=18.0.0

## Architecture

### Core Modules

#### src/cli.ts (75 lines)
Entry point using Commander.js. Parses CLI arguments with validations:
- Input/output paths (required)
- Quality list (optional, defaults to all)
- Segment duration 1-60 seconds (default: 6)
- Format: ts (MPEG-TS) or fmp4 (fragmented MP4)
- Master playlist generation toggle
- Verbose output flag

**Key Functions:**
- `program.action()` - Main CLI handler with input validation and error handling
- Delegates to `convert()` function from converter module

#### src/converter.ts (106 lines)
Orchestrates the full conversion pipeline. Four-step process:

1. **Probe source video** - Extract metadata (dimensions, duration, fps, audio presence)
2. **Filter quality ladder** - Parse CLI qualities, remove upscale candidates
3. **Encode sequentially** - Encode each variant to per-quality m3u8
4. **Generate master** - Write master.m3u8 referencing all variants

**Key Exports:**
- `convert(options: ConvertOptions): Promise<ConvertResult>` - Main pipeline
- `ConvertOptions` interface - Configuration type
- `ConvertResult` interface - Output type with encoded/skipped qualities

#### src/quality-ladder.ts (82 lines)
Quality preset definitions and filtering logic.

**Presets:**
- 360p: 640×360, 800kbps video, 128kbps audio
- 480p: 854×480, 1500kbps video, 128kbps audio
- 720p: 1280×720, 4000kbps video, 128kbps audio
- 1080p: 1920×1080, 8000kbps video, 128kbps audio

**Key Functions:**
- `parseQualities(input: string): string[]` - Parse comma-separated quality list with validation
- `filterBySourceResolution(keys: string[], sourceHeight: number): string[]` - Remove upscale candidates
- `allQualityKeys(): string[]` - Return sorted preset keys

#### src/ffmpeg-wrapper.ts (150 lines)
FFmpeg/ffprobe integration using fluent-ffmpeg. Handles source probing and HLS encoding.

**Key Functions:**
- `probeVideo(inputPath: string): Promise<ProbeResult>` - Extract video metadata (width, height, duration, fps, hasAudio)
- `encodeToHls(options: EncodeOptions): Promise<string>` - Single quality encode with validation, scaling, bitrate control, keyframe alignment

**FFmpeg Configuration:**
- Video codec: libx264
- Audio codec: aac (when present)
- Scaling: preserve aspect, pad to exact dimensions
- Keyframe interval: sourceFps × segmentDuration
- HLS format: hls_playlist_type=vod (video-on-demand)

#### src/playlist-generator.ts (36 lines)
Generates master m3u8 playlist with EXT-X-STREAM-INF tags for adaptive bitrate switching.

**Key Functions:**
- `generateMasterPlaylist(outputDir: string, streams: StreamEntry[]): string` - Write master.m3u8

**Output Format:**
```
#EXTM3U
#EXT-X-VERSION:3

#EXT-X-STREAM-INF:BANDWIDTH=928000,RESOLUTION=640x360,CODECS="avc1.42e01e,mp4a.40.2"
360p/index.m3u8

#EXT-X-STREAM-INF:BANDWIDTH=1628000,RESOLUTION=854x480,CODECS="avc1.42e01e,mp4a.40.2"
480p/index.m3u8
...
```

## Directory Structure

```
vid2hls/
├── src/
│   ├── cli.ts                 # CLI entry point (Commander.js)
│   ├── converter.ts           # Main orchestration pipeline
│   ├── ffmpeg-wrapper.ts      # FFmpeg/ffprobe integration
│   ├── quality-ladder.ts      # Quality presets & filtering
│   └── playlist-generator.ts  # Master m3u8 generation
├── tests/
│   ├── quality-ladder.test.ts # Quality parsing & filtering tests
│   ├── playlist-generator.test.ts # Master playlist generation
│   └── converter.integration.test.ts # End-to-end conversion
├── dist/                      # Built output (compiled JS)
├── package.json
├── tsconfig.json
├── tsup.config.ts
└── vitest.config.ts
```

## Dependencies

### Production
- **commander** (v12.0.0) - CLI argument parsing
- **fluent-ffmpeg** (v2.1.3) - FFmpeg wrapper
- **ffmpeg-static** (v5.1.0) - Bundled FFmpeg binary
- **@ffprobe-installer/ffprobe** (v2.1.2) - Bundled ffprobe binary

### Development
- **typescript** (v5.4.0) - Language
- **tsup** (v8.0.0) - Bundler
- **vitest** (v3.0.0) - Test framework
- **tsx** (v4.0.0) - Dev runner
- **@types/fluent-ffmpeg** (v2.1.27) - Type definitions
- **@types/node** (v22.0.0) - Node type definitions

## Data Flow

```
CLI Input
  ↓
Input Validation (cli.ts)
  ↓
convert() orchestration (converter.ts)
  ├─→ probeVideo() (ffmpeg-wrapper.ts)
  │   └─→ ffprobe metadata extraction
  ├─→ parseQualities() (quality-ladder.ts)
  ├─→ filterBySourceResolution() (quality-ladder.ts)
  └─→ For each quality:
      └─→ encodeToHls() (ffmpeg-wrapper.ts)
          └─→ FFmpeg encoding to HLS segments
  └─→ generateMasterPlaylist() (playlist-generator.ts)
      └─→ master.m3u8 generation
```

## Error Handling

- **CLI validation:** Input file existence, format values, segment duration range
- **FFmpeg errors:** Probed data validation, encode failures with clear messages
- **Quality filtering:** Validation of unknown quality keys, empty list guards
- **Path safety:** Path traversal prevention in preset.name handling

## Output Structure

```
output_dir/
├── master.m3u8                    # Master playlist (if --no-master not set)
├── 360p/
│   ├── index.m3u8                # Per-quality playlist
│   ├── seg001.ts
│   ├── seg002.ts
│   └── ...
├── 480p/
│   ├── index.m3u8
│   ├── seg001.ts
│   └── ...
└── (other qualities)
```

## Test Coverage

**22 passing tests across 3 test files:**

- **quality-ladder.test.ts** - QUALITY_PRESETS validation, parseQualities, filterBySourceResolution, allQualityKeys
- **playlist-generator.test.ts** - Master playlist generation format and codec tags
- **converter.integration.test.ts** - Full end-to-end conversion pipeline with actual FFmpeg

## Build & Runtime

- **Build:** `npm run build` → tsup compiles TypeScript to dist/cli.js
- **Dev:** `npm run dev` → tsx runs src/cli.ts with hot reload
- **Test:** `npm run test` → vitest runs all tests
- **Lint:** `npm run lint` → tsc type checking
- **Bin:** Package installs as `vid2hls` command globally

## Key Design Decisions

1. **Sequential encoding** - Qualities encoded one-at-a-time to manage memory/CPU
2. **No upscaling** - Filters out qualities taller than source to preserve quality
3. **Bundled FFmpeg** - Uses ffmpeg-static & @ffprobe-installer for zero-dependency deployment
4. **Adaptive bitrate** - Master playlist enables player-side quality selection
5. **VOD format** - HLS playlist type set to vod (not live) for complete content
6. **Keyframe alignment** - Forces I-frames at segment boundaries for clean switching
7. **Aspect ratio preservation** - Scale + pad approach maintains original video proportions
