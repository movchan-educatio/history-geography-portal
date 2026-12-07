/* =========================================================
   ПОРТАЛ · ЖИВІ ДЕТАЛІ
   Швидкий пошук (Ctrl/⌘+K), індикатор читання, кнопка «вгору»,
   підсвічування поточної сторінки. Без зовнішніх залежностей.
   ========================================================= */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var here = (location.pathname.split('/').pop() || 'index.html');
  if (here === '') here = 'index.html';

  var SVG = {
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.6-3.6"></path></svg>',
    up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5"></path><path d="m5 12 7-7 7 7"></path></svg>',
    page: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6z"></path><path d="M14 3v4h4"></path></svg>',
    section: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 9h16"></path><path d="M4 15h16"></path><path d="M10 4 8 20"></path><path d="m16 4-2 16"></path></svg>',
    topic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16"></path><path d="M4 12h16"></path><path d="M4 17h10"></path></svg>'
  };

  /* ---------- 1. Пропуск до вмісту ---------- */
  var main = doc.querySelector('main') || doc.querySelector('.main-container');
  if (main) {
    if (!main.id) main.id = 'main-content';
    var skip = doc.createElement('a');
    skip.className = 'ed-skip';
    skip.href = '#' + main.id;
    skip.textContent = 'Перейти до вмісту';
    doc.body.insertBefore(skip, doc.body.firstChild);
  }

  /* ---------- 2. Поточна сторінка в меню ---------- */
  var navLinks = doc.querySelectorAll('.portal-shared-header nav a');
  Array.prototype.forEach.call(navLinks, function (a) {
    var file = (a.getAttribute('href') || '').split('#')[0].split('/').pop();
    if (file && file === here) {
      a.classList.add('is-current');
      a.setAttribute('aria-current', 'page');
    }
  });

  /* ---------- 3. Індикатор читання + «вгору» ---------- */
  var progress = doc.createElement('div');
  progress.className = 'ed-progress';
  progress.setAttribute('aria-hidden', 'true');
  progress.innerHTML = '<i></i>';
  doc.body.appendChild(progress);
  var progressFill = progress.firstChild;

  var toTop = doc.createElement('button');
  toTop.type = 'button';
  toTop.className = 'ed-to-top';
  toTop.setAttribute('aria-label', 'Повернутися вгору');
  toTop.innerHTML = SVG.up;
  doc.body.appendChild(toTop);

  var ticking = false;
  function onScrollFrame() {
    ticking = false;
    var max = root.scrollHeight - root.clientHeight;
    var y = root.scrollTop || doc.body.scrollTop;
    var ratio = max > 140 ? Math.min(1, Math.max(0, y / max)) : 0;
    progressFill.style.transform = 'scaleX(' + ratio + ')';
    progress.classList.toggle('is-on', max > 140 && y > 8);
    toTop.classList.toggle('is-on', y > 720);
  }
  function requestScrollFrame() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(onScrollFrame);
    }
  }
  window.addEventListener('scroll', requestScrollFrame, { passive: true });
  window.addEventListener('resize', requestScrollFrame, { passive: true });
  toTop.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });
  onScrollFrame();

  /* ---------- 4. Швидкий пошук ---------- */
  var PAGES = [
    ['Головна', 'index.html', 'Старт, маршрути, ігри та каталог'],
    ['Історія', 'history.html', 'Усі теми з історії України'],
    ['Географія', 'geography.html', 'Усі теми з географії'],
    ['НМТ', 'nmt.html', 'Мега-довідник і тести'],
    ['Методична скарбничка', 'methodology.html', 'Матеріали для вчителів'],
    ['Історична дуель', 'historical-duel.html', 'Гра та рейтинг'],
    ['Історична подія', 'event.html', 'Подія цього дня']
  ];

  var items = [];
  PAGES.forEach(function (p) {
    items.push({ title: p[0], hint: p[2], group: 'Сторінки', icon: 'page', href: p[1], prio: 1 });
  });

  /* Розділи поточної сторінки */
  var seen = {};
  function addSection(el, title, group, icon, clickFirst) {
    title = (title || '').replace(/^[^\wА-Яа-яІіЇїЄєҐґ]+/, '').replace(/\s+/g, ' ').trim();
    if (!title || title.length > 90) return;
    var key = group + '|' + title.toLowerCase();
    if (seen[key]) return;
    seen[key] = 1;
    items.push({ title: title, hint: '', group: group, icon: icon, el: el, clickFirst: !!clickFirst, prio: 0 });
  }

  Array.prototype.forEach.call(doc.querySelectorAll('section'), function (sec) {
    var h = sec.querySelector('h1, h2, h3');
    if (h) addSection(sec, h.textContent, 'На цій сторінці', 'section');
  });

  Array.prototype.forEach.call(doc.querySelectorAll('.accordion-card, .accordion'), function (acc) {
    var head = acc.querySelector('.accordion-header');
    if (head) addSection(acc, head.textContent, 'Теми', 'topic', true);
  });

  var mount = doc.querySelector('.portal-shared-header nav ul');
  var trigger = null;
  if (mount) {
    var triggerLi = doc.createElement('li');
    triggerLi.className = 'ed-cmd-item';
    trigger = doc.createElement('button');
    trigger.type = 'button';
    trigger.className = 'ed-cmd-trigger';
    trigger.setAttribute('aria-label', 'Швидкий пошук по порталу (Ctrl+K)');
    trigger.innerHTML = SVG.search + '<span>Пошук</span><kbd>Ctrl K</kbd>';
    triggerLi.appendChild(trigger);
    mount.appendChild(triggerLi);
  }

  var overlay = doc.createElement('div');
  overlay.className = 'ed-cmd';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Швидкий пошук по порталу');
  overlay.hidden = true;
  overlay.innerHTML =
    '<div class="ed-cmd-backdrop" data-close="1"></div>' +
    '<div class="ed-cmd-panel">' +
      '<div class="ed-cmd-field">' + SVG.search +
        '<input id="edCmdInput" type="text" role="combobox" aria-expanded="true" aria-controls="edCmdList" aria-autocomplete="list" aria-label="Пошук сторінок і розділів" placeholder="Пошук сторінок і розділів…" autocomplete="off" spellcheck="false">' +
        '<kbd>esc</kbd>' +
      '</div>' +
      '<div class="ed-cmd-list" id="edCmdList" role="listbox" aria-label="Результати пошуку"></div>' +
      '<div class="ed-cmd-foot"><span><kbd>↑</kbd><kbd>↓</kbd> навігація</span><span><kbd>↵</kbd> відкрити</span><span><kbd>esc</kbd> закрити</span></div>' +
    '</div>';
  doc.body.appendChild(overlay);

  var input = overlay.querySelector('#edCmdInput');
  var list = overlay.querySelector('#edCmdList');
  var flat = [];
  var active = 0;
  var lastFocus = null;

  function score(title, q) {
    var t = title.toLowerCase();
    if (t === q) return 100;
    if (t.indexOf(q) === 0) return 85;
    var at = t.indexOf(q);
    if (at > -1) return 70 - Math.min(30, at + t.length * 0.4);
    var i = 0;
    for (var n = 0; n < t.length && i < q.length; n++) {
      if (t.charAt(n) === q.charAt(i)) i++;
    }
    return i === q.length ? 25 : 0;
  }

  function render(query) {
    var q = (query || '').trim().toLowerCase();
    var found = items.map(function (it, index) {
      return { it: it, s: q ? score(it.title, q) : 1, i: index };
    }).filter(function (x) { return x.s > 0; });

    found.sort(function (a, b) {
      if (q) {
        if (b.s !== a.s) return b.s - a.s;
      } else if (a.it.prio !== b.it.prio) {
        return a.it.prio - b.it.prio;
      }
      return a.it.title.length - b.it.title.length;
    });

    flat = found.slice(0, 40).map(function (x) { return x.it; });
    if (active >= flat.length) active = 0;
    list.textContent = '';

    if (!flat.length) {
      var empty = doc.createElement('div');
      empty.className = 'ed-cmd-empty';
      empty.textContent = 'Нічого не знайдено. Спробуйте інший запит.';
      list.appendChild(empty);
      return;
    }

    var group = '';
    flat.forEach(function (it, index) {
      if (it.group !== group) {
        group = it.group;
        var label = doc.createElement('div');
        label.className = 'ed-cmd-group';
        label.textContent = group;
        list.appendChild(label);
      }
      var opt = doc.createElement('button');
      opt.type = 'button';
      opt.className = 'ed-cmd-opt';
      opt.setAttribute('role', 'option');
      opt.setAttribute('aria-selected', index === active ? 'true' : 'false');
      opt.dataset.index = index;
      var ico = doc.createElement('span');
      ico.className = 'ed-cmd-ico';
      ico.innerHTML = SVG[it.icon] || SVG.section;
      var title = doc.createElement('span');
      title.textContent = it.title;
      opt.appendChild(ico);
      opt.appendChild(title);
      if (it.hint) {
        var hint = doc.createElement('span');
        hint.className = 'ed-cmd-hint';
        hint.textContent = it.hint;
        opt.appendChild(hint);
      }
      opt.addEventListener('mouseenter', function () { setActive(index, false); });
      opt.addEventListener('click', function () { choose(index); });
      list.appendChild(opt);
    });
  }

  function setActive(index, scroll) {
    if (!flat.length) return;
    active = Math.max(0, Math.min(flat.length - 1, index));
    var opts = list.querySelectorAll('.ed-cmd-opt');
    Array.prototype.forEach.call(opts, function (o) {
      var on = Number(o.dataset.index) === active;
      o.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on && scroll) o.scrollIntoView({ block: 'nearest' });
    });
  }

  function flash(el) {
    if (!el || !el.classList) return;
    el.classList.add('ed-flash');
    window.setTimeout(function () { el.classList.remove('ed-flash'); }, 1700);
  }

  function choose(index) {
    var it = flat[index];
    if (!it) return;
    close();
    if (it.href) {
      location.href = it.href;
      return;
    }
    if (it.el) {
      if (it.clickFirst) {
        var head = it.el.querySelector('.accordion-header');
        if (head) head.click();
      }
      window.setTimeout(function () {
        it.el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        flash(it.el);
      }, it.clickFirst ? 180 : 40);
    }
  }

  function openPalette() {
    if (!overlay.hidden) return;
    lastFocus = doc.activeElement;
    overlay.hidden = false;
    root.classList.add('ed-cmd-open');
    input.value = '';
    active = 0;
    render('');
    window.requestAnimationFrame(function () { input.focus(); });
  }

  function close() {
    if (overlay.hidden) return;
    overlay.hidden = true;
    root.classList.remove('ed-cmd-open');
    if (lastFocus && lastFocus.focus && doc.contains(lastFocus)) lastFocus.focus();
  }

  input.addEventListener('input', function () { active = 0; render(input.value); });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1, true); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1, true); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0, true); }
    else if (e.key === 'End') { e.preventDefault(); setActive(flat.length - 1, true); }
  });

  overlay.addEventListener('click', function (e) {
    if (e.target && e.target.getAttribute('data-close')) close();
  });
  if (trigger) trigger.addEventListener('click', openPalette);

  doc.addEventListener('keydown', function (e) {
    var key = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === 'k') {
      e.preventDefault();
      if (overlay.hidden) openPalette(); else close();
      return;
    }
    if (overlay.hidden && key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && !e.target.isContentEditable) {
      e.preventDefault();
      openPalette();
      return;
    }
    if (!overlay.hidden && key === 'escape') {
      e.preventDefault();
      close();
    }
  });
})();
