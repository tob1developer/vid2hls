import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { existsSync, rmSync, readdirSync, readFileSync } from 'fs';
import path from 'path';
import { convert } from '../src/converter.js';

const FIXTURE_VIDEO = path.join(import.meta.dirname, 'fixtures', 'sample-720p-5s.mp4');
const OUTPUT_DIR = path.join(import.meta.dirname, 'fixtures', 'output');

beforeAll(() => rmSync(OUTPUT_DIR, { recursive: true, force: true }));
afterAll(() => rmSync(OUTPUT_DIR, { recursive: true, force: true }));

describe('convert() integration', () => {
  it('encodes 360p and 720p from a 720p source', async () => {
    const result = await convert({
      input: FIXTURE_VIDEO,
      output: path.join(OUTPUT_DIR, 'test-two-qualities'),
      qualities: '360,720',
      segmentDuration: 4,
      segmentFormat: 'ts',
      master: true,
      verbose: false,
    });

    expect(result.qualitiesEncoded).toEqual(['360p', '720p']);
    expect(result.skippedQualities).toHaveLength(0);
    expect(result.masterPlaylist).toBeTruthy();
    expect(existsSync(result.masterPlaylist!)).toBe(true);
  });

  it('produces per-quality m3u8 playlists and .ts segments', async () => {
    const outDir = path.join(OUTPUT_DIR, 'test-segments');
    await convert({
      input: FIXTURE_VIDEO,
      output: outDir,
      qualities: '360',
      segmentDuration: 4,
      segmentFormat: 'ts',
      master: false,
      verbose: false,
    });

    const qualityDir = path.join(outDir, '360p');
    expect(existsSync(path.join(qualityDir, 'index.m3u8'))).toBe(true);

    const files = readdirSync(qualityDir);
    const segments = files.filter((f) => f.endsWith('.ts'));
    expect(segments.length).toBeGreaterThan(0);
  });

  it('skips 1080p when source is 720p', async () => {
    const result = await convert({
      input: FIXTURE_VIDEO,
      output: path.join(OUTPUT_DIR, 'test-skip-upscale'),
      qualities: '720,1080',
      segmentDuration: 4,
      segmentFormat: 'ts',
      master: true,
      verbose: false,
    });

    expect(result.qualitiesEncoded).toEqual(['720p']);
    expect(result.skippedQualities).toContain('1080');
  });

  it('master.m3u8 contains EXT-X-STREAM-INF entries', async () => {
    const result = await convert({
      input: FIXTURE_VIDEO,
      output: path.join(OUTPUT_DIR, 'test-master-content'),
      qualities: '360,720',
      segmentDuration: 4,
      segmentFormat: 'ts',
      master: true,
      verbose: false,
    });

    const content = readFileSync(result.masterPlaylist!, 'utf-8');
    expect(content).toContain('#EXT-X-STREAM-INF');
    expect(content).toContain('RESOLUTION=640x360');
    expect(content).toContain('RESOLUTION=1280x720');
  });

  it('throws when input file does not exist', async () => {
    await expect(
      convert({
        input: '/nonexistent/video.mp4',
        output: path.join(OUTPUT_DIR, 'test-missing'),
        segmentDuration: 4,
        segmentFormat: 'ts',
        master: true,
        verbose: false,
      })
    ).rejects.toThrow();
  });
});
