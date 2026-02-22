import { describe, it, expect } from 'vitest';
import {
  QUALITY_PRESETS,
  parseQualities,
  filterBySourceResolution,
  allQualityKeys,
} from '../src/quality-ladder.js';

describe('QUALITY_PRESETS', () => {
  it('defines 4 presets', () => {
    expect(Object.keys(QUALITY_PRESETS)).toHaveLength(4);
  });

  it('each preset has required fields', () => {
    for (const preset of Object.values(QUALITY_PRESETS)) {
      expect(preset.name).toBeTruthy();
      expect(preset.width).toBeGreaterThan(0);
      expect(preset.height).toBeGreaterThan(0);
      expect(preset.videoBitrateKbps).toBeGreaterThan(0);
      expect(preset.audioBitrateKbps).toBe(128);
    }
  });

  it('presets are ordered correctly by height', () => {
    expect(QUALITY_PRESETS['360'].height).toBe(360);
    expect(QUALITY_PRESETS['480'].height).toBe(480);
    expect(QUALITY_PRESETS['720'].height).toBe(720);
    expect(QUALITY_PRESETS['1080'].height).toBe(1080);
  });
});

describe('parseQualities', () => {
  it('parses valid comma-separated keys', () => {
    expect(parseQualities('360,720')).toEqual(['360', '720']);
  });

  it('trims whitespace', () => {
    expect(parseQualities(' 360 , 1080 ')).toEqual(['360', '1080']);
  });

  it('throws for unknown quality key', () => {
    expect(() => parseQualities('360,999')).toThrow(/Unknown quality values: 999/);
  });

  it('throws for multiple unknown keys', () => {
    expect(() => parseQualities('abc,def')).toThrow(/Unknown quality values/);
  });
});

describe('filterBySourceResolution', () => {
  it('includes all keys when source is 1080p', () => {
    const result = filterBySourceResolution(['360', '480', '720', '1080'], 1080);
    expect(result).toEqual(['360', '480', '720', '1080']);
  });

  it('excludes 1080p when source is 720p', () => {
    const result = filterBySourceResolution(['360', '480', '720', '1080'], 720);
    expect(result).toEqual(['360', '480', '720']);
  });

  it('returns only 360p when source is very small', () => {
    const result = filterBySourceResolution(['360', '480', '720', '1080'], 360);
    expect(result).toEqual(['360']);
  });

  it('returns empty array when source is too small for any quality', () => {
    const result = filterBySourceResolution(['720', '1080'], 360);
    expect(result).toEqual([]);
  });
});

describe('allQualityKeys', () => {
  it('returns all 4 keys sorted ascending by height', () => {
    const keys = allQualityKeys();
    expect(keys).toEqual(['360', '480', '720', '1080']);
  });
});
