// Manual screenshot selection. Only a decoded image can replace the current one.
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  async function ready(image) {
    let limit;
    try {
      image.loading = 'eager';
      image.fetchPriority = 'high';
      const loaded = image.decode ? image.decode() : new Promise((resolve, reject) => {
        if (image.complete) return resolve();
        image.addEventListener('load', resolve, {once:true});
        image.addEventListener('error', reject, {once:true});
      });
      await Promise.race([loaded, new Promise((_, reject) => { limit = setTimeout(reject, 12000); })]);
      if (!image.naturalWidth) throw new Error('Screenshot unavailable');
    } finally {
      clearTimeout(limit);
    }
  }

  function navigation(element, size, selection, select, enabled = () => true) {
    element.addEventListener('keydown', event => {
      if (!enabled() || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const count = size();
      const keys = {ArrowLeft: selection() - 1, ArrowRight: selection() + 1, Home: 0, End: count - 1};
      if (!Object.hasOwn(keys, event.key)) return;
      event.preventDefault();
      select((keys[event.key] + count) % count, true);
    });
    let touch;
    element.addEventListener('touchstart', event => {
      touch = enabled() && event.touches.length === 1 ? event.touches[0] : null;
    }, {passive:true});
    element.addEventListener('touchcancel', () => { touch = null; });
    element.addEventListener('touchend', event => {
      if (!touch) return;
      const count = size();
      const dx = event.changedTouches[0].clientX - touch.clientX;
      const dy = event.changedTouches[0].clientY - touch.clientY;
      touch = null;
      if (Math.abs(dx) > Math.max(44, 1.6 * Math.abs(dy))) select((selection() + (dx < 0 ? 1 : -1) + count) % count);
    }, {passive:true});
  }

  const hero = document.querySelector('.hero-screenshot');
  if (hero) {
    const controls = hero.querySelector('.hero-view-controls');
    const slides = [...hero.querySelectorAll('.hero-slide')];
    const buttons = [...controls.querySelectorAll('button[data-slide]')];
    const status = hero.querySelector('.screenshot-note');
    const note = status.textContent;
    status.setAttribute('role', 'status');
    let requested = 0, revision = 0, timer;
    // Fade the old screen over a decoded, opaque replacement. The temporary
    // image carries no slide identity or controls and never affects layout.
    function dissolve(next) {
      const current = slides.find(image => !image.hidden);
      if (!current || current === next) return;
      hero.querySelector('.departing')?.remove();
      if (reduced.matches || !current.animate || !current.naturalWidth) return;
      const layer = new Image();
      layer.className = 'departing';
      layer.alt = '';
      layer.src = current.currentSrc || current.src;
      current.parentElement.append(layer);
      const fade = layer.animate([{opacity:1},{opacity:0}], {duration:210, easing:'ease-in-out', fill:'forwards'});
      fade.onfinish = fade.oncancel = () => layer.remove();
    }
    async function select(index, keyboard, recovering = false) {
      const ticket = ++revision;
      requested = index;
      if (keyboard) buttons[index].focus({preventScroll:true});
      clearTimeout(timer);
      status.textContent = note;
      timer = setTimeout(() => { status.textContent = 'Loading demo screen…'; }, 350);
      try {
        await ready(slides[index]);
      } catch {
        if (ticket !== revision) return;
        clearTimeout(timer);
        if (recovering && index + 1 < slides.length) return select(index + 1, false, true);
        status.textContent = 'Screen unavailable. Choose another demo.';
        return;
      }
      if (ticket !== revision) return;
      clearTimeout(timer);
      status.textContent = note;
      dissolve(slides[index]);
      slides.forEach((slide, i) => {
        slide.hidden = i !== index;
        slide.setAttribute('aria-hidden', String(i !== index));
        buttons[i].setAttribute('aria-pressed', String(i === index));
      });
    }
    buttons.forEach((button, i) => button.addEventListener('click', () => select(i)));
    navigation(hero, () => slides.length, () => requested, select);
    controls.hidden = false;
    const recover = () => { if (!revision) select(1, false, true); };
    if (slides[0].complete && !slides[0].naturalWidth) recover();
    else slides[0].addEventListener('error', recover, {once:true});
  }

  // Follow the Home tour with a full-size native chart from the market section.
  document.addEventListener('DOMContentLoaded', () => {
    if (!window.studioScreens) return;
    for (const selector of ['.hero-slide','.phone-card .phone-front']) {
      const targets = [...document.querySelectorAll(selector)];
      const tour = targets.slice();
      const chart = document.querySelector('img[data-full="screens/76/phone-candles.webp"]');
      if (selector === '.hero-slide' && chart) tour.push(chart);
      window.studioScreens({targets, note:selector === '.hero-slide' ? 'Sample holdings · Historical prices' : 'Illustrative data', items:() => tour.map((img, i) => {
        const tag = img.closest('.phone-card') ? img.closest('.phone-card').querySelector('.phone-tag') :
          hero.querySelector('button[data-slide="' + i + '"]');
        return {img, title:img.dataset.title || tag?.textContent.trim() || 'CryptoSage AI'};
      })});
    }
  });
})();
