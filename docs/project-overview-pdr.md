# Project Overview & PDR

## Executive Summary

**vid2hls** is a production-ready CLI tool for converting video files to HLS (HTTP Live Streaming) format with adaptive bitrate ladder support. It enables users to quickly generate multi-quality streaming content optimized for adaptive video delivery, using bundled FFmpeg/ffprobe binaries with zero external dependencies.

## Project Charter

### Vision
Empower developers and content creators to efficiently transcode video files into professional-grade HLS streaming packages without requiring system FFmpeg installation or complex FFmpeg parameter knowledge.

### Scope
- Input: Single video file (any FFmpeg-supported format)
- Output: Multi-quality HLS package (master.m3u8 + per-quality playlists + segments)
- Quality ladder: Predefined 360p, 480p, 720p, 1080p variants
- Format support: MPEG-TS (ts) and fragmented MP4 (fmp4) segments
- Target users: Developers, DevOps engineers, content engineering teams

### Success Metrics
- **Usability:** One-command conversion without FFmpeg knowledge
- **Reliability:** 22 passing tests covering core functionality
- **Performance:** Encoding completes within reasonable time (depends on source size/bitrate)
- **Quality:** Output HLS compatible with major players (HLS.js, AVPlayer, ExoPlayer)
- **Safety:** No upscaling, proper error messages, security validations

## Product Development Requirements (PDR)

### Functional Requirements

#### FR1: CLI Interface
- Accept input/output paths as required parameters
- Support optional quality selection (default: all four tiers)
- Allow segment duration configuration (1-60 seconds, default 6)
- Toggle between segment formats (ts/fmp4, default ts)
- Control master playlist generation (default: enabled)
- Enable verbose FFmpeg output option
- Display summary: output directory, encoded qualities, skipped qualities, master path

**Status:** Implemented (src/cli.ts)

#### FR2: Video Analysis
- Extract source dimensions (width, height)
- Detect video duration and frame rate
- Identify audio stream presence
- Validate input file contains video stream

**Status:** Implemented (probeVideo in src/ffmpeg-wrapper.ts)

#### FR3: Quality Filtering
- Maintain industry-standard preset ladder (360p/480p/720p/1080p)
- Prevent upscaling by filtering presets against source height
- Parse and validate user-specified quality list
- Handle deduplication of quality requests
- Report skipped qualities in output

**Status:** Implemented (src/quality-ladder.ts + filtering in converter.ts)

#### FR4: Single-Quality Encoding
- Scale video to preset dimensions preserving aspect ratio
- Apply configurable video bitrate (preset-specific)
- Apply configurable audio bitrate (128 kbps constant)
- Enforce keyframe placement at segment boundaries
- Support audio removal for silent videos
- Generate per-quality m3u8 playlist

**Status:** Implemented (encodeToHls in src/ffmpeg-wrapper.ts)

#### FR5: Master Playlist Generation
- Reference all encoded quality variants
- Include EXT-X-STREAM-INF tags with bandwidth, resolution, codec info
- Follow HLS v3 specification
- Optional: skip generation if only one quality or --no-master flag

**Status:** Implemented (src/playlist-generator.ts)

#### FR6: Error Handling & Validation
- Input file existence verification
- Format validation (ts/fmp4)
- Segment duration range check (1-60 seconds)
- Quality key validation against known presets
- FFmpeg error propagation with context
- Path traversal prevention

**Status:** Implemented (scattered across cli.ts, converter.ts, ffmpeg-wrapper.ts)

### Non-Functional Requirements

#### NFR1: Performance
- Sequential quality encoding to manage memory/CPU
- Real-time progress reporting during encode
- Keyframe interval calculation from actual source fps
- Reasonable encoding time (varies by hardware/bitrate)

**Status:** Implemented

#### NFR2: Reliability
- Comprehensive test coverage (22 tests)
- Unit tests: quality logic, playlist generation
- Integration tests: full end-to-end conversion
- No mocked FFmpeg calls in integration tests

**Status:** Implemented (tests/ directory with vitest)

#### NFR3: Compatibility
- Node >=18.0.0 requirement
- Bundled FFmpeg/ffprobe (no system installation needed)
- Cross-platform (darwin/linux/windows)
- HLS v3 compatible output
- Major player support (HLS.js, AVPlayer, ExoPlayer)

**Status:** Implemented (ffmpeg-static, @ffprobe-installer/ffprobe)

#### NFR4: Security
- Input validation on all CLI parameters
- Path traversal prevention in quality directory names
- No arbitrary code execution vectors
- Safe FFmpeg parameter passing via fluent-ffmpeg API

**Status:** Implemented

