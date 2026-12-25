import { createCompositor } from './compose.js';
import { loadPreset, PRESETS } from './demos.js';
import { encodeGif, formatBytes } from './encode.js';
import { clipFromFile, clipFromUrl } from './media.js';

const SPEEDS = [1, 1.5, 2];

const state = {
  left: null,
  right: null,
  style: 'seamless',
  size: 'wide',
  feather: 36,
  duration: 2.4,
  fps: 12,
  panLeft: 0,
  panRight: 0,
  flipLeft: false,
  flipRight: false,
  rounded: true,
  border: true,
  captionLeft: '',
  captionRight: '',
  speedIndex: 0,
  exporting: false,
  resultUrl: null,
};

const compositor = createCompositor();
const preview = document.getElementById('preview');
const previewCtx = preview.getContext('2d');
const exportCanvas = document.createElement('canvas');
const exportCtx = exportCanvas.getContext('2d', { willReadFrequently: true });

function dims() {
  return state.size === 'square' ? { width: 360, height: 360 } : { width: 420, height: 250 };
}

function speed() {
  return SPEEDS[state.speedIndex];
}

function composeOpts() {
  const { width, height } = dims();
  return {
    width,
    height,
    style: state.style,
    feather: state.style === 'split' ? 0 : state.feather,
    rounded: state.rounded,
    border: state.border,
    panLeft: state.panLeft,
    panRight: state.panRight,
    flipLeft: state.flipLeft,
    flipRight: state.flipRight,
    captionLeft: state.captionLeft,
    captionRight: state.captionRight,
  };
}

function renderAt(timeMs, ctx, canvas) {
  const { width, height } = dims();
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const t = timeMs * speed();
  const leftFrame = state.left.getFrame(t);
  const rightFrame = state.right.getFrame(t);
  compositor.render(ctx, leftFrame, rightFrame, composeOpts());
}

function setStatus(side, text) {
  document.querySelector(`[data-status="${side}"]`).textContent = text;
}

function setError(side, message) {
  const el = document.querySelector(`[data-error="${side}"]`);
  if (!message) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.hidden = false;
  el.textContent = message;
}

function applyClip(side, clip) {
  state[side] = clip;
  const frames = clip.frameCount ? ` · ${clip.frameCount} frames` : '';
  setStatus(side, `${clip.label}${frames}`);
  setError(side, '');
}

function loadDemo(id) {
  const { preset, left, right } = loadPreset(id);
  applyClip('left', left);
  applyClip('right', right);
  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.preset === preset.id);
  });
}

function updateReadouts() {
  document.querySelector('[data-readout="feather"]').textContent = `${state.feather}px`;
  document.querySelector('[data-readout="duration"]').textContent = `${state.duration.toFixed(1)}s`;
  document.querySelector('[data-readout="fps"]').textContent = `${state.fps} fps`;
  document.querySelector('[data-readout="panLeft"]').textContent = state.panLeft.toFixed(2);
  document.querySelector('[data-readout="panRight"]').textContent = state.panRight.toFixed(2);
  document.querySelector('[data-action="speed"]').textContent = `Speed ${speed()}×`;
  document.querySelector('[data-control="feather"]').disabled = state.style === 'split';
}

async function handleFile(side, file) {
  if (!file) return;
  setStatus(side, `Reading ${file.name}…`);
  setError(side, '');
  try {
    const clip = await clipFromFile(file, { fps: state.fps });
    applyClip(side, clip);
    document.querySelectorAll('[data-preset]').forEach((btn) => btn.classList.remove('is-active'));
  } catch (err) {
    setError(side, err.message || 'Could not read that file.');
    setStatus(side, state[side]?.label || 'No clip');
  }
}

async function handleUrl(side, url) {
  if (!url) return;
  setStatus(side, 'Fetching URL…');
  setError(side, '');
  try {
    const clip = await clipFromUrl(url, { fps: state.fps });
    applyClip(side, clip);
    document.querySelectorAll('[data-preset]').forEach((btn) => btn.classList.remove('is-active'));
  } catch (err) {
    setError(side, err.message || 'Could not load that URL.');
    setStatus(side, state[side]?.label || 'No clip');
  }
}

function bindDrop(side) {
  const drop = document.querySelector(`[data-drop="${side}"]`);
  const input = document.querySelector(`[data-file="${side}"]`);
  input.addEventListener('change', () => handleFile(side, input.files?.[0]));
  ;['dragenter', 'dragover'].forEach((evt) => {
    drop.addEventListener(evt, (e) => {
      e.preventDefault();
      drop.classList.add('is-hot');
    });
  });
  ;['dragleave', 'drop'].forEach((evt) => {
    drop.addEventListener(evt, (e) => {
      e.preventDefault();
      drop.classList.remove('is-hot');
    });
  });
  drop.addEventListener('drop', (e) => {
    const file = e.dataTransfer?.files?.[0];
    handleFile(side, file);
  });
}

