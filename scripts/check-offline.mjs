import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN_PATTERNS = [
  /@google\/genai/gi,
  /generativelanguage\.googleapis\.com/gi,
  /GEMINI_API_KEY/g,
];

const URL_REGEX = /https?:\/\/[^\s"'`)<>]+/gi;
const ALLOWED_URL_PREFIXES = [
  'http://www.w3.org/2000/svg',
  'http://www.w3.org/1999/xlink',
  'http://www.w3.org/XML/1998/namespace',
  'http://www.w3.org/1998/Math/MathML',
  'https://react.dev/errors/',
  'https://tailwindcss.com',
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|js|mjs|html|css|json|svg|webmanifest)$/i.test(entry.name)) out.push(full);
  }
  return out;
}

const dirsToScan = ['src', 'dist'].filter((d) => fs.existsSync(d));
const files = dirsToScan.flatMap((d) => walk(d));
if (fs.existsSync('index.html')) files.push('index.html');

const errors = [];
for (const file of files) {
  const content = fs.readFileSync(file, 'utf-8');
  for (const pat of FORBIDDEN_PATTERNS) {
    if (pat.test(content)) {
      errors.push(`${file}: matched forbidden pattern ${pat}`);
    }
  }
  const urls = content.match(URL_REGEX) || [];
  const isWorkboxBundle = /^dist[\\/]workbox-.*\.js$/.test(file);
  for (const url of urls) {
    const allowed =
      ALLOWED_URL_PREFIXES.some((prefix) => url.startsWith(prefix)) ||
      (isWorkboxBundle && url.startsWith('https://bit.ly/wb-'));
    if (!allowed) {
      errors.push(`${file}: external URL found -> ${url}`);
    }
  }
}

if (errors.length > 0) {
  console.error('Offline check FAILED:\n' + errors.join('\n'));
  process.exit(1);
}
console.log(`Offline check PASSED (${files.length} files scanned, 0 external URLs or AI APIs).`);
