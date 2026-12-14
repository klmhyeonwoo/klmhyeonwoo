import { build } from 'esbuild';
await build({ entryPoints: ['scripts/preview-runtime.js'], bundle: true, minify: true,
  platform: 'browser', target: 'es2020', define: { 'process.env.NODE_ENV': '"production"' },
  outfile: 'public/code-preview.js' });
