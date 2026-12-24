import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

function listFiles(dir, base = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full, rel));
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

/** Deterministic build metadata shared by Vite (runtime constants) and the post-build version.json writer. */
export function getVersionInfo(root) {
  const source = JSON.parse(fs.readFileSync(path.join(root, 'app-version.json'), 'utf8'));
  const frontendFiles = [
    'index.html',
    'app-version.json',
    ...listFiles(path.join(root, 'src')).map((f) => `src/${f}`),
  ].sort();
  const frontendHasher = crypto.createHash('sha256');
  for (const rel of frontendFiles) {
    frontendHasher.update(rel);
    frontendHasher.update('\0');
    frontendHasher.update(fs.readFileSync(path.join(root, rel)));
    frontendHasher.update('\0');
  }
  const frontendHash = frontendHasher.digest('hex').slice(0, 16);
  const dataHash = crypto
    .createHash('sha256')
    .update(fs.readFileSync(path.join(root, 'public', 'data', 'nba2k27.json')))
    .digest('hex')
    .slice(0, 16);
  const version = String(source.version || '0.0.0');
  const frontendVersion = String(source.frontendVersion || version);
  const dataVersion = String(source.dataVersion || version);
  const buildId = `${version}-${frontendHash.slice(0, 8)}-${dataHash.slice(0, 8)}`;
  return {
    version,
    frontendVersion,
    dataVersion,
    frontendHash,
    dataHash,
    buildId,
    updatedAt: source.updatedAt || '',
    notes: source.notes || '',
  };
}
