import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright-core';
import gifenc from 'gifenc';

const { GIFEncoder, quantize, applyPalette } = gifenc;

const ROOT = new URL('../dist/', import.meta.url);
const PORT = 4179;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.png': 'image/png',
  '.json': 'application/json',
};

function makeSampleGif(color) {
  const width = 80;
  const height = 80;
  const gif = GIFEncoder();
  for (let f = 0; f < 6; f += 1) {
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        const on = (x + f * 6) % 20 < 10;
        data[i] = on ? color[0] : 20;
        data[i + 1] = on ? color[1] : 20;
        data[i + 2] = on ? color[2] : 28;
        data[i + 3] = 255;
      }
    }
    const palette = quantize(data, 16);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, width, height, { palette, delay: 80, repeat: 0 });
  }
  gif.finish();
  return Buffer.from(gif.bytes());
}

async function serveDist() {
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
      let path = decodeURIComponent(url.pathname);
      if (path === '/') path = '/index.html';
      const file = normalize(join(ROOT.pathname, path));
      if (!file.startsWith(ROOT.pathname)) {
        res.writeHead(403);
        res.end();
        return;
      }
      const info = await stat(file);
      if (!info.isFile()) throw new Error('not a file');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));
  return server;
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

async function canvasHasInk(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="preview-canvas"]');
    const ctx = canvas.getContext('2d');
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let lit = 0;
    for (let i = 0; i < data.length; i += 16) {
      if (data[i] + data[i + 1] + data[i + 2] > 40 && data[i + 3] > 0) lit += 1;
    }
    return { width: canvas.width, height: canvas.height, lit };
  });
}

async function exportAndInspect(page) {
  const previousSrc = await page.evaluate(() => document.querySelector('[data-testid="result-img"]')?.src || '');
  await page.click('[data-testid="export-btn"]');
  await page.waitForFunction((prev) => {
    const btn = document.querySelector('[data-testid="export-btn"]');
    const img = document.querySelector('[data-testid="result-img"]');
    const result = document.querySelector('#result');
    return (
      btn &&
      btn.textContent.trim() === 'Export GIF' &&
      result &&
      !result.hidden &&
      img &&
      img.src.startsWith('blob:') &&
      img.src !== prev &&
      img.naturalWidth > 0
    );
  }, previousSrc, { timeout: 30000 });

  const info = await page.evaluate(async () => {
    const img = document.querySelector('[data-testid="result-img"]');
    const badge = document.querySelector('[data-testid="result-badge"]').textContent;
    const res = await fetch(img.src);
    const buf = new Uint8Array(await res.arrayBuffer());
    const magic = String.fromCharCode(buf[0], buf[1], buf[2], buf[3], buf[4], buf[5]);
    return {
      magic,
      bytes: buf.length,
      width: img.naturalWidth,
      height: img.naturalHeight,
      badge,
    };
  });
  return info;
}

async function runViewport(browser, viewport, label) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);

  const ink = await canvasHasInk(page);
  assert(ink.lit > 50, `${label}: preview canvas looks empty (${JSON.stringify(ink)})`);

  const demoExport = await exportAndInspect(page);
  assert(demoExport.magic === 'GIF89a', `${label}: demo export magic ${demoExport.magic}`);
  assert(demoExport.bytes > 1000, `${label}: demo GIF too small (${demoExport.bytes})`);
  assert(demoExport.width === 420 && demoExport.height === 250, `${label}: unexpected demo size`);

  const leftGif = makeSampleGif([255, 90, 120]);
  const rightGif = makeSampleGif([80, 210, 255]);
  await page.setInputFiles('[data-testid="file-left"]', {
    name: 'left.gif',
    mimeType: 'image/gif',
    buffer: leftGif,
  });
  await page.setInputFiles('[data-testid="file-right"]', {
    name: 'right.gif',
    mimeType: 'image/gif',
    buffer: rightGif,
  });
  await page.waitForFunction(() => {
    const left = document.querySelector('[data-status="left"]').textContent;
    const right = document.querySelector('[data-status="right"]').textContent;
    return left.includes('left.gif') && right.includes('right.gif');
  }, null, { timeout: 10000 });

  const uploadExport = await exportAndInspect(page);
  assert(uploadExport.magic === 'GIF89a', `${label}: upload export magic ${uploadExport.magic}`);
  assert(uploadExport.bytes > 1000, `${label}: upload GIF too small`);

  await page.click('[data-testid="style-split"]');
  await page.click('[data-testid="size-square"]');
  await page.click('[data-testid="flip-left"]');
  await page.click('[data-testid="swap"]');
  await page.waitForTimeout(200);
  const squareInk = await canvasHasInk(page);
  assert(squareInk.width === 360 && squareInk.height === 360, `${label}: square toggle failed`);

  assert(errors.length === 0, `${label}: console errors:\n${errors.join('\n')}`);
  await context.close();
  return { label, demoExport, uploadExport };
}

const server = await serveDist();
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  args: ['--no-sandbox', '--disable-gpu'],
});

try {
  const desktop = await runViewport(browser, { width: 1280, height: 800 }, 'desktop');
  const mobile = await runViewport(browser, { width: 390, height: 844 }, 'mobile');
  console.log(JSON.stringify({ ok: true, desktop, mobile }, null, 2));
} finally {
  await browser.close();
  server.close();
}
