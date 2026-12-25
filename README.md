# DualSticker

Blend two reaction GIFs, clips, or photos into **one seamless looping Dual Sticker GIF** — entirely in your browser.

Live site: [https://charlesanthonyleone.github.io/dualsticker/](https://charlesanthonyleone.github.io/dualsticker/)

## What it does

- Drop two GIFs, MP4/WebM/MOV clips, or images — or paste two direct media URLs
- Default **Seamless Unified Block**: both clips live in one `420×250` (or `360×360`) sticker with a center alpha feather
- Optional **Crisp Framed Split** with a white divider and outer border
- Flip, swap, pan/crop, loop duration, FPS, speed, and meme captions
- Built-in demo presets so you can export a GIF before uploading anything
- 100% client-side decode (`gifuct-js`) and encode (`gifenc`) — works on iPhone Safari and desktop Chrome

If a remote host blocks browser fetch (CORS), DualSticker asks you to save the file and drop it instead.

## Local development

```bash
npm install
npm run dev
```

```bash
npm run build
npm run preview
```

The production build uses relative asset paths (`base: './'`) so it can be hosted at the GitHub Pages project URL.

## GitHub Pages

Pushes to `main` run `.github/workflows/pages.yml`, which builds the static site and deploys `dist/` to GitHub Pages.

In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

## Privacy

DualSticker never uploads your clips. Decoding, compositing, and GIF encoding all happen on-device.
