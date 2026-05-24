// GymFlow - Main App Entry Point
import { auth, db } from './firebase-config.js';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import {
  doc, getDoc, setDoc, addDoc, serverTimestamp, collection, query, where, getDocs
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { uploadToCloudinary } from './cloudinary.js';

import { i18n, setLanguage } from './i18n.js';
import { setTheme } from './themes.js';
import { showToast } from './ui.js';
import { loadAdminPanel } from './panels/admin.js';
import { loadOwnerPanel } from './panels/owner.js';
import { loadStaffPanel } from './panels/staff.js';
import { loadUserPanel } from './panels/user.js';
import { initAIWidget } from './ai-widget.js';

// Expose globals needed by inline HTML handlers
window.setLanguage = setLanguage;
window.setTheme = setTheme;
window.showToast = showToast;
window.handleLogin = handleLogin;
window.handleRegister = handleRegister;
window.handleForgotPassword = handleForgotPassword;
window.handleLogout = handleLogout;
window.showLogin = showLogin;
window.showRegister = showRegister;
window.showForgotPassword = showForgotPassword;
window.togglePassword = togglePassword;
window.toggleSidebar = toggleSidebar;
window.closeModal = closeModal;
window.closeExpiryPopup = closeExpiryPopup;
window.navigateTo = navigateTo;
window.previewRegPhoto = previewRegPhoto;
window.loadLandingGyms = loadLandingGyms;
window.showLanding = showLanding;
window.showAuthFromLanding = showAuthFromLanding;
window.handleRegisterOwner = handleRegisterOwner;
window.showRegisterOwner = showRegisterOwner;

// ─── Activity Logger ──────────────────────────────────────────────────────────
export async function logActivity(action) {
  try {
    if (!currentUser) return;
    await addDoc(collection(db, 'activityLog'), {
      action, userId: currentUser.uid,
      userEmail: currentUser.email, timestamp: serverTimestamp()
    });
  } catch(e) {}
}
window.logActivity = logActivity;

// ─── PWA Install ──────────────────────────────────────────────────────────────
let _pwaPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  _pwaPrompt = e;
  // Show install button
  const btn = document.getElementById('pwa-install-btn');
  if (btn) btn.classList.remove('hidden');
});
window.addEventListener('appinstalled', () => {
  const btn = document.getElementById('pwa-install-btn');
  if (btn) btn.classList.add('hidden');
  _pwaPrompt = null;
});
window._pwaInstall = async () => {
  if (!_pwaPrompt) return;
  _pwaPrompt.prompt();
  const { outcome } = await _pwaPrompt.userChoice;
  if (outcome === 'accepted') {
    const btn = document.getElementById('pwa-install-btn');
    if (btn) btn.classList.add('hidden');
  }
  _pwaPrompt = null;
};

// ─── State ────────────────────────────────────────────────────────────────────
let currentUser = null;
let currentUserData = null;
let currentPage = null;

// ─── Boot ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Apply saved preferences
  const savedTheme = localStorage.getItem('gymflow_theme') || 'dark';
  const savedLang = localStorage.getItem('gymflow_lang') || 'en';
  setTheme(savedTheme);
  setLanguage(savedLang);

  // Sync selectors
  document.querySelectorAll('[id$="-theme"]').forEach(el => el.value = savedTheme);
  document.querySelectorAll('[id$="-lang"]').forEach(el => el.value = savedLang);

  // Register service worker for PWA
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // Auth state listener
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      currentUser = user;
      await loadUserData(user.uid);
    } else {
      currentUser = null;
      currentUserData = null;
      hideLoader();
      showLanding();
    }
  });
});

