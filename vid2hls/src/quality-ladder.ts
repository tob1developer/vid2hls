/** Preset definitions for HLS multi-quality ladder */

export interface QualityPreset {
  /** Label used for directory naming and playlist bandwidth tags */
  name: string;
  width: number;
  height: number;
  /** Video bitrate in kbps */
  videoBitrateKbps: number;
  /** Audio bitrate in kbps (constant across all qualities) */
  audioBitrateKbps: number;
}

/** Industry-standard adaptive bitrate ladder */
export const QUALITY_PRESETS: Record<string, QualityPreset> = {
  '360': {
    name: '360p',
    width: 640,
    height: 360,
    videoBitrateKbps: 800,
    audioBitrateKbps: 128,
  },
  '480': {
    name: '480p',
    width: 854,
    height: 480,
    videoBitrateKbps: 1500,
    audioBitrateKbps: 128,
  },
  '720': {
    name: '720p',
    width: 1280,
    height: 720,
    videoBitrateKbps: 4000,
    audioBitrateKbps: 128,
  },
  '1080': {
    name: '1080p',
    width: 1920,
    height: 1080,
    videoBitrateKbps: 8000,
    audioBitrateKbps: 128,
  },
};

/**
 * Parse a comma-separated quality string into validated preset keys.
 * Throws if any key is unrecognized.
 */
export function parseQualities(input: string): string[] {
  if (!input.trim()) {
    throw new Error('--qualities cannot be empty. Omit the flag to use all defaults.');
  }
  // Deduplicate to avoid encoding the same quality twice
  const keys = [...new Set(input.split(',').map((q) => q.trim()))];
  const invalid = keys.filter((k) => !(k in QUALITY_PRESETS));
  if (invalid.length > 0) {
    throw new Error(
      `Unknown quality values: ${invalid.join(', ')}. Valid options: ${Object.keys(QUALITY_PRESETS).join(', ')}`
    );
  }
  return keys;
}

/**
 * Filter presets to only those that do not exceed the source video height.
 * Avoids upscaling — skips qualities taller than the source.
 */
export function filterBySourceResolution(
  keys: string[],
  sourceHeight: number
): string[] {
  return keys.filter((k) => QUALITY_PRESETS[k].height <= sourceHeight);
}

/** Return all preset keys sorted ascending by height */
export function allQualityKeys(): string[] {
  return Object.keys(QUALITY_PRESETS).sort(
    (a, b) => QUALITY_PRESETS[a].height - QUALITY_PRESETS[b].height
  );
}
