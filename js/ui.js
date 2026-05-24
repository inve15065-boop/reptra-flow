// UI Utilities - Toast, Modal helpers, shared components

// ─── Toast Notifications ──────────────────────────────────────────────────────
export function showToast(message, type = 'info', duration = 3500) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;

  const icons = { success: 'fa-check-circle', error: 'fa-times-circle', warning: 'fa-exclamation-triangle', info: 'fa-info-circle' };
  toast.innerHTML = `
    <i class="fas ${icons[type] || icons.info}"></i>
    <span>${message}</span>
    <button onclick="this.parentElement.remove()"><i class="fas fa-times"></i></button>
  `;

  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

// ─── Loading Spinner ──────────────────────────────────────────────────────────
export function showLoading(containerId) {
  const el = document.getElementById(containerId);
  if (el) el.innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
}

// ─── Format Helpers ───────────────────────────────────────────────────────────
export function formatDate(ts) {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatCurrency(amount, currency = 'ETB') {
  return `${currency} ${Number(amount || 0).toLocaleString()}`;
}

export function daysUntil(ts) {
  if (!ts) return -1;
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return Math.ceil((d - Date.now()) / 86400000);
}

// ─── Status Badge ─────────────────────────────────────────────────────────────
export function statusBadge(status) {
  const map = {
    active: 'badge-success', paid: 'badge-success',
    pending: 'badge-warning',
    expired: 'badge-danger', suspended: 'badge-danger', unpaid: 'badge-danger',
    inactive: 'badge-muted'
  };
  return `<span class="badge ${map[status] || 'badge-muted'}">${status}</span>`;
}

// ─── Confirm Dialog ───────────────────────────────────────────────────────────
export function confirmAction(message, onConfirm) {
  const html = `
    <div class="confirm-dialog">
      <i class="fas fa-exclamation-triangle warning-icon"></i>
      <p>${message}</p>
      <div class="btn-row">
        <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
        <button class="btn btn-danger" id="confirm-yes-btn">Confirm</button>
      </div>
    </div>
  `;
  window.openModal(html);
  setTimeout(() => {
    const btn = document.getElementById('confirm-yes-btn');
    if (btn) btn.onclick = () => { closeModal(); onConfirm(); };
  }, 50);
}

// ─── Empty State ──────────────────────────────────────────────────────────────
export function emptyState(icon, message) {
  return `<div class="empty-state"><i class="fas ${icon}"></i><p>${message}</p></div>`;
}

// ─── Pagination ───────────────────────────────────────────────────────────────
export function paginate(items, page, perPage = 10) {
  const total = Math.ceil(items.length / perPage);
  const start = (page - 1) * perPage;
  return {
    items: items.slice(start, start + perPage),
    total,
    page,
    hasPrev: page > 1,
    hasNext: page < total
  };
}

export function paginationHTML(current, total, onPage) {
  if (total <= 1) return '';
  let html = '<div class="pagination">';
  if (current > 1) html += `<button class="page-btn" onclick="${onPage}(${current - 1})"><i class="fas fa-chevron-left"></i></button>`;
  for (let i = Math.max(1, current - 2); i <= Math.min(total, current + 2); i++) {
    html += `<button class="page-btn ${i === current ? 'active' : ''}" onclick="${onPage}(${i})">${i}</button>`;
  }
  if (current < total) html += `<button class="page-btn" onclick="${onPage}(${current + 1})"><i class="fas fa-chevron-right"></i></button>`;
  html += '</div>';
  return html;
}