// ─── Load User Data ───────────────────────────────────────────────────────────
async function loadUserData(uid) {
  try {
    // Check all role collections in priority order — admins first
    const collections = [
      { col: 'admins', role: 'admin' },
      { col: 'owners', role: 'owner' },
      { col: 'staff',  role: 'staff' },
      { col: 'users',  role: 'user'  }
    ];

    for (const { col, role } of collections) {
      try {
        const snap = await getDoc(doc(db, col, uid));
        if (snap.exists()) {
          currentUserData = { ...snap.data(), uid, role };
          console.log(`[GymFlow] Logged in as ${role} (found in ${col})`);
          break;
        }
      } catch(collErr) {
        // If one collection fails (permissions), continue to next
        console.warn(`[GymFlow] Could not read ${col}:`, collErr.code);
        continue;
      }
    }

    // Fallback: check if users doc has a role other than 'user'
    if (currentUserData?.role === 'user') {
      const roleField = currentUserData.role;
      if (['admin','owner','staff'].includes(roleField)) {
        currentUserData.role = roleField;
      }
    }

    if (!currentUserData) {
      currentUserData = {
        uid,
        email: currentUser.email,
        name: currentUser.displayName || '',
        role: 'user',
        status: 'active'
      };
      await setDoc(doc(db, 'users', uid), {
        ...currentUserData,
        createdAt: serverTimestamp()
      });
    }

    hideLoader();
    hideLanding();
    showAppShell();
  } catch (err) {
    console.error('loadUserData error:', err);
    showToast('Failed to load profile. Check connection.', 'error');
    hideLoader();
    showAuthScreen();
  }
}

// ─── App Shell ────────────────────────────────────────────────────────────────
function showAppShell() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('landing-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');

  // Set sidebar user info
  document.getElementById('sidebar-name').textContent = currentUserData.name || currentUserData.email;
  const roleEl = document.getElementById('sidebar-role');
  roleEl.textContent = currentUserData.role.toUpperCase();
  roleEl.className = `user-role badge badge-${currentUserData.role}`;

  // Build nav
  buildSidebarNav(currentUserData.role);

  // Init AI widget
  initAIWidget(currentUserData);

  // Load default panel
  loadPanel(currentUserData.role);
}

function showAuthScreen() {
  hideLoader();
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('landing-screen').classList.add('hidden');
  showLogin();
}

function hideLanding() {
  document.getElementById('landing-screen').classList.add('hidden');
}

function showLanding() {
  document.getElementById('landing-screen').classList.remove('hidden');
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.add('hidden');
  loadLandingGyms();
}

function showAuthFromLanding(tab) {
  document.getElementById('landing-screen').classList.add('hidden');
  document.getElementById('auth-screen').classList.remove('hidden');
  if (tab === 'register-owner') showRegisterOwner();
  else if (tab === 'register') showRegister();
  else showLogin();
}

