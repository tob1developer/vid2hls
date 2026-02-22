# vid2hls

CLI tool to convert video files to HLS (m3u8) streaming format with adaptive bitrate ladder support.

## Quick Start

Install:
```bash
npm install -g vid2hls
```

Convert a video:
```bash
vid2hls -i input.mp4 -o ./hls
```

Play the output:
```bash
# Point your HLS player to: ./hls/master.m3u8
```

## Features

- **Zero External Dependencies** - Bundled FFmpeg & ffprobe binaries
- **Adaptive Bitrate** - 360p, 480p, 720p, 1080p quality ladder
- **Smart Filtering** - Prevents upscaling of low-resolution sources
- **Multiple Formats** - MPEG-TS (ts) or fragmented MP4 (fmp4) segments
- **Cross-Platform** - macOS, Linux, Windows with Node >=18.0.0
- **Progress Reporting** - Real-time encoding feedback

## Options

```
-i, --input <file>              input video file (required)
-o, --output <dir>              output directory (required)
-q, --qualities <list>          quality heights: 360,480,720,1080 (default: all)
-s, --segment-duration <sec>    segment duration in seconds (default: 6, range: 1-60)
--format <ts|fmp4>              segment format: ts or fmp4 (default: ts)
--no-master                      skip master.m3u8 generation
-v, --verbose                    show FFmpeg output and progress
```

## Examples

Encode all qualities:
```bash
vid2hls -i video.mp4 -o ./hls
```

Encode 360p and 720p only:
```bash
vid2hls -i video.mp4 -o ./hls -q 360,720
```

Use fragmented MP4 segments:
```bash
vid2hls -i video.mp4 -o ./hls --format fmp4
```

Verbose output with 10-second segments:
```bash
vid2hls -i video.mp4 -o ./hls -s 10 -v
```

Skip master playlist:
```bash
vid2hls -i video.mp4 -o ./hls --no-master
```

## Output

```
hls/
├── master.m3u8           # Master playlist for adaptive playback
├── 360p/
│   ├── index.m3u8
│   ├── seg001.ts
│   └── ...
├── 480p/
│   ├── index.m3u8
│   ├── seg001.ts
│   └── ...
├── 720p/
│   ├── index.m3u8
│   ├── seg001.ts
│   └── ...
└── 1080p/
    ├── index.m3u8
    ├── seg001.ts
    └── ...
```

## Quality Ladder

| Quality | Resolution | Video Bitrate | Audio Bitrate |
|---------|------------|---------------|---------------|
| 360p | 640×360 | 800 kbps | 128 kbps |
| 480p | 854×480 | 1500 kbps | 128 kbps |
| 720p | 1280×720 | 4000 kbps | 128 kbps |
| 1080p | 1920×1080 | 8000 kbps | 128 kbps |

Audio is preserved from source or removed if not present.

## Requirements

- Node.js >=18.0.0
- No system FFmpeg installation needed (bundled)

## Documentation

- [Project Overview & PDR](./docs/project-overview-pdr.md) - Requirements, scope, PDR
- [Codebase Summary](./docs/codebase-summary.md) - Architecture, modules, design decisions
- [System Architecture](./docs/system-architecture.md) - Detailed system design, data flow
- [Code Standards](./docs/code-standards.md) - TypeScript conventions, patterns, testing
