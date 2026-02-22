# Code Standards & Implementation Guide

## Project Standards Overview

**Language:** TypeScript
**Module System:** ES Modules (ESM)
**Runtime:** Node.js >=18.0.0
**Build Tool:** tsup
**Test Framework:** vitest
**Code Style:** Pragmatic (readability > strict linting)

## TypeScript Configuration

```json
// tsconfig.json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ES2020",
    "lib": ["ES2020"],
    "declaration": true,
    "outDir": "./dist",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "moduleResolution": "node"
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

**Key Decisions:**
- `strict: true` enforces type safety
- `module: ES2020` uses modern ES module syntax
- `target: ES2020` assumes Node 18+ runtime
- ESModuleInterop for CommonJS compatibility

## File Organization

### Source Structure
```
src/
├── cli.ts                 # CLI entry point
├── converter.ts           # Main orchestration
├── ffmpeg-wrapper.ts      # FFmpeg integration
├── quality-ladder.ts      # Presets & filtering
└── playlist-generator.ts  # Master m3u8 generation
```

**File Naming Rules:**
- Use kebab-case: `quality-ladder.ts`, `ffmpeg-wrapper.ts`
- One main export per file (interface or function)
- Descriptive names that reveal purpose without reading content
- Keep files ≤150 lines for maintainability

### Test Structure
```
tests/
├── quality-ladder.test.ts
├── playlist-generator.test.ts
└── converter.integration.test.ts
```

**Test Naming Rules:**
- Match source file name with `.test.ts` suffix
- Integration tests use `.integration.test.ts`
- Descriptive test descriptions in `describe()`

## Coding Standards

### Module Imports/Exports

**Import Pattern:**
```typescript
// Prefer absolute imports with explicit file extensions
import { QUALITY_PRESETS } from './quality-ladder.js';  // ✓ Good
import path from 'path';                                // ✓ Good
import { mkdirSync } from 'fs';                         // ✓ Good

// Avoid default imports where named exports exist
import qualityLadder from './quality-ladder.js';        // ✗ Avoid
```

**Export Pattern:**
```typescript
// Named exports for functions/interfaces
export interface ConvertOptions { ... }
export async function convert(options: ConvertOptions): Promise<ConvertResult> { ... }

// Avoid default exports; use named exports for easier refactoring
export default { convert };  // ✗ Avoid
```

### Function Signatures

**Required Elements:**
```typescript
export async function encodeToHls(options: EncodeOptions): Promise<string> {
  // 1. Parameter type annotation (required)
  // 2. Return type annotation (required)
  // 3. Descriptive name (verb-noun pattern)
  // 4. JSDoc for public functions
}
```

**Good Example:**
```typescript
/**
 * Extract basic video metadata needed for quality filtering and encoding.
 */
export function probeVideo(inputPath: string): Promise<ProbeResult> {
  return new Promise((resolve, reject) => {
    // ...
  });
}
```

**Bad Example:**
```typescript
// ✗ No return type
export function probeVideo(inputPath: string) { ... }

// ✗ No parameter type
export function probeVideo(inputPath) { ... }

// ✗ Unclear name
export function probe(input) { ... }
```

### Interface & Type Definitions

**Naming Convention:**
```typescript
// Interfaces: PascalCase, suffix with -Options, -Result, -Config
export interface ConvertOptions { ... }
export interface ProbeResult { ... }
export interface EncodeOptions { ... }

// Record types: lowercase keys, PascalCase values
export const QUALITY_PRESETS: Record<string, QualityPreset> = { ... }
```

**Documentation Pattern:**
```typescript
export interface ProbeResult {
  /** Width in pixels */
  width: number;

  /** Height in pixels */
  height: number;

  /** Video duration in seconds */
  durationSeconds: number;

  /** Frames per second (used for keyframe interval calculation) */
  fps: number;

