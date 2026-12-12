// Copies the web app into www/ so it ships inside the iPhone app.
// Run from ios-app/:  node build-www.mjs
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = join(here, '..', 'albumquest');
const out = join(here, 'www');

if (!existsSync(join(src, 'index.html'))) {
  console.error('Could not find ../albumquest/index.html');
  process.exit(1);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(src, out, { recursive: true });
// the shared closet (outfits) lives at the root of the website
cpSync(join(here, '..', 'closet.js'), join(out, 'closet.js'));
console.log('Copied Album Quest into ios-app/www');
