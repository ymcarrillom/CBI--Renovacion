/**
 * podcast.js — Biblioteca de mensajes
 * Featured card · Skeleton loaders · Sort · Load More · Waveform · Stats
 */
import { loadJSON, showToast, getBase } from './loader.js';

const BASE = getBase();

const PAGE_SIZE = 9;

let allMessages      = [];
let filteredMessages = [];
let currentMsg       = null;
let sortOrder        = 'desc';   // 'desc' = recientes primero
let viewMode         = 'grid';   // 'grid' | 'list'
let visibleCount     = PAGE_SIZE;

/* ══════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════ */
export async function initPodcastPage() {
  try {
    const data = await loadJSON(`${BASE}data/mensajes.json`);

    const rssMessages = await fetchRSS(data.rss).catch(err => {
      console.warn('[podcast] RSS falló, usando fallback:', err.message);
      return null;
    });

    allMessages      = (rssMessages?.length > 0) ? rssMessages : data.fallback_messages;
    filteredMessages = [...allMessages];

    renderHeroStats(allMessages);
    renderFeatured(allMessages[0]);
    buildYearPills(allMessages);
    initSearch();
    initYearFilter(allMessages);
    initSortToggle();
    initViewToggle();
    renderMessages();
    buildMiniPlayer();

  } catch (err) {
    console.error('[podcast] Error fatal:', err);
    showToast('Error cargando mensajes', 'error');
  }
}