  /** Whether the file contains an audio stream */
  hasAudio: boolean;
}
```

### Error Handling

**Pattern: Try-Catch with Context**
```typescript
try {
  const result = await convert(options);
  return result;
} catch (err) {
  console.error(`Error: ${(err as Error).message}`);
  process.exit(1);
}
```

**Pattern: Promise Rejection with Context**
```typescript
return new Promise((resolve, reject) => {
  ffmpeg.ffprobe(inputPath, (err, data) => {
    if (err) {
      return reject(new Error(`ffprobe failed: ${err.message}`));
    }
    // ...
  });
});
```

**Pattern: Guard Clauses**
```typescript
// Validate early, throw with descriptive message
if (!Number.isInteger(segmentDuration) || segmentDuration < 1 || segmentDuration > 60) {
  throw new RangeError(`Invalid segmentDuration: ${segmentDuration}`);
}

if (!path.resolve(qualityDir).startsWith(path.resolve(outputDir) + path.sep)) {
  throw new Error(`Preset name causes path traversal: ${preset.name}`);
}
```

### Naming Conventions

| Category | Pattern | Example |
|----------|---------|---------|
| Functions | camelCase, verb-first | `probeVideo()`, `encodeToHls()`, `parseQualities()` |
| Classes | PascalCase | N/A (not used in this project) |
| Interfaces | PascalCase, suffix | `ConvertOptions`, `ProbeResult` |
| Constants | SCREAMING_SNAKE_CASE | `QUALITY_PRESETS` |
| Private vars | camelCase, prefix `_` | `_ffmpegPath`, `_cache` |
| Loop variables | Single letter or short | `k`, `i`, `preset` |
| Booleans | Prefix with `is`, `has`, `should` | `hasAudio`, `isValid`, `shouldEncode` |

### Comment Standards

**Good: Explains Why**
```typescript
// Keyframe interval based on actual source fps, not assumed 30fps
const keyframeInterval = segmentDuration * Math.max(1, Math.round(sourceFps));
```

**Good: Documents Complex Logic**
```typescript
// Parse "num/den" fraction string (e.g. "30000/1001") into a float
const [num, den] = fpsRaw.split('/').map(Number);
const fps = den ? num / den : 30;
```

**Good: JSDoc for Public APIs**
```typescript
/**
 * Filter presets to only those that do not exceed the source video height.
 * Avoids upscaling — skips qualities taller than the source.
 */
export function filterBySourceResolution(keys: string[], sourceHeight: number): string[] {
  return keys.filter((k) => QUALITY_PRESETS[k].height <= sourceHeight);
}
```

**Avoid: Obvious Comments**
```typescript
// ✗ Redundant
const width = preset.width;  // Get width from preset

// ✓ Omit obvious comments
const width = preset.width;
```

### Code Structure Patterns

**Pattern: Input Validation**
```typescript
// Validate before processing
if (!existsSync(opts.input)) {
  console.error(`Error: input file not found: ${opts.input}`);
  process.exit(1);
}
```

**Pattern: Step-by-Step Pipeline**
```typescript
// Clear steps with descriptive variable names
const probe = await probeVideo(input);
const requestedKeys = parseQualities(options.qualities) || allQualityKeys();
const filteredKeys = filterBySourceResolution(requestedKeys, probe.height);

for (const key of filteredKeys) {
  const preset = QUALITY_PRESETS[key];
  const playlistPath = await encodeToHls({ /* ... */ });
  streams.push({ preset, playlistPath: path.relative(output, playlistPath) });
}
```

**Pattern: Progress Reporting to stderr**
```typescript
// Use stderr for progress, stdout for results
if (verbose) process.stderr.write(`Probing: ${input}\n`);
process.stderr.write(`Encoding ${preset.name}...\n`);
console.log('\nDone!');  // stdout for summary
```

### Async/Await Standards

**Pattern: Promise-based Functions**
```typescript
export async function convert(options: ConvertOptions): Promise<ConvertResult> {
  // Use async/await for sequential operations
  const probe = await probeVideo(input);

  // Sequential loop for quality encoding
  for (const key of filteredKeys) {
    const playlistPath = await encodeToHls({ /* ... */ });
    streams.push({ preset, playlistPath });
  }

  return { /* ... */ };
}
```

**Pattern: Promise Constructor (for FFmpeg callbacks)**
```typescript
export function probeVideo(inputPath: string): Promise<ProbeResult> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(inputPath, (err, data) => {
      if (err) return reject(new Error(`ffprobe failed: ${err.message}`));
      // ... process data
      resolve(probeResult);
    });
  });
}
```

## Testing Standards

### Test Organization

**File Naming:** `{module}.test.ts` or `{module}.integration.test.ts`

**Structure:**
```typescript
import { describe, it, expect } from 'vitest';
import { functionUnderTest } from '../src/module.js';

