import { boot } from './app.js';

boot().catch((err) => {
  console.error(err);
  const heading = document.querySelector('.lede');
  if (heading) heading.textContent = 'DualSticker failed to start. Refresh and try again.';
});
