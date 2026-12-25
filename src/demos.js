function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function blinkAmount(timeMs, offset = 0) {
  const cycle = (timeMs + offset) % 2400;
  if (cycle > 2280) return 1 - (cycle - 2280) / 120;
  if (cycle > 2200) return (cycle - 2200) / 80;
  return 0;
}

function drawFace(ctx, w, h, timeMs, spec) {
  const t = timeMs / 1000;
  const bob = Math.sin(t * spec.bobSpeed) * spec.bob;
  const look = spec.look;
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, spec.bg0);
  bg.addColorStop(1, spec.bg1);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2, h / 2 + bob);

  ctx.fillStyle = spec.shirt;
  ctx.beginPath();
  ctx.ellipse(0, h * 0.42, w * 0.38, h * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = spec.skin;
  ctx.strokeStyle = '#1a120c';
  ctx.lineWidth = Math.max(4, w * 0.025);
  ctx.beginPath();
  ctx.ellipse(0, 8, w * 0.28, h * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = spec.hair;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.16, w * 0.3, h * 0.16, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (spec.hairStyle === 'swoop') {
    ctx.beginPath();
    ctx.ellipse(look * w * 0.08, -h * 0.2, w * 0.22, h * 0.1, look * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const eyeY = -h * 0.02;
  const eyeDx = w * 0.1;
  const blink = blinkAmount(timeMs, spec.blinkOffset);
  for (const side of [-1, 1]) {
    const ex = side * eyeDx + look * w * 0.035;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, w * 0.055, h * 0.045 * (1 - blink * 0.92), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (blink < 0.7) {
      ctx.fillStyle = '#1a120c';
      ctx.beginPath();
      ctx.arc(ex + look * w * 0.018, eyeY + spec.pupilY, w * 0.022, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (spec.brow === 'skeptic') {
    ctx.strokeStyle = '#1a120c';
    ctx.lineWidth = Math.max(3, w * 0.018);
    ctx.beginPath();
    ctx.moveTo(-eyeDx - 10, eyeY - 18);
    ctx.lineTo(-eyeDx + 12, eyeY - 12);
    ctx.moveTo(eyeDx - 12, eyeY - 22);
    ctx.lineTo(eyeDx + 10, eyeY - 14);
    ctx.stroke();
  }

  ctx.strokeStyle = '#1a120c';
  ctx.fillStyle = spec.mouthFill || '#1a120c';
  ctx.lineWidth = Math.max(3, w * 0.02);
  ctx.beginPath();
  if (spec.mouth === 'grin') {
    ctx.arc(look * 4, h * 0.1, w * 0.09, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (spec.mouth === 'open') {
    ctx.ellipse(look * 3, h * 0.12, w * 0.06, h * 0.05 + Math.abs(Math.sin(t * 8)) * 4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.mouth === 'o') {
    ctx.ellipse(0, h * 0.12, w * 0.045, h * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (spec.mouth === 'smirk') {
    ctx.moveTo(-w * 0.06, h * 0.11);
    ctx.quadraticCurveTo(look * w * 0.04, h * 0.16, w * 0.08, h * 0.09);
    ctx.stroke();
  } else {
    ctx.moveTo(-w * 0.07, h * 0.12);
    ctx.lineTo(w * 0.07, h * 0.12);
    ctx.stroke();
  }

  if (spec.prop === 'spark') {
    ctx.fillStyle = '#ffe14a';
    const s = 6 + Math.sin(t * 10) * 2;
    ctx.beginPath();
    ctx.arc(w * 0.28, -h * 0.22, s, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

const CHARACTERS = {
  skeptic: {
    bg0: '#3b1d4a',
    bg1: '#1a1024',
    skin: '#f0c2a0',
    hair: '#2a1a14',
    shirt: '#ff6b8a',
    look: 1,
    bob: 5,
    bobSpeed: 3.2,
    mouth: 'flat',
    brow: 'skeptic',
    pupilY: 1,
    blinkOffset: 0,
    hairStyle: 'swoop',
  },
  smug: {
    bg0: '#12344a',
    bg1: '#0c1a24',
    skin: '#e8b48a',
    hair: '#1c2430',
    shirt: '#6ee7ff',
    look: -1,
    bob: 4,
    bobSpeed: 2.6,
    mouth: 'smirk',
    brow: 'none',
    pupilY: 0,
    blinkOffset: 400,
    hairStyle: 'swoop',
  },
  cheer: {
    bg0: '#4a2a10',
    bg1: '#241408',
    skin: '#f3c7a4',
    hair: '#3a2214',
    shirt: '#ffcc33',
    look: 1,
    bob: 10,
    bobSpeed: 7,
    mouth: 'open',
    brow: 'none',
    pupilY: -1,
    blinkOffset: 200,
    hairStyle: 'plain',
    prop: 'spark',
  },
  nod: {
    bg0: '#143024',
    bg1: '#0c1c16',
    skin: '#d9a57e',
    hair: '#241810',
    shirt: '#7dffb3',
    look: -1,
    bob: 8,
    bobSpeed: 6.2,
    mouth: 'grin',
    brow: 'none',
    pupilY: 0,
    blinkOffset: 700,
    hairStyle: 'plain',
  },
  shock: {
    bg0: '#3a1830',
    bg1: '#1a0c18',
    skin: '#f0c2a0',
    hair: '#2c1810',
    shirt: '#ff8ad4',
    look: 1,
    bob: 3,
    bobSpeed: 9,
    mouth: 'o',
    brow: 'none',
    pupilY: -2,
    blinkOffset: 100,
    hairStyle: 'swoop',
  },
  laugh: {
    bg0: '#2a2048',
    bg1: '#141028',
    skin: '#e2b08c',
    hair: '#1a1420',
    shirt: '#c4b5ff',
    look: -1,
    bob: 9,
    bobSpeed: 8,
    mouth: 'open',
    brow: 'none',
    pupilY: 1,
    blinkOffset: 900,
    hairStyle: 'plain',
    prop: 'spark',
  },
};

function makeDemoClip(id, label) {
  const spec = CHARACTERS[id];
  const width = 360;
  const height = 360;
  const canvas = makeCanvas(width, height);
  const ctx = canvas.getContext('2d');
  return {
    label,
    kind: 'demo',
    width,
    height,
    durationMs: 2400,
    frameCount: 0,
    getFrame(timeMs) {
      drawFace(ctx, width, height, timeMs, spec);
      return canvas;
    },
  };
}

export const PRESETS = [
  {
    id: 'sideeye',
    name: 'Side-eye',
    left: () => makeDemoClip('skeptic', 'Demo · Side-eye left'),
    right: () => makeDemoClip('smug', 'Demo · Side-eye right'),
  },
  {
    id: 'hype',
    name: 'Hype',
    left: () => makeDemoClip('cheer', 'Demo · Hype left'),
    right: () => makeDemoClip('nod', 'Demo · Hype right'),
  },
  {
    id: 'twist',
    name: 'Plot twist',
    left: () => makeDemoClip('shock', 'Demo · Shock left'),
    right: () => makeDemoClip('laugh', 'Demo · Laugh right'),
  },
];

export function loadPreset(id = 'sideeye') {
  const preset = PRESETS.find((item) => item.id === id) || PRESETS[0];
  return { preset, left: preset.left(), right: preset.right() };
}
