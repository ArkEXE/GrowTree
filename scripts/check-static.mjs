import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const basePath = (process.env.GROWTREE_BASE_PATH ?? '').replace(/\/+$/, '');
const html = readFileSync('out/index.html', 'utf8');
const assets = [...html.matchAll(/(?:src|href)="([^"]*\/_next\/[^"]+)"/g)]
  .map(([, url]) => url);
assert.match(html, /<h1>Farm overview<\/h1>/);
assert.ok(assets.length > 0, 'The static dashboard should reference built JavaScript and CSS.');
for (const url of assets) {
  assert.ok(url.startsWith(basePath + '/_next/'), 'Incorrect deployment path for ' + url);
  const path = url.slice(basePath.length + 1).split('?')[0];
  assert.ok(existsSync(join('out', path)), 'Missing exported asset ' + path);
}
assert.ok(!existsSync('out/api/workspace'), 'Static deployments must not contain the old workspace API.');
console.log('Static dashboard and ' + assets.length + ' asset references verified at ' + (basePath || '/') + '.');
