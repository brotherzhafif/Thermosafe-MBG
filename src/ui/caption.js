/** Teks pembuka yang muncul kata demi kata. captions: [mulai, selesai, teks][] */
export function createCaption(el, captions) {
  let shown = -1;

  return function show(t) {
    const i = captions.findIndex(([start, end]) => t >= start && t < end);
    if (i === shown) return;
    shown = i;
    el.classList.remove('in');
    if (i < 0) return;
    el.replaceChildren(
      ...captions[i][2].split(' ').map((word, k) => {
        const span = document.createElement('span');
        span.style.setProperty('--i', k);
        span.textContent = `${word} `;
        return span;
      }),
    );
    void el.offsetWidth; // paksa reflow supaya transisinya mulai dari awal
    el.classList.add('in');
  };
}