describe('Module Name', () => {
  describe('Specific Function', () => {
    it('should do X when given Y', () => {
      // Arrange
      const input = 'test';

      // Act
      const result = functionUnderTest(input);

      // Assert
      expect(result).toBe('expected');
    });
  });
});
```

### Test Naming Convention

**Good Test Names:**
- `it('should parse comma-separated qualities', () => { ... })`
- `it('throws for unknown quality key', () => { ... })`
- `it('filters out upscale qualities when source is 720p', () => { ... })`
- `it('returns empty array when source is too small', () => { ... })`

**Bad Test Names:**
- `it('test parsing', () => { ... })`  // Vague
- `it('quality ladder works', () => { ... })`  // Unclear expectation
- `it('filter test', () => { ... })`  // Meaningless

### Test Coverage Expectations

**Current Coverage:**
- quality-ladder.ts: 100% (4 functions, multiple scenarios)
- playlist-generator.ts: 100% (single function, format validation)
- converter.ts: Integration test (full pipeline with real FFmpeg)

**Future Additions:**
- ffmpeg-wrapper edge cases (codec detection, segment generation)
- CLI input validation (all error paths)
- Error propagation (FFmpeg failures, file I/O errors)

## Build & Compilation

### Build Process
```bash
npm run build          # tsup compiles src/ → dist/
npm run dev            # tsx runs TypeScript directly
npm run lint           # tsc --noEmit checks types
npm run test           # vitest runs all tests
```

### tsup Configuration
```typescript
// tsup.config.ts
export default {
  entry: ['src/cli.ts'],
  format: ['esm'],
  target: 'node18',
  shims: true,
  dts: false,
  outDir: 'dist',
};
```

**Key Settings:**
- Single entry point (cli.ts)
- ESM format only (no CommonJS)
- Node 18 target
- Shims enabled for __dirname, __filename (if needed)

## Package Configuration

### package.json Essentials
```json
{
  "name": "vid2hls",
  "version": "0.1.0",
  "type": "module",
  "bin": {
    "vid2hls": "./dist/cli.js"
  },
  "engines": {
    "node": ">=18.0.0"
  },
  "scripts": {
    "build": "tsup",
    "dev": "tsx src/cli.ts",
    "test": "vitest run",
    "test:watch": "vitest",
    "lint": "tsc --noEmit"
  }
}
```

**Important:**
- `"type": "module"` enables ESM globally
- `bin.vid2hls` points to compiled output
- `engines.node` enforces minimum version

## Common Patterns

### Pattern: Quality Filtering
```typescript
// 1. Parse user input
const requestedKeys = parseQualities(options.qualities) || allQualityKeys();

// 2. Filter against source resolution
const filteredKeys = filterBySourceResolution(requestedKeys, probe.height);

// 3. Track what was skipped
const skippedQualities = requestedKeys.filter(k => !filteredKeys.includes(k));

// 4. Report to user
if (skippedQualities.length > 0) {
  process.stderr.write(`Skipping upscale qualities: ${skippedQualities.map(k => QUALITY_PRESETS[k].name).join(', ')}\n`);
}
```

### Pattern: Safe Path Handling
```typescript
const qualityDir = path.join(outputDir, preset.name);

