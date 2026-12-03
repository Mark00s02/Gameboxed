// Animates the tab icon: Chrome and Edge show only the first frame of a GIF icon, so step through frames.png (64px frames, 6 per die face).
const link = document.querySelector('link[rel="icon"]');
if (link && window.parent === window && !matchMedia('(prefers-reduced-motion: reduce)').matches) { // inside the dashboard the tab icon is the dashboard's
  const img = new Image();
  img.src = new URL('frames.png', import.meta.url);
  img.onload = () => {
    const c = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }), g = c.getContext('2d'), n = img.width / 64;
    let k = 0;
    const step = () => {
      g.clearRect(0, 0, 64, 64); g.drawImage(img, k * 64, 0, 64, 64, 0, 0, 64, 64);
      link.href = c.toDataURL();
      setTimeout(step, k % 6 ? 70 : 260); // a short rest each time the die lands
      k = (k + 1) % n;
    };
    step();
  };
}
