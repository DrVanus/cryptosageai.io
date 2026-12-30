// Enhance real image links. Capture the visible set on open so autoplay or a
// change of breakpoint cannot swap the image underneath a zoomed-in reader.
(() => {
  'use strict';
  if (!window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'preview-box';
  dialog.setAttribute('aria-labelledby', 'preview-label');
  dialog.setAttribute('aria-describedby', 'preview-note');
  function icon(path) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
  }
  function button(cls, label, path) {
    return '<button type="button" class="' + cls + '" aria-label="' + label +
      '" title="' + label + '">' + icon(path) + '</button>';
  }
  dialog.innerHTML = [
    '<div class="preview-bar"><div class="preview-heading">',
    '<h2 class="preview-label" id="preview-label"></h2><p class="preview-note" id="preview-note"></p></div>',
    '<span class="preview-locator" hidden aria-hidden="true"><canvas></canvas><span></span></span>',
    '<a class="preview-action" target="_blank" rel="noopener" aria-label="Open original in new tab" title="Open original in new tab">',
    icon('M14 4h6v6m0-6L10 14M9 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-4'), '</a>',
    button('preview-icon','Close preview','M6 6l12 12M6 18 18 6'), '</div>',
    '<div class="preview-stage" role="region" tabindex="0" aria-label="Screenshot. Use plus and minus to zoom, drag or use the arrow keys to pan. Press 0 to fit."></div>',
    '<div class="preview-bar preview-foot">',
    button('preview-arrow','Previous screenshot','M15 5l-7 7 7 7'),
    '<div class="preview-tools">',
    button('preview-minus','Zoom out','M5 12h14'),
    '<button type="button" class="preview-fit" title="Fit screen (0)" aria-label="Fit screen"><span>100%</span><span>Fit</span></button>',
    button('preview-action','Zoom in','M5 12h14M12 5v14'), '</div>',
    '<span class="preview-count" aria-live="polite" aria-atomic="true"></span>',
    button('preview-arrow','Next screenshot','M9 5l7 7-7 7'), '</div>',
    '<div class="preview-status" role="status"></div>'
  ].join('');
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  const stage = find('.preview-stage'), close = find('.preview-icon');
  const status = find('.preview-status'), count = find('.preview-count');
  const fit = find('.preview-fit'), plus = find('button.preview-action'), minus = find('.preview-minus');
  const [prev, next] = dialog.querySelectorAll('.preview-arrow');
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const contacts = new Map();
  const locator = find('.preview-locator'), frame = locator.lastElementChild;
  const mini = locator.firstElementChild;
  // Cache a tiny overview once per source. Only move the outline during a drag.
  function overview(img) {
    const ratio = Math.min(54 / img.naturalWidth, 42 / img.naturalHeight);
    const w = Math.max(1, Math.round(img.naturalWidth * ratio));
    const h = Math.max(1, Math.round(img.naturalHeight * ratio));
    locator.style.width = w + 'px';
    locator.style.height = h + 'px';
    mini.width = w * 3;
    mini.height = h * 3;
    mini.getContext('2d')?.drawImage(img, 0, 0, mini.width, mini.height);
  }
  function locate(w, h) {
    frame.style.left = Math.max(0, -x / w * 100) + '%';
    frame.style.top = Math.max(0, -y / h * 100) + '%';
    frame.style.width = Math.min(100, width / w * 100) + '%';
    frame.style.height = Math.min(100, height / h * 100) + '%';
  }
  let links, owner, group, index, image, generation = 0, delay, gesture, tap;
  let width = 0, height = 0, base = 1, scale = 1, x = 0, y = 0;
  const limit = 8;

  // Always size from native image pixels, never from an enlarged thumbnail.
  // A short axis is centred. A long axis stops exactly at either image edge.
  function draw() {
    const large = scale > 1;
    stage.classList.toggle('is-large', large);
    if (locator.hidden === large) {
      locator.hidden = !large;
      const note = find('.preview-note');
      if (large) note.textContent = 'Drag to pan · Fit to reset';
      else note.textContent = links?.[index]?.note || '';
    }
    // Disabling the focused control would strand keyboard navigation on the page.
    if (dialog.open && ((!large && [fit, minus].includes(document.activeElement)) ||
        (document.activeElement === plus && (!image || scale >= limit)))) {
      stage.focus({preventScroll:true});
    }
    minus.disabled = !large;
    plus.disabled = !image || scale >= limit;
    fit.firstElementChild.textContent = Math.round(scale * 100) + '%';
    fit.lastElementChild.hidden = !large;
    fit.disabled = !large;
    fit.setAttribute('aria-label', 'Fit screen, ' + Math.round(scale * 100) + '% of fitted size');
    if (!image) return;
    const w = image.naturalWidth * base * scale, h = image.naturalHeight * base * scale;
    x = w <= width ? (width - w) / 2 : clamp(x, width - w, 0);
    y = h <= height ? (height - h) / 2 : clamp(y, height - h, 0);
    if (large) locate(w, h);
    image.style.width = w + 'px';
    image.style.height = h + 'px';
    image.style.transform = 'translate(' + x + 'px,' + y + 'px)';
  }
  function layout() {
    if (!dialog.open || !image) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    const factor = Math.min(w / image.naturalWidth, h / image.naturalHeight);
    x = w / 2 + (x - width / 2) * factor / base;
    y = h / 2 + (y - height / 2) * factor / base;
    width = w; height = h; base = factor;
    draw();
  }
  function zoom(value, px = width / 2, py = height / 2, toX = px, toY = py) {
    if (!image) return;
    const target = clamp(value, 1, limit);
    x = toX - (px - x) * target / scale;
    y = toY - (py - y) * target / scale;
    scale = target;
    draw();
  }
  function step(direction) {
    const levels = [1, 1.5, 2, 3, 4, 6, limit];
    const target = direction > 0 ? levels.find(n => n > scale) || limit : levels.reverse().find(n => n < scale) || 1;
    // Button zoom starts on the controls. A pinch or a double tap always follows the finger.
    const url = links[index].url;
    const focus = /\/(?:karaoke|golf)-chat\.webp/.test(url) ? [.285, .72] :
      /\/137\/willows\.webp/.test(url) ? [.5, .745] : null;
    if (image && focus && direction > 0 && target <= 2 && (scale === 1 || scale === 1.5)) {
      zoom(target, x + image.naturalWidth * base * scale * focus[0],
        y + image.naturalHeight * base * scale * focus[1], width / 2, height / 2);
    } else zoom(target);
  }
  function reset() {
    contacts.clear();
    tap = gesture = image = null;
    scale = base = 1;
    width = height = x = y = 0;
    stage.replaceChildren();
    status.textContent = '';
    clearTimeout(delay);
    draw();
  }
  function display(img) {
    const old = image;
    image = img;
    overview(img);
    image.alt = links[index].alt;
    image.draggable = false;
    if (old) base *= old.naturalWidth / image.naturalWidth;
    stage.replaceChildren(image);
    layout();
  }
  function load(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const timeout = setTimeout(reject, 12000);
      img.onload = () => { clearTimeout(timeout); resolve(img); };
      img.onerror = () => { clearTimeout(timeout); reject(); };
      img.src = src;
    });
  }
  async function show(n) {
    const ticket = ++generation;
    reset();
    index = (n + links.length) % links.length;
    const item = links[index];
    find('a').href = item.url;
    find('.preview-label').textContent = item.title;
    find('.preview-note').textContent = item.note || '';
    count.textContent = (index + 1) + ' / ' + links.length;
    count.setAttribute('aria-label', item.title + ', ' + (index + 1) + ' of ' + links.length);
    prev.hidden = next.hidden = count.hidden = links.length < 2;
    stage.setAttribute('aria-busy','true');
    delay = setTimeout(() => { status.textContent = 'Loading screenshot…'; }, 400);
    const current = () => ticket === generation && dialog.open;
    let small;
    if (item.thumb && item.thumb !== item.url) {
      small = load(item.thumb).then(img => { if (current() && !image) display(img); }).catch(() => {});
    }
    try {
      const full = await load(item.url);
      if (current()) { display(full); status.textContent = ''; }
    } catch {
      await small;
      if (current()) status.textContent = image ? 'Showing the smaller preview.' : 'Image unavailable. Try opening the original.';
    } finally {
      if (current()) { clearTimeout(delay); stage.removeAttribute('aria-busy'); }
    }
  }
  function describe(link) {
    const img = link.querySelector('img');
    return {url:link.href, thumb:img?.currentSrc || img?.src,
      title:link.dataset.preview, note:link.dataset.previewNote, alt:img?.alt || link.dataset.preview};
  }
  document.querySelectorAll('a[data-preview],a[data-preview-ref]').forEach(link => link.setAttribute('aria-haspopup','dialog'));
  document.addEventListener('click', e => {
    const link = e.target.closest('a[data-preview],a[data-preview-ref]');
    if (!link || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    group = link.closest('[data-preview-gallery]') || document;
    const selector = link.dataset.previewFrames;
    if (selector) {
      links = [...group.querySelectorAll(selector)].map(img => ({
        url:img.dataset.full ? new URL(img.dataset.full,document.baseURI).href : img.src, thumb:img.currentSrc || img.src, alt:img.alt,
        title:img.dataset.title || img.dataset.caption || link.dataset.preview, note:link.dataset.previewNote
      }));
    } else {
      links = [...group.querySelectorAll('a[data-preview]')].filter(a =>
        (a.closest('[data-preview-gallery]') || document) === group).map(describe);
    }
    const at = links.findIndex(item => item.url === link.href);
    if (at < 0) return;
    e.preventDefault();
    present(link, at);
  });
  function present(link, at) {
    owner = link;
    document.documentElement.classList.add('preview-open');
    dialog.showModal();
    close.focus({preventScroll:true});
    show(at);
  }

  // Tours can swap their visible slide, theme or source after page load.
  // Resolve the selection on activation and freeze that set for the viewer.
  window.studioScreens = function register({targets, items, selected, note}) {
    const nodes = typeof targets === 'string' ? [...document.querySelectorAll(targets)] : targets;
    nodes.forEach((node, i) => {
      const picture = el => el.matches('img') ? el : el.querySelector('img');
      if (!node.matches('a[href], button')) {
        node.tabIndex = 0;
        node.setAttribute('role','button');
        if (!node.hasAttribute('aria-label')) {
          node.setAttribute('aria-label', 'Enlarge ' + (picture(node)?.alt || 'screenshot'));
        }
        node.addEventListener('keydown', e => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          node.click();
        });
      }
      node.dataset.enlarge = '';
      node.setAttribute('aria-haspopup','dialog');
      node.addEventListener('click', e => {
        if (dialog.open || e.defaultPrevented || e.button || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
        const entries = items ? items() : nodes.map(el => {
          const img = picture(el);
          const caption = el.closest('figure')?.querySelector('figcaption');
          return {img, url:el.href, title:el.dataset.title || caption?.textContent.trim()};
        });
        const start = selected ? selected(node, i) : i;
        if (!entries[start]) return;
        e.preventDefault();
        links = entries.map(({img, url, alt, title}) => {
          const thumb = img?.currentSrc || img?.src;
          return {url:new URL(url || img?.dataset.full || thumb,document.baseURI).href,
            thumb, alt:alt || img?.alt || img?.dataset.caption || title, title:title || img?.dataset.caption || alt || img?.alt, note};
        });
        group = document;
        present(node, start);
      });
    });
  };
  document.querySelectorAll('[data-frames]').forEach(panel => {
    const images = [...panel.querySelectorAll('img[data-caption]')];
    if (!images.length) return;
    panel.removeAttribute('aria-roledescription');
    window.studioScreens({
      targets:[panel],
      items:() => images.map(img => ({img})),
      selected:() => {
        panel.closest('[data-walkthrough]')?.querySelector('[data-playing]')?.click();
        return images.findIndex(img => img.hasAttribute('data-current'));
      }
    });
  });
  prev.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  plus.addEventListener('click', () => step(1));
  minus.addEventListener('click', () => step(-1));
  fit.addEventListener('click', () => zoom(1));
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    ++generation;
    reset();
    stage.removeAttribute('aria-busy');
    document.documentElement.classList.remove('preview-open');
    const target = owner.isConnected && owner.getClientRects().length ? owner : group.querySelector('a[data-preview]');
    target?.focus({preventScroll:true});
  });
  dialog.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const pan = {ArrowLeft:[1,0], ArrowRight:[-1,0], ArrowUp:[0,1], ArrowDown:[0,-1]}[e.key];
    if (e.key === '+' || e.key === '=') step(1);
    else if (e.key === '-') step(-1);
    else if (e.key === '0') zoom(1);
    else if (e.key === 'Home' || e.key === 'End') show(e.key === 'Home' ? 0 : links.length - 1);
    else if (pan && scale > 1 && !e.shiftKey) {
      x += pan[0] * width * .18; y += pan[1] * height * .18; draw();
    } else if (pan?.[0] && links.length > 1) show(index - pan[0]);
    else return;
    e.preventDefault();
  });
  function point(e) {
    const rect = stage.getBoundingClientRect();
    return {x:e.clientX - rect.left, y:e.clientY - rect.top};
  }
  stage.addEventListener('wheel', e => {
    if (!image) return;
    e.preventDefault();
    const at = point(e);
    const delta = e.deltaY * (e.deltaMode ? 16 : 1);
    zoom(scale * Math.exp(-clamp(delta * (e.ctrlKey ? .01 : .002), -.5, .5)), at.x, at.y);
  }, {passive:false});
  // Track the image point between the fingers, including when both move in
  // the same direction. Lifting one finger must never trigger a swipe.
  function pair() {
    const [a,b] = contacts.values();
    return {x:(a.x+b.x)/2, y:(a.y+b.y)/2, span:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  stage.addEventListener('pointerdown', e => {
    if (e.button || !image || contacts.size >= 2) return;
    stage.setPointerCapture(e.pointerId);
    const at = point(e);
    contacts.set(e.pointerId, at);
    if (contacts.size === 1) {
      gesture = {start:at, onImage:e.target === image, moved:false, enlarged:scale > 1};
    } else {
      tap = null;
      gesture.pinch = true;
    }
  });
  stage.addEventListener('pointermove', e => {
    const from = contacts.get(e.pointerId);
    if (!from) return;
    const at = point(e);
    const before = contacts.size === 2 && pair();
    contacts.set(e.pointerId, at);
    if (before) {
      const after = pair();
      zoom(scale * after.span / before.span, before.x, before.y, after.x, after.y);
    } else {
      if (Math.hypot(at.x - gesture.start.x, at.y - gesture.start.y) > 6) gesture.moved = true;
      if (scale > 1) { x += at.x - from.x; y += at.y - from.y; draw(); }
    }
  });
  function finish(e) {
    if (!contacts.delete(e.pointerId)) return;
    if (e.type !== 'pointerup') { tap = null; gesture.pinch = true; }
    if (contacts.size || gesture.pinch) return;
    const at = point(e), dx = at.x - gesture.start.x, dy = at.y - gesture.start.y;
    if (gesture.moved || Math.hypot(dx, dy) > 6) {
      if (!gesture.enlarged && links.length > 1 && Math.abs(dx) > Math.max(44,Math.abs(dy)*1.6)) {
        show(index + (dx < 0 ? 1 : -1));
      }
      tap = null;
      return;
    }
    if (!gesture.onImage) {
      if (scale > 1) zoom(1);
      else dialog.close();
      return;
    }
    const mouse = e.pointerType === 'mouse';
    const twice = tap && e.timeStamp - tap.time < 325 && Math.hypot(at.x-tap.x, at.y-tap.y) < 32;
    if (mouse || twice) {
      // A mouse double-click should not immediately undo the first click.
      if (!mouse || !twice) zoom(scale > 1 ? 1 : 2.25, at.x, at.y, width / 2, height / 2);
      tap = null;
    }
    if (!twice) tap = {...at, time:e.timeStamp};
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(type => stage.addEventListener(type, finish));
  if ('ResizeObserver' in window) new ResizeObserver(layout).observe(stage);
  else window.addEventListener('resize', layout);
})();
