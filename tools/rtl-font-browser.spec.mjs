import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const tools = process.env.HYALO_BROWSER_TOOLS;
assert.ok(tools, 'Set HYALO_BROWSER_TOOLS to a directory containing Playwright');
const require = createRequire(join(tools, 'package.json'));
const { chromium, firefox, webkit } = require('playwright');
const source = new URL('../projects/hyalo/styles/', import.meta.url);
const original = fileURLToPath(new URL('fonts/vazirmatn.woff2', source));
const derivative = fileURLToPath(new URL('fonts/hyalo-arabic.woff2', source));
const css = await readFile(new URL('parts/tokens.css', source), 'utf8');
const face = css.match(/@font-face\s*\{[^}]+\}/)?.[0];
assert.ok(face, 'Expected Hyalo font face');
assert.match(face, /font-family:\s*'Vazirmatn'/);
assert.match(face, /hyalo-arabic\.woff2/);
const originalFace = face
  .replace("'Vazirmatn'", 'Original')
  .replace(/url\([^)]+\)/, "url('/original.woff2')");
const subsetFace = face
  .replace("'Vazirmatn'", 'Subset')
  .replace(/url\([^)]+\)/, "url('/subset.woff2')");
const html = `<!doctype html><meta charset="utf-8"><style>${originalFace}${subsetFace}</style><main></main>`;
const cases = [
  'سلام دنیا، امروز برای مدیریت کارها آماده‌ایم.',
  'می‌روم، نمی‌توانم، برنامه‌ریزیِ دقیق، ویژگی‌ها',
  'پژوهش‌گر گچ‌پژوه، ژاله، چالش‌ها، کیک',
  'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
  'العَرَبِيَّةُ الفُصْحَى، لَا، مُحَمَّدٌ',
  'آزادی، همکاری، ۱۲۳۴۵۶۷۸۹۰ و ١٢٣٤٥٦٧٨٩٠',
  'اردو: پاکستان، ٹھیک ہے، گھڑی، کیا ہوا؟',
  'ایران 2026 – Hyalo v1 / رابط کاربری',
  '﷽ سلام\u200cدنیا\u200d؛ فارسی، عربی، هٔ',
];

for (const [engine, browserType] of Object.entries({ chromium, firefox, webkit })) {
  test(
    `${engine}: subset preserves real shaping and visual output`,
    { timeout: 120_000 },
    async () => {
      const server = createServer(async (req, res) => {
        if (req.url === '/') {
          res.setHeader('content-type', 'text/html');
          res.end(html);
          return;
        }
        const path =
          req.url === '/original.woff2'
            ? original
            : req.url === '/subset.woff2'
              ? derivative
              : null;
        if (!path) {
          res.writeHead(404).end();
          return;
        }
        const bytes = await readFile(path);
        res.setHeader('content-type', 'font/woff2');
        res.setHeader('content-length', bytes.length);
        res.end(bytes);
      }).listen(0, '127.0.0.1');
      await once(server, 'listening');
      const origin = 'http://127.0.0.1:' + server.address().port;
      let browser;
      try {
        const executablePath =
          engine === 'chromium' ? process.env.HYALO_CHROMIUM_EXECUTABLE : undefined;
        browser = await browserType.launch({
          headless: true,
          ...(engine === 'chromium'
            ? executablePath
              ? { executablePath }
              : { channel: 'chromium' }
            : {}),
        });
        const page = await browser.newPage({
          viewport: { width: 1024, height: 900 },
          colorScheme: 'dark',
          reducedMotion: 'reduce',
        });
        const requests = [];
        page.on('response', (r) => {
          if (r.url().endsWith('.woff2'))
            requests.push({ url: r.url(), bytes: Number(r.headers()['content-length']) });
        });
        await page.goto(origin + '/');
        await page.evaluate(() => {
          document.querySelector('main').innerHTML =
            '<p style="font:400 32px Original">Latin only</p><p style="font:400 32px Subset">Latin only</p>';
        });
        await page.evaluate(() => document.fonts.ready);
        assert.equal(requests.length, 0, 'Latin-only page should not request either font');
        const comparisons = await page.evaluate(async (samples) => {
          const output = [];
          await Promise.all([
            document.fonts.load('400 24px Original', 'سلام'),
            document.fonts.load('400 24px Subset', 'سلام'),
          ]);
          const ctx = document
            .createElement('canvas')
            .getContext('2d', { willReadFrequently: true });
          ctx.canvas.width = 1050;
          ctx.canvas.height = 100;
          ctx.direction = 'rtl';
          ctx.textAlign = 'right';
          for (const lang of ['fa', 'ar', 'ur']) {
            ctx.lang = lang;
            for (const weight of [100, 300, 400, 500, 700, 900])
              for (const size of [16, 24, 36])
                for (const text of samples) {
                  const render = (family) => {
                    ctx.clearRect(0, 0, 1050, 100);
                    ctx.font = `${weight} ${size}px ${family},Arial`;
                    ctx.fillStyle = 'black';
                    const met = ctx.measureText(text);
                    ctx.fillText(text, 1040, 65);
                    return {
                      width: met.width,
                      left: met.actualBoundingBoxLeft,
                      right: met.actualBoundingBoxRight,
                      asc: met.actualBoundingBoxAscent,
                      desc: met.actualBoundingBoxDescent,
                      pixels: ctx.getImageData(0, 0, 1050, 100).data,
                    };
                  };
                  const a = render('Original'),
                    b = render('Subset');
                  let delta = 0;
                  for (let i = 0; i < a.pixels.length; i++)
                    if (a.pixels[i] !== b.pixels[i]) delta++;
                  output.push({
                    lang,
                    weight,
                    size,
                    text,
                    metricDelta: Math.max(
                      ...['width', 'left', 'right', 'asc', 'desc'].map((k) =>
                        Math.abs(a[k] - b[k]),
                      ),
                    ),
                    pixelsDifferent: delta,
                  });
                }
          }
          return output;
        }, cases);
        assert.equal(comparisons.length, 486);
        const mismatches = comparisons.filter(
          (x) => x.metricDelta !== 0 || x.pixelsDifferent !== 0,
        );
        assert.deepEqual(mismatches, [], 'Rendered metrics and pixels must remain identical');
        const originalBytes = requests.find((r) => r.url.endsWith('/original.woff2'))?.bytes;
        const subsetBytes = requests.find((r) => r.url.endsWith('/subset.woff2'))?.bytes;
        assert.ok(
          originalBytes && subsetBytes && subsetBytes < originalBytes * 0.5,
          'Expected >50% RTL font transfer savings',
        );
        console.log(
          `${engine}: ${comparisons.length} pixel-identical cases; ${originalBytes} → ${subsetBytes} bytes.`,
        );
      } finally {
        await browser?.close();
        server.close();
      }
    },
  );
}
