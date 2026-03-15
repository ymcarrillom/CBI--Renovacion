/**
 * player-radio.js — Singleton de radio en vivo.
 * ES modules son singletons: una sola instancia de Audio en toda la app.
 * El mini player se inserta en <body> UNA vez y nunca se destruye.
 */

/* ── Estado ──────────────────────────────────────────────── */
let _audio      = null;
let _playing    = false;
let _streamData = null;   // { url, hls, type }
let _apiUrl     = null;
let _pollId     = null;
let _miniEl     = null;

/* ── Dispatch de evento para que radio.js actualice su UI ── */
function dispatch(detail) {
  document.dispatchEvent(new CustomEvent('radio:update', { detail }));
}

/* ── Mini player DOM ─────────────────────────────────────── */
function buildMiniPlayer() {
  if (_miniEl) return;

  _miniEl = document.createElement('aside');
  _miniEl.id        = 'miniRadioPlayer';
  _miniEl.className = 'mini-radio';
  _miniEl.setAttribute('hidden', '');
  _miniEl.innerHTML = `
    <div class="mini-radio__art-wrap">
      <img id="mrArt" class="mini-radio__art" src="" alt="Portada">
    </div>
    <div class="mini-radio__info">
      <span id="mrTitle" class="mini-radio__title">Radio Conexión con el Cielo</span>
      <span id="mrArtist" class="mini-radio__artist">En vivo</span>
    </div>
    <div class="mini-radio__listeners" id="mrListenersWrap">
      <span class="mini-radio__live-dot"></span>
      <span id="mrCount">0</span>
      <span class="mini-radio__listeners-label">escuchando</span>
    </div>
    <button id="mrToggle" class="mini-radio__toggle" aria-label="Reproducir/Pausar">
      <svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>
    </button>
    <button id="mrClose" class="mini-radio__close" aria-label="Cerrar">✕</button>
  `;
  document.body.appendChild(_miniEl);

  document.getElementById('mrToggle').addEventListener('click', toggle);
  document.getElementById('mrClose').addEventListener('click', () => {
    pause();
    _miniEl.setAttribute('hidden', '');
  });
}

function mrEl(id) { return document.getElementById(id); }

function setMiniPlayState(playing) {
  const btn = mrEl('mrToggle');
  if (!btn) return;
  btn.innerHTML = playing
    ? `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`
    : `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 19,12 5,21"/></svg>`;
  _miniEl?.classList.toggle('is-playing', playing);
}

function updateMiniInfo({ title, artist, art }) {
  if (mrEl('mrTitle'))  mrEl('mrTitle').textContent  = title  || 'Radio Conexión';
  if (mrEl('mrArtist')) mrEl('mrArtist').textContent = artist || 'En vivo';
  if (mrEl('mrArt') && art) {
    mrEl('mrArt').src = art;
    mrEl('mrArt').onerror = () => { mrEl('mrArt').src = 'images/msg-default.jpg'; };
  }
}

function updateListeners(count) {
  const el = mrEl('mrCount');
  if (el) el.textContent = count ?? 0;
  dispatch({ type: 'listeners', count: count ?? 0 });
}

/* ── Now Playing API ─────────────────────────────────────── */
async function fetchNowPlaying() {
  if (!_apiUrl) return;
  try {
    const res = await fetch(_apiUrl, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return;
    const np = await res.json();

    const song    = np.now_playing?.song;
    const isLive  = np.live?.is_live;
    const title   = isLive
      ? (np.live?.streamer_name || 'En Vivo')
      : (song?.title || 'Radio Conexión con el Cielo');
    const artist  = isLive ? 'Transmisión en vivo' : (song?.artist || '');
    const art     = song?.art || `https://stream.ilatina.co/static/uploads/conexionconelcielo/album_art.1717730740.png`;
    const count   = np.listeners?.current ?? 0;

    updateMiniInfo({ title, artist, art });
    updateListeners(count);
    dispatch({ type: 'nowplaying', title, artist, art, count, isLive });
  } catch { /* silencioso */ }
}

function startPolling() {
  stopPolling();
  fetchNowPlaying();
  _pollId = setInterval(fetchNowPlaying, 30000);
}

function stopPolling() {
  if (_pollId) { clearInterval(_pollId); _pollId = null; }
}

/* ── Audio ───────────────────────────────────────────────── */
function getAudio() {
  if (!_audio) {
    _audio = new Audio();
    _audio.addEventListener('playing', () => {
      _playing = true;
      setMiniPlayState(true);
      dispatch({ type: 'play' });
    });
    _audio.addEventListener('pause', () => {
      _playing = false;
      setMiniPlayState(false);
      dispatch({ type: 'pause' });
    });
    _audio.addEventListener('error', () => {
      // Fallback: stream directo si HLS falla
      if (_streamData && _audio.src !== _streamData.url) {
        _audio.src  = _streamData.url;
        _audio.type = _streamData.type || 'audio/aac';
        _audio.play().catch(() => {});
      }
    });
  }
  return _audio;
}

/* ── API pública ─────────────────────────────────────────── */

export function initMiniPlayer() {
  buildMiniPlayer();
}

export function play(data) {
  if (data) {
    _streamData = data.stream;
    _apiUrl     = data.nowplaying_api || null;
  }

  const a   = getAudio();
  const src = (_streamData?.hls && a.canPlayType('application/x-mpegURL'))
    ? _streamData.hls
    : _streamData?.url;

  if (src && a.src !== src) {
    a.src  = src;
    a.type = _streamData?.type || 'audio/aac';
  }

  a.play().catch(() => {});
  _miniEl?.removeAttribute('hidden');
  startPolling();
}

export function pause() {
  getAudio().pause();
}

export function toggle(data) {
  if (_playing) pause();
  else play(data);
}

export function isPlaying() { return _playing; }

export function setVolume(v) {
  getAudio().volume = Math.max(0, Math.min(1, v));
}

export function getVolume() {
  return _audio ? _audio.volume : 0.8;
}

export function setApiUrl(url) {
  _apiUrl = url;
}

export function refreshNowPlaying() {
  fetchNowPlaying();
}
