// Staff Panel - Limited gym operations
import { db } from '../firebase-config.js';
import {
  collection, getDocs, doc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, serverTimestamp, getDoc
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { showToast, formatDate, formatCurrency, statusBadge, confirmAction, emptyState } from '../ui.js';

const container = () => document.getElementById('page-container');

export async function loadStaffPanel(page, userData) {
  switch (page) {
    case 'dashboard':     return renderStaffDashboard(userData);
    case 'members':       return renderStaffMembers(userData);
    case 'payments':      return renderStaffPayments(userData);
    case 'notifications': return renderStaffNotifications(userData);
    default:              return renderStaffDashboard(userData);
  }
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
async function renderStaffDashboard(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const gymId = userData.gymId || userData.uid;
    const [membersSnap, paymentsSnap] = await Promise.all([
      getDocs(query(collection(db,'memberships'), where('gymId','==',gymId))),
      getDocs(query(collection(db,'payments'), where('gymId','==',gymId)))
    ]);
    const payments = paymentsSnap.docs.map(d=>({id:d.id,...d.data()}));
    const pending = payments.filter(p=>p.status==='pending').length;
    const today = new Date(); today.setHours(0,0,0,0);
    const checkins = membersSnap.docs.filter(d=>{
      const ci = d.data().lastCheckIn;
      if(!ci) return false;
      const d2 = ci.toDate ? ci.toDate() : new Date(ci);
      d2.setHours(0,0,0,0);
      return d2.getTime()===today.getTime();
    }).length;

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-chart-bar"></i> Staff Dashboard</h1>
        <span class="text-muted">Welcome, ${userData.name||'Staff'}</span>
      </div>
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon purple"><i class="fas fa-users"></i></div><div><div class="stat-value">${membersSnap.size}</div><div class="stat-label">Total Members</div></div></div>
        <div class="stat-card"><div class="stat-icon orange"><i class="fas fa-clock"></i></div><div><div class="stat-value">${pending}</div><div class="stat-label">Pending Payments</div></div></div>
        <div class="stat-card"><div class="stat-icon green"><i class="fas fa-sign-in-alt"></i></div><div><div class="stat-value">${checkins}</div><div class="stat-label">Check-ins Today</div></div></div>
      </div>
      <div class="card">
        <div class="card-header"><span class="card-title"><i class="fas fa-clock"></i> Pending Payments</span></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Member</th><th>Amount</th><th>Plan</th><th>Date</th><th>Actions</th></tr></thead>
          <tbody>
            ${payments.filter(p=>p.status==='pending').slice(0,10).map(p=>`<tr>
              <td>${p.memberName||'—'}</td><td>${formatCurrency(p.amount)}</td><td>${p.plan||'—'}</td>
              <td>${formatDate(p.createdAt)}</td>
              <td><button class="btn btn-sm btn-success" onclick="window._staffApprovePayment('${p.id}')"><i class="fas fa-check"></i></button></td>
            </tr>`).join('')||`<tr><td colspan="5" style="text-align:center;color:var(--text-muted)">No pending payments</td></tr>`}
          </tbody>
        </table></div>
      </div>`;

    window._staffApprovePayment = async(id)=>{
      if(!id) return;
      await updateDoc(doc(db,'payments',id),{status:'paid',approvedAt:serverTimestamp(),approvedBy:userData.uid});
      showToast('Payment approved','success'); renderStaffDashboard(userData);
    };
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Members (Staff view) ─────────────────────────────────────────────────────
async function renderStaffMembers(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const gymId = userData.gymId || userData.uid;
    const snap = await getDocs(query(collection(db,'memberships'), where('gymId','==',gymId)));
    const members = snap.docs.map(d=>({id:d.id,...d.data()}));

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-users"></i> Members</h1>
        <button class="btn btn-primary" onclick="window._staffCheckIn()"><i class="fas fa-sign-in-alt"></i> Check In</button>
      </div>
      <div class="card">
        <div class="filter-bar">
          <div class="search-input"><i class="fas fa-search"></i><input type="text" id="smem-search" placeholder="Search..." oninput="window._staffFilterMembers()"></div>
          <select id="smem-status" onchange="window._staffFilterMembers()">
            <option value="">All</option><option value="active">Active</option><option value="expired">Expired</option>
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Name</th><th>Phone</th><th>Plan</th><th>Expires</th><th>Status</th><th>Last Check-in</th></tr></thead>
          <tbody id="smem-tbody">${members.map(m=>staffMemberRow(m)).join('')||`<tr><td colspan="6">${emptyState('fa-users','No members')}</td></tr>`}</tbody>
        </table></div>
      </div>`;

    window._staffFilterMembers = ()=>{
      const q=document.getElementById('smem-search').value.toLowerCase();
      const st=document.getElementById('smem-status').value;
      const f=members.filter(m=>(!q||(m.memberName||'').toLowerCase().includes(q))&&(!st||m.membershipStatus===st));
      document.getElementById('smem-tbody').innerHTML=f.map(m=>staffMemberRow(m)).join('')||`<tr><td colspan="6" style="text-align:center;color:var(--text-muted)">No results</td></tr>`;
    };

    window._staffCheckIn = ()=>{
      window.openModal(`
        <h2 class="modal-title">Member Check-In</h2>
        <div class="form-group"><label>Search Member</label>
          <input type="text" id="ci-search" placeholder="Type name or phone..." oninput="window._staffSearchCheckIn()"/>
        </div>
        <div id="ci-results" style="margin-top:10px"></div>`);

      window._staffSearchCheckIn = ()=>{
        const q=document.getElementById('ci-search').value.toLowerCase();
        const matches=members.filter(m=>(m.memberName||'').toLowerCase().includes(q)||(m.phone||'').includes(q));
        document.getElementById('ci-results').innerHTML=matches.slice(0,5).map(m=>`
          <div style="display:flex;justify-content:space-between;align-items:center;padding:10px;border:1px solid var(--border);border-radius:8px;margin-bottom:6px">
            <div><div style="font-weight:500">${m.memberName}</div><div class="text-muted" style="font-size:0.8rem">${m.phone||''} · ${m.plan||''}</div></div>
            <button class="btn btn-sm btn-success" onclick="window._staffDoCheckIn('${m.id}','${m.memberName}')"><i class="fas fa-check"></i> Check In</button>
          </div>`).join('')||`<p class="text-muted" style="padding:10px">No members found</p>`;
      };

      window._staffDoCheckIn = async(id,name)=>{
        await updateDoc(doc(db,'memberships',id),{lastCheckIn:serverTimestamp()});
        showToast(`${name} checked in!`,'success'); closeModal();
      };
    };
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

function staffMemberRow(m) {
  const exp=m.expiresAt?(m.expiresAt.toDate?m.expiresAt.toDate():new Date(m.expiresAt)):null;
  const daysLeft=exp?Math.ceil((exp-Date.now())/86400000):-1;
  const status=daysLeft<0?'expired':(m.membershipStatus||'active');
  return `<tr>
    <td>${m.memberName||'—'}</td><td>${m.phone||'—'}</td><td>${m.plan||'—'}</td>
    <td>${formatDate(m.expiresAt)}${daysLeft>=0&&daysLeft<=7?`<br><small class="text-warning">${daysLeft}d left</small>`:''}</td>
    <td>${statusBadge(status)}</td>
    <td>${formatDate(m.lastCheckIn)||'—'}</td>
  </tr>`;
}

// ─── Payments (Staff) ─────────────────────────────────────────────────────────
async function renderStaffPayments(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const gymId = userData.gymId || userData.uid;
    const snap = await getDocs(query(collection(db,'payments'), where('gymId','==',gymId), orderBy('createdAt','desc')));
    const payments = snap.docs.map(d=>({id:d.id,...d.data()}));

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-money-check"></i> Payments</h1>
      </div>
      <div class="card">
        <div class="filter-bar">
          <div class="search-input"><i class="fas fa-search"></i><input type="text" id="sp-search" placeholder="Search..." oninput="window._staffFilterPay()"></div>
          <select id="sp-status" onchange="window._staffFilterPay()">
            <option value="">All</option><option value="paid">Paid</option><option value="pending">Pending</option>
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Member</th><th>Amount</th><th>Plan</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
          <tbody id="sp-tbody">${payments.map(p=>staffPayRow(p)).join('')||`<tr><td colspan="6">${emptyState('fa-receipt','No payments')}</td></tr>`}</tbody>
        </table></div>
      </div>`;

    window._staffFilterPay=()=>{
      const q=document.getElementById('sp-search').value.toLowerCase();
      const st=document.getElementById('sp-status').value;
      const f=payments.filter(p=>(!q||(p.memberName||'').toLowerCase().includes(q))&&(!st||p.status===st));
      document.getElementById('sp-tbody').innerHTML=f.map(p=>staffPayRow(p)).join('')||`<tr><td colspan="6" style="text-align:center;color:var(--text-muted)">No results</td></tr>`;
    };
    window._staffApprPay=async(id)=>{
      await updateDoc(doc(db,'payments',id),{status:'paid',approvedAt:serverTimestamp(),approvedBy:userData.uid});
      showToast('Approved','success'); renderStaffPayments(userData);
    };
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

function staffPayRow(p) {
  return `<tr>
    <td>${p.memberName||'—'}</td><td>${formatCurrency(p.amount)}</td><td>${p.plan||'—'}</td>
    <td>${statusBadge(p.status||'pending')}</td><td>${formatDate(p.createdAt)}</td>
    <td>${p.status==='pending'?`<button class="btn btn-sm btn-success" onclick="window._staffApprPay('${p.id}')"><i class="fas fa-check"></i></button>`:'—'}</td>
  </tr>`;
}

// ─── Notifications (Staff) ────────────────────────────────────────────────────
async function renderStaffNotifications(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(query(collection(db,'announcements'), orderBy('createdAt','desc')));
    const items = snap.docs.map(d=>({id:d.id,...d.data()})).filter(a=>a.target==='all'||a.target==='staff');
    container().innerHTML = `
      <div class="page-header"><h1 class="page-title"><i class="fas fa-bell"></i> Notifications</h1></div>
      <div class="card">
        ${items.length?items.map(a=>`<div class="notification-item">
          <div class="notif-icon blue"><i class="fas fa-bullhorn"></i></div>
          <div class="notif-body">
            <div class="notif-title">${a.title||''}</div>
            <div class="notif-text">${a.body||''}</div>
            <div class="notif-time">${formatDate(a.createdAt)}</div>
          </div>
        </div>`).join('')
        :emptyState('fa-bell','No notifications')}
      </div>`;
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}
