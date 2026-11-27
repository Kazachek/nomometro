import { describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, collect } from '../../scripts/build.js';

describe('collect', () => {
  it('follows the page: HTML, its styles and modules, every module they import, pictures from CSS and HTML', async () => {
    const files = await collect();
    for (const file of ['index.html', 'style.css', 'modern-normalize.css', 'script.js', 'tempo.js',
      'state.js', 'scheduler.js', 'audio.js', 'img/Checkmark-icon.svg', 'img/Kyrylo-Kazachek.jpg']) {
      expect(files).toContain(file);
    }
  });

  it('leaves the rest of the repository out', async () => {
    const files = await collect();
    expect(files.filter((f) => /^(tests|scripts|node_modules)\/|\.md$|^package|config\.js$/.test(f))).toEqual([]);
  });
});

describe('build', () => {
  it('copies the site and adds .htaccess that keeps the test site out of search', async () => {
    const out = await mkdtemp(join(tmpdir(), 'nomometro-dist-'));
    try {
      const files = await build(out);
      const top = await readdir(out);
      expect(top).toContain('.htaccess');
      expect(top).toContain('index.html');
      expect(await readFile(join(out, 'img/Checkmark-icon.svg'))).toBeTruthy();
      expect(files.length).toBeGreaterThan(0);
      expect(await readFile(join(out, '.htaccess'), 'utf8')).toMatch(/X-Robots-Tag "noindex/);
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  });
});