/* ══════════════════════════════════════════════════════
   RSS FETCH
══════════════════════════════════════════════════════ */
async function fetchXML(rssUrl) {
  const TIMEOUT = 8000;
  const encoded = encodeURIComponent(rssUrl);
  const proxies = [
    async () => {
      const r = await fetch(`https://api.codetabs.com/v1/proxy?quest=${rssUrl}`, { signal: AbortSignal.timeout(TIMEOUT) });
      if (!r.ok) throw new Error(`codetabs: ${r.status}`);
      return r.text();
    },
    async () => {
      const r = await fetch(`https://api.allorigins.win/get?url=${encoded}`, { signal: AbortSignal.timeout(TIMEOUT) });
      if (!r.ok) throw new Error(`allorigins: ${r.status}`);
      const j = await r.json();
      if (!j.contents) throw new Error('allorigins: sin contents');
      return j.contents;
    },
    async () => {
      const r = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encoded}&count=100`, { signal: AbortSignal.timeout(TIMEOUT) });
      if (!r.ok) throw new Error(`rss2json: ${r.status}`);
      const j = await r.json();
      if (j.status !== 'ok') throw new Error('rss2json: ' + j.status);
      return rss2jsonToFakeXML(j);
    },
  ];
  let lastErr;
  for (const proxy of proxies) {
    try {
      const text = await proxy();
      if (text && text.includes('<channel>')) return text;
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('Todos los proxies fallaron');
}

export async function fetchRSS(url) {
  const raw          = await fetchXML(url);
  const channelChunk = raw.slice(0, raw.indexOf('<item>'));
  const showImage    = rxAttr(channelChunk, 'itunes:image', 'href') || rxTag(channelChunk, 'url') || '';
  const itemBlocks   = [...raw.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => m[1]);
  if (!itemBlocks.length) throw new Error('Sin episodios');

  return itemBlocks.map((block, i) => {
    const title    = rxCdata(block, 'title') || rxTag(block, 'title') || 'Sin título';
    const pubDate  = rxTag(block, 'pubDate') || '';
    const duration = rxTag(block, 'itunes:duration') || '';
    const author   = rxCdata(block, 'dc:creator') || rxTag(block, 'itunes:author') || 'Conexión con el Cielo';
    const rawDesc  = rxCdata(block, 'description') || rxTag(block, 'itunes:summary') || '';
    const encTag   = block.match(/<enclosure\s([^>]+)>/i)?.[1] || block.match(/<enclosure\s([^/]+)\/>/i)?.[1] || '';
    const rawAudio = encTag.match(/url=["']([^"']+)["']/i)?.[1] || encTag.match(/url=([^\s>]+)/i)?.[1] || '';
    const audioUrl = extractMp3(rawAudio);
    const epImage  = rxAttr(block, 'itunes:image', 'href') || showImage;
    const epLink   = rxTag(block, 'link') || rxCdata(block, 'link') || '';
    const epSlug   = epLink.match(/\/episodes\/([^/?#\s]+)/)?.[1] || '';
    const dateISO  = pubDate ? safeDate(pubDate) : '';

    return {
      id: String(i + 1), title,
      author:      author || 'Conexión con el Cielo',
      date:        dateISO,
      year:        dateISO.slice(0, 4) || String(new Date().getFullYear()),
      duration:    formatDuration(duration),
      durationSec: durationToSec(duration),
      description: stripHTML(rawDesc).replace(/\s+/g, ' ').trim().slice(0, 200),
      image:       epImage,
      audioUrl,
      embedSlug:   epSlug,
      isNew:       i < 2,
      number:      itemBlocks.length - i,
    };
  });
}

/* ══════════════════════════════════════════════════════
   HERO STATS
══════════════════════════════════════════════════════ */
function renderHeroStats(messages) {
  const wrap = document.getElementById('libraryStats');
  if (!wrap || !messages.length) return;

  const totalSec  = messages.reduce((s, m) => s + (m.durationSec || 0), 0);
  const totalHrs  = Math.round(totalSec / 3600);
  const oldestYear = messages.reduce((min, m) => m.year && m.year < min ? m.year : min, '9999');

  animateCount('statEpisodes', messages.length);
  animateCount('statHours', totalHrs || messages.length);
  const yearEl = document.getElementById('statYear');
  if (yearEl) yearEl.textContent = oldestYear !== '9999' ? oldestYear : '2020';

  wrap.style.display = 'flex';

  // Imagen de fondo del hero con el arte del último episodio
  const bg = document.getElementById('libraryHeroBg');
  if (bg && messages[0]?.image) {
    bg.style.backgroundImage = `url('${messages[0].image}')`;
  }
}

function animateCount(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  let current = 0;
  const step  = Math.ceil(target / 50);
  const timer = setInterval(() => {
    current = Math.min(current + step, target);
    el.textContent = current;
    if (current >= target) clearInterval(timer);
  }, 30);
}

/* ══════════════════════════════════════════════════════
   FEATURED EPISODE
══════════════════════════════════════════════════════ */
function renderFeatured(msg) {
  if (!msg) return;
  const section = document.getElementById('featuredEp');
  const inner   = document.getElementById('featuredEpInner');
  if (!section || !inner) return;

  const author = msg.author || msg.preacher || 'Conexión con el Cielo';
  const date   = msg.date ? formatDate(msg.date) : '';

  inner.innerHTML = `
    <div class="featured-ep__card" style="${msg.image ? `--feat-bg:url('${esc(msg.image)}')` : ''}">
      <div class="featured-ep__bg"></div>
      <div class="featured-ep__overlay"></div>
      <div class="featured-ep__content">
        <div class="featured-ep__badges">
          <span class="feat-badge feat-badge--new">● NUEVO</span>
          <span class="feat-badge">Episodio #${esc(String(msg.number || 1))}</span>
        </div>
        <h2 class="featured-ep__title">${esc(msg.title)}</h2>
        <p class="featured-ep__meta">${esc(author)} · ${date}${msg.duration ? ' · ' + esc(msg.duration) : ''}</p>
        ${msg.description ? `<p class="featured-ep__desc">${esc(msg.description)}</p>` : ''}
        <button class="featured-ep__play btn btn--primary btn--lg" data-id="${esc(msg.id)}">
          <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20"><polygon points="5,3 19,12 5,21"/></svg>
          Escuchar ahora
        </button>
      </div>
    </div>
  `;

  inner.querySelector('.featured-ep__play').addEventListener('click', () => playMessage(msg));
  section.style.display = 'block';
}

/* ══════════════════════════════════════════════════════
   YEAR PILLS
══════════════════════════════════════════════════════ */
function buildYearPills(messages) {
  const track = document.getElementById('categoryTrack');
  if (!track) return;
  const years = [...new Set(messages.map(m => m.year).filter(Boolean))].sort((a, b) => b - a);
  const pills = [{ id: 'todos', label: 'Todos' }, ...years.map(y => ({ id: y, label: y }))];
  track.innerHTML = pills.map((p, i) =>
    `<button class="category-pill ${i === 0 ? 'is-active' : ''}" data-year="${p.id}">${p.label}</button>`
  ).join('');
  track.addEventListener('click', e => {
    const pill = e.target.closest('.category-pill');
    if (!pill) return;
    track.querySelectorAll('.category-pill').forEach(p => p.classList.remove('is-active'));
    pill.classList.add('is-active');
    resetAndFilter();
  });
}

/* ══════════════════════════════════════════════════════
   SEARCH + FILTERS
══════════════════════════════════════════════════════ */
function initSearch() {
  const input   = document.getElementById('searchInput');
  const clearBtn = document.getElementById('searchClear');
  if (!input) return;
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(resetAndFilter, 260);
    if (clearBtn) clearBtn.style.display = input.value ? 'flex' : 'none';
  });
  clearBtn?.addEventListener('click', () => {
    input.value = '';
    clearBtn.style.display = 'none';
    input.focus();
    resetAndFilter();
  });
}

function initYearFilter(messages) {
  const yearSel   = document.getElementById('filterYear');
  const preachSel = document.getElementById('filterPreacher');
  const topicSel  = document.getElementById('filterTopic');
  if (yearSel) {
    const years = [...new Set(messages.map(m => m.year).filter(Boolean))].sort((a, b) => b - a);
    yearSel.innerHTML = `<option value="">Todos los años</option>` +
      years.map(y => `<option value="${y}">${y}</option>`).join('');
    yearSel.addEventListener('change', resetAndFilter);
  }
  if (preachSel) preachSel.style.display = 'none';
  if (topicSel)  topicSel.style.display  = 'none';
}

function initSortToggle() {
  const btn   = document.getElementById('sortBtn');
  const label = document.getElementById('sortLabel');
  if (!btn) return;
  btn.addEventListener('click', () => {
    sortOrder = sortOrder === 'desc' ? 'asc' : 'desc';
    if (label) label.textContent = sortOrder === 'desc' ? 'Recientes' : 'Antiguos';
    btn.classList.toggle('is-asc', sortOrder === 'asc');
    resetAndFilter();
  });
}

function initViewToggle() {
  const grid = document.getElementById('viewGrid');
  const list = document.getElementById('viewList');
  const wrap = document.getElementById('messagesGrid');
  grid?.addEventListener('click', () => {
    viewMode = 'grid'; wrap?.classList.remove('is-list');
    grid.classList.add('is-active'); list?.classList.remove('is-active');
  });
  list?.addEventListener('click', () => {
    viewMode = 'list'; wrap?.classList.add('is-list');
    list.classList.add('is-active'); grid?.classList.remove('is-active');
  });
}

function applyFilters() {
  const query    = (document.getElementById('searchInput')?.value || '').trim().toLowerCase();
  const yearSel  = document.getElementById('filterYear')?.value || '';
  const pillYear = document.querySelector('.category-pill.is-active')?.dataset.year || 'todos';
  const activeYear = yearSel || (pillYear !== 'todos' ? pillYear : '');

  let result = allMessages.filter(msg => {
    const author = (msg.author || msg.preacher || '').toLowerCase();
    const matchSearch = !query ||
      msg.title.toLowerCase().includes(query) ||
      (msg.description || '').toLowerCase().includes(query) ||
      author.includes(query);
    const matchYear = !activeYear || msg.year === activeYear;
    return matchSearch && matchYear;
  });

  if (sortOrder === 'asc') result = [...result].reverse();
  filteredMessages = result;
}

function resetAndFilter() {
  visibleCount = PAGE_SIZE;
  applyFilters();
  renderMessages();
  updateCount(filteredMessages.length);
}

/* ══════════════════════════════════════════════════════
   RENDER MESSAGES + LOAD MORE
══════════════════════════════════════════════════════ */
function renderMessages() {
  const grid = document.getElementById('messagesGrid');
  const loadWrap = document.getElementById('loadMoreWrap');
  const loadBtn  = document.getElementById('loadMoreBtn');
  const loadText = document.getElementById('loadMoreText');
  if (!grid) return;

  if (!filteredMessages.length) {
    grid.innerHTML = `<div class="no-results"><span>🔍</span><p>No se encontraron mensajes</p></div>`;
    if (loadWrap) loadWrap.style.display = 'none';
    return;
  }

  const slice = filteredMessages.slice(0, visibleCount);
  grid.innerHTML = slice.map((msg, i) => buildCard(msg, i)).join('');

  // Scroll reveal con stagger
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('is-visible'); obs.unobserve(e.target); }
    });
  }, { threshold: 0.05 });
  grid.querySelectorAll('.msg-card').forEach((el, i) => {
    el.style.transitionDelay = `${(i % PAGE_SIZE) * 60}ms`;
    obs.observe(el);
  });

  // Play buttons
  grid.querySelectorAll('.msg-card__play-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const id  = btn.closest('.msg-card').dataset.id;
      const msg = allMessages.find(m => m.id === id);
      if (msg) playMessage(msg);
    });
  });

  // Load more
  const hasMore = visibleCount < filteredMessages.length;
  if (loadWrap) loadWrap.style.display = hasMore ? 'flex' : 'none';
  if (loadBtn && !loadBtn.dataset.bound) {
    loadBtn.dataset.bound = '1';
    loadBtn.addEventListener('click', () => {
      visibleCount += PAGE_SIZE;
      if (loadText) loadText.textContent = 'Cargando...';
      setTimeout(() => {
        if (loadText) loadText.textContent = 'Ver más episodios';
        renderMessages();
        updateCount(filteredMessages.length);
      }, 300);
    });
  }

  // Tilt 3D
  grid.querySelectorAll('.msg-card').forEach(card => {
    card.addEventListener('mousemove', e => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width  - 0.5;
      const y = (e.clientY - r.top)  / r.height - 0.5;
      card.style.transform = `perspective(700px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg) translateY(-6px)`;
      card.style.transition = 'transform 0.1s ease';
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = '';
      card.style.transition = 'transform 0.5s cubic-bezier(0.16,1,0.3,1)';
    });
  });
}

function buildCard(msg, index) {
  const author = msg.author || msg.preacher || 'Conexión con el Cielo';
  const date   = msg.date ? formatDate(msg.date) : '';
  const num    = msg.number || '';

  const thumb = msg.image
    ? `<img src="${esc(msg.image)}" alt="${esc(msg.title)}" loading="lazy" decoding="async"
         onerror="this.style.display='none';this.nextElementSibling.style.display='flex';">
       <div class="msg-card__thumb-fallback" style="display:none">🎙️</div>`
    : `<div class="msg-card__thumb-fallback">🎙️</div>`;

  return `
    <article class="msg-card reveal" data-id="${msg.id}">
      <div class="msg-card__thumbnail">
        ${thumb}

        <!-- Waveform (visible cuando está sonando) -->
        <div class="msg-card__waveform" aria-hidden="true">
          ${Array.from({length:5}, () => `<span></span>`).join('')}
        </div>

        <!-- Play overlay -->
        <button class="msg-card__play-btn" aria-label="Reproducir ${esc(msg.title)}">
          <svg class="play-icon" viewBox="0 0 24 24" fill="white" width="28" height="28"><path d="M8 5v14l11-7z"/></svg>
          <svg class="pause-icon" viewBox="0 0 24 24" fill="white" width="28" height="28" style="display:none"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>
        </button>

        <!-- Badges -->
        <div class="msg-card__badges">
          ${msg.isNew ? `<span class="msg-badge msg-badge--new">NUEVO</span>` : ''}
          ${num ? `<span class="msg-badge msg-badge--num">#${num}</span>` : ''}
        </div>

        ${msg.duration ? `<span class="msg-card__badge">${esc(msg.duration)}</span>` : ''}
      </div>
      <div class="msg-card__body">
        <h3 class="msg-card__title">${esc(msg.title)}</h3>
        <p class="msg-card__author">${esc(author)}</p>
        <p class="msg-card__meta-line">
          <span class="msg-meta-date">📅 ${date}</span>
        </p>
        ${msg.description ? `<p class="msg-card__desc">${esc(msg.description)}</p>` : ''}
      </div>
    </article>`;
}

/* ══════════════════════════════════════════════════════
   MINI PLAYER (sticky bottom)
══════════════════════════════════════════════════════ */
export function buildMiniPlayer() {
  if (document.getElementById('miniPlayer')) return;

  const bar = document.createElement('div');
  bar.id        = 'miniPlayer';
  bar.className = 'mini-player';
  bar.innerHTML = `
    <div class="mini-player__art" id="mpArt">🎙️</div>
    <div class="mini-player__info">
      <span class="mini-player__title"  id="mpTitle">—</span>
      <span class="mini-player__author" id="mpAuthor">—</span>
    </div>
    <audio id="mpAudio" preload="none"></audio>
    <div class="mini-player__controls">
      <button class="mini-player__btn" id="mpRewind" title="−15s">
        <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20">
          <path d="M11.99 5V1l-5 5 5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6h-2c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z"/>
          <text x="12" y="15.5" text-anchor="middle" font-size="5.5" fill="currentColor">15</text>
        </svg>
      </button>
      <button class="mini-player__btn mini-player__btn--play" id="mpPlay">
        <svg id="mpPlayIcon" viewBox="0 0 24 24" fill="currentColor" width="26" height="26">
          <path d="M8 5v14l11-7z"/>
        </svg>
      </button>
      <button class="mini-player__btn" id="mpForward" title="+30s">
        <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20">
          <path d="M12.01 5V1l5 5-5 5V7c-3.31 0-6 2.69-6 6s2.69 6 6 6 6-2.69 6-6h2c0 4.42-3.58 8-8 8s-8-3.58-8-8 3.58-8 8-8z"/>
          <text x="12" y="15.5" text-anchor="middle" font-size="5.5" fill="currentColor">30</text>
        </svg>
      </button>
    </div>
    <div class="mini-player__progress-wrap">
      <span class="mini-player__time" id="mpCurrent">0:00</span>
      <input type="range" class="mini-player__seek" id="mpSeek" value="0" min="0" max="100" step="0.1">
      <span class="mini-player__time" id="mpDuration">0:00</span>
    </div>
    <button class="mini-player__close" id="mpClose">✕</button>`;

  document.body.appendChild(bar);

  const audio    = document.getElementById('mpAudio');
  const btnPlay  = document.getElementById('mpPlay');
  const playIcon = document.getElementById('mpPlayIcon');
  const seek     = document.getElementById('mpSeek');
  const curEl    = document.getElementById('mpCurrent');
  const durEl    = document.getElementById('mpDuration');

  btnPlay.addEventListener('click', () => audio.paused ? audio.play() : audio.pause());
  document.getElementById('mpRewind').addEventListener('click',  () => { audio.currentTime = Math.max(0, audio.currentTime - 15); });
  document.getElementById('mpForward').addEventListener('click', () => { audio.currentTime = Math.min(audio.duration || 0, audio.currentTime + 30); });
  seek.addEventListener('input', () => { if (audio.duration) audio.currentTime = (seek.value / 100) * audio.duration; });

  audio.addEventListener('play',  () => { playIcon.innerHTML = '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>'; markPlayingCard(true); });
  audio.addEventListener('pause', () => { playIcon.innerHTML = '<path d="M8 5v14l11-7z"/>'; markPlayingCard(false); });
  audio.addEventListener('timeupdate', () => {
    if (!audio.duration) return;
    seek.value = (audio.currentTime / audio.duration) * 100;
    curEl.textContent = fmtTime(audio.currentTime);
    // Actualizar barra del seek con CSS variable
    seek.style.setProperty('--pct', `${seek.value}%`);
  });
  audio.addEventListener('loadedmetadata', () => { durEl.textContent = fmtTime(audio.duration); });
  audio.addEventListener('ended', () => { playIcon.innerHTML = '<path d="M8 5v14l11-7z"/>'; seek.value = 0; markPlayingCard(false); });

  document.getElementById('mpClose').addEventListener('click', () => {
    audio.pause(); audio.src = '';
    bar.classList.remove('is-open');
    document.body.classList.remove('player-open');
    markPlayingCard(false);
    currentMsg = null;
  });
}

function playMessage(msg) {
  const bar    = document.getElementById('miniPlayer');
  const audio  = document.getElementById('mpAudio');
  const artEl  = document.getElementById('mpArt');
  const titleEl  = document.getElementById('mpTitle');
  const authorEl = document.getElementById('mpAuthor');
  if (!bar || !audio) return;

  const authorName = msg.author || msg.preacher || 'Conexión con el Cielo';

  if (currentMsg?.id === msg.id) { audio.paused ? audio.play() : audio.pause(); return; }

  currentMsg = msg;
  titleEl.textContent  = msg.title;
  authorEl.textContent = authorName;
  artEl.innerHTML = msg.image
    ? `<img src="${esc(msg.image)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:8px;" onerror="this.parentElement.textContent='🎙️'">`
    : '🎙️';

  if (!msg.audioUrl) {
    if (msg.embedSlug) window.open(`https://open.spotify.com/episode/${msg.embedSlug}`, '_blank');
    else showToast('Audio no disponible para este episodio', 'info');
    return;
  }

  audio.src = msg.audioUrl;
  audio.load();
  audio.play().catch(() => {
    const url = msg.embedSlug ? `https://open.spotify.com/episode/${msg.embedSlug}` : `https://open.spotify.com/show/5JNunCBPEzMnmVBHwLMKFh`;
    showToast(`No se pudo reproducir. <a href="${url}" target="_blank" style="color:#8B5CF6">Abrir en Spotify</a>`, 'error');
  });

  bar.classList.add('is-open');
  document.body.classList.add('player-open');
  document.querySelectorAll('.msg-card').forEach(c => c.classList.remove('is-playing'));
  document.querySelector(`.msg-card[data-id="${msg.id}"]`)?.classList.add('is-playing');
}

