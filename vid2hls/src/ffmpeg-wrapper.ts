import ffmpegStatic from 'ffmpeg-static';
import ffprobeInstaller from '@ffprobe-installer/ffprobe';
import ffmpeg from 'fluent-ffmpeg';
import { mkdirSync } from 'fs';
import path from 'path';
import { type QualityPreset } from './quality-ladder.js';

// Point fluent-ffmpeg at bundled binaries so no system FFmpeg is needed
if (ffmpegStatic) ffmpeg.setFfmpegPath(ffmpegStatic);
ffmpeg.setFfprobePath(ffprobeInstaller.path);

export interface ProbeResult {
  width: number;
  height: number;
  durationSeconds: number;
  /** Frames per second of the video stream (used for keyframe interval calculation) */
  fps: number;
  /** Whether the file contains an audio stream */
  hasAudio: boolean;
}

/** Extract basic video metadata needed for quality filtering and encoding */
export function probeVideo(inputPath: string): Promise<ProbeResult> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(inputPath, (err, data) => {
      if (err) return reject(new Error(`ffprobe failed: ${err.message}`));

      const videoStream = data.streams.find((s) => s.codec_type === 'video');
      if (!videoStream) return reject(new Error('No video stream found in input file'));

      const { width, height } = videoStream;
      if (!width || !height) {
        return reject(new Error('Could not determine video dimensions from input file'));
      }

      // Parse "num/den" fraction string (e.g. "30000/1001") into a float
      const fpsRaw = videoStream.r_frame_rate ?? '30/1';
      const [num, den] = fpsRaw.split('/').map(Number);
      const fps = den ? num / den : 30;

      const hasAudio = data.streams.some((s) => s.codec_type === 'audio');

      resolve({
        width,
        height,
        durationSeconds: Number(data.format.duration ?? 0),
        fps: Math.round(fps),
        hasAudio,
      });
    });
  });
}

export interface EncodeOptions {
  inputPath: string;
  outputDir: string;
  preset: QualityPreset;
  segmentDuration: number;
  /** 'ts' = MPEG-TS segments (legacy compatible), 'fmp4' = fragmented MP4 (modern) */
  segmentFormat: 'ts' | 'fmp4';
  /** Source fps from probeVideo — used for accurate keyframe interval */
  sourceFps: number;
  /** Whether source has an audio stream */
  hasAudio: boolean;
  verbose: boolean;
  /** Called with progress 0–100 during encode */
  onProgress?: (percent: number) => void;
}

/**
 * Encode a single quality variant to HLS.
 * Returns the path to the generated per-quality m3u8 playlist.
 */
export function encodeToHls(options: EncodeOptions): Promise<string> {
  const {
    inputPath,
    outputDir,
    preset,
    segmentDuration,
    segmentFormat,
    sourceFps,
    hasAudio,
    verbose,
    onProgress,
  } = options;

  // Guard: segmentDuration must be a safe integer (also validated in CLI, but defense-in-depth)
  if (!Number.isInteger(segmentDuration) || segmentDuration < 1 || segmentDuration > 60) {
    throw new RangeError(`Invalid segmentDuration: ${segmentDuration}`);
  }

  const qualityDir = path.join(outputDir, preset.name);

  // Guard: prevent path traversal via a crafted preset.name
  if (!path.resolve(qualityDir).startsWith(path.resolve(outputDir) + path.sep)) {
    throw new Error(`Preset name causes path traversal: ${preset.name}`);
  }

  mkdirSync(qualityDir, { recursive: true });

  const playlistPath = path.join(qualityDir, 'index.m3u8');
  const segmentExt = segmentFormat === 'fmp4' ? 'm4s' : 'ts';
  const segmentPattern = path.join(qualityDir, `seg%03d.${segmentExt}`);

  // Keyframe interval based on actual source fps, not assumed 30fps
  const keyframeInterval = segmentDuration * Math.max(1, Math.round(sourceFps));

  return new Promise((resolve, reject) => {
    const cmd = ffmpeg(inputPath)
      // Scale to target resolution preserving aspect ratio; pad to exact dimensions
      .videoFilter(`scale=${preset.width}:${preset.height}:force_original_aspect_ratio=decrease,pad=${preset.width}:${preset.height}:(ow-iw)/2:(oh-ih)/2`)
      .videoCodec('libx264')
      .videoBitrate(`${preset.videoBitrateKbps}k`)
      // Force keyframes at segment boundaries for clean adaptive-bitrate switching
      .outputOption(`-g ${keyframeInterval}`)
      .outputOption(`-keyint_min ${keyframeInterval}`)
      .outputOption('-sc_threshold 0')
      .outputFormat('hls')
      .outputOption(`-hls_time ${segmentDuration}`)
      .outputOption('-hls_playlist_type vod')
      // Use array form to safely handle paths with spaces
      .outputOption(['-hls_segment_filename', segmentPattern]);

    // Only add audio options when source has an audio stream
    if (hasAudio) {
      cmd.audioCodec('aac').audioBitrate(`${preset.audioBitrateKbps}k`).outputOption('-ac 2');
    } else {
      cmd.outputOption('-an');
    }

    if (segmentFormat === 'fmp4') {
      cmd.outputOption('-hls_segment_type fmp4');
    }

    cmd.output(playlistPath);

    if (verbose) {
      cmd.on('stderr', (line: string) => process.stderr.write(line + '\n'));
    }

    cmd.on('progress', (progress: { percent?: number }) => {
      onProgress?.(Math.round(progress.percent ?? 0));
    });

    cmd.on('end', () => resolve(playlistPath));
    cmd.on('error', (err: Error) => reject(new Error(`FFmpeg encode failed [${preset.name}]: ${err.message}`)));

    cmd.run();
  });
}
