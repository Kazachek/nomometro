import { describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { ANALYTICS_ORIGIN, build, collect, contentSecurityPolicy, inlineScriptHashes, refsIn, SITE_URL } from '../../scripts/build.js';

describe('collect', () => {
  it('follows the page: HTML, its styles and modules, every module they import, pictures from CSS and HTML', async () => {
    const files = await collect();
    for (const file of ['index.html', 'style.css', 'modern-normalize.css', 'script.js', 'tempo.js',
      'state.js', 'scheduler.js', 'audio.js', 'img/Checkmark-icon.svg', 'img/Kyrylo-Kazachek.jpg']) {
      expect(files).toContain(file);
    }
  });

  it('takes the icons, the manifest with its icons and the social card', async () => {
    const files = await collect();
    for (const file of ['img/favicon-day.svg', 'img/favicon-night.svg', 'img/favicon.ico', 'img/apple-touch-icon.png', 'manifest.webmanifest',
      'img/icon-192.png', 'img/icon-512.png', 'img/social-card.png']) {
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
      const rules = await readFile(join(out, '.htaccess'), 'utf8');
      expect(rules).not.toMatch(/X-Robots-Tag/); // з 1.0.0 пошуковики бачать метроном
      expect(rules).toMatch(/Content-Security-Policy "default-src 'self'; script-src 'self' 'sha256-/);
      expect(rules).not.toContain('__CONTENT_SECURITY_POLICY__');
      expect(rules).toMatch(/X-Content-Type-Options "nosniff"/);
    } finally {
      await rm(out, { recursive: true, force: true });
    }
  });
});

describe('contentSecurityPolicy', () => {
  it('allows an inline script only by the hash of its exact text; scripts with src are not hashed', () => {
    const html = '<script>let a = 1;</script><script type="module" src="script.js"></script><script>\n  b();\n</script>';
    const hash = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;
    expect(inlineScriptHashes(html)).toEqual([hash('let a = 1;'), hash('\n  b();\n')]);
  });

  it('lets the page load only its own files and never inline code without a hash', () => {
    const csp = contentSecurityPolicy('<script>x()</script>');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval/);
    // єдиний чужий сервер — аналітика, і лише щоб надсилати їй події
    expect(csp.split('; ').filter((directive) => /https?:/.test(directive))).toEqual([`connect-src 'self' ${ANALYTICS_ORIGIN}`]);
  });

  it('allows the very server the tracker sends to (checked again whenever umami.js is updated)', async () => {
    const tracker = await readFile(new URL('../../umami.js', import.meta.url), 'utf8');
    expect(tracker).toContain(`"${ANALYTICS_ORIGIN}"`);
  });
});

describe('index.html', () => {
  it('lets the analytics tracker count only on the real site and not those who ask not to be tracked', async () => {
    const html = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
    const tag = html.match(/<script [^>]*src="umami\.js"[^>]*>/)?.[0];
    expect(tag).toContain('data-domains="kazachek.me,www.kazachek.me"');
    expect(tag).toContain('data-do-not-track="true"');
    expect(tag).toMatch(/data-website-id="[0-9a-f-]{36}"/);
  });

  it('names the address it is deployed to as canonical, over https', async () => {
    const html = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
    expect(html).toContain(`<link rel="canonical" href="${SITE_URL}" />`);
  });

  it('gives social networks a title, a description and a card by its full address', async () => {
    const html = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
    const meta = (key) => html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]+)"`))?.[1];
    expect(meta('og:title')).toBe('Nomometro — a simple metronome');
    expect(meta('og:description')).toBeTruthy();
    expect(meta('og:url')).toBe(SITE_URL);
    expect(meta('og:image')).toBe(`${SITE_URL}img/social-card.png`);
    expect(meta('twitter:card')).toBe('summary_large_image');
  });
});

describe('refsIn', () => {
  it('finds links in HTML with either quotes, and every candidate of srcset', () => {
    const html = `<link href="a.css"><script src='b.js'></script><img srcset="c.png 1x, d.png 2x">`;
    expect(refsIn('index.html', html)).toEqual(['a.css', 'b.js', 'c.png', 'd.png']);
  });

  it('finds imports with any quotes, dynamic imports and new URL(…, import.meta.url)', () => {
    const js = `import a from './a.js'; import "./b.js"; const c = await import(\`./c.js\`); new URL('./d.wav', import.meta.url);`;
    expect(refsIn('x.js', js)).toEqual(['./a.js', './b.js', './c.js', './d.wav']);
  });

  it('takes the social card from its full address on this site, not from other sites', () => {
    const html = `<meta property="og:image" content="${SITE_URL}img/card.png" /><meta name="twitter:image" content='https://example.com/x.png'>`;
    expect(refsIn('index.html', html)).toEqual(['img/card.png']);
  });

  it('finds the icons of a web app manifest', () => {
    const manifest = JSON.stringify({ icons: [{ src: 'img/a.png' }, { src: 'img/b.png' }] });
    expect(refsIn('manifest.webmanifest', manifest)).toEqual(['img/a.png', 'img/b.png']);
  });

  it('skips url() inside CSS comments', () => {
    expect(refsIn('x.css', '/* url(old.svg) */ a { mask: url("img/new.svg") }')).toEqual(['img/new.svg']);
  });
});

// номер версії: у index.html — заглушка, збирання й локальний сервер підставляють version з package.json
describe('withVersion', () => {
  it('puts the version in every placeholder', async () => {
    const { withVersion, VERSION_PLACEHOLDER } = await import('../../scripts/build.js');
    expect(withVersion(`v${VERSION_PLACEHOLDER} and (v${VERSION_PLACEHOLDER})`, '1.2.3')).toBe('v1.2.3 and (v1.2.3)');
  });

  it('reads the version from package.json', async () => {
    const { packageVersion } = await import('../../scripts/build.js');
    const { readFile } = await import('node:fs/promises');
    const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
    expect(await packageVersion()).toBe(version);
  });
});
