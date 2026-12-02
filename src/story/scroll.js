// Scroll position -> story beat. Pure: no three, no DOM.

/** sections = [[top, height], ...] in page px. Returns section index + progress through it, in [0, n-1]. */
export function beatFromScroll(y, sections) {
  const n = sections.length;
  for (let i = 0; i < n; i++) {
    const [top, h] = sections[i];
    if (y < top + h || i === n - 1) return Math.min(i + (h > 0 ? Math.min(Math.max((y - top) / h, 0), 1) : 0), n - 1); // h = 0 in a zero-size viewport
  }
  return 0;
}
