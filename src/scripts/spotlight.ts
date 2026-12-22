/**
 * Moves the radial light of `.spotlight` cards under the pointer.
 * One delegated listener for the whole page, throttled to one frame.
 */
let frame = 0;
let lastEvent: PointerEvent | null = null;

function update() {
  frame = 0;
  const event = lastEvent;
  if (!event) return;
  const target = (event.target as Element | null)?.closest<HTMLElement>('.spotlight');
  if (!target) return;
  const rect = target.getBoundingClientRect();
  target.style.setProperty('--mx', `${event.clientX - rect.left}px`);
  target.style.setProperty('--my', `${event.clientY - rect.top}px`);
}

if (window.matchMedia('(hover: hover)').matches) {
  document.addEventListener(
    'pointermove',
    (event) => {
      lastEvent = event;
      if (!frame) frame = requestAnimationFrame(update);
    },
    { passive: true },
  );
}