#### NFR5: Code Quality
- TypeScript strict mode
- ESM module format
- Modular architecture (5 focused modules)
- Descriptive error messages
- Progress feedback to stderr, summary to stdout

**Status:** Implemented

#### NFR6: Maintainability
- No more than 150 lines per module
- Clear function signatures with interfaces
- Inline comments for complex logic (FFmpeg options, keyframe math)
- Comprehensive test suite validating behavior

**Status:** Implemented

### Acceptance Criteria

#### Must Have
- [x] CLI accepts -i, -o, -q, -s, --format, --no-master, -v flags
- [x] Converts video file to HLS with multiple qualities
- [x] Generates valid m3u8 playlists for each quality
- [x] Generates valid master.m3u8 playlist
- [x] Prevents upscaling of low-resolution sources
- [x] Reports progress and summary to user
- [x] Handles errors gracefully with clear messages

#### Should Have
- [x] Comprehensive test coverage (22+ tests)
- [x] Support both ts and fmp4 segment formats
- [x] Detect and handle audio-less videos
- [x] Bundled FFmpeg (zero external dependencies)
- [x] Verbose mode for debugging

#### Nice to Have
- [ ] Batch processing of multiple files
- [ ] Custom quality presets via config file
- [ ] Preset template library (Netflix, YouTube, Apple)
- [ ] Progress bar UI enhancement
- [ ] Output HTML player template

### Technical Constraints

1. **FFmpeg Dependency:** Uses fluent-ffmpeg with bundled binaries (ffmpeg-static, @ffprobe-installer/ffprobe)
2. **Node Version:** >=18.0.0 for ES module support
3. **Video Codecs:** Limited to what FFmpeg supports; libx264 (H.264) for encoding
4. **Audio Handling:** AAC codec when audio present, removed when absent
5. **HLS Spec:** Implements HLS v3 (RFC 8216 compatible)
6. **Memory:** Sequential encoding to avoid high memory spikes

### Dependencies

**Production:**
- commander v12.0.0 (CLI parsing)
- fluent-ffmpeg v2.1.3 (FFmpeg wrapper)
- ffmpeg-static v5.1.0 (Bundled FFmpeg binary)
- @ffprobe-installer/ffprobe v2.1.2 (Bundled ffprobe binary)

**Development:**
- typescript v5.4.0
- tsup v8.0.0 (Bundler)
- vitest v3.0.0 (Test framework)
- tsx v4.0.0 (Dev runner)

### Architecture Decisions

1. **Bundled FFmpeg** - Eliminates system FFmpeg requirement; simplifies deployment
2. **Sequential Encoding** - Avoids memory bloat; acceptable for typical use (one file at a time)
3. **No Upscaling** - Preserves source quality; avoids artifacts and wasted bandwidth
4. **Adaptive Bitrate** - Master playlist enables player-side quality selection based on bandwidth
5. **VOD Format** - HLS playlist type set to vod; prevents live-streaming behavior for static content
6. **Keyframe Alignment** - Forces I-frames at segment boundaries; ensures seamless adaptive switching
7. **Aspect Ratio Preservation** - Scale + pad approach maintains original proportions

### Risk Assessment

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|-----------|
| FFmpeg binary size (bundled) | Increases package size ~100MB | High | Document in README; lazy loading considered for future |
| Long encoding time on slow hardware | Poor UX on low-end devices | Medium | Progress reporting; document expected times |
| Unsupported input formats | User frustration | Medium | Clear error messages; document supported formats |
| Memory exhaustion (sequential encoding) | Crash on low-memory systems | Low | Sequential design limits per-task memory |
| HLS player incompatibility | Content unplayable in some clients | Low | Strict RFC 8216 compliance; test with major players |

### Deployment & Release

- **Build:** `npm run build` → tsup compiles to dist/cli.js
- **Package:** NPM package with bin entry for `vid2hls` command
- **Installation:** `npm install -g vid2hls` or local `npm install`
- **Distribution:** npm registry
- **Versioning:** Semantic versioning (0.1.0 initial)

### Success Criteria (Go/No-Go)

**Ready for Release When:**
- [x] All 22 tests pass consistently
- [x] CLI accepts all documented flags
- [x] Conversion produces valid HLS output
- [x] No system FFmpeg required (bundled binaries work)
- [x] Error handling comprehensive
- [x] Documentation complete (README + API docs)

### Roadmap

**Phase 1 (Current):** MVP - Single-file conversion with standard quality ladder
**Phase 2 (Planned):** Batch processing, custom presets, configuration files
**Phase 3 (Future):** Web UI, cloud integration, advanced analytics

## Contact & Support

- **Owner:** Development team
- **Maintainer:** See package.json
- **License:** MIT
- **Repository:** (defined in package.json)
