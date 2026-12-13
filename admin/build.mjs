import { copyFile, mkdir } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('admin/dist', { recursive: true });
await build({ entryPoints: ['admin/main.ts'], bundle: true, format: 'esm', minify: true, outfile: 'admin/dist/main.js' });
await copyFile('admin/index.html', 'admin/dist/index.html');
await copyFile('admin/style.css', 'admin/dist/style.css');
