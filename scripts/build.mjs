// Builds the page with Vite and the Electron files with esbuild.
import { build } from 'esbuild';
import { build as vite } from 'vite';
import { cpSync, existsSync } from 'node:fs';

await vite({ logLevel: 'warn' });
for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  const from = `node_modules/pdfjs-dist/${dir}`;
  if (existsSync(from)) cpSync(from, `dist/pdfjs/${dir}`, { recursive: true });
}
for (const name of ['main', 'preload']) {
  await build({
    entryPoints: [`electron/${name}.ts`], outfile: `dist-electron/${name}.cjs`,
    bundle: true, platform: 'node', format: 'cjs', target: 'node24', external: ['electron'], logLevel: 'warning',
  });
}