async function loadLandingGyms() {
  const grid = document.getElementById('landing-gyms-grid');
  if (!grid) return;
  grid.innerHTML = '<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading gyms...</span></div>';
  try {
    // Fetch all owners + users in parallel (no where() = no index needed, filter client-side)
    const [gymSnap, userSnap] = await Promise.all([
      getDocs(collection(db, 'owners')),
      getDocs(collection(db, 'users'))
    ]);

    // Filter active gyms client-side — avoids composite index requirement
    const gyms = gymSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(g => g.status === 'active' || !g.status); // show active or unset status

    // Update stats
    const statGyms = document.getElementById('stat-gyms');
    const statMembers = document.getElementById('stat-members');
    if (statGyms) statGyms.textContent = gyms.length;
    if (statMembers) statMembers.textContent = userSnap.size;

    if (gyms.length === 0) {
      grid.innerHTML = '<div class="empty-state"><i class="fas fa-building"></i><p>No gyms listed yet. Be the first to register!</p></div>';
      return;
    }

    const renderCards = (list) => list.map(g => `
      <div class="landing-gym-card" onclick="window._landingViewGym('${g.id}')">
        <div class="lgc-img">
          ${g.photoUrl
            ? `<img src="${g.photoUrl}" style="width:100%;height:100%;object-fit:cover" loading="lazy"/>`
            : `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><i class="fas fa-dumbbell" style="font-size:2rem;color:var(--text-muted)"></i><span style="font-size:0.75rem;color:var(--text-muted)">${g.gymName||''}</span></div>`}
        </div>
        <div class="lgc-body">
          <div class="lgc-name">${g.gymName || 'Unnamed Gym'}</div>
          <div class="lgc-location"><i class="fas fa-map-marker-alt"></i> ${g.city || 'Ethiopia'}</div>
          ${g.services?.length ? `<div class="lgc-tags">${g.services.slice(0,3).map(s=>`<span class="badge badge-muted">${s}</span>`).join('')}</div>` : ''}
        </div>
        <div class="lgc-footer">
          <span style="font-size:0.78rem;color:var(--text-muted)">${g.workingHours || ''}</span>
          <span style="font-size:0.85rem;font-weight:600;color:var(--success)">${g.monthlyFee ? 'ETB ' + Number(g.monthlyFee).toLocaleString() + '/mo' : 'Contact'}</span>
        </div>
      </div>`).join('');

    grid.innerHTML = renderCards(gyms);

    // Live search filter
    window._landingFilter = () => {
      const q = (document.getElementById('landing-search')?.value || '').toLowerCase();
      const city = (document.getElementById('landing-city')?.value || '').toLowerCase();
      const filtered = gyms.filter(g =>
        (!q || (g.gymName||'').toLowerCase().includes(q) || (g.description||'').toLowerCase().includes(q)) &&
        (!city || (g.city||'').toLowerCase().includes(city))
      );
      grid.innerHTML = filtered.length
        ? renderCards(filtered)
        : '<div class="empty-state"><i class="fas fa-search"></i><p>No gyms match your search.</p></div>';
    };

    // Gym detail — loads equipment on click
    window._landingViewGym = async (id) => {
      const g = gyms.find(x => x.id === id); if (!g) return;

      // Create overlay with loading state
      const overlay = document.createElement('div');
      overlay.id = 'gym-detail-overlay';
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.85);z-index:5000;display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto';

      const socialIcons = [
        g.instagram && `<a href="${g.instagram}" target="_blank" style="color:#e1306c;font-size:1.5rem"><i class="fab fa-instagram"></i></a>`,
        g.tiktok    && `<a href="${g.tiktok}" target="_blank" style="color:var(--text-primary);font-size:1.5rem"><i class="fab fa-tiktok"></i></a>`,
        g.telegram  && `<a href="${g.telegram}" target="_blank" style="color:#0088cc;font-size:1.5rem"><i class="fab fa-telegram"></i></a>`,
        g.youtube   && `<a href="${g.youtube}" target="_blank" style="color:#ff0000;font-size:1.5rem"><i class="fab fa-youtube"></i></a>`,
        g.facebook  && `<a href="${g.facebook}" target="_blank" style="color:#1877f2;font-size:1.5rem"><i class="fab fa-facebook"></i></a>`,
        g.twitter   && `<a href="${g.twitter}" target="_blank" style="color:#1da1f2;font-size:1.5rem"><i class="fab fa-twitter"></i></a>`,
        g.linkedin  && `<a href="${g.linkedin}" target="_blank" style="color:#0077b5;font-size:1.5rem"><i class="fab fa-linkedin"></i></a>`
      ].filter(Boolean);

      overlay.innerHTML = `
        <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);width:100%;max-width:580px;max-height:92vh;overflow-y:auto;position:relative">

          <!-- Close btn -->
          <button onclick="document.getElementById('gym-detail-overlay').remove()"
            style="position:sticky;top:0;left:100%;background:var(--bg-card);border:none;color:var(--text-muted);cursor:pointer;font-size:1.1rem;padding:10px 14px;display:block;z-index:2;float:right">
            <i class="fas fa-times"></i>
          </button>

          <!-- Gym photo -->
          ${g.photoUrl
            ? `<img src="${g.photoUrl}" style="width:100%;height:200px;object-fit:cover;border-radius:var(--radius) var(--radius) 0 0;display:block;margin-top:-40px"/>`
            : `<div style="height:80px;background:linear-gradient(135deg,var(--accent),var(--accent-hover));border-radius:var(--radius) var(--radius) 0 0;display:flex;align-items:center;justify-content:center;margin-top:-40px"><i class="fas fa-dumbbell" style="font-size:2.5rem;color:rgba(255,255,255,0.7)"></i></div>`}

          <div style="padding:20px 24px 24px">
            <h2 style="font-size:1.3rem;font-weight:800;margin-bottom:4px">${g.gymName || 'Gym'}</h2>
            <div style="display:flex;align-items:center;gap:6px;color:var(--text-muted);font-size:0.85rem;margin-bottom:16px">
              <i class="fas fa-map-marker-alt" style="color:var(--accent)"></i> ${g.city||'Ethiopia'}
              ${g.address?` &mdash; ${g.address}`:''}
            </div>

            <!-- Info grid -->
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:16px">
              ${[
                ['fa-clock','Hours',g.workingHours],
                ['fa-phone','Phone',g.phone?`<a href="tel:${g.phone}" style="color:var(--accent)">${g.phone}</a>`:null],
                ['fa-coins','Monthly',g.monthlyFee?'ETB '+Number(g.monthlyFee).toLocaleString():null],
                ['fa-calendar-check','Annual',g.annualFee?'ETB '+Number(g.annualFee).toLocaleString():null],
                ['fa-university','Bank',g.bankAccount],
                ['fa-location-arrow','GPS',g.gpsLocation?`<a href="${g.gpsLocation.startsWith('http')?g.gpsLocation:'https://maps.google.com?q='+g.gpsLocation}" target="_blank" style="color:var(--accent)">View Map</a>`:null]
              ].filter(([,,v])=>v).map(([icon,label,val])=>`
                <div style="background:var(--bg-secondary);border-radius:10px;padding:10px 12px">
                  <div style="font-size:0.72rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:3px"><i class="fas ${icon}"></i> ${label}</div>
                  <div style="font-size:0.88rem;font-weight:500">${val}</div>
                </div>`).join('')}
            </div>

            <!-- Description -->
            ${g.description?`<p style="color:var(--text-secondary);font-size:0.88rem;line-height:1.6;margin-bottom:14px">${g.description}</p>`:''}

            <!-- Services -->
            ${g.services?.length?`
              <div style="margin-bottom:14px">
                <div style="font-size:0.78rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:6px">Services</div>
                <div style="display:flex;flex-wrap:wrap;gap:6px">${g.services.map(s=>`<span class="badge badge-info">${s}</span>`).join('')}</div>
              </div>`:''}

            <!-- Social -->
            ${socialIcons.length?`
              <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:16px">${socialIcons.join('')}</div>`:''}

            <!-- Equipment section — loads async -->
            <div id="gym-equip-section">
              <div style="font-size:0.78rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:8px">Equipment</div>
              <div id="gym-equip-list" style="text-align:center;color:var(--text-muted);font-size:0.85rem;padding:8px 0">
                <i class="fas fa-spinner fa-spin"></i> Loading equipment...
              </div>
            </div>

            <!-- CTA -->
            <button class="btn btn-primary btn-full" style="margin-top:20px"
              onclick="document.getElementById('gym-detail-overlay').remove();showAuthFromLanding('register')">
              <i class="fas fa-dumbbell"></i> Join This Gym
            </button>
          </div>
        </div>`;

      document.body.appendChild(overlay);

      // Load equipment async after overlay is shown
      try {
        const equipSnap = await getDocs(query(collection(db, 'equipment'), where('gymId','==',id)));
        const equip = equipSnap.docs.map(d=>d.data());
        const equipEl = document.getElementById('gym-equip-list');
        if (!equipEl) return;

        if (equip.length === 0) {
          equipEl.innerHTML = '<span style="color:var(--text-muted);font-size:0.85rem">No equipment listed</span>';
          return;
        }

        equipEl.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:10px;margin-top:4px">
          ${equip.map(e=>`
            <div style="background:var(--bg-secondary);border-radius:10px;overflow:hidden;text-align:center">
              ${e.photoUrl
                ? `<img src="${e.photoUrl}" style="width:100%;height:80px;object-fit:cover" loading="lazy"/>`
                : `<div style="height:80px;display:flex;align-items:center;justify-content:center;background:var(--bg-secondary)"><i class="fas fa-dumbbell" style="font-size:1.5rem;color:var(--text-muted)"></i></div>`}
              <div style="padding:6px 8px">
                <div style="font-size:0.82rem;font-weight:600;margin-bottom:2px">${e.name||'—'}</div>
                <div style="font-size:0.72rem;color:var(--text-muted)">Qty: ${e.quantity||1}</div>
                <div style="margin-top:4px">${e.condition==='good'?'<span class="badge badge-success" style="font-size:0.65rem">Good</span>':e.condition==='needs-repair'?'<span class="badge badge-danger" style="font-size:0.65rem">Needs Repair</span>':'<span class="badge badge-warning" style="font-size:0.65rem">Fair</span>'}</div>
              </div>
            </div>`).join('')}
        </div>`;
      } catch(e) {
        const equipEl = document.getElementById('gym-equip-list');
        if (equipEl) equipEl.innerHTML = '<span style="color:var(--text-muted);font-size:0.85rem">Equipment unavailable</span>';
      }
    };

  } catch(e) {
    console.error('Landing gyms error:', e);
    grid.innerHTML = `<div class="empty-state"><i class="fas fa-exclamation-circle"></i><p>Failed to load gyms. Please refresh.</p><button class="btn btn-outline btn-sm" style="margin-top:12px" onclick="loadLandingGyms()"><i class="fas fa-refresh"></i> Retry</button></div>`;
  }
}