function markPlayingCard(playing) {
  if (!currentMsg) return;
  document.querySelector(`.msg-card[data-id="${currentMsg.id}"]`)?.classList.toggle('is-playing', playing);
}

/* ══════════════════════════════════════════════════════
   HELPERS
══════════════════════════════════════════════════════ */
function updateCount(n) {
  const el = document.getElementById('messagesCount');
  if (el) el.textContent = `${n} mensaje${n !== 1 ? 's' : ''}`;
}

function formatDate(str) {
  if (!str) return '';
  try { return new Date(str + 'T00:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }); }
  catch { return str; }
}

function fmtTime(secs) {
  if (!secs || isNaN(secs)) return '0:00';
  const m = Math.floor(secs / 60), s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDuration(raw) {
  if (!raw) return '';
  const parts = raw.split(':').map(Number);
  if (parts.length === 3) {
    const [h, m, s] = parts;
    return h > 0 ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}` : `${m}:${String(s).padStart(2,'0')}`;
  }
  return raw;
}

function durationToSec(raw) {
  if (!raw) return 0;
  const p = raw.split(':').map(Number);
  if (p.length === 3) return p[0]*3600 + p[1]*60 + p[2];
  if (p.length === 2) return p[0]*60 + p[1];
  return parseInt(raw) || 0;
}

function stripHTML(html) {
  const d = document.createElement('div'); d.innerHTML = html;
  return d.textContent || d.innerText || '';
}

function esc(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function rss2jsonToFakeXML(j) {
  const showImg = j.feed?.image || '';
  const items = (j.items || []).map(item => {
    const audio = item.enclosure?.link || '';
    const img   = item.thumbnail || showImg;
    return `<item>
      <title><![CDATA[${item.title || ''}]]></title>
      <pubDate>${item.pubDate || ''}</pubDate>
      <link>${item.link || ''}</link>
      <dc:creator><![CDATA[${item.author || ''}]]></dc:creator>
      <itunes:duration>${item.itunes_duration || ''}</itunes:duration>
      <itunes:image href="${img}"/>
      <enclosure url="${audio}" type="audio/mpeg"/>
      <description><![CDATA[${item.description || item.content || ''}]]></description>
    </item>`;
  }).join('\n');
  return `<rss><channel><image><url>${showImg}</url></image>${items}</channel></rss>`;
}

function extractMp3(url) {
  if (!url) return '';
  const match = url.match(/\/play\/\d+\/(https?%3A.+)$/i);
  if (match) return decodeURIComponent(match[1]);
  return url;
}

function rxCdata(xml, tag) {
  return new RegExp(`<${tag}[^>]*>\\s*<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>`, 'i').exec(xml)?.[1]?.trim() || '';
}
function rxTag(xml, tag) {
  return new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`, 'i').exec(xml)?.[1]?.trim() || '';
}
function rxAttr(xml, tag, attr) {
  return new RegExp(`<${tag}[^>]+${attr}="([^"]+)"`, 'i').exec(xml)?.[1]?.trim() || '';
}
function safeDate(str) {
  try { const d = new Date(str); return isNaN(d) ? '' : d.toISOString().slice(0, 10); }
  catch { return ''; }
}

window.closePlayer = () => document.getElementById('mpClose')?.click();
document.addEventListener('keydown', e => { if (e.key === 'Escape') window.closePlayer(); });
