(function () {
  'use strict';

  var state = { q: '', cat: 'all', scope: 'all', sort: 'name' };
  var SCOPE_RANK = { project: 0, global: 1, builtin: 2 };
  var CAT_ORDER = ['设计 · 前端', '开发流程', '技能管理', '办公文档', '部署 · 交付', '测试 · 质量', '环境 · 运维', '架构 · 后端', '其他'];
  function catRank(c) { var i = CAT_ORDER.indexOf(c); return i === -1 ? 99 : i; }
  var DATA = null;
  var lastFocus = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function size(mb) {
    if (mb >= 1) return mb.toFixed(1) + ' MB';
    var kb = Math.round(mb * 1024);
    return (kb < 1 ? '<1' : String(kb)) + ' KB';
  }
  function scopeText(s) { return s === 'project' ? '项目' : s === 'builtin' ? '内置' : '全局'; }

  function match(s) {
    if (state.scope !== 'all' && s.scope !== state.scope) return false;
    if (state.cat !== 'all' && s.category !== state.cat) return false;
    if (!state.q) return true;
    var hay = (s.name + ' ' + (s.title || '') + ' ' + (s.blurb || '') + ' ' + s.description + ' ' + s.category + ' ' + s.source).toLowerCase();
    return hay.indexOf(state.q) !== -1;
  }

  function sortList(list) {
    return list.slice().sort(function (a, b) {
      if (state.sort === 'size') return b.sizeMb - a.sizeMb || a.name.localeCompare(b.name);
      if (state.sort === 'files') return b.files - a.files || a.name.localeCompare(b.name);
      if (state.sort === 'recent') {
        var ta = a.installedAt ? Date.parse(a.installedAt) : 0;
        var tb = b.installedAt ? Date.parse(b.installedAt) : 0;
        return tb - ta || a.name.localeCompare(b.name);
      }
      var so = (SCOPE_RANK[a.scope] || 0) - (SCOPE_RANK[b.scope] || 0);
      if (so) return so;
      var co = catRank(a.category) - catRank(b.category);
      return co || a.name.localeCompare(b.name);
    });
  }

  function renderHero() {
    var st = DATA.stats;
    $('#nav-count').textContent = st.total;
    $('#hero-lede').innerHTML = '';
    $('#hero-lede').append('技能大全收录了 ');
    var strong = el('strong', null, String(st.total));
    $('#hero-lede').append(strong);
    var scopes = [st.global, st.project, st.builtin].filter(function (n) { return n > 0; }).length;
    $('#hero-lede').append(' 个技能，分 ' + scopes + ' 处存放。每个都有中文名、一句人话说明，点开就是完整手册。');

    var facts = $('#hero-facts');
    facts.textContent = '';
    [['全局', st.global], ['项目', st.project], ['内置', st.builtin], ['占用', size(st.sizeMb)], ['来源仓库', st.sources]].forEach(function (pair) {
      var s = el('span');
      s.appendChild(el('b', null, String(pair[1])));
      s.appendChild(document.createTextNode(' ' + pair[0]));
      facts.appendChild(s);
    });

    var when = new Date(DATA.generatedAt);
    var stamp = '更新于 ' + when.toLocaleString('zh-CN', { hour12: false });
    $('#generated').textContent = stamp;
    $('#foot-time').textContent = DATA.generatedAt.slice(0, 10);
    $('#stage-hint').textContent = '点一下打招呼 · 拖动旋转';
  }

  function renderChips() {
    var box = $('#chips');
    box.textContent = '';
    var all = el('button', 'chip is-on');
    all.type = 'button';
    all.dataset.cat = 'all';
    all.appendChild(el('span', null, '全部'));
    all.appendChild(el('span', 'n', String(DATA.stats.total)));
    box.appendChild(all);

    DATA.categories.forEach(function (c) {
      var b = el('button', 'chip');
      b.type = 'button';
      b.dataset.cat = c.key;
      var d = el('span', 'd');
      d.style.background = c.color;
      b.appendChild(d);
      b.appendChild(el('span', null, c.key));
      b.appendChild(el('span', 'n', String(c.count)));
      box.appendChild(b);
    });

    box.addEventListener('click', function (e) {
      var btn = e.target.closest('.chip');
      if (!btn || btn.dataset.cat === state.cat) return;
      state.cat = btn.dataset.cat;
      [].forEach.call(box.children, function (c) { c.classList.toggle('is-on', c === btn); });
      render();
    });
  }

  function card(s, i) {
    var b = el('button', 'card');
    b.type = 'button';
    b.style.animationDelay = Math.min(i * 14, 260) + 'ms';
    b.appendChild(el('h3', null, s.title || s.name));
    b.appendChild(el('div', 'orig', s.name));
    b.appendChild(el('p', 'blurb', s.blurb || s.description));

    var meta = el('div', 'meta');
    var cat = el('span', 'cat');
    var d = el('span', 'd');
    d.style.background = s.categoryColor;
    cat.appendChild(d);
    cat.appendChild(document.createTextNode(s.category));
    meta.appendChild(cat);
    meta.appendChild(el('span', 'size', s.files ? size(s.sizeMb || 0) : '内置'));
    meta.appendChild(el('span', 'src', s.source || '本地安装'));
    b.appendChild(meta);

    b.insertAdjacentHTML('beforeend', '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>');
    b.addEventListener('click', function () { openSheet(s, b); });
    return b;
  }

  function renderSkeletons() {
    var grid = $('#grid');
    grid.textContent = '';
    for (var i = 0; i < 8; i++) {
      var d = document.createElement('div');
      d.className = 'skel';
      grid.appendChild(d);
    }
  }

  function render() {
    var list = sortList(DATA.skills.filter(match));
    var grid = $('#grid');
    grid.textContent = '';
    var frag = document.createDocumentFragment();
    list.forEach(function (s, i) { frag.appendChild(card(s, i)); });
    grid.appendChild(frag);
    var empty = $('#empty');
    empty.hidden = list.length > 0;
    if (!list.length) {
      empty.innerHTML = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>' +
        '没有匹配的技能 <button type="button" id="reset">清空筛选</button>';
      var rb = document.getElementById('reset');
      if (rb) rb.onclick = resetAll;
    }
    $('#count').textContent = list.length === DATA.stats.total
      ? '共 ' + list.length + ' 个'
      : list.length + ' / ' + DATA.stats.total + ' 个';
  }

  function fact(dl, k, v) {
    if (!v) return;
    var box = el('div');
    box.appendChild(el('dt', null, k));
    box.appendChild(el('dd', null, v));
    dl.appendChild(box);
  }

  function openSheet(s, opener) {
    lastFocus = opener || document.activeElement;
    $('#sheet-title').textContent = s.title || s.name;
    $('#sheet-name').textContent = s.name;
    $('#sheet-blurb').textContent = s.blurb || s.description;

    var tags = $('#sheet-tags');
    tags.textContent = '';
    var t1 = el('span', 'tag scope-' + s.scope, scopeText(s.scope));
    tags.appendChild(t1);
    tags.appendChild(el('span', 'tag', s.category));
    if (s.commit) tags.appendChild(el('span', 'tag', '@' + s.commit));
    if (s.license) tags.appendChild(el('span', 'tag', s.license));

    var dl = $('#sheet-facts');
    dl.textContent = '';
    fact(dl, '来源', s.source || '本地手动安装');
    fact(dl, '安装目录', s.path || 'DSH 内置');
    fact(dl, '文件 · 体积', (s.files || 0) + ' 个 · ' + size(s.sizeMb || 0));
    fact(dl, '安装时间', s.installedAt ? new Date(s.installedAt).toLocaleDateString('zh-CN') : '未知');

    var body = $('#sheet-body');
    body.textContent = '';
    if (s.scripts && s.scripts.length) {
      var row = el('div', 'scripts');
      s.scripts.slice(0, 12).forEach(function (n) { row.appendChild(el('code', null, n)); });
      if (s.scripts.length > 12) row.appendChild(el('span', 'more', '+' + (s.scripts.length - 12)));
      body.appendChild(row);
    }
    var prose = el('div', 'prose');
    prose.innerHTML = s.contentHtml || '<p>没有更多说明。</p>';
    body.appendChild(prose);

    var sheet = $('#sheet');
    var panel = sheet.querySelector('.sheet-panel');
    sheet.hidden = false;

    var gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = 'hidden';
    if (gap > 0) document.body.style.paddingRight = gap + 'px';

    var shell = document.querySelector('.shell');
    if (shell) shell.setAttribute('aria-hidden', 'true');
    document.title = (s.title || s.name) + ' · 技能大全';

    panel.scrollTop = 0;
    panel.classList.remove('is-scrolled');
    panel.focus({ preventScroll: true });
    if (history.replaceState) history.replaceState(null, '', '#' + encodeURIComponent(s.name));
  }

  function closeSheet() {
    var sheet = $('#sheet');
    if (sheet.hidden) return;
    sheet.hidden = true;
    document.body.style.overflow = '';
    document.body.style.paddingRight = '';
    var shell = document.querySelector('.shell');
    if (shell) shell.removeAttribute('aria-hidden');
    document.title = '技能大全 · Skills';
    if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function resetAll() {
    var input = $('#search');
    state.q = ''; state.cat = 'all'; state.scope = 'all';
    if (input) { input.value = ''; input.closest('.search').classList.remove('has-value'); }
    var chips = $('#chips');
    if (chips) [].forEach.call(chips.children, function (c, i) { c.classList.toggle('is-on', i === 0); });
    var sc = $('#scope');
    if (sc) [].forEach.call(sc.children, function (c, i) { c.classList.toggle('is-on', i === 0); });
    render();
    if (input) input.focus();
  }

  function initScrollRail() {
    var rail = document.querySelector('.scroll-rail');
    var thumb = document.getElementById('scroll-thumb');
    if (!rail || !thumb) return;

    var drag = null;
    var hideTimer = null;

    function metrics() {
      var doc = document.documentElement;
      var vh = window.innerHeight;
      var sh = doc.scrollHeight;
      var trackH = vh;
      var ratio = Math.min(1, vh / sh);
      var thumbH = Math.max(36, trackH * ratio);
      var maxTop = trackH - thumbH;
      var maxScroll = sh - vh;
      var top = maxScroll > 0 ? (window.scrollY / maxScroll) * maxTop : 0;
      return { thumbH: thumbH, top: top, maxScroll: maxScroll };
    }

    function paint() {
      var m = metrics();
      thumb.style.height = m.thumbH + 'px';
      thumb.style.top = m.top + 'px';
      var overflowing = document.documentElement.scrollHeight > window.innerHeight + 4;
      rail.style.display = overflowing ? '' : 'none';
    }

    function wake() {
      rail.classList.add('is-active');
      clearTimeout(hideTimer);
      if (!drag) {
        hideTimer = setTimeout(function () { rail.classList.remove('is-active'); }, 1100);
      }
    }

    function onScroll() { paint(); wake(); }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { paint(); }, { passive: true });

    thumb.addEventListener('pointerdown', function (e) {
      var m = metrics();
      drag = { startY: e.clientY, startScroll: window.scrollY, ratio: m.maxScroll / Math.max(1, thumb.clientHeight * (window.innerHeight / m.thumbH) - window.innerHeight) };
      drag.travel = (document.documentElement.scrollHeight - window.innerHeight) / (window.innerHeight - m.thumbH || 1);
      thumb.setPointerCapture && thumb.setPointerCapture(e.pointerId);
      wake();
      e.preventDefault();
    });

    window.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dy = e.clientY - drag.startY;
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo(0, Math.max(0, drag.startScroll + dy * drag.travel));
      wake();
    });

    window.addEventListener('pointerup', function () {
      if (!drag) return;
      drag = null;
      document.documentElement.style.scrollBehavior = '';
      wake();
    });

    paint();
    wake();
  }

  function initScrollUI() {
    var bar = document.getElementById('progress-bar');
    var ring = document.getElementById('ring-fg');
    var top = document.getElementById('to-top');
    var CIRC = 125.6;
    var ticking = false;

    function update() {
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      if (bar) bar.style.width = (progress * 100).toFixed(2) + '%';
      document.body.classList.toggle('is-scrolled', window.scrollY > 8);
      if (ring) ring.style.strokeDashoffset = String(CIRC * (1 - progress));
      if (top) {
        var show = window.scrollY > 420;
        top.hidden = false;
        top.classList.toggle('is-visible', show);
        top.setAttribute('aria-hidden', show ? 'false' : 'true');
        top.tabIndex = show ? 0 : -1;
      }
      ticking = false;
    }

    function onScroll() {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();

    if (top) {
      top.addEventListener('click', function () {
        var smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      });
    }
  }

  function initSpotlight() {
    var grid = document.getElementById('grid');
    var queued = false;
    var lastEvent = null;
    grid.addEventListener('pointermove', function (e) {
      lastEvent = e;
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        var card = lastEvent.target.closest && lastEvent.target.closest('.card');
        if (!card) return;
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (((lastEvent.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (((lastEvent.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
      });
    }, { passive: true });
  }

  function initGridKeys() {
    var grid = document.getElementById('grid');
    grid.addEventListener('keydown', function (e) {
      var keys = { ArrowDown: 1, ArrowUp: 1, ArrowLeft: 1, ArrowRight: 1, Home: 1, End: 1 };
      if (!keys[e.key]) return;
      var cards = Array.prototype.slice.call(grid.querySelectorAll('.card'));
      var i = cards.indexOf(document.activeElement);
      if (i < 0) return;
      var cols = 1;
      var firstTop = cards[0].offsetTop;
      for (var k = 0; k < cards.length; k++) {
        if (cards[k].offsetTop === firstTop) cols++;
        else break;
      }
      var next = i;
      if (e.key === 'ArrowRight') next = Math.min(cards.length - 1, i + 1);
      else if (e.key === 'ArrowLeft') next = Math.max(0, i - 1);
      else if (e.key === 'ArrowDown') next = Math.min(cards.length - 1, i + cols);
      else if (e.key === 'ArrowUp') next = Math.max(0, i - cols);
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = cards.length - 1;
      if (next !== i) {
        e.preventDefault();
        cards[next].focus();
        cards[next].scrollIntoView({ block: 'nearest' });
      }
    });
  }

  function wire() {
    var input = $('#search');
    var box = input.closest('.search');
    box.insertAdjacentHTML('beforeend', '<button type="button" class="clear" aria-label="清空搜索"><svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>');
    var clearBtn = box.querySelector('.clear');
    clearBtn.addEventListener('click', function () {
      input.value = '';
      state.q = '';
      box.classList.remove('has-value');
      render();
      input.focus();
    });
    input.addEventListener('input', function () {
      box.classList.toggle('has-value', !!input.value);
    });
    var timer = null;
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { state.q = input.value.trim().toLowerCase(); render(); }, 100);
    });

    $('#scope').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      state.scope = b.dataset.scope;
      [].forEach.call(this.children, function (c) { c.classList.toggle('is-on', c === b); });
      render();
    });

    $('#sort').addEventListener('change', function () { state.sort = this.value; render(); });
    $('#sheet-close').addEventListener('click', closeSheet);
    $('#sheet').addEventListener('click', function (e) { if (e.target.dataset.close) closeSheet(); });

    var resetBtn = $('#reset');
    if (resetBtn) resetBtn.addEventListener('click', resetAll);

    var panelEl = $('#sheet .sheet-panel');
    if (panelEl) {
      panelEl.addEventListener('scroll', function () {
        panelEl.classList.toggle('is-scrolled', panelEl.scrollTop > 4);
      }, { passive: true });
    }

    document.addEventListener('keydown', function (e) {
      var tag = document.activeElement.tagName;
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') { closeSheet(); return; }
      if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault(); input.focus(); input.select();
      }
    });

    $('#sheet').addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var f = this.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  function deepLink() {
    var name = decodeURIComponent((location.hash || '').replace('#', ''));
    if (!name) return;
    var s = DATA.skills.filter(function (x) { return x.name === name || x.title === name; })[0];
    if (s) openSheet(s, null);
  }

  renderSkeletons();

  fetch('data/skills.json', { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (data) {
      DATA = data;
      window.__SKILLS_DATA__ = data;
      renderHero();
      renderChips();
      wire();
      render();
      initScrollUI();
      initScrollRail();
      initSpotlight();
      initGridKeys();
      deepLink();
      document.dispatchEvent(new CustomEvent('skills:ready', { detail: data }));
    })
    .catch(function (err) {
      $('#count').textContent = '数据加载失败：' + err.message;
      $('#empty').hidden = false;
      $('#empty').textContent = '读不到 data/skills.json，请通过容器或本地 http 服务打开页面。';
    });
})();