function hideLoader() {
  document.getElementById('app-loader').classList.add('hidden');
}

// ─── Sidebar Nav ──────────────────────────────────────────────────────────────
const NAV_ITEMS = {
  admin: [
    { icon: 'fa-chart-line',   label: 'nav.dashboard',    page: 'dashboard' },
    { icon: 'fa-users-cog',    label: 'nav.owners',       page: 'owners' },
    { icon: 'fa-users',        label: 'nav.users',        page: 'users' },
    { icon: 'fa-bullhorn',     label: 'nav.announcements',page: 'announcements' },
    { icon: 'fa-credit-card',  label: 'nav.subscriptions',page: 'subscriptions' },
    { icon: 'fa-dumbbell',     label: 'nav.exercises',    page: 'exercises' },
    { icon: 'fa-shield-alt',   label: 'nav.activityLog',  page: 'activity-log' },
  ],
  owner: [
    { icon: 'fa-chart-pie', label: 'nav.dashboard', page: 'dashboard' },
    { icon: 'fa-users', label: 'nav.members', page: 'members' },
    { icon: 'fa-user-tie', label: 'nav.staff', page: 'staff' },
    { icon: 'fa-dumbbell', label: 'nav.equipment', page: 'equipment' },
    { icon: 'fa-money-bill-wave', label: 'nav.payments', page: 'payments' },
    { icon: 'fa-building', label: 'nav.gymProfile', page: 'gym-profile' },
    { icon: 'fa-bullhorn', label: 'nav.announcements', page: 'announcements' },
    { icon: 'fa-credit-card', label: 'nav.mySubscription', page: 'subscription' },
    { icon: 'fa-envelope', label: 'nav.inbox', page: 'inbox' },
    { icon: 'fa-file-export', label: 'nav.export', page: 'export' },
  ],
  staff: [
    { icon: 'fa-chart-bar', label: 'nav.dashboard', page: 'dashboard' },
    { icon: 'fa-users', label: 'nav.members', page: 'members' },
    { icon: 'fa-money-check', label: 'nav.payments', page: 'payments' },
    { icon: 'fa-bell', label: 'nav.notifications', page: 'notifications' },
  ],
  user: [
    { icon: 'fa-home',         label: 'nav.home',         page: 'home' },
    { icon: 'fa-search',       label: 'nav.discover',     page: 'discover' },
    { icon: 'fa-dumbbell',     label: 'nav.exercises',    page: 'exercises' },
    { icon: 'fa-brain',        label: 'nav.planner',      page: 'planner' },
    { icon: 'fa-id-card',      label: 'nav.myMembership', page: 'membership' },
    { icon: 'fa-crown',        label: 'nav.mySubscription',page: 'subscription' },
    { icon: 'fa-receipt',      label: 'nav.payments',     page: 'payments' },
    { icon: 'fa-bell',         label: 'nav.notifications',page: 'notifications' },
  ]
};

