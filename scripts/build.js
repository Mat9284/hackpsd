import { build } from 'esbuild';
import { mkdir } from 'fs/promises';

async function runBuild() {
  // Create dist directory if it doesn't exist
  await mkdir('dist', { recursive: true });

  // Build the CLI
  await build({
    entryPoints: ['src/cli.ts'],
    bundle: true,
    platform: 'node',
    target: 'node16',
    outfile: 'dist/cli.js',
    format: 'esm',
    external: [
      // External packages with native dependencies
      'canvas',
      // Node.js built-ins
      'fs',
      'fs/promises',
      'path',
      'stream',
      'gm',
      // Any other native modules you're using
    ],
    loader: {
      '.node': 'file',
    },
  });

  console.log('Build completed successfully!');
}

runBuild().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
}); 