function bindUi() {
  bindDrop('left');
  bindDrop('right');

  document.querySelectorAll('[data-url-form]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const side = form.dataset.urlForm;
      const input = form.querySelector(`[data-url="${side}"]`);
      handleUrl(side, input.value.trim());
    });
  });

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => loadDemo(btn.dataset.preset));
  });

  document.querySelectorAll('[data-style]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.style = btn.dataset.style;
      document.querySelectorAll('[data-style]').forEach((el) => {
        el.classList.toggle('is-active', el.dataset.style === state.style);
      });
      updateReadouts();
    });
  });

  document.querySelectorAll('[data-size]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.size = btn.dataset.size;
      document.querySelectorAll('[data-size]').forEach((el) => {
        el.classList.toggle('is-active', el.dataset.size === state.size);
      });
    });
  });

  document.querySelectorAll('[data-control]').forEach((el) => {
    const key = el.dataset.control;
    const sync = () => {
      if (el.type === 'checkbox') state[key] = el.checked;
      else if (el.type === 'range') state[key] = Number(el.value);
      else state[key] = el.value;
      updateReadouts();
    };
    el.addEventListener('input', sync);
    el.addEventListener('change', sync);
  });

  document.querySelector('[data-action="flip-left"]').addEventListener('click', () => {
    state.flipLeft = !state.flipLeft;
  });
  document.querySelector('[data-action="flip-right"]').addEventListener('click', () => {
    state.flipRight = !state.flipRight;
  });
  document.querySelector('[data-action="swap"]').addEventListener('click', () => {
    const tmp = state.left;
    state.left = state.right;
    state.right = tmp;
    setStatus('left', state.left.label);
    setStatus('right', state.right.label);
    const pan = state.panLeft;
    state.panLeft = state.panRight;
    state.panRight = pan;
    document.querySelector('[data-control="panLeft"]').value = String(state.panLeft);
    document.querySelector('[data-control="panRight"]').value = String(state.panRight);
    const flip = state.flipLeft;
    state.flipLeft = state.flipRight;
    state.flipRight = flip;
    updateReadouts();
  });
  document.querySelector('[data-action="speed"]').addEventListener('click', () => {
    state.speedIndex = (state.speedIndex + 1) % SPEEDS.length;
    updateReadouts();
  });

  document.getElementById('export-btn').addEventListener('click', exportGif);
}

async function exportGif() {
  if (state.exporting || !state.left || !state.right) return;
  state.exporting = true;
  const btn = document.getElementById('export-btn');
  const progress = document.getElementById('progress');
  const bar = document.getElementById('progress-bar');
  const label = document.getElementById('progress-label');
  const result = document.getElementById('result');
  btn.disabled = true;
  btn.textContent = 'Encoding GIF…';
  progress.hidden = false;
  result.hidden = true;
  bar.style.width = '0%';

  try {
    const { width, height } = dims();
    exportCanvas.width = width;
    exportCanvas.height = height;
    const frameCount = Math.max(2, Math.round(state.duration * state.fps));
    const delay = Math.round(1000 / state.fps);
    const frames = [];

    for (let i = 0; i < frameCount; i += 1) {
      const timeMs = (i / state.fps) * 1000;
      renderAt(timeMs, exportCtx, exportCanvas);
      frames.push(exportCtx.getImageData(0, 0, width, height));
      label.textContent = `Drawing frames ${i + 1}/${frameCount}`;
      bar.style.width = `${Math.round(((i + 1) / frameCount) * 45)}%`;
      if (i % 2 === 1) await new Promise((r) => setTimeout(r, 0));
    }

    const bytes = await encodeGif(frames, {
      delay,
      onProgress: (p) => {
        label.textContent = `Encoding GIF ${Math.round(p * 100)}%`;
        bar.style.width = `${45 + Math.round(p * 55)}%`;
      },
    });

    if (state.resultUrl) URL.revokeObjectURL(state.resultUrl);
    const blob = new Blob([bytes], { type: 'image/gif' });
    state.resultUrl = URL.createObjectURL(blob);
    const img = document.getElementById('result-img');
    img.src = state.resultUrl;
    document.getElementById('download-btn').href = state.resultUrl;
    document.getElementById('result-badge').textContent =
      `${formatBytes(bytes.length)} · ${width}×${height} · ${state.fps} fps`;
    result.hidden = false;
    progress.hidden = true;
    label.textContent = 'GIF ready';
    bar.style.width = '100%';
  } catch (err) {
    console.error(err);
    label.textContent = err.message || 'Export failed.';
  } finally {
    state.exporting = false;
    btn.disabled = false;
    btn.textContent = 'Export GIF';
  }
}

function loop(now) {
  if (state.left && state.right) {
    renderAt(now, previewCtx, preview);
  }
  requestAnimationFrame(loop);
}

export async function boot() {
  if (!PRESETS.length) throw new Error('Missing demo presets');
  loadDemo('sideeye');
  bindUi();
  updateReadouts();
  requestAnimationFrame(loop);
  window.DualSticker = {
    exportGif,
    getState: () => ({ ...state, left: state.left?.label, right: state.right?.label }),
  };
}