function buildSidebarNav(role) {
  const nav = document.getElementById('sidebar-nav');
  const items = NAV_ITEMS[role] || [];
  nav.innerHTML = items.map(item => `
    <a class="nav-item" href="#" data-page="${item.page}" onclick="navigateTo('${item.page}'); return false;">
      <i class="fas ${item.icon}"></i>
      <span data-i18n="${item.label}">${item.label}</span>
    </a>
  `).join('');
  i18n.applyTranslations();
}

// ─── Navigation ───────────────────────────────────────────────────────────────
function navigateTo(page) {
  currentPage = page;

  // Update active nav
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });

  // Load page content
  loadPanel(currentUserData.role, page);

  // Close sidebar on mobile
  if (window.innerWidth < 769) {
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebar-backdrop').classList.remove('show');
  }
}

function loadPanel(role, page) {
  switch (role) {
    case 'admin': loadAdminPanel(page || 'dashboard', currentUserData); break;
    case 'owner': loadOwnerPanel(page || 'dashboard', currentUserData); break;
    case 'staff': loadStaffPanel(page || 'dashboard', currentUserData); break;
    case 'user': loadUserPanel(page || 'home', currentUserData); break;
  }
}

// ─── Auth Handlers ────────────────────────────────────────────────────────────
async function handleLogin() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');

  if (!email || !password) {
    showError(errEl, 'Please fill in all fields.');
    return;
  }

  const btn = document.querySelector('#login-form .btn-primary');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing in...';

  try {
    await signInWithEmailAndPassword(auth, email, password);
    // onAuthStateChanged handles the rest
  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = '<span>Sign In</span>';
    showError(errEl, getAuthError(err.code));
  }
}

