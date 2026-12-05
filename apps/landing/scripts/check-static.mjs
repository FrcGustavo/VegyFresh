import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { URL } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const html = await readFile(new URL('index.html', dist), 'utf8');
const stylesheets = [...html.matchAll(/<link rel="stylesheet" href="(\/assets\/[^"]+\.css)"/g)];
assert.ok(stylesheets.length, 'The prerendered page must reference a compiled stylesheet.');

for (const [, href] of stylesheets) {
  const css = await readFile(new URL(href.slice(1), dist), 'utf8');
  assert.match(css, /\.sr-only\s*\{/, 'The published stylesheet must contain Tailwind utilities.');
}

assert.match(html, /<script[^>]+src="\/reparto\.js"/, 'The prerendered page must load the delivery animation.');
await readFile(new URL('reparto.js', dist));
