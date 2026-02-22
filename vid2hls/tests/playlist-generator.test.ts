import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdirSync, rmSync, readFileSync, existsSync } from 'fs';
import path from 'path';
import { generateMasterPlaylist } from '../src/playlist-generator.js';
import { QUALITY_PRESETS } from '../src/quality-ladder.js';

const TMP_DIR = path.join(import.meta.dirname, 'fixtures', 'tmp-playlist');

beforeEach(() => mkdirSync(TMP_DIR, { recursive: true }));
afterEach(() => rmSync(TMP_DIR, { recursive: true, force: true }));

describe('generateMasterPlaylist', () => {
  it('writes master.m3u8 and returns its path', () => {
    const masterPath = generateMasterPlaylist(TMP_DIR, [
      { preset: QUALITY_PRESETS['360'], playlistPath: '360p/index.m3u8' },
    ]);
    expect(existsSync(masterPath)).toBe(true);
    expect(masterPath).toMatch(/master\.m3u8$/);
  });

  it('includes #EXTM3U header', () => {
    generateMasterPlaylist(TMP_DIR, [
      { preset: QUALITY_PRESETS['720'], playlistPath: '720p/index.m3u8' },
    ]);
    const content = readFileSync(path.join(TMP_DIR, 'master.m3u8'), 'utf-8');
    expect(content).toMatch(/^#EXTM3U/);
  });

  it('includes EXT-X-STREAM-INF with correct BANDWIDTH and RESOLUTION', () => {
    generateMasterPlaylist(TMP_DIR, [
      { preset: QUALITY_PRESETS['360'], playlistPath: '360p/index.m3u8' },
      { preset: QUALITY_PRESETS['720'], playlistPath: '720p/index.m3u8' },
    ]);
    const content = readFileSync(path.join(TMP_DIR, 'master.m3u8'), 'utf-8');
    // 360p: (800 + 128) * 1000 = 928000
    expect(content).toContain('BANDWIDTH=928000');
    expect(content).toContain('RESOLUTION=640x360');
    // 720p: (4000 + 128) * 1000 = 4128000
    expect(content).toContain('BANDWIDTH=4128000');
    expect(content).toContain('RESOLUTION=1280x720');
  });

  it('includes variant playlist paths', () => {
    generateMasterPlaylist(TMP_DIR, [
      { preset: QUALITY_PRESETS['480'], playlistPath: '480p/index.m3u8' },
    ]);
    const content = readFileSync(path.join(TMP_DIR, 'master.m3u8'), 'utf-8');
    expect(content).toContain('480p/index.m3u8');
  });

  it('handles multiple streams in correct order', () => {
    generateMasterPlaylist(TMP_DIR, [
      { preset: QUALITY_PRESETS['360'], playlistPath: '360p/index.m3u8' },
      { preset: QUALITY_PRESETS['720'], playlistPath: '720p/index.m3u8' },
      { preset: QUALITY_PRESETS['1080'], playlistPath: '1080p/index.m3u8' },
    ]);
    const content = readFileSync(path.join(TMP_DIR, 'master.m3u8'), 'utf-8');
    const idx360 = content.indexOf('360p/index.m3u8');
    const idx720 = content.indexOf('720p/index.m3u8');
    const idx1080 = content.indexOf('1080p/index.m3u8');
    expect(idx360).toBeLessThan(idx720);
    expect(idx720).toBeLessThan(idx1080);
  });
});
