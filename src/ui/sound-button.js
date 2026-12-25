/** Tombol suara. Mengembalikan fungsi yang memperbarui tampilannya. */
export function createSoundButton(el, onToggle) {
  const narrow = matchMedia('(max-width: 699px)');
  let state = { on: false, wanted: true };

  function render(next = state) {
    state = next;
    const label = state.on ? 'Matikan suara' : 'Nyalakan suara';
    el.dataset.on = state.on;
    el.dataset.ask = state.wanted && !state.on; // browser menunggu sentuhan pertama
    el.setAttribute('aria-label', label);
    el.querySelector('span').textContent = narrow.matches ? 'Suara' : label;
  }

  narrow.addEventListener('change', () => render());
  el.addEventListener('click', onToggle);
  return render;
}
