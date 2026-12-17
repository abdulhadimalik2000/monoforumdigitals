(() => {
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pageCache = new Map();
  let isTransitioning = false;

  // --- Navigation Drawer ---
  const nav = document.querySelector('.nav');
  const menu = nav?.querySelector('.menu');

  const toggleMenu = (open) => {
    if (!nav || !menu) return;
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
  };

  if (menu) {
    menu.addEventListener('click', () => {
      toggleMenu(!nav.classList.contains('open'));
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        toggleMenu(false);
        menu.focus();
      }
    });
  }

  const updateActiveNav = (targetUrl) => {
    const targetPath = normalizePath(new URL(targetUrl, location.href).pathname);
    document.querySelectorAll('.nav a[href]').forEach((a) => {
      const linkPath = normalizePath(new URL(a.getAttribute('href'), location.href).pathname);
      if (linkPath === targetPath) {
        a.setAttribute('aria-current', 'page');
      } else {
        a.removeAttribute('aria-current');
      }
    });
  };

  function normalizePath(pathname) {
    const p = pathname.replace(/\/index\.html$/i, '').replace(/\/+$/, '');
    return p || '/';
  }

  if (location.protocol !== 'file:' && /\/index\.html$/i.test(location.pathname)) {
    const clean = location.pathname.replace(/index\.html$/i, '') + location.search + location.hash;
    history.replaceState(history.state, '', clean || '/');
  }

  // --- 3-Layer Curved SVG Curtain (Mandelo signature) ---
  const ensureCurtain = () => {
    let wrap = document.querySelector('.transition-curtain');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'transition-curtain';
      wrap.setAttribute('aria-hidden', 'true');
      wrap.innerHTML =
        '<svg viewBox="0 0 100 100" preserveAspectRatio="none">' +
        '<path data-wave="0" fill="#66c974" d="M 0 105 V 105 Q 50 105 100 105 V 105 Z"></path>' +
        '<path data-wave="1" fill="#f0752f" d="M 0 105 V 105 Q 50 105 100 105 V 105 Z"></path>' +
        '<path data-wave="2" fill="#f99ff8" d="M 0 105 V 105 Q 50 105 100 105 V 105 Z"></path>' +
        '</svg>';
      document.body.append(wrap);
    }
    return {
      wrap,
      waves: [
        wrap.querySelector('[data-wave="0"]'),
        wrap.querySelector('[data-wave="1"]'),
        wrap.querySelector('[data-wave="2"]'),
      ],
    };
  };

  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  const animateCover = () => {
    const { wrap, waves } = ensureCurtain();
    wrap.classList.add('is-active');
    const delays = [0, 85, 170];
    const duration = 430;
    const start = performance.now();

    return new Promise((resolve) => {
      const frame = (now) => {
        const elapsed = now - start;
        let allDone = true;

        waves.forEach((path, idx) => {
          const local = Math.max(0, Math.min(1, (elapsed - delays[idx]) / duration));
          if (local < 1) allDone = false;
          const p = easeInOut(local);
          const edge = 105 - p * 120; // 105 -> -15
          const arch = Math.sin(local * Math.PI) * 26;
          const curve = edge - arch;
          path.setAttribute('d', `M 0 105 V ${edge.toFixed(2)} Q 50 ${curve.toFixed(2)} 100 ${edge.toFixed(2)} V 105 Z`);
        });

        if (!allDone) {
          requestAnimationFrame(frame);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(frame);
    });
  };

  const animateReveal = () => {
    const { wrap, waves } = ensureCurtain();
    // Hide underlying green/orange layers before pink peels upward
    waves[0].setAttribute('d', 'M 0 105 V 105 Q 50 105 100 105 V 105 Z');
    waves[1].setAttribute('d', 'M 0 105 V 105 Q 50 105 100 105 V 105 Z');
    waves[2].setAttribute('d', 'M 0 115 Q 50 115 100 115 V -15 H 0 Z');

    const duration = 480;
    const start = performance.now();

    return new Promise((resolve) => {
      const frame = (now) => {
        const local = Math.max(0, Math.min(1, (now - start) / duration));
        const p = easeInOut(local);
        const edge = 115 - p * 130; // 115 -> -15
        const arch = Math.sin(local * Math.PI) * 28;
        const curve = edge - arch;
        waves[2].setAttribute('d', `M 0 ${edge.toFixed(2)} Q 50 ${curve.toFixed(2)} 100 ${edge.toFixed(2)} V -15 H 0 Z`);

        if (local < 1) {
          requestAnimationFrame(frame);
        } else {
          waves[2].setAttribute('d', 'M 0 105 V 105 Q 50 105 100 105 V 105 Z');
          wrap.classList.remove('is-active');
          resolve();
        }
      };
      requestAnimationFrame(frame);
    });
  };

  // Play reveal if redirected via fallback MPA navigation
  if (sessionStorage.getItem('mf_reveal') === '1') {
    sessionStorage.removeItem('mf_reveal');
    if (!reducedMotion()) {
      animateReveal();
    }
  }

  // --- Fetch & Swap Helpers ---
  const fetchPageHtml = async (url) => {
    const cleanUrl = url.split('#')[0];
    if (pageCache.has(cleanUrl)) {
      return pageCache.get(cleanUrl);
    }
    const res = await fetch(cleanUrl, { credentials: 'same-origin' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    pageCache.set(cleanUrl, html);
    return html;
  };

  const applyFetchedPage = (html, targetUrl) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const newMain = doc.getElementById('main-content');
    const currentMain = document.getElementById('main-content');
    if (!newMain || !currentMain) {
      throw new Error('Missing #main-content');
    }

    document.title = doc.title;

    const newDesc = doc.querySelector('meta[name="description"]')?.getAttribute('content');
    const curDesc = document.querySelector('meta[name="description"]');
    if (newDesc && curDesc) curDesc.setAttribute('content', newDesc);

    const newCanon = doc.querySelector('link[rel="canonical"]')?.getAttribute('href');
    const curCanon = document.querySelector('link[rel="canonical"]');
    if (newCanon && curCanon) curCanon.setAttribute('href', newCanon);

    currentMain.replaceWith(document.importNode(newMain, true));
    updateActiveNav(targetUrl);
    initPageInteractions();

    const parsedUrl = new URL(targetUrl, location.href);
    if (parsedUrl.hash) {
      const targetEl = document.getElementById(parsedUrl.hash.slice(1));
      if (targetEl) targetEl.scrollIntoView({ behavior: 'auto' });
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }

    const updatedMain = document.getElementById('main-content');
    updatedMain?.focus({ preventScroll: true });
  };

  const navigateWithCurtain = async (targetUrl, pushHistory = true) => {
    if (isTransitioning) return;
    isTransitioning = true;
    toggleMenu(false);

    if (reducedMotion() || location.protocol === 'file:') {
      try {
        if (location.protocol === 'file:') throw new Error('file protocol');
        const html = await fetchPageHtml(targetUrl);
        if (pushHistory) history.pushState({ url: targetUrl }, '', targetUrl);
        applyFetchedPage(html, targetUrl);
      } catch {
        if (location.protocol !== 'file:' || !reducedMotion()) {
          sessionStorage.setItem('mf_reveal', '1');
        }
        const fallbackUrl = location.protocol === 'file:' && /\/$/.test(targetUrl) ? `${targetUrl}index.html` : targetUrl;
        window.location.href = fallbackUrl;
      } finally {
        isTransitioning = false;
      }
      return;
    }

    try {
      const [html] = await Promise.all([
        fetchPageHtml(targetUrl),
        animateCover(),
      ]);
      if (pushHistory) history.pushState({ url: targetUrl }, '', targetUrl);
      applyFetchedPage(html, targetUrl);
      await animateReveal();
    } catch {
      sessionStorage.setItem('mf_reveal', '1');
      window.location.href = targetUrl;
    } finally {
      isTransitioning = false;
    }
  };

  // Preload internal pages on hover/focus
  const shouldInterceptLink = (a) => {
    const href = a.getAttribute('href');
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return false;
    if (a.target && a.target !== '_self') return false;
    if (a.hasAttribute('download')) return false;
    const url = new URL(href, location.href);
    if (url.origin !== location.origin) return false;
    return true;
  };

  document.addEventListener('pointerenter', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a || location.protocol === 'file:' || !shouldInterceptLink(a)) return;
    const url = new URL(a.getAttribute('href'), location.href).href;
    fetchPageHtml(url).catch(() => {});
  }, true);

  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest('a[href]');
    if (!a || !shouldInterceptLink(a)) return;

    const target = new URL(a.getAttribute('href'), location.href);
    const sameDoc = normalizePath(target.pathname) === normalizePath(location.pathname);

    if (sameDoc && target.hash) {
      toggleMenu(false);
      return;
    }

    e.preventDefault();
    if (sameDoc && !target.hash) {
      toggleMenu(false);
      window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
      return;
    }

    navigateWithCurtain(target.href, true);
  });

  window.addEventListener('popstate', () => {
    navigateWithCurtain(location.href, false);
  });

  // --- Accessible ARIA + :user-invalid Sync (per validate-input-after-interaction guide) ---
  let announcer = null;
  let announceTimer;
  let announcedField;
  const flagged = new WeakSet();
  const announced = new WeakSet();
  const dirtyState = new WeakMap();
  const supportsUserInvalid = CSS.supports('selector(:user-invalid)');

  const getAnnouncer = () => {
    if (!announcer) {
      announcer = document.createElement('div');
      announcer.setAttribute('aria-live', 'polite');
      announcer.className = 'visually-hidden';
      document.body.append(announcer);
    }
    return announcer;
  };

  const linkError = (el, shown) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const spokenText = (node) => {
    const copy = node.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    copy.querySelectorAll('[role="img"][aria-label]').forEach((n) => {
      n.replaceWith(`${n.getAttribute('aria-label')}: `);
    });
    return copy.textContent.replace(/\s+/g, ' ').trim();
  };

  const announceError = (el) => {
    const error = document.getElementById(el.dataset.error);
    if (!error) return;
    const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : '';
    const region = getAnnouncer();
    clearTimeout(announceTimer);
    region.textContent = '';
    announcedField = el;
    announceTimer = setTimeout(() => {
      region.textContent = label + spokenText(error);
    }, 500);
  };

  const syncAria = (el, announce = false) => {
    if (!el.matches?.('input, select, textarea')) return;
    const invalid = supportsUserInvalid
      ? el.matches(':user-invalid')
      : el.classList.contains('user-invalid-fallback');

    if (invalid) {
      if (announce && !announced.has(el)) {
        announceError(el);
        announced.add(el);
      }
      el.setAttribute('aria-invalid', 'true');
      linkError(el, true);
      flagged.add(el);
    } else if (flagged.has(el) || el.getAttribute('aria-invalid') !== 'true') {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
      flagged.delete(el);
      announced.delete(el);
      if (announcedField === el) {
        clearTimeout(announceTimer);
        if (announcer) announcer.textContent = '';
      }
    }
  };

  if (!supportsUserInvalid) {
    const updateFallback = (input) => {
      const valid = input.validity.valid;
      input.classList.toggle('user-invalid-fallback', !valid);
      input.classList.toggle('user-valid-fallback', valid);
    };
    document.addEventListener('blur', (e) => {
      const el = e.target;
      if (!el.checkValidity) return;
      const st = dirtyState.get(el) || { interacted: false, blurred: false };
      st.blurred = true;
      dirtyState.set(el, st);
      if (st.interacted) updateFallback(el);
    }, true);
    document.addEventListener('input', (e) => {
      const el = e.target;
      if (!el.checkValidity) return;
      const st = dirtyState.get(el) || { interacted: false, blurred: false };
      st.interacted = true;
      dirtyState.set(el, st);
      if (st.blurred) updateFallback(el);
    });
    document.addEventListener('invalid', (e) => {
      if (!e.target.checkValidity) return;
      dirtyState.set(e.target, { interacted: true, blurred: true });
      updateFallback(e.target);
    }, true);
  }

  document.addEventListener('blur', (e) => syncAria(e.target, true), true);
  document.addEventListener('input', (e) => {
    if (e.target.hasAttribute('aria-invalid')) syncAria(e.target);
  });
  document.addEventListener('change', (e) => syncAria(e.target, true), true);
  document.addEventListener('invalid', (e) => {
    announced.add(e.target);
    syncAria(e.target);
  }, true);
  document.addEventListener('reset', (e) => {
    setTimeout(() => [...e.target.elements].forEach((el) => {
      el.classList.remove('user-invalid-fallback', 'user-valid-fallback');
      dirtyState.delete(el);
      syncAria(el);
    }));
  }, true);

  let cycleTimer = null;

  // --- Page-Specific Interactive Initializer ---
  function initPageInteractions() {
    clearInterval(cycleTimer);
    cycleTimer = null;

    // 0. Inline cycling badge in "Tell [badge] us more" (Contact / Review page)
    const cycleBox = document.querySelector('[data-inline-cycle]');
    if (cycleBox && !reducedMotion()) {
      const cycleImg = cycleBox.querySelector('img');
      const frames = [
        { src: 'assets/art/candle.svg', bg: 'var(--orange)' },
        { src: 'assets/art/reel.svg', bg: 'var(--pink)' },
        { src: 'assets/art/bottle.svg', bg: 'var(--green)' },
        { src: 'assets/art/page.svg', bg: 'var(--sky)' },
        { src: 'assets/art/parcel.svg', bg: 'var(--sand)' },
      ];
      let idx = 0;
      cycleTimer = setInterval(() => {
        idx = (idx + 1) % frames.length;
        if (cycleImg) cycleImg.src = frames[idx].src;
        cycleBox.style.setProperty('--c', frames[idx].bg);
      }, 2200);
    }

    // 1. Store Review Form
    const form = document.getElementById('review-form');
    if (form) {
      form.noValidate = true;
      form.querySelectorAll('input, select, textarea').forEach((el) => syncAria(el));

      const status = form.querySelector('.status');
      const button = form.querySelector('button[type="submit"]');
      const endpoint = form.dataset.endpoint;
      if (endpoint) document.getElementById('note')?.remove();

      form.addEventListener('submit', async (e) => {
        if (!form.checkValidity()) {
          e.preventDefault();
          const firstInvalid = form.querySelector(':invalid');
          firstInvalid?.focus();
          return;
        }
        e.preventDefault();
        const data = new FormData(form);
        if (!endpoint) {
          const phone = data.get('phone') ? `\nPhone: ${data.get('phone')}` : '';
          const project = data.get('project') ? `\nProject: ${data.get('project')}` : '';
          const text =
            `Hi Monoforum, I'd like a free store review.\n\n` +
            `Name: ${data.get('name')}\n` +
            `Email: ${data.get('email')}\n` +
            `Store: ${data.get('store')}${phone}${project}\n\n` +
            `${data.get('text')}`;
          window.open('https://wa.me/97477986334?text=' + encodeURIComponent(text), '_blank', 'noopener');
          status.textContent = 'Your message is ready in WhatsApp. Press send there to reach us.';
          return;
        }
        button.disabled = true;
        try {
          const res = await fetch(endpoint, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
          if (!res.ok) throw new Error('Request failed');
          form.reset();
          status.textContent = 'Thanks! We’ve received your request and will follow up by email.';
        } catch {
          status.textContent = 'That didn’t send. Please try again, or call us on +974 7798 6334.';
        } finally {
          button.disabled = false;
        }
      });
    }

    // 2. Work Page Category Filters & Native Case Dialog
    const filterButtons = document.querySelectorAll('.filter-btn');
    const workCards = document.querySelectorAll('.work-card[data-category]');
    if (filterButtons.length && workCards.length) {
      filterButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const selected = btn.dataset.filter;
          filterButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
          workCards.forEach((card) => {
            const matches = selected === 'all' || card.dataset.category === selected;
            card.hidden = !matches;
          });
        });
      });
    }

    const dialog = document.getElementById('case-dialog');
    if (dialog) {
      const dImg = dialog.querySelector('[data-case-img]');
      const dTitle = dialog.querySelector('[data-case-title]');
      const dTags = dialog.querySelector('[data-case-tags]');
      const dDesc = dialog.querySelector('[data-case-desc]');
      const dOutcome = dialog.querySelector('[data-case-outcome]');
      const closeBtn = dialog.querySelector('.case-dialog__close');

      document.querySelectorAll('.work-card[data-case-title]').forEach((card) => {
        const openCase = () => {
          dTitle.textContent = card.dataset.caseTitle || '';
          dDesc.textContent = card.dataset.caseDesc || '';
          dOutcome.textContent = card.dataset.caseOutcome || '';
          dImg.src = card.dataset.caseImg || '';
          dImg.alt = card.dataset.caseAlt || '';

          dTags.replaceChildren();
          (card.dataset.caseTags || '').split(',').forEach((tag) => {
            if (!tag.trim()) return;
            const span = document.createElement('span');
            span.textContent = tag.trim();
            dTags.append(span);
          });

          dialog.showModal();
        };

        card.addEventListener('click', openCase);
      });

      closeBtn?.addEventListener('click', () => dialog.close());
      dialog.addEventListener('click', (e) => {
        if (e.target === dialog) dialog.close();
      });
    }
  }

  updateActiveNav(location.href);
  initPageInteractions();
})();
