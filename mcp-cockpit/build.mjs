// Fabrique le paquet Claude Desktop : node build.mjs  → dist/cockpit-coordo.mcpb
import { build } from 'esbuild';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
fs.rmSync('paquet', { recursive: true, force: true });
fs.mkdirSync('paquet/server', { recursive: true });
await build({ entryPoints: ['src/index.js'], bundle: true, platform: 'node', format: 'esm', target: 'node18', outfile: 'paquet/server/index.mjs',
  banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, legalComments: 'none', logLevel: 'warning' });
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const man = JSON.parse(fs.readFileSync('manifest.json', 'utf8')); man.version = pkg.version;
fs.writeFileSync('paquet/manifest.json', JSON.stringify(man, null, 2));
fs.copyFileSync('../icons/icone-512.png', 'paquet/icon.png');
fs.mkdirSync('dist', { recursive: true });
execSync('npx mcpb validate paquet/manifest.json', { stdio: 'inherit' });
execSync('npx mcpb pack paquet dist/cockpit-coordo.mcpb', { stdio: 'inherit' });
