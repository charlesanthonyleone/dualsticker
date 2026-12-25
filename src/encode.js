import { GIFEncoder, quantize, applyPalette } from 'gifenc';

function yieldToUi() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function subsampleFrames(frames, stride = 8) {
  const chunks = [];
  const picks = [0, Math.floor(frames.length / 2), frames.length - 1].filter(
    (v, i, arr) => arr.indexOf(v) === i,
  );
  for (const idx of picks) {
    const { data } = frames[idx];
    for (let i = 0; i < data.length; i += 4 * stride) {
      chunks.push(data[i], data[i + 1], data[i + 2], data[i + 3]);
    }
  }
  return new Uint8Array(chunks);
}

function buildPalette(sample, maxColors) {
  const opaque = [];
  for (let i = 0; i < sample.length; i += 4) {
    if (sample[i + 3] >= 128) {
      opaque.push(sample[i], sample[i + 1], sample[i + 2], 255);
    }
  }
  const src = opaque.length ? new Uint8Array(opaque) : sample;
  const colors = Math.max(2, Math.min(255, maxColors - 1));
  const palette = quantize(src, colors, { format: 'rgb565' });
  palette.unshift([0, 0, 0]);
  return palette;
}

function indexFrame(data, palette) {
  const indexed = applyPalette(data, palette, 'rgb565');
  for (let i = 0, p = 0; i < indexed.length; i += 1, p += 4) {
    if (data[p + 3] < 128) indexed[i] = 0;
    else if (indexed[i] === 0) indexed[i] = 1;
  }
  return indexed;
}

export async function encodeGif(frames, { delay, maxColors = 256, onProgress } = {}) {
  if (!frames.length) throw new Error('No frames to encode.');
  const gif = GIFEncoder();
  const palette = buildPalette(subsampleFrames(frames), maxColors);
  const { width, height } = frames[0];

  for (let i = 0; i < frames.length; i += 1) {
    const indexed = indexFrame(frames[i].data, palette);
    gif.writeFrame(indexed, width, height, {
      palette,
      delay,
      repeat: 0,
      transparent: true,
      transparentIndex: 0,
      dispose: 2,
    });
    onProgress?.((i + 1) / frames.length);
    if (i % 2 === 1) await yieldToUi();
  }

  gif.finish();
  return gif.bytes();
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
