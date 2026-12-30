// Product demos are ordinary MP4 links. Enhance on demand so a visit to the
// product page downloads neither video nor poster, even on slower connections.
(() => {
  const links = [...document.querySelectorAll('a[data-product-film]')];
  if (!links.length || !window.HTMLDialogElement?.prototype.showModal) return;

  const host = document.createElement('div');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>'+
    ':host{display:contents}*{box-sizing:border-box}'+
    'dialog{margin:auto;padding:0;color:#f7f6f4;background:#101119;border:1px solid #ffffff2a;border-radius:17px;'+
      'font:500 14px/1.35 system-ui,sans-serif;overscroll-behavior:contain;width:min(96vw,var(--limit,425px));max-width:96vw;max-height:96vh;max-height:96dvh}'+
    'dialog[open]{display:flex;flex-direction:column}dialog::backdrop{background:#03040ae8}'+
    'header,footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:7px 13px;flex:none}'+
    'h2{margin:0;font:600 1.08em/1.24 system-ui,sans-serif}footer{font-size:.92em;color:#cacbda}'+
    'button,a{display:inline-flex;align-items:center;min-height:44px;min-width:44px;justify-content:center;flex:none;'+
      'border-radius:9px;background:none;color:inherit;font:inherit;cursor:pointer;text-underline-offset:4px}'+
    'button{border:1px solid #fff3;background:#ffffff0b}a{color:white}button:hover{background:#ffffff21}'+
    'video{display:block;min-height:0;flex:0 1 auto;width:100%;max-height:calc(96vh - 122px);max-height:calc(96dvh - 122px);object-fit:contain;background:#05060b}'+
    '@media(max-height:500px){header,footer{padding-block:2px}video{max-height:calc(96dvh - 98px)}}'+
    '</style><dialog aria-labelledby="movie-title" aria-describedby="movie-note">'+
    '<header><h2 id="movie-title"></h2><button autofocus type="button" aria-label="Close video">'+
    '<svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M6 18 18 6"/></svg></button></header>'+
    '<video playsinline muted controls preload="none"></video>'+
    '<footer><span role="status" id="movie-note"></span><a>Open MP4 ↗</a></footer></dialog>';

  const get = name => root.querySelector(name);
  const dialog = get('dialog');
  const video = get('video');
  const note = get('[role=status]');
  let opener, scroll;
  for (const link of links) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || dialog.open) return;
      event.preventDefault();
      if (!host.isConnected) document.body.append(host);
      opener = link;
      const info = link.dataset;
      get('h2').textContent = info.title;
      note.textContent = info.note;
      video.setAttribute('aria-label', info.description || info.title);
      get('a').href = link.href;
      video.muted = true;
      const ratio = Number(info.ratio) || .46;
      dialog.style.setProperty('--limit', ratio > 1 ? '1200px' : ratio > .65 ? '720px' : '450px');
      video.style.aspectRatio = String(ratio);
      if (info.poster) video.poster = info.poster;
      scroll = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';
      dialog.showModal();
      video.src = link.href;
      video.play().catch(() => {}); // Native controls are available on autoplay refusal.
    });
  }
  video.addEventListener('loadedmetadata', () => {
    if (video.videoHeight) video.style.aspectRatio = video.videoWidth + '/' + video.videoHeight;
  });
  video.addEventListener('error', () => {
    if (dialog.open) note.textContent = 'Playback unavailable. Try the MP4 link.';
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); });
  get('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.load();
    document.documentElement.style.overflow = scroll;
    opener?.focus({preventScroll:true});
  });
})();
