/**
 * main.js — Entrada universal para todas las páginas.
 * Inicializa: navbar, SPA, radio singleton, scroll reveal, páginas.
 */
import { loadComponent, loadJSON, hidePageLoader, showToast, getBase } from './loader.js';
import { initMiniPlayer, play as radioPlay }  from './player-radio.js';
import { initSPA }          from './spa.js';
import { initRadioPage }    from './radio.js';
import { initPodcastPage, buildMiniPlayer, fetchRSS }  from './podcast.js';

const BASE = getBase();

/* ── Page inits (usados también por el SPA router) ────────── */
const PAGE_INITS = {
  radio:    initRadioPage,
  mensajes: initPodcastPage,
  home:     initHomePage,
  conocenos: initConocenosPage,
};

/* ── INIT ─────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
  await Promise.all([
    loadComponent(`${BASE}components/header.html`, '#header-placeholder'),
    loadComponent(`${BASE}components/footer.html`, '#footer-placeholder'),
  ]);

  // Inicializar radio singleton (mini player siempre en DOM)
  initMiniPlayer();

  // Inicializar SPA (intercept links)
  initSPA(PAGE_INITS);

  initNavbar();
  initScrollReveal();
  markActiveNav();

  const page = document.body.dataset.page;

  if (PAGE_INITS[page]) {
    try { await PAGE_INITS[page](); } catch (e) { console.error(`[main] Error init ${page}:`, e); }
  }

  initPrayerForm();
  initNewsletterForm();
  initRipple();
  initStatCounters();
  initTiltEffect();
  initParallax();
  hidePageLoader();
  initParticles();
});

/* ── NAVBAR ───────────────────────────────────────────── */
function initNavbar() {
  const header = document.getElementById('header');
  if (!header) return;

  // Sticky + scroll effect
  const onScroll = () => {
    header.classList.toggle('is-scrolled', window.scrollY > 20);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Mobile toggle
  const toggle = document.getElementById('navToggle');
  const menu   = document.getElementById('navMenu');
  if (toggle && menu) {
    toggle.addEventListener('click', () => {
      const open = menu.classList.toggle('is-open');
      toggle.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open);
      document.body.style.overflow = open ? 'hidden' : '';
    });

    // Close on nav link click
    menu.querySelectorAll('.nav__link').forEach(link => {
      link.addEventListener('click', () => {
        menu.classList.remove('is-open');
        toggle.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
      });
    });

    // Close on outside click
    document.addEventListener('click', (e) => {
      if (!header.contains(e.target) && menu.classList.contains('is-open')) {
        menu.classList.remove('is-open');
        toggle.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
      }
    });
  }
}

/* ── ACTIVE NAV LINK ──────────────────────────────────── */
function markActiveNav() {
  const page = document.body.dataset.page || 'home';
  document.querySelectorAll('.nav__link').forEach(link => {
    if (link.dataset.page === page) link.classList.add('is-active');
  });
}

/* ── SCROLL REVEAL ────────────────────────────────────── */
function initScrollReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

  document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
}

/* ── PARTICLES ────────────────────────────────────────── */
function initParticles() {
  const container = document.querySelector('.hero__particles');
  if (!container) return;

  const count = window.innerWidth < 768 ? 12 : 24;
  for (let i = 0; i < count; i++) {
    const p = document.createElement('span');
    p.className = 'hero__particle';
    const size  = Math.random() * 6 + 2;
    const left  = Math.random() * 100;
    const delay = Math.random() * 10;
    const dur   = Math.random() * 15 + 10;
    const drift = `${(Math.random() - 0.5) * 200}px`;
    const colors = ['#6C3EB5', '#8B5CF6', '#E8A020', '#2E86AB', '#FFFFFF'];
    const color = colors[Math.floor(Math.random() * colors.length)];

    p.style.cssText = `
      width: ${size}px; height: ${size}px;
      left: ${left}%;
      bottom: -20px;
      background: ${color};
      --drift: ${drift};
      animation-duration: ${dur}s;
      animation-delay: ${delay}s;
    `;
    container.appendChild(p);
  }
}

/* ── HOME RENDER ──────────────────────────────────────── */
function renderHome(data) {
  renderHero(data.hero);
  renderWelcome(data.welcome);
  renderGodPlan(data.godPlan);
  renderParticipation(data.participation);
  renderPrayerSection(data.prayer);
  renderFeaturedMessage(data.featuredMessage);
  renderFooterData(data.footer);
  loadRecentMessages(data.featuredMessage?.rss);
  initScrollReveal(); // re-run after DOM changes
}

