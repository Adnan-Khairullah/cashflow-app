/**
 * API client helper — wraps fetch with auth handling
 */

const API = {
  async request(url, options = {}) {
    const config = {
      // Weak signal: give up after a minute instead of waiting forever
      signal: AbortSignal.timeout?.(60000),
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      ...options,
    };

    // Don't set Content-Type for FormData (multer needs multipart boundary)
    if (options.body instanceof FormData) {
      delete config.headers['Content-Type'];
    }

    const response = await fetch(url, config).catch(() => {
      throw new Error(t('No connection. Check your internet and try again.'));
    });

    if (response.status === 401) {
      // Not authenticated — redirect to login (unless already on login page or checking auth)
      const isAuthCheck = url.includes('/api/auth/me');
      const isLoginPage = window.location.pathname === '/' || window.location.pathname === '/index.html';
      if (!isAuthCheck && !isLoginPage) {
        window.location.href = '/';
      }
      return null;
    }

    // The host's own error pages are not JSON
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) {
      throw new Error(t(data?.error || 'Something went wrong. Please try again.'));
    }
    return data;
  },

  get(url) {
    return this.request(url, { method: 'GET' });
  },

  post(url, body) {
    const options = { method: 'POST' };
    if (body instanceof FormData) {
      options.body = body;
    } else {
      options.body = JSON.stringify(body);
    }
    return this.request(url, options);
  },

  patch(url, body) {
    return this.request(url, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },
};

// ─── Toast Notifications ─────────────────────────────────────────────────────

function showToast(message, type = 'info') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const icons = { success: '✓', error: '✕', info: 'ℹ' };

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${icons[type] || 'ℹ'}</span> ${escapeHtml(message)}`;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(40px)';
    toast.style.transition = '0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// Show/Hide buttons: <button data-shows="id of the password field">
function initPasswordToggles() {
  document.querySelectorAll('[data-shows]').forEach(button => {
    const input = document.getElementById(button.dataset.shows);
    button.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.textContent = t(show ? 'Hide' : 'Show');
    });
  });
}

// Simple line icons, drawn in the current text colour
const ICON_PATHS = {
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  camera: '<path d="M4 7h4l2-3h4l2 3h4v12H4z"/><circle cx="12" cy="13" r="3.5"/>',
  bills: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
  check: '<path d="M4 4h16v16H4zM8 12l3 3 5-6"/>',
  money: '<path d="M7 5h10M7 9h10M7 5h3a4 4 0 010 8H7l7 7"/>',
  chart: '<path d="M4 20h16M7 16v-4M12 16V6M17 16v-7"/>',
  people: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M15 5a3.500 3.500 0 010 6.500M17.500 14.500c2 .8 3.500 2.700 3.500 5.500"/>',
  company: '<path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3"/>',
  addUser: '<circle cx="10" cy="8" r="4"/><path d="M3 21c0-5 3.500-7 7-7 1.500 0 3 .4 4.200 1.200M18 14v7M14.500 17.500h7"/>',
  account: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 4-7 8-7s8 2 8 7"/>',
};

function icon(name, className = '') {
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name]}</svg>`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML.replace(/"/g, '&quot;'); // also safe inside attributes
}

// ─── Status label mapping ────────────────────────────────────────────────────

function getStatusLabel(status) {
  const map = {
    draft: 'Draft',
    pending_contractor: 'With contractor',
    pending_admin: 'With company head',
    approved: 'Approved',
    rejected_contractor: 'Rejected by contractor',
    rejected_admin: 'Rejected by company head',
    cancelled: 'Cancelled',
  };
  return t(map[status] || status);
}

function formatCurrency(amount) {
  const value = Number(amount);
  return '₹' + value.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString(LOCALE, { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  return d.toLocaleDateString(LOCALE, { day: '2-digit', month: 'short' }) + ' ' +
         d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
}
