/**
 * spa.js — Navegación SPA: intercept links, fetch, swap <main>.
 * El header, footer y mini player NUNCA se destruyen.
 */

let _pageInits = {};

/* ── Helpers que deben ejecutarse tras cada navegación ────── */
function reinitScrollReveal() {
  const obs = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('is-visible'); obs.unobserve(e.target); }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal:not(.is-visible)').forEach(el => obs.observe(el));
}

function markActiveNav(page) {
  document.querySelectorAll('.nav__link').forEach(l => {
    l.classList.toggle('is-active', l.dataset.page === page);
  });
}

/* ── Navegación ──────────────────────────────────────────── */
async function navigate(url, pushState = true) {
  // Mostrar loader pequeño en el header si existe
  document.body.classList.add('is-navigating');

  try {
    const res = await fetch(url, { headers: { 'X-SPA': '1' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();

    const parser = new DOMParser();
    const doc    = parser.parseFromString(html, 'text/html');

    const newMain = doc.querySelector('main');
    const newPage = doc.body.dataset.page || 'home';
    const newTitle = doc.title;

    // Swap <main>
    const currentMain = document.querySelector('main');
    if (newMain && currentMain) {
      currentMain.replaceWith(newMain);
    }

    // Actualizar title + data-page
    document.title = newTitle;
    document.body.dataset.page = newPage;

    // Pushstate
    if (pushState) {
      history.pushState({ url, page: newPage }, newTitle, url);
    }

    // Scroll al top
    window.scrollTo({ top: 0, behavior: 'instant' });

    // Re-init
    markActiveNav(newPage);
    reinitScrollReveal();

    // Marcar día en programación (radio page)
    if (newPage === 'radio') {
      const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
      const today = days[new Date().getDay()];
      document.querySelectorAll('.schedule__day-header').forEach(el => {
        el.closest('.schedule__day')?.classList.toggle('is-today', el.textContent.trim() === today);
      });
    }

    // Page-specific init
    if (_pageInits[newPage]) {
      await _pageInits[newPage]();
    }

  } catch (err) {
    console.error('[SPA] Error de navegación:', err.message);
    window.location.href = url; // fallback hard navigation
  } finally {
    document.body.classList.remove('is-navigating');
  }
}

/* ── Init ────────────────────────────────────────────────── */
export function initSPA(pageInits = {}) {
  _pageInits = pageInits;

  // Guardar estado inicial
  history.replaceState(
    { url: location.pathname + location.search, page: document.body.dataset.page },
    document.title,
    location.href
  );

  // Intercept clicks
  document.addEventListener('click', e => {
    const anchor = e.target.closest('a[href]');
    if (!anchor) return;

    const href = anchor.getAttribute('href');

    // Saltar: links externos, anclas, mailto, tel, target=_blank
    if (!href) return;
    if (href.startsWith('http') || href.startsWith('//')) return;
    if (href.startsWith('#'))    return;
    if (href.startsWith('mailto') || href.startsWith('tel')) return;
    if (anchor.target === '_blank') return;
    if (anchor.hasAttribute('data-no-spa')) return;

    // Normalizar: quitar ./ del inicio
    const normalHref = href.replace(/^\.\//, '');

    e.preventDefault();
    navigate(normalHref);
  });

  // Browser back/forward
  window.addEventListener('popstate', e => {
    const url = e.state?.url || location.pathname;
    navigate(url, false);
  });
}
