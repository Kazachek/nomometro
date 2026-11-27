// Збирає сайт у dist/ — лише те, що справді потрібне сторінці.
// Починає з index.html і йде за посиланнями: href/src у HTML, url() у CSS, import у JS.
// Тож новий модуль чи картинка потраплять у збірку самі, а тести, PLAN.md, CLAUDE.md
// й решта репозиторію — ні. Посилання на файл, якого немає, валить збирання.
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

// на сервері поруч зі сторінкою: заборона індексації на час тестування й свіжі файли після кожного випуску
const htaccess = join(root, 'scripts', 'deploy.htaccess');

const isExternal = (ref) => /^([a-z]+:|\/\/|#)/i.test(ref);

function refsIn(file, text) {
  if (file.endsWith('.html')) {
    return [...text.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  }
  if (file.endsWith('.css')) {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, '');
    return [...code.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1]);
  }
  if (file.endsWith('.js')) {
    return [...text.matchAll(/\b(?:from|import)\s*\(?\s*'([^']+)'/g)].map((m) => m[1]);
  }
  return [];
}

// усі файли, потрібні сторінці, — шляхи відносно кореня репозиторію
export async function collect(entry = 'index.html') {
  const found = new Set();
  const queue = [entry];
  while (queue.length) {
    const file = queue.shift();
    if (found.has(file)) continue;
    let text;
    try {
      text = await readFile(join(root, file), /\.(html|css|js)$/.test(file) ? 'utf8' : undefined);
    } catch {
      throw new Error(`Немає файлу ${file}, на який посилається сторінка`);
    }
    found.add(file);
    for (const ref of refsIn(file, typeof text === 'string' ? text : '')) {
      if (isExternal(ref)) continue;
      const path = normalize(join(dirname(file), ref.split(/[?#]/)[0]));
      if (path.startsWith('..') || path.startsWith(sep)) throw new Error(`${file}: посилання ${ref} виходить за межі сайту`);
      queue.push(path.split(sep).join('/'));
    }
  }
  return [...found].sort();
}

export async function build(out = join(root, 'dist')) {
  const files = await collect();
  await rm(out, { recursive: true, force: true });
  for (const file of files) {
    await mkdir(dirname(join(out, file)), { recursive: true });
    await copyFile(join(root, file), join(out, file));
  }
  await writeFile(join(out, '.htaccess'), await readFile(htaccess));
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2] ? join(process.cwd(), process.argv[2]) : undefined;
  const files = await build(out);
  console.log(`dist: ${files.length} файлів + .htaccess\n  ${files.join('\n  ')}`);
}
