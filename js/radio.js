/**
 * radio.js — UI del reproductor en la página radio.html.
 * El audio real lo maneja player-radio.js (singleton).
 */

import { loadJSON } from './loader.js';
import { play, pause, isPlaying, toggle, setVolume, getVolume, refreshNowPlaying } from './player-radio.js';

let _radioData = null;

/* ── Equalizer ───────────────────────────────────────────── */
function buildEqualizer() {
  const eq = document.createElement('div');
  eq.className = 'equalizer';
  eq.id = 'radioEqualizer';
  for (let i = 0; i < 5; i++) {
    const bar = document.createElement('span');
    bar.className = 'equalizer__bar';
    eq.appendChild(bar);
  }
  return eq;
}

/* ── Sync UI con estado del singleton ────────────────────── */
function syncPlayButton(playing) {
  const btn = document.getElementById('radioPlayBtn');
  const eq  = document.getElementById('radioEqualizer');
  if (btn) btn.innerHTML = playing
    ? `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>`;
  if (eq) eq.classList.toggle('is-playing', playing);
}

/* ── Listener para eventos del singleton ─────────────────── */
function bindSingletonEvents() {
  document.addEventListener('radio:update', (e) => {
    const d = e.detail;

    if (d.type === 'play')  syncPlayButton(true);
    if (d.type === 'pause') syncPlayButton(false);

    if (d.type === 'nowplaying') {
      const titleEl = document.getElementById('radioNowTitle');
      const subEl   = document.getElementById('radioNowSub');
      const artEl   = document.getElementById('radioArt');
      if (titleEl) titleEl.textContent = d.title;
      if (subEl)   subEl.textContent   = d.artist;
      if (artEl && d.art) {
        artEl.src = d.art;
        artEl.onerror = () => { artEl.src = 'images/msg-default.jpg'; };
      }
    }

    if (d.type === 'listeners') {
      const el = document.getElementById('radioListeners');
      if (el) el.textContent = d.count;
    }
  });
}

/* ── Render del player en la página ─────────────────────── */
function renderPlayer(data) {
  _radioData = data;
  // Aplicar imagen de fondo a la sección
  const section = document.querySelector('.radio-player-section');
  if (section && data.bgImage) {
    section.style.backgroundImage = `url('${data.bgImage}')`;
    section.setAttribute('data-bg', data.bgImage);
  }

  const card = document.querySelector('.radio-player__card');
  if (!card) return;

  const defaultArt = `images/radio-default.jpg`;

  card.innerHTML = `
    <div class="radio-live">
      <div class="radio-live__art-wrap">
        <img id="radioArt" class="radio-live__art" src="${defaultArt}"
          alt="Ahora suena" onerror="this.src='images/radio-default.jpg'">
        <div class="radio-live__art-overlay"></div>
        ${buildEqualizer().outerHTML}
      </div>

      <div class="radio-live__body">
        <div class="radio-live__badge is-live">
          <span class="radio-status__dot"></span>
          <span class="radio-status__text">EN VIVO</span>
        </div>

        <div class="radio-live__now">
          <p class="radio-live__now-label">Ahora suena</p>
          <h2 id="radioNowTitle" class="radio-live__now-title">Cargando…</h2>
          <p  id="radioNowSub"   class="radio-live__now-sub">${data.station?.slogan || ''}</p>
        </div>

        <div class="radio-live__controls">
          <button id="radioPlayBtn" class="radio-live__play-btn" aria-label="Reproducir radio">
            <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>
          </button>

          <div class="radio-live__listeners-badge">
            <span class="radio-live__listeners-dot"></span>
            <span id="radioListeners">0</span>
            <span>escuchando</span>
          </div>
        </div>

        <div class="radio-live__volume">
          <span class="radio-live__vol-icon" id="volIcon">🔈</span>
          <input type="range" id="radioVolume" class="radio-live__vol-slider"
            min="0" max="1" step="0.05" value="${getVolume()}" aria-label="Volumen">
          <span class="radio-live__vol-icon">🔊</span>
        </div>
      </div>
    </div>
  `;

  // Sincronizar estado actual (si ya estaba reproduciendo antes de navegar aquí)
  syncPlayButton(isPlaying());

  // Play / pause
  document.getElementById('radioPlayBtn').addEventListener('click', () => {
    if (!isPlaying()) play(data);
    else pause();
  });

  // Volume
  document.getElementById('radioVolume').addEventListener('input', e => {
    const v = parseFloat(e.target.value);
    setVolume(v);
    document.getElementById('volIcon').textContent = v === 0 ? '🔇' : v < 0.5 ? '🔈' : '🔊';
  });

  // Pedir now playing inmediatamente
  refreshNowPlaying();
}

/* ── Entry point (llamado por main.js / SPA router) ──────── */
export async function initRadioPage() {
  try {
    if (!_radioData) {
      _radioData = await loadJSON('./data/radio.json');
    }
    renderPlayer(_radioData);
    bindSingletonEvents();

    // Marcar día actual en la programación
    const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const today = days[new Date().getDay()];
    document.querySelectorAll('.schedule__day-header').forEach(el => {
      el.closest('.schedule__day')?.classList.toggle('is-today', el.textContent.trim() === today);
    });
  } catch (err) {
    console.warn('[radio] Error al inicializar:', err.message);
  }
}