function renderHero(hero) {
  // #hero-title tiene HTML interno (imagen inline) — no sobreescribir con textContent
  setText('#hero-subtitle', hero.subtitle);
  setAttr('#hero-cta', 'href', hero.ctaLink || 'conocenos.html');
  setText('#hero-cta', hero.cta || 'Conócenos');

  const images = hero.slider?.length ? hero.slider : [hero.image];
  const sliderEl = document.getElementById('heroSlider');
  const dotsEl   = document.getElementById('heroDots');
  if (!sliderEl) return;

  // Crear slides
  const slides = images.map((src, i) => {
    const div = document.createElement('div');
    div.className = 'hero__slide' + (i === 0 ? ' is-active' : '');
    div.style.backgroundImage = `url('${src}')`;
    // Alternar dirección Ken Burns
    div.style.animationDirection = i % 2 === 0 ? 'alternate' : 'alternate-reverse';
    sliderEl.appendChild(div);
    return div;
  });

  // Dots
  if (dotsEl && images.length > 1) {
    images.forEach((_, i) => {
      const btn = document.createElement('button');
      btn.className = 'hero__dot' + (i === 0 ? ' is-active' : '');
      btn.setAttribute('aria-label', `Slide ${i + 1}`);
      btn.addEventListener('click', () => goToSlide(i));
      dotsEl.appendChild(btn);
    });
  }

  // Autoplay
  let current = 0;
  function goToSlide(idx) {
    slides[current].classList.remove('is-active');
    dotsEl?.querySelectorAll('.hero__dot')[current]?.classList.remove('is-active');
    current = idx;
    slides[current].classList.add('is-active');
    dotsEl?.querySelectorAll('.hero__dot')[current]?.classList.add('is-active');
  }

  if (images.length > 1) {
    setInterval(() => goToSlide((current + 1) % images.length), 6000);
  }
}

function renderWelcome(w) {
  setText('#welcome-title', w.title);
  setText('#welcome-body',  w.body);

  const imgWrap = document.querySelector('.welcome__image-wrap');
  if (imgWrap && w.image) {
    const img = document.createElement('img');
    img.src     = w.image;
    img.alt     = w.title;
    img.className = 'welcome__image';
    img.loading = 'lazy';
    img.onerror = () => img.replaceWith(makePlaceholder('🕊️', 'welcome__image-placeholder'));
    imgWrap.appendChild(img);
  }
}

function applyBgImage(selector, imageUrl) {
  if (!imageUrl) return;
  const el = document.querySelector(selector);
  if (!el) return;
  el.setAttribute('data-bg', imageUrl);
  el.style.backgroundImage = `url('${imageUrl}')`;
}

function renderGodPlan(gp) {
  setText('#god-plan-title',    gp.title);
  setText('#god-plan-subtitle', gp.subtitle);
  applyBgImage('.god-plan', gp.bgImage);

  const grid = document.getElementById('god-plan-grid');
  if (!grid) return;
  grid.innerHTML = gp.cards.map(card => `
    <div class="plan-card reveal" style="--card-color: ${card.color}">
      <div class="plan-card__icon" style="background: ${card.color}1a; font-size: 2.5rem;">
        ${iconForTitle(card.title)}
      </div>
      <h3 class="plan-card__title">${card.title}</h3>
      <p class="plan-card__description">${card.description}</p>
    </div>
  `).join('');
}

function renderParticipation(p) {
  setText('#participation-title',    p.title);
  setText('#participation-subtitle', p.subtitle);
  applyBgImage('.participation', p.bgImage);

  const grid = document.getElementById('participation-grid');
  if (!grid) return;
  grid.innerHTML = p.cards.map(card => `
    <div class="part-card reveal" onclick="location.href='${card.link}'">
      <div class="part-card__icon" style="background: ${card.color}1a; font-size: 1.75rem;">
        ${card.icon}
      </div>
      <div class="part-card__content">
        <h3 class="part-card__title">${card.title}</h3>
        <p class="part-card__description">${card.description}</p>
        <span class="part-card__link">Conoce más →</span>
      </div>
    </div>
  `).join('');
}

function renderPrayerSection(p) {
  setText('#prayer-title',    p.title);
  setText('#prayer-subtitle', p.subtitle);
  applyBgImage('.prayer', p.bgImage);
  setAttr('#prayer-name',    'placeholder', p.placeholder_name);
  setAttr('#prayer-email',   'placeholder', p.placeholder_email);
  setAttr('#prayer-request', 'placeholder', p.placeholder_request);
  setText('#prayer-btn', p.button);
}

function renderFeaturedMessage(fm) {
  setText('#featured-title',    fm.title);
  setText('#featured-subtitle', fm.subtitle);
}

