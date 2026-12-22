/**
 * Count-up for figures: `<span data-count="16.3" data-decimals="1">16.3</span>`.
 * The final value is in the HTML, so it stays correct without JS; the
 * animation starts from zero the first time the figure scrolls into view.
 */
const DURATION_MS = 1400;
const easeOutExpo = (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t));

function setupCountUp() {
  const figures = [...document.querySelectorAll<HTMLElement>('[data-count]')];
  if (!figures.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const format = (el: HTMLElement, value: number) => {
    const decimals = Number(el.dataset.decimals ?? 0);
    el.textContent = value.toFixed(decimals);
  };

  const run = (el: HTMLElement) => {
    const target = Number(el.dataset.count);
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min((now - start) / DURATION_MS, 1);
      format(el, target * easeOutExpo(t));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        run(entry.target as HTMLElement);
      }
    },
    { threshold: 0.6 },
  );

  figures.forEach((el) => {
    el.style.fontVariantNumeric = 'tabular-nums';
    format(el, 0);
    observer.observe(el);
  });
}

setupCountUp();
