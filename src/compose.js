function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function drawCover(ctx, source, dx, dy, dw, dh, { pan = 0, flip = false } = {}) {
  if (!source || !source.width || !source.height || dw <= 0 || dh <= 0) return;
  const scale = Math.max(dw / source.width, dh / source.height);
  const rw = source.width * scale;
  const rh = source.height * scale;
  const maxShift = Math.max(0, (rw - dw) / 2);
  const ox = dx + (dw - rw) / 2 + pan * maxShift;
  const oy = dy + (dh - rh) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  if (flip) {
    ctx.translate(dx + dw / 2, dy);
    ctx.scale(-1, 1);
    ctx.translate(-(dx + dw / 2), dy);
  }
  ctx.drawImage(source, ox, oy, rw, rh);
  ctx.restore();
}

function drawCaption(ctx, text, cx, y, maxWidth) {
  const value = (text || '').trim();
  if (!value) return;
  const size = Math.max(16, Math.round(maxWidth * 0.13));
  ctx.save();
  ctx.font = `900 ${size}px Impact, Haettenschweiler, "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;
  ctx.lineWidth = Math.max(4, Math.round(size * 0.18));
  ctx.strokeStyle = '#000';
  ctx.fillStyle = '#fff';
  ctx.strokeText(value.toUpperCase(), cx, y, maxWidth - 10);
  ctx.fillText(value.toUpperCase(), cx, y, maxWidth - 10);
  ctx.restore();
}

export function createCompositor() {
  let leftLayer = null;
  let rightLayer = null;
  let work = null;
  let blend = null;

  function ensure(width, height) {
    if (!work || work.width !== width || work.height !== height) {
      leftLayer = makeCanvas(width, height);
      rightLayer = makeCanvas(width, height);
      work = makeCanvas(width, height);
      blend = makeCanvas(width, height);
    }
  }

  function blendSeamless(width, height, feather) {
    const leftData = leftLayer.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height);
    const rightData = rightLayer.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height);
    const bctx = blend.getContext('2d');
    const mixed = bctx.createImageData(width, height);
    const mid = width / 2;
    const half = Math.max(0, feather) / 2;

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        let t;
        if (feather <= 0) {
          t = x < mid ? 0 : 1;
        } else {
          const a = mid - half;
          const b = mid + half;
          if (x <= a) t = 0;
          else if (x >= b) t = 1;
          else {
            const u = (x - a) / (b - a);
            t = u * u * (3 - 2 * u);
          }
        }
        mixed.data[i] = leftData.data[i] * (1 - t) + rightData.data[i] * t;
        mixed.data[i + 1] = leftData.data[i + 1] * (1 - t) + rightData.data[i + 1] * t;
        mixed.data[i + 2] = leftData.data[i + 2] * (1 - t) + rightData.data[i + 2] * t;
        mixed.data[i + 3] = 255;
      }
    }
    bctx.putImageData(mixed, 0, 0);
    return blend;
  }

  function render(targetCtx, leftSource, rightSource, opts) {
    const {
      width,
      height,
      style,
      feather,
      rounded,
      border,
      panLeft,
      panRight,
      flipLeft,
      flipRight,
      captionLeft,
      captionRight,
    } = opts;

    ensure(width, height);
    const mid = width / 2;
    const overlap = style === 'seamless' ? Math.ceil(Math.max(0, feather)) : 0;
    const splitGap = style === 'split' ? 6 : 0;

    const lctx = leftLayer.getContext('2d');
    const rctx = rightLayer.getContext('2d');
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    rctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, width, height);
    rctx.clearRect(0, 0, width, height);
    lctx.fillStyle = '#12141c';
    rctx.fillStyle = '#12141c';

    if (style === 'split') {
      lctx.fillRect(0, 0, mid - splitGap / 2, height);
      rctx.fillRect(mid + splitGap / 2, 0, mid - splitGap / 2, height);
      drawCover(lctx, leftSource, 0, 0, mid - splitGap / 2, height, {
        pan: panLeft,
        flip: flipLeft,
      });
      drawCover(rctx, rightSource, mid + splitGap / 2, 0, mid - splitGap / 2, height, {
        pan: panRight,
        flip: flipRight,
      });
    } else {
      lctx.fillRect(0, 0, Math.min(width, mid + overlap), height);
      rctx.fillRect(Math.max(0, mid - overlap), 0, Math.min(width, mid + overlap), height);
      drawCover(lctx, leftSource, 0, 0, Math.min(width, mid + overlap), height, {
        pan: panLeft,
        flip: flipLeft,
      });
      drawCover(rctx, rightSource, Math.max(0, mid - overlap), 0, Math.min(width, mid + overlap), height, {
        pan: panRight,
        flip: flipRight,
      });
    }

    const wctx = work.getContext('2d');
    wctx.clearRect(0, 0, width, height);

    if (style === 'split') {
      wctx.fillStyle = '#ffffff';
      wctx.fillRect(0, 0, width, height);
      wctx.drawImage(leftLayer, 0, 0);
      wctx.drawImage(rightLayer, 0, 0);
      wctx.fillStyle = '#ffffff';
      wctx.fillRect(mid - splitGap / 2, 0, splitGap, height);
    } else {
      wctx.drawImage(blendSeamless(width, height, feather), 0, 0);
    }

    drawCaption(wctx, captionLeft, width * 0.25, height - 12, width * 0.46);
    drawCaption(wctx, captionRight, width * 0.75, height - 12, width * 0.46);

    const radius = rounded ? Math.round(Math.min(width, height) * 0.08) : 0;
    targetCtx.save();
    targetCtx.setTransform(1, 0, 0, 1, 0, 0);
    targetCtx.clearRect(0, 0, width, height);
    if (rounded) {
      roundRectPath(targetCtx, 0, 0, width, height, radius);
      targetCtx.clip();
    }
    targetCtx.drawImage(work, 0, 0);
    targetCtx.restore();

    if (border) {
      const lw = style === 'split' ? 8 : 7;
      targetCtx.save();
      targetCtx.lineWidth = lw;
      targetCtx.strokeStyle = '#ffffff';
      if (rounded) {
        roundRectPath(targetCtx, lw / 2, lw / 2, width - lw, height - lw, Math.max(0, radius - 2));
        targetCtx.stroke();
      } else {
        targetCtx.strokeRect(lw / 2, lw / 2, width - lw, height - lw);
      }
      targetCtx.restore();
    }
  }

  return { render };
}
