/**
 * loader.js — Inyección de componentes (header/footer) + carga de datos JSON
 */

/**
 * Carga un componente HTML e inyecta en el selector dado.
 * @param {string} url  - ruta al archivo .html del componente
 * @param {string} selector - selector CSS del contenedor
 */
async function loadComponent(url, selector) {
  try {
    const res  = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const el   = document.querySelector(selector);
    if (el) el.innerHTML = html;
  } catch (err) {
    console.warn(`[loader] No se pudo cargar componente "${url}":`, err.message);
  }
}

/**
 * Carga datos desde un archivo JSON.
 * @param {string} url
 * @returns {Promise<Object>}
 */
async function loadJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${url}`);
  return res.json();
}

/**
 * Oculta el loader de página.
 */
function hidePageLoader() {
  const loader = document.getElementById('pageLoader');
  if (loader) {
    loader.classList.add('is-hidden');
    setTimeout(() => loader.remove(), 800);
  }
}

/**
 * Muestra un toast de notificación.
 * @param {string} message
 * @param {'success'|'error'|'info'} type
 */
function showToast(message, type = 'success') {
  const icons = { success: '✅', error: '❌', info: '💬' };
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.innerHTML = `<span class="toast__icon">${icons[type]}</span><span>${message}</span>`;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  setTimeout(() => {
    toast.classList.remove('is-visible');
    setTimeout(() => toast.remove(), 400);
  }, 3500);
}

/**
 * Determina la ruta base (raíz del proyecto) de manera relativa.
 */
function getBase() {
  const path = window.location.pathname;
  // Si estamos en subcarpeta no existe; todos los html están en raíz.
  return './';
}

export { loadComponent, loadJSON, hidePageLoader, showToast, getBase };
