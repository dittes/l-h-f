(() => {
  'use strict';

  const KEY = 'farmtools-theme';
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const uiScript = document.currentScript || [...document.scripts].find(script => /(?:^|\/)farmtools-ui\.js(?:[?#]|$)/.test(script.src));
  const appBaseUrl = new URL('./', uiScript?.src || window.location.origin + '/');
  const navigationGroups = [
    { label: 'Berechnen', links: [
      ['/fahrgassenrechner/', 'Fahrgassen'], ['/abdrehrechner/', 'Abdrehen'], ['/duengerstreuer/', 'Streuer'], ['/spritzenrechner/', 'Spritze']
    ] },
    { label: 'Planung', links: [
      ['/guellerechner/', 'Gülle & GPS'], ['/hektarzaehler/', 'GPS-Hektar'], ['/saatgutrechner/', 'Saatgut']
    ] },
    { label: 'Vorgaben', links: [
      ['/tools/', 'Compliance'], ['/duengen-heute/', 'Düngung heute'], ['/duengebedarf/', 'Düngebedarf'], ['/pflanzenschutz-check/', 'Pflanzenschutz']
    ] }
  ];

  function readTheme() {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === 'dark' || saved === 'light') return saved;
      localStorage.setItem(KEY, 'light');
    } catch {}
    return 'light';
  }

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.dataset.theme = theme;
    document.body.classList.toggle('dark', isDark);
    if (themeColor) themeColor.content = isDark ? '#101713' : '#173f2a';
    document.querySelectorAll('[data-theme-toggle], #themeToggle').forEach(button => {
      button.setAttribute('aria-pressed', String(isDark));
      button.setAttribute('aria-label', isDark ? 'Helle Darstellung aktivieren' : 'Dunkle Darstellung aktivieren');
      button.title = isDark ? 'Helle Darstellung aktivieren' : 'Dunkle Darstellung aktivieren';
      button.textContent = isDark ? '☼' : '◐';
    });
  }

  function setTheme(theme) {
    try { localStorage.setItem(KEY, theme); } catch {}
    applyTheme(theme);
  }

  function ensureThemeToggle() {
    const header = document.querySelector('.site-header');
    if (!header) return;
    let actions = header.querySelector('.header-actions');
    if (!actions) {
      actions = document.createElement('div');
      actions.className = 'header-actions';
      header.append(actions);
    }
    actions.querySelectorAll('.tool-count').forEach(count => count.remove());
    if (document.getElementById('themeToggle')) return;
    actions.innerHTML = '<button id="themeToggle" class="icon-button" type="button" aria-label="Dunkle Darstellung aktivieren" title="Dunkle Darstellung aktivieren">◐</button>';
  }

  function closeNavigationGroups(except) {
    document.querySelectorAll('.grouped-navigation .nav-group[open]').forEach(group => {
      if (group !== except) group.open = false;
    });
  }

  function isCurrentPath(href) {
    const path = window.location.pathname.replace(/index\.html$/, '').replace(/\/$/, '') || '/';
    const target = new URL(href.replace(/^\//, ''), appBaseUrl).pathname.replace(/\/$/, '') || '/';
    return path === target;
  }

  function enhanceNavigation() {
    document.querySelectorAll('.site-header').forEach(header => {
      const nav = header.querySelector('.tool-nav') || document.createElement('nav');
      if (!nav.isConnected) {
        nav.className = 'tool-nav';
        const actions = header.querySelector('.header-actions');
        header.insertBefore(nav, actions || null);
      }
      if (nav.dataset.enhanced === 'true') return;
      nav.dataset.enhanced = 'true';
      nav.classList.add('grouped-navigation');
      nav.setAttribute('aria-label', 'Werkzeuge');
      const fragment = document.createDocumentFragment();

      navigationGroups.forEach(group => {
        const isActive = group.links.some(([href]) => isCurrentPath(href));
        const details = document.createElement('details');
        details.className = 'nav-group';
        const summary = document.createElement('summary');
        summary.textContent = group.label;
        if (isActive) summary.classList.add('active');
        details.append(summary);
        const menu = document.createElement('div');
        menu.className = 'nav-menu';
        menu.setAttribute('aria-label', `${group.label} – Werkzeuge`);
        group.links.forEach(([href, label]) => {
          const link = document.createElement('a');
          link.href = new URL(href.replace(/^\//, ''), appBaseUrl).href;
          link.textContent = label;
          if (isCurrentPath(href)) {
            link.className = 'active';
            link.setAttribute('aria-current', 'page');
          }
          menu.append(link);
        });
        details.append(menu);
        details.addEventListener('toggle', () => {
          if (details.open) closeNavigationGroups(details);
        });
        fragment.append(details);
      });
      nav.replaceChildren(fragment);
    });
  }

  enhanceNavigation();
  ensureThemeToggle();
  applyTheme(readTheme());

  document.addEventListener('click', event => {
    const themeButton = event.target.closest('[data-theme-toggle], #themeToggle');
    if (themeButton) {
      event.preventDefault();
      event.stopImmediatePropagation();
      setTheme(document.body.classList.contains('dark') ? 'light' : 'dark');
      return;
    }
    if (!event.target.closest('.grouped-navigation')) closeNavigationGroups();
    if (event.target.closest('[data-exit-fullscreen]') && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }, true);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeNavigationGroups();
  });

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register(new URL('service-worker.js', appBaseUrl).pathname).catch(() => {}));
  }

  window.FarmtoolsUI = { getTheme: readTheme, setTheme, exitFullscreen: () => document.exitFullscreen?.() };
})();