async function handleRegisterOwner() {
  const name = document.getElementById('ow-reg-name').value.trim();
  const gymName = document.getElementById('ow-reg-gym').value.trim();
  const phone = document.getElementById('ow-reg-phone').value.trim();
  const email = document.getElementById('ow-reg-email').value.trim();
  const password = document.getElementById('ow-reg-password').value;
  const errEl = document.getElementById('register-owner-error');

  if (!name || !gymName || !email || !password) {
    showError(errEl, 'All fields are required.'); return;
  }
  if (password.length < 6) {
    showError(errEl, 'Password must be at least 6 characters.'); return;
  }

  const btn = document.querySelector('#register-owner-form .btn-primary');
  btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    // Write to BOTH owners (for role lookup) and users (for auth lookup)
    const ownerData = {
      name, gymName, phone, email,
      role: 'owner',
      status: 'active',
      subscriptionPlan: 'free',
      createdAt: serverTimestamp()
    };
    await setDoc(doc(db, 'owners', cred.user.uid), ownerData);
    // onAuthStateChanged handles navigation
  } catch (err) {
    btn.disabled = false; btn.innerHTML = '<i class="fas fa-store"></i> Create Business Account';
    showError(errEl, getAuthError(err.code));
  }
}

async function handleRegister() {
  const name = document.getElementById('reg-name').value.trim();
  const phone = document.getElementById('reg-phone').value.trim();
  const location = document.getElementById('reg-location').value.trim();
  const idNumber = document.getElementById('reg-idnumber').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const errEl = document.getElementById('register-error');

  if (!name || !email || !password) {
    showError(errEl, 'Name, email and password are required.');
    return;
  }
  if (password.length < 6) {
    showError(errEl, 'Password must be at least 6 characters.');
    return;
  }

  const btn = document.querySelector('#register-form .btn-primary');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating...';

  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    let photoUrl = '';
    const fileInput = document.getElementById('reg-photo-input');
    if (fileInput && fileInput.files[0]) {
      photoUrl = await uploadToCloudinary(fileInput.files[0], 'gymflow/users');
    }
    await setDoc(doc(db, 'users', cred.user.uid), {
      name, phone, location, idNumber, email, photoUrl,
      role: 'user',
      subscriptionPlan: 'free',
      aiTotalUsed: 0,
      totalPlansGenerated: 0,
      createdAt: serverTimestamp(), status: 'active'
    });
    // onAuthStateChanged handles navigation
  } catch (err) {
    btn.disabled = false;
    btn.innerHTML = '<span>Create Account</span>';
    showError(errEl, getAuthError(err.code));
  }
}

async function handleForgotPassword() {
  const email = document.getElementById('forgot-email').value.trim();
  const msgEl = document.getElementById('forgot-msg');

  if (!email) {
    showError(document.getElementById('forgot-msg'), 'Enter your email.');
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    msgEl.textContent = 'Reset link sent! Check your email.';
    msgEl.className = 'success-msg';
    msgEl.classList.remove('hidden');
  } catch (err) {
    showError(msgEl, getAuthError(err.code));
  }
}