/* ── RECENT MESSAGES (carga RSS) ─────────────────────── */
async function loadRecentMessages(rssUrl) {
  const row = document.getElementById('recent-messages-row');
  if (!row) return;

  const RSS = rssUrl || 'https://anchor.fm/s/e23dbaac/podcast/rss';

  // Skeletons mientras carga
  row.innerHTML = Array.from({ length: 3 }, () =>
    `<div class="msg-skeleton" style="aspect-ratio:3/4"></div>`
  ).join('');

  let messages = null;
  try {
    messages = await fetchRSS(RSS);
  } catch (err) {
    console.warn('[home] RSS falló:', err.message);
  }

  // Si el RSS falla, mostrar ctas estáticas elegantes
  if (!messages?.length) {
    _renderStaticRecentCards(row);
    _renderFeaturedFallback();
    return;
  }

  const recent = messages.slice(0, 3);

  row.innerHTML = recent.map((msg, i) => {
    const art = msg.image || '';
    return `
      <article class="msg-card reveal" data-id="home-${i}"
        data-audio="${msg.audioUrl || ''}"
        data-title="${(msg.title || '').replace(/"/g,'&quot;')}"
        data-author="${(msg.author || 'Conexión con el Cielo').replace(/"/g,'&quot;')}"
        data-art="${art}">
        <div class="msg-card__thumbnail">
          ${art
            ? `<img src="${art}" alt="${(msg.title||'').replace(/"/g,'&quot;')}" loading="lazy" decoding="async" onerror="this.style.display='none'">`
            : `<div class="msg-card__thumb-fallback">🎙️</div>`
          }
          <div class="msg-card__waveform" aria-hidden="true">${'<span></span>'.repeat(5)}</div>
          <button class="msg-card__play-btn" aria-label="Reproducir">
            <svg class="play-icon" viewBox="0 0 24 24" fill="white" width="28" height="28"><path d="M8 5v14l11-7z"/></svg>
            <svg class="pause-icon" viewBox="0 0 24 24" fill="white" width="28" height="28" style="display:none"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
          </button>
          ${i === 0 ? '<span class="msg-badge msg-badge--new" style="position:absolute;top:8px;left:8px;z-index:3">NUEVO</span>' : ''}
          ${msg.duration ? `<span class="msg-card__badge">${msg.duration}</span>` : ''}
        </div>
        <div class="msg-card__body">
          <h3 class="msg-card__title">${msg.title || 'Mensaje'}</h3>
          <p class="msg-card__author">${msg.author || 'Conexión con el Cielo'}</p>
        </div>
      </article>`;
  }).join('');

  // Featured player con el episodio más reciente
  _renderFeaturedCard(messages[0]);

  // Bind play buttons
  row.querySelectorAll('.msg-card').forEach(card => {
    const btn = card.querySelector('.msg-card__play-btn');
    if (!btn) return;
    const play = () => playHomeMessage({
      id: card.dataset.id, title: card.dataset.title,
      author: card.dataset.author, image: card.dataset.art,
      audioUrl: card.dataset.audio,
    });
    btn.addEventListener('click', e => { e.stopPropagation(); play(); });
    card.addEventListener('click', play);
  });

  initScrollReveal();
}

function _renderFeaturedCard(msg) {
  const wrap = document.getElementById('featuredMsgPlayer');
  if (!wrap || !msg) return;
  const art  = msg.image || '';
  const dur  = msg.duration || '';
  wrap.innerHTML = `
    <div class="feat-ep-card">
      <div class="feat-ep-card__art">
        ${art ? `<img src="${art}" alt="${(msg.title||'').replace(/"/g,'&quot;')}" loading="lazy" onerror="this.parentElement.textContent='🎙️'">` : '🎙️'}
      </div>
      <div class="feat-ep-card__body">
        <span class="feat-badge feat-badge--new">● NUEVO</span>
        <h3 class="feat-ep-card__title">${msg.title || 'Mensaje'}</h3>
        <p class="feat-ep-card__author">${msg.author || 'Conexión con el Cielo'}${dur ? ' · ' + dur : ''}</p>
        <button class="feat-ep-card__play btn btn--primary"
          data-audio="${msg.audioUrl || ''}"
          data-title="${(msg.title||'').replace(/"/g,'&quot;')}"
          data-author="${(msg.author||'').replace(/"/g,'&quot;')}"
          data-art="${art}">
          <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M8 5v14l11-7z"/></svg>
          Escuchar ahora
        </button>
      </div>
    </div>`;
  wrap.querySelector('.feat-ep-card__play')?.addEventListener('click', e => {
    const b = e.currentTarget;
    playHomeMessage({ id: 'feat-0', title: b.dataset.title, author: b.dataset.author, image: b.dataset.art, audioUrl: b.dataset.audio });
  });
}

function _renderFeaturedFallback() {
  const wrap = document.getElementById('featuredMsgPlayer');
  if (!wrap) return;
  wrap.innerHTML = `
    <div class="feat-ep-card feat-ep-card--fallback">
      <div class="feat-ep-card__art">🎙️</div>
      <div class="feat-ep-card__body">
        <h3 class="feat-ep-card__title">Mensajes de Conexión con el Cielo</h3>
        <p class="feat-ep-card__author">Escucha nuestra biblioteca completa</p>
        <a href="mensajes.html" class="feat-ep-card__play btn btn--primary">
          <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18"><path d="M8 5v14l11-7z"/></svg>
          Ver mensajes
        </a>
      </div>
    </div>`;
}

function _renderStaticRecentCards(row) {
  const cards = [
    { title: 'El Poder de la Fe que Mueve Montañas', author: 'Conexión con el Cielo' },
    { title: 'Restauración Familiar: El Diseño Original', author: 'Conexión con el Cielo' },
    { title: 'Descubre Tu Propósito Eterno', author: 'Conexión con el Cielo' },
  ];
  row.innerHTML = cards.map(c => `
    <article class="msg-card reveal">
      <div class="msg-card__thumbnail"><div class="msg-card__thumb-fallback">🎙️</div></div>
      <div class="msg-card__body">
        <h3 class="msg-card__title">${c.title}</h3>
        <p class="msg-card__author">${c.author}</p>
      </div>
    </article>`).join('');
  initScrollReveal();
}

let _homeCurrentMsg = null;

function playHomeMessage(msg) {
  // Reusar el mini-player de podcast.js si está en DOM, si no usar un audio simple
  const bar   = document.getElementById('miniPlayer');
  if (bar) {
    // Mini player de podcast.js ya está montado
    const audio   = document.getElementById('mpAudio');
    const titleEl = document.getElementById('mpTitle');
    const authEl  = document.getElementById('mpAuthor');
    const artEl   = document.getElementById('mpArt');
    if (!audio) return;

    if (_homeCurrentMsg?.id === msg.id) { audio.paused ? audio.play() : audio.pause(); return; }
    _homeCurrentMsg = msg;
    titleEl.textContent = msg.title;
    authEl.textContent  = msg.author;
    artEl.innerHTML = msg.image
      ? `<img src="${msg.image}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:8px;" onerror="this.parentElement.textContent='🎙️'">`
      : '🎙️';

    if (!msg.audioUrl) { showToast('Audio no disponible', 'info'); return; }
    audio.src = msg.audioUrl;
    audio.load();
    audio.play().catch(() => showToast('No se pudo reproducir el audio', 'error'));
    bar.classList.add('is-open');
    document.body.classList.add('player-open');
    document.querySelectorAll('.msg-card').forEach(c => c.classList.remove('is-playing'));
    document.querySelector(`.msg-card[data-id="${msg.id}"]`)?.classList.add('is-playing');
  } else {
    if (!msg.audioUrl) { showToast('Audio no disponible', 'info'); return; }
    const a = new Audio(msg.audioUrl);
    a.play().catch(() => showToast('No se pudo reproducir el audio', 'error'));
  }
}

function renderFooterData(footer) {
  setText('#footer-tagline',   footer.tagline);
  setText('#footer-copyright', footer.copyright);

  // Social links
  const socialEl = document.getElementById('footer-social');
  if (socialEl) {
    const icons = { fb: 'f', ig: '⬡', yt: '▶', sp: '♪' };
    socialEl.innerHTML = footer.social.map(s => `
      <a href="${s.url}" class="footer__social-link" aria-label="${s.name}" target="_blank" rel="noopener">
        ${icons[s.icon] || s.name[0]}
      </a>
    `).join('');
  }

  // Nav links
  const linksEl = document.getElementById('footer-links');
  if (linksEl) {
    linksEl.innerHTML = footer.links.map(l => `
      <li><a href="${l.href}">${l.label}</a></li>
    `).join('');
  }

  // Contact
  const contactEl = document.getElementById('footer-contact');
  if (contactEl) {
    contactEl.innerHTML = `
      <li>📍 ${footer.address}</li>
      <li>📞 ${footer.phone}</li>
      <li>✉️ ${footer.email}</li>
    `;
  }
}

/* ── PRAYER FORM ──────────────────────────────────────── */
function initPrayerForm() {
  const form = document.getElementById('prayerForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]');
    btn.disabled = true;
    btn.textContent = 'Enviando...';

    // Simula envío (aquí puedes integrar un endpoint real)
    await new Promise(r => setTimeout(r, 1200));

    const success = document.getElementById('prayer-success');
    if (success) {
      form.style.display = 'none';
      success.classList.add('is-visible');
    }
    showToast('¡Petición enviada! Oraremos por ti.', 'success');
  });
}

/* ── NEWSLETTER FORM ──────────────────────────────────── */
function initNewsletterForm() {
  const form = document.getElementById('newsletter-form');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = form.querySelector('input[type=email]');
    if (!input.value) return;

    await new Promise(r => setTimeout(r, 800));
    input.value = '';
    showToast('¡Gracias! Pronto recibirás noticias.', 'success');
  });
}

/* ── TILT 3D en cards ─────────────────────────────────── */
function initTiltEffect() {
  const cards = document.querySelectorAll('.plan-card, .part-card, .team-card, .radio-cat-card');
  cards.forEach(card => {
    card.addEventListener('mousemove', e => {
      const rect = card.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width  - 0.5;
      const y = (e.clientY - rect.top)  / rect.height - 0.5;
      card.style.transform = `perspective(600px) rotateY(${x * 12}deg) rotateX(${-y * 12}deg) translateY(-8px)`;
      card.style.transition = 'transform 0.1s ease';
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
      card.style.transition = 'transform 0.5s cubic-bezier(0.16,1,0.3,1)';
    });
  });
}

/* ── PARALLAX en secciones con imagen de fondo ────────── */
function initParallax() {
  const sections = document.querySelectorAll('.god-plan[data-bg], .participation[data-bg], .prayer[data-bg]');
  if (!sections.length) return;
  window.addEventListener('scroll', () => {
    sections.forEach(sec => {
      const rect = sec.getBoundingClientRect();
      const offset = rect.top * 0.3;
      sec.style.backgroundPosition = `center calc(50% + ${offset}px)`;
    });
  }, { passive: true });
}

/* ── RIPPLE en botones ────────────────────────────────── */
function initRipple() {
  document.addEventListener('click', e => {
    const btn = e.target.closest('.btn');
    if (!btn) return;
    const r   = document.createElement('span');
    const d   = Math.max(btn.clientWidth, btn.clientHeight);
    const rect = btn.getBoundingClientRect();
    r.className = 'ripple';
    r.style.cssText = `width:${d}px;height:${d}px;left:${e.clientX-rect.left-d/2}px;top:${e.clientY-rect.top-d/2}px`;
    btn.appendChild(r);
    r.addEventListener('animationend', () => r.remove());
  });
}

/* ── CONTADOR ANIMADO de estadísticas ────────────────── */
function initStatCounters() {
  const stats = document.querySelectorAll('.stat__number');
  if (!stats.length) return;
  const obs = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const el  = entry.target;
      const raw = el.textContent.replace(/[^0-9]/g, '');
      const target = parseInt(raw, 10);
      if (isNaN(target)) return;
      const prefix = el.textContent.startsWith('+') ? '+' : '';
      const suffix = el.textContent.replace(/[0-9+]/g, '');
      let start = 0;
      const step = Math.ceil(target / 60);
      const timer = setInterval(() => {
        start = Math.min(start + step, target);
        el.textContent = prefix + start + suffix;
        if (start >= target) clearInterval(timer);
      }, 25);
      obs.unobserve(el);
    });
  }, { threshold: 0.5 });
  stats.forEach(s => obs.observe(s));
}

/* ── HOME PAGE ────────────────────────────────────────── */
async function initHomePage() {
  try {
    buildMiniPlayer(); // necesario para playHomeMessage
    const data = await loadJSON(`${BASE}data/home.json`);
    renderHome(data);
  } catch (e) {
    console.error('[main] Error cargando home.json:', e);
  }
}

/* ── CONOCENOS PAGE ───────────────────────────────────── */
function initConocenosPage() {
  // Animaciones adicionales si se necesitan
}

/* ── HELPERS ──────────────────────────────────────────── */
function setText(selector, text) {
  const el = document.querySelector(selector);
  if (el && text) el.textContent = text;
}

function setAttr(selector, attr, value) {
  const el = document.querySelector(selector);
  if (el && value) el.setAttribute(attr, value);
}

function makePlaceholder(emoji, className) {
  const div = document.createElement('div');
  div.className = className;
  div.textContent = emoji;
  return div;
}

function iconForTitle(title) {
  const map = {
    'Regeneración': '🌱',
    'Restauración': '🔥',
    'Redirección': '🧭',
  };
  return map[title] || '✦';
}
