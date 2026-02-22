import { Command } from 'commander';
import { existsSync } from 'fs';
import { convert } from './converter.js';

const program = new Command();

program
  .name('vid2hls')
  .description('Convert video files to HLS (m3u8) streaming format with multi-quality ladder support')
  .version('0.1.0')
  .requiredOption('-i, --input <file>', 'input video file path')
  .requiredOption('-o, --output <dir>', 'output directory for HLS files')
  .option(
    '-q, --qualities <list>',
    'comma-separated quality heights to encode (e.g. 360,720,1080). Default: all (360,480,720,1080)'
  )
  .option(
    '-s, --segment-duration <seconds>',
    'HLS segment duration in seconds',
    '6'
  )
  .option(
    '--format <ts|fmp4>',
    'HLS segment format: ts (MPEG-TS, legacy) or fmp4 (fragmented MP4, modern)',
    'ts'
  )
  .option('--no-master', 'skip generating master.m3u8 playlist')
  .option('-v, --verbose', 'show detailed FFmpeg output and progress')
  .action(async (opts) => {
    // Validate input file exists
    if (!existsSync(opts.input)) {
      console.error(`Error: input file not found: ${opts.input}`);
      process.exit(1);
    }

    // Validate segment format
    if (opts.format !== 'ts' && opts.format !== 'fmp4') {
      console.error(`Error: --format must be "ts" or "fmp4", got "${opts.format}"`);
      process.exit(1);
    }

    const segmentDuration = parseInt(opts.segmentDuration, 10);
    if (isNaN(segmentDuration) || segmentDuration < 1 || segmentDuration > 60) {
      console.error('Error: --segment-duration must be an integer between 1 and 60');
      process.exit(1);
    }

    try {
      const result = await convert({
        input: opts.input,
        output: opts.output,
        qualities: opts.qualities,
        segmentDuration,
        segmentFormat: opts.format as 'ts' | 'fmp4',
        master: opts.master,
        verbose: opts.verbose ?? false,
      });

      // Print summary to stdout (stderr used for progress throughout)
      console.log('\nDone!');
      console.log(`Output directory : ${result.outputDir}`);
      console.log(`Qualities encoded: ${result.qualitiesEncoded.join(', ')}`);
      if (result.skippedQualities.length > 0) {
        console.log(`Skipped (upscale): ${result.skippedQualities.join(', ')}`);
      }
      if (result.masterPlaylist) {
        console.log(`Master playlist  : ${result.masterPlaylist}`);
      }
    } catch (err) {
      console.error(`Error: ${(err as Error).message}`);
      process.exit(1);
    }
  });

program.parse();
