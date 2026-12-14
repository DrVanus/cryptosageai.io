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

  // Keep the three hero screens together when browsing at full size.
  const tour = [...document.querySelectorAll('.hero-slide')];
  const gallery = [...document.querySelectorAll('.phone-card .phone-front')];
  let images = gallery;
  if (!window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'screen-dialog';
  dialog.setAttribute('aria-labelledby', 'screen-dialog-title');
  dialog.innerHTML = [
    '<div class="screen-tools"><h2 id="screen-dialog-title">App preview</h2>',
    '<button type="button" class="screen-zoom">Zoom in</button>',
    '<button type="button" aria-label="Close screenshot" autofocus>×</button></div>',
    '<div class="screen-stage" tabindex="0" role="region" aria-label="Screenshot"><img alt=""></div>',
    '<div class="screen-tools"><button type="button" aria-label="Previous screenshot">←</button>',
    '<span aria-live="polite" class="screen-step"></span>',
    '<button type="button" aria-label="Next screenshot">→</button></div>',
    '<span class="screen-status" role="status"></span>'
  ].join('');
  document.body.append(dialog);
  const stage = dialog.querySelector('.screen-stage');
  const preview = stage.querySelector('img');
  const [zoom, close, prev, next] = dialog.querySelectorAll('button');
  const status = dialog.querySelector('.screen-status');
  const count = dialog.querySelector('.screen-step');
  let trigger, requested = 0, revision = 0, delay;
  function fit() {
    stage.classList.remove('expanded');
    stage.scrollTo(0, 0);
    zoom.textContent = 'Zoom in';
  }
  function describe(index) {
    const image = images[index];
    const tag = images === tour
      ? hero.querySelector('button[data-slide="' + index + '"]')
      : image.closest('.phone-card').querySelector('.phone-tag');
    dialog.querySelector('h2').textContent = tag?.textContent.trim() || 'CryptoSage AI';
    count.textContent = (index + 1) + ' / ' + images.length;
  }
  function paint(index) {
    const image = images[index];
    fit();
    describe(index);
    preview.src = image.currentSrc || image.src;
    preview.alt = image.alt;
    preview.hidden = false;
    zoom.disabled = false;
    if (!reduced.matches && preview.animate) preview.animate([{opacity:.72},{opacity:1}], {duration:170});
  }
  async function select(index) {
    const ticket = ++revision;
    requested = (index + images.length) % images.length;
    clearTimeout(delay);
    status.textContent = '';
    if (preview.hidden) describe(requested);
    delay = setTimeout(() => { status.textContent = 'Loading screenshot…'; }, 350);
    try {
      await ready(images[requested]);
    } catch {
      if (ticket !== revision) return;
      clearTimeout(delay);
      status.textContent = 'Couldn’t load this image. Try another.';
      return;
    }
    if (ticket !== revision || !dialog.open) return;
    clearTimeout(delay);
    status.textContent = '';
    paint(requested);
  }
  prev.addEventListener('click', () => select(requested - 1));
  next.addEventListener('click', () => select(requested + 1));
  navigation(dialog, () => images.length, () => requested, select, () => !stage.classList.contains('expanded'));
  zoom.addEventListener('click', () => {
    if (stage.classList.contains('expanded')) { fit(); return; }
    stage.classList.add('expanded');
    stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
    zoom.textContent = 'Fit';
  });
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    // A queued close event may arrive after the next screenshot has opened.
    if (dialog.open) return;
    ++revision;
    clearTimeout(delay);
    status.textContent = '';
    preview.hidden = true;
    preview.removeAttribute('src');
    preview.alt = '';
    document.documentElement.classList.remove('screen-open');
    const origin = trigger.hidden ? tour.find(slide => !slide.hidden) : trigger;
    origin?.focus({preventScroll:true});
  });
  function enablePreview(img, index, group) {
    function open() {
      ++revision;
      clearTimeout(delay);
      status.textContent = '';
      images = group;
      trigger = img;
      requested = index;
      const loaded = img.complete && img.naturalWidth;
      if (loaded) paint(index);
      else {
        fit();
        describe(index);
        zoom.disabled = true;
        preview.hidden = true;
      }
      dialog.showModal();
      document.documentElement.classList.add('screen-open');
      if (!loaded) select(index);
    }
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', 'Enlarge screenshot: ' + img.alt);
    img.setAttribute('aria-haspopup', 'dialog');
    img.addEventListener('click', open);
    img.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); }
    });
  }
  tour.forEach(enablePreview);
  gallery.forEach(enablePreview);
})();
