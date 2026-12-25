import { parseGIF, decompressFrames } from 'gifuct-js';

const MAX_GIF_FRAMES = 120;
const MAX_VIDEO_SECONDS = 6;

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function copyCanvas(source) {
  const canvas = makeCanvas(source.width, source.height);
  canvas.getContext('2d').drawImage(source, 0, 0);
  return canvas;
}

function sniffKind(bytes, mime = '') {
  if (bytes.length >= 6) {
    const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5]);
    if (sig === 'GIF87a' || sig === 'GIF89a') return 'gif';
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image';
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image';
  }
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return 'video';
  }
  if (bytes.length >= 8) {
    const box = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    if (box === 'ftyp') return 'video';
  }
  if (mime.includes('gif')) return 'gif';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  return 'unknown';
}

function frameClip({ label, kind, frames, delays }) {
  const durationMs = delays.reduce((sum, d) => sum + d, 0) || 100;
  const canvas = frames[0];
  return {
    label,
    kind,
    width: canvas.width,
    height: canvas.height,
    durationMs,
    frameCount: frames.length,
    getFrame(timeMs) {
      if (frames.length === 1) return frames[0];
      let t = ((timeMs % durationMs) + durationMs) % durationMs;
      for (let i = 0; i < frames.length; i += 1) {
        t -= delays[i];
        if (t < 0) return frames[i];
      }
      return frames[frames.length - 1];
    },
  };
}

function decodeGif(buffer, label) {
  const parsed = parseGIF(buffer);
  const rawFrames = decompressFrames(parsed, true).filter(Boolean);
  if (!rawFrames.length) throw new Error('That GIF has no frames DualSticker can read.');

  const width = parsed.lsd?.width || rawFrames[0].dims.width;
  const height = parsed.lsd?.height || rawFrames[0].dims.height;
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const patchCanvas = makeCanvas(1, 1);
  const patchCtx = patchCanvas.getContext('2d');

  const frames = [];
  const delays = [];
  let lastDisposal = 0;
  let lastDims = null;
  let restore = null;

  const limit = Math.min(rawFrames.length, MAX_GIF_FRAMES);
  for (let i = 0; i < limit; i += 1) {
    const frame = rawFrames[i];
    if (lastDisposal === 2 && lastDims) {
      ctx.clearRect(lastDims.left, lastDims.top, lastDims.width, lastDims.height);
    } else if (lastDisposal === 3 && restore) {
      ctx.putImageData(restore, 0, 0);
    }

    if (frame.disposalType === 3) {
      restore = ctx.getImageData(0, 0, width, height);
    }

    patchCanvas.width = frame.dims.width;
    patchCanvas.height = frame.dims.height;
    const imageData = patchCtx.createImageData(frame.dims.width, frame.dims.height);
    imageData.data.set(frame.patch);
    patchCtx.putImageData(imageData, 0, 0);
    ctx.drawImage(patchCanvas, frame.dims.left, frame.dims.top);

    frames.push(copyCanvas(canvas));
    delays.push(Math.max(20, frame.delay || 100));
    lastDisposal = frame.disposalType || 0;
    lastDims = frame.dims;
  }

  return frameClip({ label, kind: 'gif', frames, delays });
}

function loadImageElement(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode that image.'));
    img.src = url;
  });
}

async function decodeImage(blob, label) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImageElement(url);
    const canvas = makeCanvas(img.naturalWidth || img.width, img.naturalHeight || img.height);
    canvas.getContext('2d').drawImage(img, 0, 0);
    return frameClip({ label, kind: 'image', frames: [canvas], delays: [1000] });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function waitFor(el, event, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error('Timed out while reading that clip.'));
    }, timeout);
    const onOk = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('Could not decode that video clip.'));
    };
    const cleanup = () => {
      clearTimeout(timer);
      el.removeEventListener(event, onOk);
      el.removeEventListener('error', onErr);
    };
    el.addEventListener(event, onOk, { once: true });
    el.addEventListener('error', onErr, { once: true });
  });
}

async function seekVideo(video, time) {
  if (Math.abs(video.currentTime - time) < 0.001) return;
  const pending = waitFor(video, 'seeked', 5000);
  video.currentTime = time;
  await pending;
}

async function decodeVideo(blob, label, fps) {
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.appendChild(video);
  video.src = url;

  try {
    await waitFor(video, 'loadeddata', 10000);
    try {
      await video.play();
      video.pause();
    } catch {
      // Autoplay unlock is best-effort; seeking still works in most browsers.
    }

    let duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) duration = 2;
    duration = Math.min(duration, MAX_VIDEO_SECONDS);
    const count = Math.max(1, Math.round(duration * fps));
    const width = video.videoWidth || 320;
    const height = video.videoHeight || 240;
    const frames = [];
    const delays = [];
    const delay = Math.round(1000 / fps);

    for (let i = 0; i < count; i += 1) {
      const t = Math.min(duration - 0.001, (i / count) * duration);
      await seekVideo(video, Math.max(0, t));
      const canvas = makeCanvas(width, height);
      canvas.getContext('2d').drawImage(video, 0, 0, width, height);
      frames.push(canvas);
      delays.push(delay);
    }

    return frameClip({ label, kind: 'video', frames, delays });
  } finally {
    video.removeAttribute('src');
    video.load();
    video.remove();
    URL.revokeObjectURL(url);
  }
}

export async function clipFromBlob(blob, label, { fps = 12 } = {}) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const kind = sniffKind(bytes, blob.type || '');

  if (kind === 'gif') {
    try {
      return decodeGif(buffer, label);
    } catch (err) {
      try {
        return await decodeImage(blob, label);
      } catch {
        throw err;
      }
    }
  }
  if (kind === 'image') return decodeImage(blob, label);
  if (kind === 'video') return decodeVideo(blob, label, fps);
  throw new Error('Drop a GIF, PNG, JPG, WebP, MP4, WebM, or MOV clip.');
}

export async function clipFromFile(file, opts) {
  return clipFromBlob(file, file.name || 'Uploaded clip', opts);
}

export async function clipFromUrl(url, opts) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('Paste a full http(s) link to a GIF, image, or video.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Paste a full http(s) link to a GIF, image, or video.');
  }

  let response;
  try {
    response = await fetch(parsed.href, { mode: 'cors', credentials: 'omit' });
  } catch {
    throw new Error(
      'This host blocked the browser from downloading the file (CORS). Save the GIF or clip, then drop the file here.',
    );
  }
  if (!response.ok) {
    throw new Error(`The host returned ${response.status}. Try dropping the file instead.`);
  }
  const blob = await response.blob();
  if ((blob.type || '').includes('text/html')) {
    throw new Error('That link returned a web page, not a media file. Use a direct GIF/MP4/image URL.');
  }
  const name = parsed.pathname.split('/').filter(Boolean).pop() || 'Remote clip';
  return clipFromBlob(blob, name, opts);
}
