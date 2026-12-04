// Guided tour: scrolls the story start to end at a fixed pace. Any wheel, touch or key from the visitor hands control back.

// Seconds to travel through each section (reading time + its animation), in page order.
const PACE = [5, 7, 12, 7, 9, 7, 12, 7, 10, 8];
const ease = t => t * t * (3 - 2 * t);

export function createTour(sections, button, onStart) {
  let raf = 0;

  function stop() {
    cancelAnimationFrame(raf); raf = 0;
    button.textContent = '▶ Play tour';
    ['wheel', 'touchstart', 'keydown'].forEach(e => removeEventListener(e, stop));
  }

  function play() {
    onStart?.();
    const max = document.documentElement.scrollHeight - innerHeight;
    const stops = sections.map(s => Math.min(s.offsetTop, max));
    stops[stops.length - 1] = max;
    // legs: section i start -> section i+1 start; begin from wherever the visitor is now
    const from = scrollY >= max - 2 ? 0 : scrollY;
    let i = Math.max(0, stops.findLastIndex(y => y <= from + 1));
    let legStart = performance.now(), y0 = from;
    if (from === 0) scrollTo(0, 0);

    button.textContent = '■ Stop tour';
    raf = requestAnimationFrame(function step(now) {
      const dur = PACE[i] * 1000 * (stops[i + 1] - y0) / Math.max(1, stops[i + 1] - stops[i]);
      const k = Math.min((now - legStart) / Math.max(dur, 1), 1);
      scrollTo(0, y0 + (stops[i + 1] - y0) * ease(k));
      if (k >= 1) {
        i++; y0 = stops[i]; legStart = now;
        if (i >= stops.length - 1) return stop();
      }
      raf = requestAnimationFrame(step);
    });
    setTimeout(() => ['wheel', 'touchstart', 'keydown'].forEach(e => addEventListener(e, stop, { passive: true })), 50);
  }

  button.onclick = () => (raf ? stop() : play());
  stop();
}
