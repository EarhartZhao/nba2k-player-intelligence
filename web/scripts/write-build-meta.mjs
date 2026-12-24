import fs from 'node:fs';
import path from 'node:path';
import { getVersionInfo } from './version-utils.mjs';

const root = process.cwd();
const info = getVersionInfo(root);
const manifest = { ...info, builtAt: new Date().toISOString() };
const outFile = path.join(root, 'dist', 'version.json');
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`version.json written: v${manifest.version} · build ${manifest.buildId}`);