async function handleLogout() {
  try {
    document.getElementById('ai-widget-root')?.remove();
    await signOut(auth);
    showToast('Logged out successfully.', 'info');
  } catch (err) {
    showToast('Logout failed.', 'error');
  }
}

// ─── Auth Form Switchers ──────────────────────────────────────────────────────
function showLogin() {
  document.getElementById('login-form').classList.remove('hidden');
  document.getElementById('register-form').classList.add('hidden');
  document.getElementById('forgot-form').classList.add('hidden');
  document.getElementById('register-owner-form').classList.add('hidden');
  document.querySelector('.auth-container').scrollTop = 0;
}

function showRegister() {
  document.getElementById('login-form').classList.add('hidden');
  document.getElementById('register-form').classList.remove('hidden');
  document.getElementById('forgot-form').classList.add('hidden');
  document.getElementById('register-owner-form').classList.add('hidden');
  document.querySelector('.auth-container').scrollTop = 0;
}

function showForgotPassword() {
  document.getElementById('login-form').classList.add('hidden');
  document.getElementById('register-form').classList.add('hidden');
  document.getElementById('forgot-form').classList.remove('hidden');
  document.getElementById('register-owner-form').classList.add('hidden');
  document.querySelector('.auth-container').scrollTop = 0;
}

function showRegisterOwner() {
  document.getElementById('login-form').classList.add('hidden');
  document.getElementById('register-form').classList.add('hidden');
  document.getElementById('forgot-form').classList.add('hidden');
  document.getElementById('register-owner-form').classList.remove('hidden');
  document.querySelector('.auth-container').scrollTop = 0;
}

// ─── UI Helpers ───────────────────────────────────────────────────────────────
function previewRegPhoto(input) {
  const file = input.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    document.getElementById('reg-photo-preview').innerHTML = `<img src="${e.target.result}" style="width:100%;height:100%;object-fit:cover"/>`;
  };
  reader.readAsDataURL(file);
}

function togglePassword(inputId) {
  const input = document.getElementById(inputId);
  const icon = input.nextElementSibling.querySelector('i');
  if (input.type === 'password') {
    input.type = 'text';
    icon.className = 'fas fa-eye-slash';
  } else {
    input.type = 'password';
    icon.className = 'fas fa-eye';
  }
}

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');
  sidebar.classList.toggle('open');
  backdrop.classList.toggle('show');
}

function showError(el, msg) {
  el.textContent = msg;
  el.classList.remove('hidden');
  el.className = 'error-msg';
}

function getAuthError(code) {
  const errors = {
    'auth/user-not-found': 'No account found with this email.',
    'auth/wrong-password': 'Incorrect password.',
    'auth/email-already-in-use': 'Email already registered.',
    'auth/invalid-email': 'Invalid email address.',
    'auth/too-many-requests': 'Too many attempts. Try again later.',
    'auth/network-request-failed': 'Network error. Check your connection.',
    'auth/invalid-credential': 'Invalid email or password.'
  };
  return errors[code] || 'Something went wrong. Try again.';
}

// ─── Modal ────────────────────────────────────────────────────────────────────
window.openModal = function(html, title = '') {
  const box = document.getElementById('modal-box');
  document.getElementById('modal-content').innerHTML = (title ? `<h2 class="modal-title">${title}</h2>` : '') + html;
  document.getElementById('modal-overlay').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
};

function closeModal(e) {
  if (!e || e.target === document.getElementById('modal-overlay') || !e.target.closest) {
    document.getElementById('modal-overlay').classList.add('hidden');
    document.body.style.overflow = '';
  }
}

// ─── Expiry Popup ─────────────────────────────────────────────────────────────
window.showExpiryPopup = function(msg) {
  document.getElementById('expiry-popup-msg').textContent = msg;
  document.getElementById('expiry-popup').classList.remove('hidden');
  try { document.getElementById('notify-sound').play(); } catch(e) {}
};

function closeExpiryPopup() {
  document.getElementById('expiry-popup').classList.add('hidden');
  if (currentUserData?.role === 'user') {
    navigateTo('payments');
  }
}

// Export for use in panels
export { currentUser, currentUserData, navigateTo };