// Prevent path traversal
if (!path.resolve(qualityDir).startsWith(path.resolve(outputDir) + path.sep)) {
  throw new Error(`Preset name causes path traversal: ${preset.name}`);
}
```

### Pattern: FFmpeg Progress Reporting
```typescript
cmd.on('progress', (progress: { percent?: number }) => {
  onProgress?.(Math.round(progress.percent ?? 0));
});

// Called from converter:
onProgress: (pct) => {
  if (verbose) process.stderr.write(`  ${preset.name}: ${pct}%\r`);
}
```

## Performance Guidelines

### Avoid
- Parallel quality encoding (memory bloat)
- Arbitrary async concurrency
- Re-parsing same input
- Multiple FFmpeg probes

### Prefer
- Sequential encoding (one quality at a time)
- Single probe at start
- Reuse probe results
- Stream-based progress reporting

### Memory Considerations
- Bundled FFmpeg (~100 MB disk, isolated process)
- Per-quality encode: ~100-500 MB each (sequential avoids accumulation)
- Playlist generation: Negligible

## Security Practices

### Input Validation
```typescript
// Always validate CLI parameters
if (!existsSync(opts.input)) {
  console.error(`Error: input file not found: ${opts.input}`);
  process.exit(1);
}

// Whitelist allowed values
if (opts.format !== 'ts' && opts.format !== 'fmp4') {
  console.error(`Error: --format must be "ts" or "fmp4", got "${opts.format}"`);
  process.exit(1);
}
```

### Path Safety
```typescript
// Validate path doesn't escape output directory
if (!path.resolve(qualityDir).startsWith(path.resolve(outputDir) + path.sep)) {
  throw new Error(`Preset name causes path traversal: ${preset.name}`);
}
```

### FFmpeg Integration
```typescript
// Use fluent-ffmpeg API (safe parameter passing)
cmd.outputOption(['-hls_segment_filename', segmentPattern]);  // Array form handles spaces

// Avoid shell injection
cmd.on('error', (err: Error) => reject(new Error(`FFmpeg encode failed: ${err.message}`)));
```

## Code Review Checklist

Before merging, verify:

- [ ] Functions have type annotations (parameters and return)
- [ ] Interfaces documented with JSDoc comments
- [ ] Error handling includes context (what failed, why)
- [ ] File size ≤150 lines (modularization rule)
- [ ] No unused imports or variables
- [ ] Tests added/updated for new code
- [ ] Test names describe expected behavior
- [ ] No hardcoded paths or constants (use config)
- [ ] Security guards in place (validation, path safety)
- [ ] `npm run lint` and `npm run test` pass
- [ ] Commit message follows conventional format

## Refactoring Guidelines

### When to Modularize
- File exceeds 150 lines
- Function exceeds 50 lines
- Multiple concerns in single module
- Reusable logic identified

### How to Modularize
1. Identify logical boundaries (single responsibility)
2. Extract to new file with kebab-case name
3. Export public interfaces clearly
4. Update imports in dependent modules
5. Run tests to verify behavior preserved
6. Update documentation if exposed API changes

### Example: Hypothetical ffmpeg-error module
```typescript
// ffmpeg-error.ts
export class FFmpegError extends Error {
  constructor(preset: string, message: string) {
    super(`FFmpeg encode failed [${preset}]: ${message}`);
  }
}

// ffmpeg-wrapper.ts
import { FFmpegError } from './ffmpeg-error.js';

cmd.on('error', (err: Error) => reject(new FFmpegError(preset.name, err.message)));
```

## Version & Changelog

### Semantic Versioning
- **MAJOR:** Breaking changes to CLI options or output format
- **MINOR:** New features (new quality preset, new segment format)
- **PATCH:** Bug fixes, documentation updates

### Current Version
- **0.1.0** - Initial MVP release

### Changelog Format
```markdown
## [0.1.0] - 2024-02-22
### Added
- Initial CLI implementation with quality ladder support
- Master.m3u8 playlist generation
- Support for ts and fmp4 segment formats

### Fixed
- Path traversal vulnerability in preset naming

### Changed
- Quality preset bitrates aligned with industry standards
```
