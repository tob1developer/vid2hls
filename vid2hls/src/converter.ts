import { mkdirSync } from 'fs';
import path from 'path';
import { probeVideo, encodeToHls } from './ffmpeg-wrapper.js';
import {
  QUALITY_PRESETS,
  allQualityKeys,
  parseQualities,
  filterBySourceResolution,
} from './quality-ladder.js';
import { generateMasterPlaylist, type StreamEntry } from './playlist-generator.js';

export interface ConvertOptions {
  input: string;
  output: string;
  /** Comma-separated quality keys e.g. "360,720" or undefined = all */
  qualities?: string;
  segmentDuration: number;
  segmentFormat: 'ts' | 'fmp4';
  /** When false, skip writing master.m3u8 */
  master: boolean;
  verbose: boolean;
}

export interface ConvertResult {
  outputDir: string;
  masterPlaylist: string | null;
  qualitiesEncoded: string[];
  skippedQualities: string[];
}

/**
 * Orchestrate the full video → HLS conversion pipeline:
 * 1. Probe source video for dimensions
 * 2. Filter quality ladder to avoid upscaling
 * 3. Encode each quality sequentially
 * 4. Write master.m3u8 referencing all variants
 */
export async function convert(options: ConvertOptions): Promise<ConvertResult> {
  const { input, output, segmentDuration, segmentFormat, master, verbose } = options;

  // Ensure output directory exists
  mkdirSync(output, { recursive: true });

  // Step 1: probe source
  if (verbose) process.stderr.write(`Probing: ${input}\n`);
  const probe = await probeVideo(input);
  if (verbose) {
    process.stderr.write(`Source: ${probe.width}x${probe.height}, ${probe.durationSeconds.toFixed(1)}s, ${probe.fps}fps, audio=${probe.hasAudio}\n`);
  }

  // Step 2: resolve requested qualities
  const requestedKeys = options.qualities
    ? parseQualities(options.qualities)
    : allQualityKeys();

  const filteredKeys = filterBySourceResolution(requestedKeys, probe.height);
  const skippedQualities = requestedKeys.filter((k) => !filteredKeys.includes(k));

  if (skippedQualities.length > 0) {
    process.stderr.write(
      `Skipping upscale qualities: ${skippedQualities.map((k) => QUALITY_PRESETS[k].name).join(', ')}\n`
    );
  }

  if (filteredKeys.length === 0) {
    throw new Error('No valid qualities to encode after filtering. Source resolution may be too low.');
  }

  // Step 3: encode each quality sequentially
  const streams: StreamEntry[] = [];
  const qualitiesEncoded: string[] = [];

  for (const key of filteredKeys) {
    const preset = QUALITY_PRESETS[key];
    process.stderr.write(`Encoding ${preset.name}...\n`);

    const playlistAbsPath = await encodeToHls({
      inputPath: input,
      outputDir: output,
      preset,
      segmentDuration,
      segmentFormat,
      sourceFps: probe.fps,
      hasAudio: probe.hasAudio,
      verbose,
      onProgress: (pct) => {
        if (verbose) process.stderr.write(`  ${preset.name}: ${pct}%\r`);
      },
    });

    // Store path relative to output dir for the master playlist
    const relPath = path.relative(output, playlistAbsPath);
    streams.push({ preset, playlistPath: relPath });
    qualitiesEncoded.push(preset.name);
    process.stderr.write(`  ${preset.name} done\n`);
  }

  // Step 4: generate master playlist
  let masterPlaylist: string | null = null;
  if (master && streams.length > 0) {
    masterPlaylist = generateMasterPlaylist(output, streams);
    process.stderr.write(`Master playlist: ${masterPlaylist}\n`);
  }

  return { outputDir: output, masterPlaylist, qualitiesEncoded, skippedQualities };
}
