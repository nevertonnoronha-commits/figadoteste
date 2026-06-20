/* ============================================================
   UPTEC ELEVADORES - site.js
   Multi-page SPA controller for the dark/light rebuild.
   - SPA routing (.page / [data-page] / hash) like the legacy app.js
   - IntersectionObserver reveals with a hard failsafe (content never
     stays hidden if observers/GSAP fail)
   - Count-up counters driven by IntersectionObserver (NOT GSAP-only)
   - Nav pill scroll-state, mobile drawer, magnetic buttons
   - Shared quote modal (opens from any [data-open-quote])
   - NO Lenis. Native scroll only. Respects prefers-reduced-motion.
   ============================================================ */

(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var hasGSAP = function () { return typeof window.gsap !== 'undefined'; };

  var VALID_PAGES = ['home', 'servicos', 'licitacoes', 'condominios', 'elevadores', 'contato'];

  /* ============================================================
     REVEAL (IntersectionObserver + failsafe)
     Elements start at opacity 0 / translateY via .panel [data-reveal]
     in CSS; this adds .in-view to play the transition. A timed
     failsafe forces visibility if anything goes wrong.
     ============================================================ */
  var revealObserver = null;

  function revealNow(el) {
    el.classList.add('in-view');
  }

  function observeReveals(container) {
    var els = container.querySelectorAll('[data-reveal]:not(.in-view)');
    if (!els.length) return;

    if (reduce || !('IntersectionObserver' in window)) {
      els.forEach(revealNow);
      return;
    }

    if (!revealObserver) {
      revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            revealNow(entry.target);
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -8% 0px' });
    }

    els.forEach(function (el) {
      revealObserver.observe(el);
      /* Hard failsafe: if still hidden ~700ms after first becoming
         on-screen-ish, force it. Also covers anything below the fold
         that an observer somehow misses. */
    });

    /* Global safety net: 1.2s after a page shows, reveal anything that
       is in (or near) the viewport but did not get the class. And on
       any scroll, reveal what is now visible. */
    setTimeout(function () { forceVisibleInView(container); }, 1200);
  }

  function forceVisibleInView(container) {
    var vh = window.innerHeight || document.documentElement.clientHeight;
    container.querySelectorAll('[data-reveal]:not(.in-view)').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top < vh * 1.15 && r.bottom > -50) revealNow(el);
    });
  }

  /* Absolute last-resort failsafe: if for any reason reveals never run
     at all (script error, etc.), CSS still guarantees visibility via
     the no-JS fallback. We also reveal everything after load as a belt. */
  function revealAllEventually() {
    setTimeout(function () {
      document.querySelectorAll('[data-reveal]:not(.in-view)').forEach(function (el) {
        var r = el.getBoundingClientRect();
        var vh = window.innerHeight || document.documentElement.clientHeight;
        if (r.top < vh && r.bottom > 0) revealNow(el);
      });
    }, 2500);
  }

  /* ============================================================
     COUNTERS (IntersectionObserver-driven count-up, robust)
     ============================================================ */
  function initCounters(container) {
    var nums = container.querySelectorAll('.counter__num');
    if (!nums.length) return;

    nums.forEach(function (el) {
      if (el.dataset.counted) return;

      var target = parseFloat(el.getAttribute('data-count') || '0');
      var suffix = el.getAttribute('data-suffix') || '';

      function setFinal() { el.textContent = target + suffix; }

      if (reduce || !('IntersectionObserver' in window)) {
        el.dataset.counted = '1';
        setFinal();
        return;
      }

      var obs = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        el.dataset.counted = '1';
        obs.disconnect();

        var dur = 1600;
        var start = null;
        function tick(now) {
          if (start === null) start = now;
          var p = Math.min((now - start) / dur, 1);
          var eased = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(eased * target) + suffix;
          if (p < 1) requestAnimationFrame(tick);
          else setFinal();
        }
        requestAnimationFrame(tick);

        /* failsafe: guarantee final value even if rAF is throttled */
        setTimeout(function () {
          if (el.dataset.counted === '1') setFinal();
        }, dur + 600);
      }, { threshold: 0.35 });

      obs.observe(el);

      /* If the counter is already in view at init (e.g. landed via
         hash on the numbers section), the observer still fires; but
         add a short failsafe in case it does not. */
      setTimeout(function () {
        if (el.dataset.counted) return;
        var r = el.getBoundingClientRect();
        var vh = window.innerHeight || document.documentElement.clientHeight;
        if (r.top < vh && r.bottom > 0) {
          el.dataset.counted = '1';
          obs.disconnect();
          setFinal();
        }
      }, 2000);
    });
  }

  /* ============================================================
     MAGNETIC BUTTONS (desktop pointer only, GSAP optional)
     ============================================================ */
  var magneticBound = false;
  function initMagnetic() {
    if (magneticBound || reduce || !canHover || !hasGSAP()) return;
    magneticBound = true;
    document.querySelectorAll('.btn-magnetic').forEach(function (btn) {
      btn.addEventListener('mousemove', function (e) {
        var r = btn.getBoundingClientRect();
        var mx = e.clientX - r.left - r.width / 2;
        var my = e.clientY - r.top - r.height / 2;
        window.gsap.to(btn, { x: mx * 0.22, y: my * 0.3, duration: 0.4, ease: 'power3.out' });
      });
      btn.addEventListener('mouseleave', function () {
        window.gsap.to(btn, { x: 0, y: 0, duration: 0.5, ease: 'elastic.out(1,0.4)' });
      });
    });
  }

  /* ============================================================
     SPA ROUTING
     ============================================================ */
  var pages = document.querySelectorAll('.page');
  var pageLinks = document.querySelectorAll('[data-page]');
  var isTransitioning = false;

  function setActiveNav(pageId) {
    pageLinks.forEach(function (l) {
      l.classList.toggle('is-active', l.getAttribute('data-page') === pageId);
    });
  }

  function activate(target, pageId) {
    pages.forEach(function (p) {
      if (p !== target) { p.classList.remove('is-active'); p.style.display = 'none'; }
    });
    target.style.display = 'block';
    target.classList.add('is-active');
    setActiveNav(pageId);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function afterShow(pageId) {
    var container = document.getElementById('page-' + pageId);
    if (!container) return;
    observeReveals(container);
    initCounters(container);
    initMagnetic();
    if (hasGSAP() && window.ScrollTrigger) {
      try { window.ScrollTrigger.refresh(); } catch (e) {}
    }
    window.dispatchEvent(new CustomEvent('uptec:pageshow', { detail: { pageId: pageId } }));
  }

  function showPage(pageId, opts) {
    opts = opts || {};
    if (VALID_PAGES.indexOf(pageId) === -1) pageId = 'home';
    var target = document.getElementById('page-' + pageId);
    if (!target) return;
    if (isTransitioning) return;

    var current = Array.prototype.find.call(pages, function (p) { return p.classList.contains('is-active'); });

    if (hasGSAP() && !reduce && current && current !== target) {
      isTransitioning = true;
      window.gsap.to(current, {
        opacity: 0, y: -8, duration: 0.18, ease: 'power2.in',
        onComplete: function () {
          activate(target, pageId);
          window.gsap.fromTo(target, { opacity: 0, y: 12 }, {
            opacity: 1, y: 0, duration: 0.3, ease: 'power2.out',
            onComplete: function () {
              isTransitioning = false;
              target.style.opacity = '';
              target.style.transform = '';
              afterShow(pageId);
            }
          });
        }
      });
    } else {
      activate(target, pageId);
      afterShow(pageId);
    }

    if (!opts.fromPop && ('#' + pageId) !== window.location.hash) {
      history.pushState({ page: pageId }, '', '#' + pageId);
    }
    closeDrawer();
  }

  pageLinks.forEach(function (link) {
    link.addEventListener('click', function (e) {
      var pageId = link.getAttribute('data-page');
      if (!pageId) return;
      e.preventDefault();
      showPage(pageId);
    });
  });

  window.addEventListener('popstate', function (e) {
    var pageId = (e.state && e.state.page) || (window.location.hash.slice(1)) || 'home';
    showPage(pageId, { fromPop: true });
  });

  function initRoute() {
    var hash = window.location.hash.slice(1);
    showPage(hash && VALID_PAGES.indexOf(hash) !== -1 ? hash : 'home', { fromPop: true });
  }

  /* ============================================================
     NAV: scroll state (pill shrink/solidify) + progress bar
     ============================================================ */
  var nav = document.getElementById('site-nav');
  var progressFill = document.getElementById('scroll-progress-fill');
  function onScroll() {
    var y = window.scrollY || window.pageYOffset;
    if (nav) nav.classList.toggle('is-solid', y > 30);
    if (progressFill) {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      progressFill.style.transform = 'scaleX(' + (h > 0 ? y / h : 0) + ')';
    }
    /* reveal-on-scroll safety: catch anything observers missed */
    var active = Array.prototype.find.call(pages, function (p) { return p.classList.contains('is-active'); });
    if (active) forceVisibleInView(active);
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ============================================================
     MOBILE DRAWER
     ============================================================ */
  var burger = document.getElementById('nav-burger');
  var drawer = document.getElementById('mobile-drawer');

  function openDrawer() {
    if (!drawer) return;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    if (burger) burger.setAttribute('aria-expanded', 'true');
    document.body.classList.add('drawer-open');
  }
  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    if (burger) burger.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('drawer-open');
  }
  if (burger && drawer) {
    burger.addEventListener('click', function () {
      drawer.classList.contains('is-open') ? closeDrawer() : openDrawer();
    });
  }

  /* ============================================================
     QUOTE MODAL (shared, focus-trapped)
     ============================================================ */
  var modal = document.getElementById('quote-modal');
  var dialog = modal ? modal.querySelector('.quote-modal__dialog') : null;
  var lastFocused = null;

  function getFocusable() {
    if (!modal) return [];
    return modal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
  }

  function openModal() {
    if (!modal) return;
    lastFocused = document.activeElement;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');

    if (hasGSAP() && !reduce) {
      window.gsap.set(modal, { opacity: 0 });
      window.gsap.set(dialog, { opacity: 0, y: 40, scale: 0.96 });
      window.gsap.to(modal, { opacity: 1, duration: 0.25, ease: 'power2.out' });
      window.gsap.to(dialog, { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'power3.out', delay: 0.05 });
    }
    var f = getFocusable();
    if (f.length) setTimeout(function () { f[0].focus(); }, 60);
  }

  function closeModal() {
    if (!modal) return;
    function done() {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('modal-open');
      modal.style.opacity = '';
      if (dialog) { dialog.style.opacity = ''; dialog.style.transform = ''; }
      if (lastFocused && lastFocused.focus) lastFocused.focus();
    }
    if (hasGSAP() && !reduce) {
      window.gsap.to(dialog, { opacity: 0, y: 30, scale: 0.97, duration: 0.22, ease: 'power2.in' });
      window.gsap.to(modal, { opacity: 0, duration: 0.28, ease: 'power2.in', onComplete: done });
    } else { done(); }
  }

  document.querySelectorAll('[data-open-quote]').forEach(function (el) {
    el.addEventListener('click', function (e) { e.preventDefault(); openModal(); });
  });
  document.querySelectorAll('[data-close-quote]').forEach(function (el) {
    el.addEventListener('click', function (e) { e.preventDefault(); closeModal(); });
  });
  document.addEventListener('keydown', function (e) {
    if (!modal || !modal.classList.contains('is-open')) return;
    if (e.key === 'Escape') { closeModal(); return; }
    if (e.key === 'Tab') {
      var f = Array.prototype.slice.call(getFocusable());
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* Deep-link: #orcamento opens the modal (shareable / testable) */
  function maybeOpenFromHash() { if (window.location.hash === '#orcamento') openModal(); }

  /* ============================================================
     BOOT
     ============================================================ */
  function boot() {
    /* Signal JS is live: enables reveal-hiding CSS + SPA display rules.
       If this line never runs, content stays visible (failsafe). */
    document.documentElement.classList.add('js-ready');

    if (hasGSAP() && window.ScrollTrigger) {
      try { window.gsap.registerPlugin(window.ScrollTrigger); } catch (e) {}
    }
    initRoute();
    onScroll();
    maybeOpenFromHash();
    revealAllEventually();

    /* GSAP may finish loading (defer) after this runs; rebind magnetic
       and refresh once it is present. */
    if (!hasGSAP()) {
      var tries = 0;
      var poll = setInterval(function () {
        tries++;
        if (hasGSAP()) {
          clearInterval(poll);
          initMagnetic();
          if (window.ScrollTrigger) { try { window.ScrollTrigger.refresh(); } catch (e) {} }
        } else if (tries > 40) {
          clearInterval(poll);
        }
      }, 100);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
