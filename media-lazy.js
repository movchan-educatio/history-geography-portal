/*
 * Легкі відео: вбудовані YouTube-плеєри не завантажуються, доки учень не натисне.
 * Це прибирає десятки важких запитів зі сторінок історії та географії.
 */
(() => {
  const isYouTube = (src) => /youtube(-nocookie)?\.com\/embed\//.test(src || '');
  const source = (frame) => frame.getAttribute('data-src') || frame.getAttribute('src');
  const frames = [...document.querySelectorAll('iframe')].filter((frame) => isYouTube(source(frame)));
  for (const frame of frames) {
    const src = source(frame);
    const title = frame.getAttribute('title') || 'Відеоурок';
    const facade = document.createElement('div');
    facade.className = 'video-lazy';
    facade.setAttribute('role', 'button');
    facade.tabIndex = 0;
    facade.setAttribute('aria-label', title + '. Натисніть, щоб відтворити.');
    facade.innerHTML = '<i class="ph ph-play-circle" aria-hidden="true"></i><span>' + title + '</span><small>Натисніть, щоб завантажити відео</small>';
    const play = () => {
      const next = document.createElement('iframe');
      next.src = src + (src.includes('?') ? '&' : '?') + 'autoplay=1';
      next.title = title;
      next.loading = 'lazy';
      next.allow = frame.getAttribute('allow') || 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      next.allowFullscreen = true;
      facade.replaceWith(next);
    };
    facade.addEventListener('click', play);
    facade.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); play(); }
    });
    frame.replaceWith(facade);
  }
})();
