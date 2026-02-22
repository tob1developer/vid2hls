import { writeFileSync } from 'fs';
import path from 'path';
import { type QualityPreset } from './quality-ladder.js';

export interface StreamEntry {
  preset: QualityPreset;
  /** Relative path from master playlist to this quality's m3u8 */
  playlistPath: string;
}

/**
 * Generate a HLS master playlist (m3u8) referencing all quality variants.
 * The master playlist uses EXT-X-STREAM-INF tags for adaptive bitrate switching.
 */
export function generateMasterPlaylist(
  outputDir: string,
  streams: StreamEntry[]
): string {
  const lines: string[] = ['#EXTM3U', '#EXT-X-VERSION:3', ''];

  for (const { preset, playlistPath } of streams) {
    const bandwidth = (preset.videoBitrateKbps + preset.audioBitrateKbps) * 1000;
    const resolution = `${preset.width}x${preset.height}`;
    // NAME= is non-standard per RFC 8216; omit to pass strict HLS validators
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${bandwidth},RESOLUTION=${resolution},CODECS="avc1.42e01e,mp4a.40.2"`
    );
    lines.push(playlistPath);
    lines.push('');
  }

  const content = lines.join('\n');
  const masterPath = path.join(outputDir, 'master.m3u8');
  writeFileSync(masterPath, content, 'utf-8');
  return masterPath;
}
