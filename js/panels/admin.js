// Admin Panel - Full system management
import { db } from '../firebase-config.js';
import {
  collection, getDocs, doc, updateDoc, deleteDoc,
  query, orderBy, limit, serverTimestamp, addDoc, getDoc, setDoc, where
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { showToast, formatDate, formatCurrency, statusBadge, confirmAction, emptyState } from '../ui.js';

const container = () => document.getElementById('page-container');

export async function loadAdminPanel(page, userData) {
  switch (page) {
    case 'dashboard':    return renderAdminDashboard(userData);
    case 'owners':       return renderOwners(userData);
    case 'users':        return renderAllUsers(userData);
    case 'announcements':return renderAnnouncements(userData);
    case 'subscriptions':return renderSubscriptions(userData);
    case 'exercises':    return renderExercisesAdmin(userData);
    case 'activity-log': return renderActivityLog(userData);
    default:             return renderAdminDashboard(userData);
  }
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
async function renderAdminDashboard(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const [ownersSnap, usersSnap, staffSnap, membershipsSnap, paymentsSnap] = await Promise.all([
      getDocs(collection(db,'owners')),
      getDocs(collection(db,'users')),
      getDocs(collection(db,'staff')),
      getDocs(collection(db,'memberships')),
      getDocs(collection(db,'payments'))
    ]);
    const now = Date.now();
    const memberships = membershipsSnap.docs.map(d=>d.data());
    const payments = paymentsSnap.docs.map(d=>d.data());
    const activeMem = memberships.filter(m=>{
      const exp = m.expiresAt; if(!exp) return false;
      return (exp.toDate?exp.toDate():new Date(exp)) > now;
    }).length;
    const expiredMem = memberships.length - activeMem;
    const revenue = payments.filter(p=>p.status==='paid').reduce((s,p)=>s+Number(p.amount||0),0);

    // Monthly growth — count members created this month
    const thisMonth = new Date(); thisMonth.setDate(1); thisMonth.setHours(0,0,0,0);
    const newThisMonth = usersSnap.docs.filter(d=>{
      const c=d.data().createdAt; if(!c) return false;
      return (c.toDate?c.toDate():new Date(c)) >= thisMonth;
    }).length;

    // Check expiring owner subscriptions (within 3 days)
    const expiringOwners = ownersSnap.docs.filter(d=>{
      const sub = d.data().subscriptionExpiresAt; if(!sub) return false;
      const days = Math.ceil(((sub.toDate?sub.toDate():new Date(sub))-now)/86400000);
      return days>=0 && days<=3;
    });
    if(expiringOwners.length>0){
      showToast(`⚠️ ${expiringOwners.length} owner subscription(s) expiring soon!`,'warning',6000);
    }

    // Auto-deactivate expired owner subscriptions
    for(const d of ownersSnap.docs){
      const sub = d.data().subscriptionExpiresAt;
      if(!sub) continue;
      const exp = sub.toDate?sub.toDate():new Date(sub);
      if(exp < now && d.data().status==='active'){
        await updateDoc(doc(db,'owners',d.id),{status:'inactive'});
      }
    }

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-chart-line"></i> Admin Dashboard</h1>
        <span class="text-muted">Welcome, ${userData.name||'Admin'}</span>
      </div>
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon orange"><i class="fas fa-building"></i></div><div><div class="stat-value">${ownersSnap.size}</div><div class="stat-label">Gym Owners</div></div></div>
        <div class="stat-card"><div class="stat-icon purple"><i class="fas fa-users"></i></div><div><div class="stat-value">${usersSnap.size}</div><div class="stat-label">Members</div></div></div>
        <div class="stat-card"><div class="stat-icon blue"><i class="fas fa-user-tie"></i></div><div><div class="stat-value">${staffSnap.size}</div><div class="stat-label">Staff</div></div></div>
        <div class="stat-card"><div class="stat-icon green"><i class="fas fa-check-circle"></i></div><div><div class="stat-value">${activeMem}</div><div class="stat-label">Active Memberships</div></div></div>
        <div class="stat-card"><div class="stat-icon red"><i class="fas fa-times-circle"></i></div><div><div class="stat-value">${expiredMem}</div><div class="stat-label">Expired Memberships</div></div></div>
        <div class="stat-card"><div class="stat-icon green"><i class="fas fa-coins"></i></div><div><div class="stat-value">${formatCurrency(revenue)}</div><div class="stat-label">Total Revenue</div></div></div>
        <div class="stat-card"><div class="stat-icon blue"><i class="fas fa-arrow-up"></i></div><div><div class="stat-value">${newThisMonth}</div><div class="stat-label">New This Month</div></div></div>
      </div>
      ${expiringOwners.length>0?`<div class="card" style="border-color:var(--warning);margin-bottom:16px">
        <div class="card-header"><span class="card-title" style="color:var(--warning)"><i class="fas fa-exclamation-triangle"></i> Subscription Alerts</span></div>
        ${expiringOwners.map(d=>{const o=d.data();const sub=o.subscriptionExpiresAt;const days=sub?Math.ceil(((sub.toDate?sub.toDate():new Date(sub))-now)/86400000):0;
        return`<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--border)">
          <span>${o.name||'—'} (${o.gymName||'—'})</span>
          <span class="text-warning">${days}d left</span>
        </div>`;}).join('')}
      </div>`:''}
      <div class="grid-2" style="gap:16px;margin-bottom:16px">
        <div class="card">
          <div class="card-header"><span class="card-title"><i class="fas fa-chart-bar"></i> Membership Overview</span></div>
          <div class="chart-wrap"><canvas id="membership-chart"></canvas></div>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title"><i class="fas fa-chart-line"></i> Revenue by Month</span></div>
          <div class="chart-wrap"><canvas id="revenue-chart"></canvas></div>
        </div>
      </div>
      <div class="grid-2" style="gap:16px">
        <div class="card">
          <div class="card-header"><span class="card-title"><i class="fas fa-building"></i> Recent Owners</span></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Name</th><th>Gym</th><th>Status</th></tr></thead>
            <tbody>${ownersSnap.docs.slice(0,5).map(d=>{const o=d.data();return`<tr><td>${o.name||'—'}</td><td>${o.gymName||'—'}</td><td>${statusBadge(o.status||'active')}</td></tr>`;}).join('')}</tbody>
          </table></div>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title"><i class="fas fa-users"></i> Recent Members</span></div>
          <div class="table-wrap"><table>
            <thead><tr><th>Name</th><th>Email</th><th>Status</th></tr></thead>
            <tbody>${usersSnap.docs.slice(0,5).map(d=>{const u=d.data();return`<tr><td>${u.name||'—'}</td><td>${u.email||'—'}</td><td>${statusBadge(u.status||'active')}</td></tr>`;}).join('')}</tbody>
          </table></div>
        </div>
      </div>`;

    // Charts
    requestAnimationFrame(()=>{
      const mCtx = document.getElementById('membership-chart');
      const rCtx = document.getElementById('revenue-chart');
      if(mCtx && window.Chart){
        new Chart(mCtx,{type:'doughnut',data:{labels:['Active','Expired'],datasets:[{data:[activeMem,expiredMem],backgroundColor:['#10b981','#ef4444']}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'}}}});
      }
      if(rCtx && window.Chart){
        // Build last 6 months labels
        const months=[]; const now2=new Date();
        for(let i=5;i>=0;i--){const d=new Date(now2.getFullYear(),now2.getMonth()-i,1);months.push(d.toLocaleString('default',{month:'short'}));}
        const monthRevenue=months.map((_,i)=>{
          const d=new Date(now2.getFullYear(),now2.getMonth()-(5-i),1);
          const next=new Date(now2.getFullYear(),now2.getMonth()-(5-i)+1,1);
          return payments.filter(p=>{if(p.status!=='paid'||!p.createdAt) return false;const t=p.createdAt.toDate?p.createdAt.toDate():new Date(p.createdAt);return t>=d&&t<next;}).reduce((s,p)=>s+Number(p.amount||0),0);
        });
        new Chart(rCtx,{type:'line',data:{labels:months,datasets:[{label:'Revenue (ETB)',data:monthRevenue,borderColor:'#7c3aed',backgroundColor:'rgba(124,58,237,0.1)',fill:true,tension:0.4}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true}}}});
      }
    });
  } catch(e){
    container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`;
  }
}

// ─── Owners Management ────────────────────────────────────────────────────────
async function renderOwners(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(collection(db,'owners'));
    const owners = snap.docs.map(d=>({id:d.id,...d.data()}));
    const now = Date.now();

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-users-cog"></i> Gym Owners</h1>
        <button class="btn btn-primary" onclick="window._adminAddOwner()"><i class="fas fa-plus"></i> Add Owner</button>
      </div>
      <div class="card">
        <div class="filter-bar">
          <div class="search-input"><i class="fas fa-search"></i><input type="text" id="owner-search" placeholder="Search owners..." oninput="window._adminFilterOwners()"></div>
          <select id="owner-status-filter" onchange="window._adminFilterOwners()">
            <option value="">All Status</option><option value="active">Active</option>
            <option value="suspended">Suspended</option><option value="inactive">Inactive</option>
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Name</th><th>Gym</th><th>Phone</th><th>Subscription</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
          <tbody id="owners-tbody">${owners.map(o=>ownerRow(o,now)).join('')||`<tr><td colspan="7">${emptyState('fa-building','No owners')}</td></tr>`}</tbody>
        </table></div>
      </div>`;

    window._adminFilterOwners=()=>{
      const q=document.getElementById('owner-search').value.toLowerCase();
      const st=document.getElementById('owner-status-filter').value;
      const f=owners.filter(o=>(!q||(o.name||'').toLowerCase().includes(q)||(o.gymName||'').toLowerCase().includes(q))&&(!st||(o.status||'active')===st));
      document.getElementById('owners-tbody').innerHTML=f.map(o=>ownerRow(o,now)).join('')||`<tr><td colspan="7" style="text-align:center;color:var(--text-muted)">No results</td></tr>`;
    };

    window._adminAddOwner=()=>{
      window.openModal(`
        <h2 class="modal-title">Add Gym Owner</h2>
        <div class="form-row"><div class="form-group"><label>Full Name</label><input id="ow-name" type="text"/></div><div class="form-group"><label>Email</label><input id="ow-email" type="email"/></div></div>
        <div class="form-row"><div class="form-group"><label>Phone</label><input id="ow-phone" type="tel"/></div><div class="form-group"><label>Location</label><input id="ow-loc" type="text"/></div></div>
        <div class="form-group"><label>Gym Name</label><input id="ow-gym" type="text"/></div>
        <div class="form-group"><label>Subscription Expires</label><input id="ow-sub-exp" type="date"/></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="window._adminSaveOwner()">Save</button></div>`);
      document.getElementById('ow-sub-exp').value = new Date(Date.now()+30*86400000).toISOString().split('T')[0];
      window._adminSaveOwner=async()=>{
        const name=document.getElementById('ow-name').value.trim();
        const email=document.getElementById('ow-email').value.trim();
        const phone=document.getElementById('ow-phone').value.trim();
        const location=document.getElementById('ow-loc').value.trim();
        const gymName=document.getElementById('ow-gym').value.trim();
        const subExpStr=document.getElementById('ow-sub-exp').value;
        if(!name||!email) return showToast('Name and email required','error');
        const subExp=subExpStr?new Date(subExpStr):null;
        const ref=doc(collection(db,'owners'));
        await setDoc(ref,{name,email,phone,location,gymName,status:'active',role:'owner',subscriptionExpiresAt:subExp,subscriptionStartAt:new Date(),createdAt:serverTimestamp()});
        showToast('Owner added','success'); closeModal(); renderOwners(userData);
      };
    };

    window._adminEditOwner=(id)=>{
      const o=owners.find(x=>x.id===id); if(!o) return;
      const subExp=o.subscriptionExpiresAt?(o.subscriptionExpiresAt.toDate?o.subscriptionExpiresAt.toDate():new Date(o.subscriptionExpiresAt)):null;
      window.openModal(`
        <h2 class="modal-title">Edit Owner</h2>
        <div class="form-row"><div class="form-group"><label>Full Name</label><input id="eo-name" type="text" value="${o.name||''}"/></div><div class="form-group"><label>Phone</label><input id="eo-phone" type="tel" value="${o.phone||''}"/></div></div>
        <div class="form-row"><div class="form-group"><label>Location</label><input id="eo-loc" type="text" value="${o.location||''}"/></div><div class="form-group"><label>Gym Name</label><input id="eo-gym" type="text" value="${o.gymName||''}"/></div></div>
        <div class="form-group"><label>Subscription Expires</label><input id="eo-sub-exp" type="date" value="${subExp?subExp.toISOString().split('T')[0]:''}"/></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="window._adminUpdateOwner('${id}')">Save</button></div>`);
      window._adminUpdateOwner=async(id)=>{
        const subExpStr=document.getElementById('eo-sub-exp').value;
        await updateDoc(doc(db,'owners',id),{
          name:document.getElementById('eo-name').value.trim(),
          phone:document.getElementById('eo-phone').value.trim(),
          location:document.getElementById('eo-loc').value.trim(),
          gymName:document.getElementById('eo-gym').value.trim(),
          subscriptionExpiresAt:subExpStr?new Date(subExpStr):null,
          updatedAt:serverTimestamp()
        });
        showToast('Owner updated','success'); closeModal(); renderOwners(userData);
      };
    };

    window._adminViewOwner=(id)=>{
      const o=owners.find(x=>x.id===id); if(!o) return;
      const subExp=o.subscriptionExpiresAt?(o.subscriptionExpiresAt.toDate?o.subscriptionExpiresAt.toDate():new Date(o.subscriptionExpiresAt)):null;
      const startAt=o.subscriptionStartAt?(o.subscriptionStartAt.toDate?o.subscriptionStartAt.toDate():new Date(o.subscriptionStartAt)):null;
      const totalDays=30;
      let daysPassed=0; let pct=0;
      if(startAt){
        daysPassed=Math.min(totalDays, Math.floor((Date.now()-startAt.getTime())/86400000));
        pct=Math.min(100,Math.round((daysPassed/totalDays)*100));
      }
      window.openModal(`
        <h2 class="modal-title">Owner Profile</h2>
        <ul class="info-list">
          <li><span class="il-label">Name</span><span class="il-value">${o.name||'—'}</span></li>
          <li><span class="il-label">Email</span><span class="il-value">${o.email||'—'}</span></li>
          <li><span class="il-label">Phone</span><span class="il-value"><a href="tel:${o.phone||''}">${o.phone||'—'}</a></span></li>
          <li><span class="il-label">Location</span><span class="il-value">${o.location||'—'}</span></li>
          <li><span class="il-label">Gym</span><span class="il-value">${o.gymName||'—'}</span></li>
          <li><span class="il-label">Status</span><span class="il-value">${statusBadge(o.status||'active')}</span></li>
          <li><span class="il-label">Joined</span><span class="il-value">${formatDate(o.createdAt)}</span></li>
          <li><span class="il-label">Subscription Expires</span><span class="il-value">${subExp?formatDate(o.subscriptionExpiresAt):'—'}</span></li>
        </ul>
        <div style="margin-top:14px">
          <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px">
            <span class="text-muted">Subscription cycle (30 days)</span><span>${daysPassed}/${totalDays} days</span>
          </div>
          <div class="progress-bar"><div class="progress-fill ${pct>=90?'red':pct>=70?'orange':'green'}" style="width:${pct}%"></div></div>
        </div>
        <div class="btn-row" style="margin-top:16px">
          <button class="btn btn-outline" onclick="closeModal()">Close</button>
          <button class="btn btn-warning" onclick="closeModal();window._adminSendWarning('${id}','${o.name||''}')">Send Warning</button>
        </div>`);
    };

    window._adminSuspendOwner=async(id,current)=>{
      const newStatus=current==='suspended'?'active':'suspended';
      confirmAction(`${newStatus==='suspended'?'Suspend':'Activate'} this owner?`,async()=>{
        await updateDoc(doc(db,'owners',id),{status:newStatus}); showToast(`Owner ${newStatus}`,'success'); renderOwners(userData);
      });
    };

    window._adminDeleteOwner=(id)=>{
      confirmAction('Delete this owner permanently?',async()=>{
        await deleteDoc(doc(db,'owners',id)); showToast('Owner deleted','info'); renderOwners(userData);
      });
    };

    window._adminSendWarning=(id,name)=>{
      window.openModal(`
        <h2 class="modal-title">Send Warning to ${name}</h2>
        <div class="form-group"><label>Message</label><textarea id="warn-msg" rows="4" placeholder="Warning message..."></textarea></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-warning" onclick="window._adminDoSendWarning('${id}')">Send</button></div>`);
      window._adminDoSendWarning=async(ownerId)=>{
        const msg=document.getElementById('warn-msg').value.trim();
        if(!msg) return showToast('Enter a message','error');
        await addDoc(collection(db,'messages'),{to:ownerId,from:userData.uid,fromRole:'admin',type:'warning',body:msg,read:false,createdAt:serverTimestamp()});
        showToast('Warning sent','success'); closeModal();
      };
    };

  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

function ownerRow(o, now) {
  const sub=o.subscriptionExpiresAt?(o.subscriptionExpiresAt.toDate?o.subscriptionExpiresAt.toDate():new Date(o.subscriptionExpiresAt)):null;
  const daysLeft=sub?Math.ceil((sub-now)/86400000):-1;
  const subDisplay=sub?`${formatDate(o.subscriptionExpiresAt)}<br><small class="${daysLeft<=3?'text-danger':daysLeft<=7?'text-warning':'text-muted'}">${daysLeft>0?daysLeft+'d left':'Expired'}</small>`:'—';
  return `<tr>
    <td>${o.name||'—'}</td><td>${o.gymName||'—'}</td><td>${o.phone||'—'}</td>
    <td>${subDisplay}</td><td>${statusBadge(o.status||'active')}</td><td>${formatDate(o.createdAt)}</td>
    <td class="td-actions">
      <button class="btn btn-sm btn-secondary" onclick="window._adminViewOwner('${o.id}')"><i class="fas fa-eye"></i></button>
      <button class="btn btn-sm btn-info" onclick="window._adminEditOwner('${o.id}')"><i class="fas fa-edit"></i></button>
      <button class="btn btn-sm btn-warning" onclick="window._adminSuspendOwner('${o.id}','${o.status||'active'}')"><i class="fas fa-ban"></i></button>
      <button class="btn btn-sm btn-danger" onclick="window._adminDeleteOwner('${o.id}')"><i class="fas fa-trash"></i></button>
    </td>
  </tr>`;
}

// ─── All Users ────────────────────────────────────────────────────────────────
async function renderAllUsers(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(collection(db,'users'));
    const users = snap.docs.map(d=>({id:d.id,...d.data()}));

    container().innerHTML = `
      <div class="page-header"><h1 class="page-title"><i class="fas fa-users"></i> All Members</h1></div>
      <div class="card">
        <div class="filter-bar">
          <div class="search-input"><i class="fas fa-search"></i><input type="text" id="user-search" placeholder="Search..." oninput="window._adminFilterUsers()"></div>
          <select id="user-status-filter" onchange="window._adminFilterUsers()">
            <option value="">All</option><option value="active">Active</option><option value="suspended">Suspended</option>
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Location</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
          <tbody id="users-tbody">${users.map(u=>adminUserRow(u)).join('')||`<tr><td colspan="7">${emptyState('fa-users','No users')}</td></tr>`}</tbody>
        </table></div>
      </div>`;

    window._adminFilterUsers=()=>{
      const q=document.getElementById('user-search').value.toLowerCase();
      const st=document.getElementById('user-status-filter').value;
      const f=users.filter(u=>(!q||(u.name||'').toLowerCase().includes(q)||(u.email||'').toLowerCase().includes(q))&&(!st||(u.status||'active')===st));
      document.getElementById('users-tbody').innerHTML=f.map(u=>adminUserRow(u)).join('')||`<tr><td colspan="7" style="text-align:center;color:var(--text-muted)">No results</td></tr>`;
    };

    window._adminEditUser=(id)=>{
      const u=users.find(x=>x.id===id); if(!u) return;
      window.openModal(`
        <h2 class="modal-title">Edit Member</h2>
        <div class="form-row"><div class="form-group"><label>Name</label><input id="eu-name" type="text" value="${u.name||''}"/></div><div class="form-group"><label>Phone</label><input id="eu-phone" type="tel" value="${u.phone||''}"/></div></div>
        <div class="form-row"><div class="form-group"><label>Location</label><input id="eu-loc" type="text" value="${u.location||''}"/></div><div class="form-group"><label>ID Number</label><input id="eu-idnum" type="text" value="${u.idNumber||''}"/></div></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="window._adminUpdateUser('${id}')">Save</button></div>`);
      window._adminUpdateUser=async(id)=>{
        await updateDoc(doc(db,'users',id),{name:document.getElementById('eu-name').value.trim(),phone:document.getElementById('eu-phone').value.trim(),location:document.getElementById('eu-loc').value.trim(),idNumber:document.getElementById('eu-idnum').value.trim(),updatedAt:serverTimestamp()});
        showToast('User updated','success'); closeModal(); renderAllUsers(userData);
      };
    };

    window._adminViewUserPayments=async(id,name)=>{
      const pSnap=await getDocs(query(collection(db,'payments'),where('userId','==',id)));
      const pays=pSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>{
        const ta=a.createdAt?.toDate?.()??new Date(a.createdAt??0);
        const tb=b.createdAt?.toDate?.()??new Date(b.createdAt??0);
        return tb-ta;
      });
      window.openModal(`
        <h2 class="modal-title">${name} — Payment History</h2>
        ${pays.length?`<div class="table-wrap"><table><thead><tr><th>Gym</th><th>Amount</th><th>Plan</th><th>Status</th><th>Date</th></tr></thead><tbody>
          ${pays.map(p=>`<tr><td>${p.gymName||'—'}</td><td>${formatCurrency(p.amount)}</td><td>${p.plan||'—'}</td><td>${statusBadge(p.status)}</td><td>${formatDate(p.createdAt)}</td></tr>`).join('')}
        </tbody></table></div>`:emptyState('fa-receipt','No payments found')}`);
    };

    window._adminSuspendUser=async(id,current)=>{
      const s=current==='suspended'?'active':'suspended';
      confirmAction(`${s==='suspended'?'Suspend':'Activate'} this user?`,async()=>{
        await updateDoc(doc(db,'users',id),{status:s}); showToast(`User ${s}`,'success'); renderAllUsers(userData);
      });
    };

    window._adminDeleteUser=(id)=>{
      confirmAction('Delete this user permanently?',async()=>{
        await deleteDoc(doc(db,'users',id)); showToast('User deleted','info'); renderAllUsers(userData);
      });
    };

  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

function adminUserRow(u) {
  return `<tr>
    <td>${u.name||'—'}</td><td>${u.email||'—'}</td><td>${u.phone||'—'}</td><td>${u.location||'—'}</td>
    <td>${statusBadge(u.status||'active')}</td><td>${formatDate(u.createdAt)}</td>
    <td class="td-actions">
      <button class="btn btn-sm btn-info" onclick="window._adminEditUser('${u.id}')"><i class="fas fa-edit"></i></button>
      <button class="btn btn-sm btn-secondary" onclick="window._adminViewUserPayments('${u.id}','${(u.name||'').replace(/'/g,"\\'")}')"><i class="fas fa-receipt"></i></button>
      <button class="btn btn-sm btn-warning" onclick="window._adminSuspendUser('${u.id}','${u.status||'active'}')"><i class="fas fa-${u.status==='suspended'?'check':'ban'}"></i></button>
      <button class="btn btn-sm btn-danger" onclick="window._adminDeleteUser('${u.id}')"><i class="fas fa-trash"></i></button>
    </td>
  </tr>`;
}

// ─── Announcements (with replies) ─────────────────────────────────────────────
async function renderAnnouncements(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(query(collection(db,'announcements'),orderBy('createdAt','desc')));
    const items = snap.docs.map(d=>({id:d.id,...d.data()}));

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-bullhorn"></i> Announcements</h1>
        <button class="btn btn-primary" onclick="window._adminNewAnn()"><i class="fas fa-plus"></i> New</button>
      </div>
      <div id="ann-list">${items.length?items.map(a=>adminAnnCard(a,userData)).join(''):emptyState('fa-bullhorn','No announcements yet')}</div>`;

    window._adminNewAnn=()=>{
      window.openModal(`
        <h2 class="modal-title">New Announcement</h2>
        <div class="form-group"><label>Title</label><input id="ann-title" type="text"/></div>
        <div class="form-group"><label>Message</label><textarea id="ann-body" rows="5"></textarea></div>
        <div class="form-group"><label>Image URL (optional)</label><input id="ann-img" type="url" placeholder="https://..."/></div>
        <div class="form-group"><label>Link (optional)</label><input id="ann-link" type="url" placeholder="https://..."/></div>
        <div class="form-group"><label>Target</label>
          <select id="ann-target"><option value="all">All</option><option value="owners">Owners Only</option><option value="users">Members Only</option></select>
        </div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="window._adminPostAnn()">Post</button></div>`);
      window._adminPostAnn=async()=>{
        const title=document.getElementById('ann-title').value.trim();
        const body=document.getElementById('ann-body').value.trim();
        const imageUrl=document.getElementById('ann-img').value.trim();
        const link=document.getElementById('ann-link').value.trim();
        const target=document.getElementById('ann-target').value;
        if(!title||!body) return showToast('Title and message required','error');
        await addDoc(collection(db,'announcements'),{title,body,imageUrl,link,target,createdBy:userData.uid,createdAt:serverTimestamp()});
        showToast('Posted','success'); closeModal(); renderAnnouncements(userData);
      };
    };

    window._adminEditAnn=(id)=>{
      const a=items.find(x=>x.id===id); if(!a) return;
      window.openModal(`
        <h2 class="modal-title">Edit Announcement</h2>
        <div class="form-group"><label>Title</label><input id="ea-title" type="text" value="${a.title||''}"/></div>
        <div class="form-group"><label>Message</label><textarea id="ea-body" rows="5">${a.body||''}</textarea></div>
        <div class="form-group"><label>Image URL</label><input id="ea-img" type="url" value="${a.imageUrl||''}"/></div>
        <div class="form-group"><label>Link</label><input id="ea-link" type="url" value="${a.link||''}"/></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="window._adminUpdateAnn('${id}')">Save</button></div>`);
      window._adminUpdateAnn=async(id)=>{
        await updateDoc(doc(db,'announcements',id),{title:document.getElementById('ea-title').value.trim(),body:document.getElementById('ea-body').value.trim(),imageUrl:document.getElementById('ea-img').value.trim(),link:document.getElementById('ea-link').value.trim(),updatedAt:serverTimestamp()});
        showToast('Updated','success'); closeModal(); renderAnnouncements(userData);
      };
    };

    window._adminDeleteAnn=(id)=>{
      confirmAction('Delete this announcement?',async()=>{
        await deleteDoc(doc(db,'announcements',id)); showToast('Deleted','info'); renderAnnouncements(userData);
      });
    };

    window._adminViewReplies=async(annId,title)=>{
      const rSnap=await getDocs(query(collection(db,'announcements',annId,'replies'),orderBy('createdAt','asc')));
      const replies=rSnap.docs.map(d=>({id:d.id,...d.data()}));
      window.openModal(`
        <h2 class="modal-title">Replies: ${title}</h2>
        <div style="max-height:300px;overflow-y:auto;margin-bottom:16px">
          ${replies.length?replies.map(r=>`<div style="padding:10px 0;border-bottom:1px solid var(--border)">
            <div style="display:flex;justify-content:space-between;margin-bottom:4px"><span style="font-weight:500;font-size:0.85rem">${r.userName||'User'}</span><span class="text-muted" style="font-size:0.75rem">${formatDate(r.createdAt)}</span></div>
            <p style="font-size:0.88rem;color:var(--text-secondary)">${r.body||''}</p>
          </div>`).join(''):emptyState('fa-comment','No replies yet')}
        </div>`);
    };

  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

function adminAnnCard(a, userData) {
  return `<div class="announcement-card">
    <div class="ann-header">
      <span class="ann-title">${a.title||''}</span>
      <div style="display:flex;align-items:center;gap:6px">
        <span class="badge badge-info">${a.target||'all'}</span>
        <span class="ann-date">${formatDate(a.createdAt)}</span>
        <button class="btn btn-sm btn-secondary" onclick="window._adminViewReplies('${a.id}','${(a.title||'').replace(/'/g,"\\'")}')"><i class="fas fa-comment"></i></button>
        <button class="btn btn-sm btn-info" onclick="window._adminEditAnn('${a.id}')"><i class="fas fa-edit"></i></button>
        <button class="btn btn-sm btn-danger" onclick="window._adminDeleteAnn('${a.id}')"><i class="fas fa-trash"></i></button>
      </div>
    </div>
    <p class="ann-body">${a.body||''}</p>
    ${a.imageUrl?`<img src="${a.imageUrl}" style="max-width:100%;max-height:200px;border-radius:8px;margin-top:10px" onerror="this.style.display='none'"/>`:''}
    ${a.link?`<a href="${a.link}" target="_blank" style="color:var(--accent);font-size:0.85rem;display:inline-flex;align-items:center;gap:4px;margin-top:8px"><i class="fas fa-link"></i> ${a.link}</a>`:''}
  </div>`;
}

// ─── Subscriptions (member payments + owner subscription payments) ────────────
async function renderSubscriptions(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const [paySnap, subSnap] = await Promise.all([
      getDocs(collection(db,'payments')),
      getDocs(query(collection(db,'ownerSubscriptions'), orderBy('createdAt','desc')))
    ]);
    const payments = paySnap.docs.map(d=>({id:d.id,...d.data()}));
    const ownerSubs = subSnap.docs.map(d=>({id:d.id,...d.data()}));
    const stats={total:payments.length,paid:0,pending:0,total_amount:0};
    payments.forEach(p=>{if(p.status==='paid'){stats.paid++;stats.total_amount+=Number(p.amount||0);}if(p.status==='pending')stats.pending++;});
    const pendingOwnerSubs = ownerSubs.filter(s=>s.status==='pending').length;

    container().innerHTML = `
      <div class="page-header"><h1 class="page-title"><i class="fas fa-credit-card"></i> Subscriptions & Payments</h1></div>
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon purple"><i class="fas fa-receipt"></i></div><div><div class="stat-value">${stats.total}</div><div class="stat-label">Member Payments</div></div></div>
        <div class="stat-card"><div class="stat-icon green"><i class="fas fa-check"></i></div><div><div class="stat-value">${stats.paid}</div><div class="stat-label">Paid</div></div></div>
        <div class="stat-card"><div class="stat-icon orange"><i class="fas fa-clock"></i></div><div><div class="stat-value">${stats.pending}</div><div class="stat-label">Pending</div></div></div>
        <div class="stat-card"><div class="stat-icon blue"><i class="fas fa-coins"></i></div><div><div class="stat-value">${formatCurrency(stats.total_amount)}</div><div class="stat-label">Revenue</div></div></div>
      </div>
      <div class="tab-nav" style="margin-bottom:0">
        <button class="tab-btn active" onclick="window._adminSubTab('members',this)">Member Payments</button>
        <button class="tab-btn" onclick="window._adminSubTab('owners',this)">
          Owner Subscriptions ${pendingOwnerSubs>0?`<span class="badge badge-danger">${pendingOwnerSubs}</span>`:''}
        </button>
      </div>
      <div id="sub-members" class="card" style="border-radius:0 0 var(--radius) var(--radius)">
        <div class="table-wrap"><table>
          <thead><tr><th>Member</th><th>Gym</th><th>Amount</th><th>Plan</th><th>Status</th><th>Receipt</th><th>Date</th><th>Actions</th></tr></thead>
          <tbody>${payments.map(p=>`<tr>
            <td>${p.memberName||p.userId||'—'}</td><td>${p.gymName||'—'}</td><td>${formatCurrency(p.amount)}</td>
            <td>${p.plan||'—'}</td><td>${statusBadge(p.status||'pending')}</td>
            <td>${p.receiptUrl?`<button class="btn btn-sm btn-secondary" onclick="window._adminViewReceipt('${p.receiptUrl}')"><i class="fas fa-image"></i></button>`:'—'}</td>
            <td>${formatDate(p.createdAt)}</td>
            <td class="td-actions">${p.status==='pending'?`
              <button class="btn btn-sm btn-success" onclick="window._adminApprovePayment('${p.id}','${p.userId||''}','${p.gymId||''}','${p.plan||'monthly'}')"><i class="fas fa-check"></i></button>
              <button class="btn btn-sm btn-danger" onclick="window._adminRejectPayment('${p.id}')"><i class="fas fa-times"></i></button>
            `:'<span class="text-muted">—</span>'}</td>
          </tr>`).join('')||`<tr><td colspan="8" style="text-align:center;color:var(--text-muted)">No payments</td></tr>`}</tbody>
        </table></div>
      </div>
      <div id="sub-owners" class="card hidden" style="border-radius:0 0 var(--radius) var(--radius)">
        <div class="table-wrap"><table>
          <thead><tr><th>Owner</th><th>Gym</th><th>Amount</th><th>Note</th><th>Status</th><th>Receipt</th><th>Date</th><th>Actions</th></tr></thead>
          <tbody>${ownerSubs.map(s=>`<tr>
            <td>${s.ownerName||'—'}</td><td>${s.gymName||'—'}</td><td>${formatCurrency(s.amount)}</td>
            <td>${s.note||'—'}</td><td>${statusBadge(s.status||'pending')}</td>
            <td>${s.receiptUrl?`<button class="btn btn-sm btn-secondary" onclick="window._adminViewReceipt('${s.receiptUrl}')"><i class="fas fa-image"></i></button>`:'—'}</td>
            <td>${formatDate(s.createdAt)}</td>
            <td class="td-actions">${s.status==='pending'?`
              <button class="btn btn-sm btn-success" onclick="window._adminApproveOwnerSub('${s.id}','${s.ownerId||''}')"><i class="fas fa-check"></i></button>
              <button class="btn btn-sm btn-danger" onclick="window._adminRejectOwnerSub('${s.id}')"><i class="fas fa-times"></i></button>
            `:'<span class="text-muted">—</span>'}</td>
          </tr>`).join('')||`<tr><td colspan="8" style="text-align:center;color:var(--text-muted)">No owner subscription payments</td></tr>`}</tbody>
        </table></div>
      </div>`;

    window._adminSubTab = (tab, btn) => {
      document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('sub-members').classList.toggle('hidden', tab!=='members');
      document.getElementById('sub-owners').classList.toggle('hidden', tab!=='owners');
    };

    window._adminViewReceipt = (url) => window.openModal(`<h2 class="modal-title">Receipt</h2><div style="text-align:center"><img src="${url}" style="max-width:100%;border-radius:8px"/></div>`);

    window._adminApprovePayment = async (id, userId, gymId, plan) => {
      await updateDoc(doc(db,'payments',id), {status:'paid', approvedAt:serverTimestamp(), approvedBy:userData.uid});
      if (userId && gymId) {
        const exp = new Date();
        if(plan==='monthly') exp.setMonth(exp.getMonth()+1);
        else if(plan==='quarterly') exp.setMonth(exp.getMonth()+3);
        else if(plan==='yearly') exp.setFullYear(exp.getFullYear()+1);
        else exp.setMonth(exp.getMonth()+1);
        const memQ = await getDocs(query(collection(db,'memberships'),where('userId','==',userId),where('gymId','==',gymId)));
        if (!memQ.empty) await updateDoc(doc(db,'memberships',memQ.docs[0].id),{membershipStatus:'active',expiresAt:exp,plan});
      }
      showToast('Payment approved — membership activated','success');
      renderSubscriptions(userData);
    };

    window._adminRejectPayment = async (id) => {
      confirmAction('Reject this payment?', async () => {
        await updateDoc(doc(db,'payments',id),{status:'rejected'});
        showToast('Rejected','info'); renderSubscriptions(userData);
      });
    };

    // Owner subscription approve — activates owner account + extends subscription 30 days
    window._adminApproveOwnerSub = async (subId, ownerId) => {
      const newExpiry = new Date(); newExpiry.setDate(newExpiry.getDate() + 30);
      await updateDoc(doc(db,'ownerSubscriptions',subId), {status:'paid', approvedAt:serverTimestamp(), approvedBy:userData.uid});
      if (ownerId) {
        await updateDoc(doc(db,'owners',ownerId), {
          status: 'active',
          subscriptionExpiresAt: newExpiry,
          subscriptionStartAt: new Date()
        });
        // Notify owner
        await addDoc(collection(db,'messages'), {
          to: ownerId, from: userData.uid, fromName: 'Admin', fromRole: 'admin',
          type: 'subscription-approved',
          body: 'Your subscription payment has been approved. Your account is now active for 30 days.',
          read: false, createdAt: serverTimestamp()
        });
      }
      showToast('Owner subscription approved — account activated','success');
      renderSubscriptions(userData);
    };

    window._adminRejectOwnerSub = async (subId) => {
      confirmAction('Reject this subscription payment?', async () => {
        await updateDoc(doc(db,'ownerSubscriptions',subId), {status:'rejected'});
        showToast('Rejected','info'); renderSubscriptions(userData);
      });
    };
  } catch(e) { container().innerHTML = `<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Activity Log ─────────────────────────────────────────────────────────────
async function renderActivityLog(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(query(collection(db,'activityLog'),orderBy('timestamp','desc'),limit(100)));
    const logs = snap.docs.map(d=>({id:d.id,...d.data()}));
    container().innerHTML = `
      <div class="page-header"><h1 class="page-title"><i class="fas fa-shield-alt"></i> Activity Log</h1></div>
      <div class="card">${logs.length?`<ul class="timeline">${logs.map(l=>`<li class="timeline-item"><div class="tl-dot"><i class="fas fa-circle-dot"></i></div><div class="tl-body"><div class="tl-title">${l.action||'Action'} — <span class="text-muted">${l.userEmail||l.userId||'System'}</span></div><div class="tl-time">${formatDate(l.timestamp)}</div></div></li>`).join('')}</ul>`:emptyState('fa-shield-alt','No activity recorded')}</div>`;
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Exercises — Admin (upload + manage) ─────────────────────────────────────
import { uploadFileToCloudinary } from '../cloudinary.js';

const EXERCISE_CATEGORIES = [
  'Shoulders','Biceps','Triceps','Back','Chest','Legs','Abs','Glutes','Cardio','Full Body','Warm Up','Stretching'
];

async function renderExercisesAdmin(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(collection(db,'exercises'));
    const exercises = snap.docs.map(d=>({id:d.id,...d.data()}));

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-dumbbell"></i> Exercises Library</h1>
        <button class="btn btn-primary" onclick="window._adminAddExercise()"><i class="fas fa-plus"></i> Add Exercise</button>
      </div>
      <div class="filter-bar" style="margin-bottom:20px">
        <div class="search-input" style="flex:1"><i class="fas fa-search"></i>
          <input type="text" id="ex-search" placeholder="Search exercises..." oninput="window._adminFilterEx()"/>
        </div>
        <select id="ex-cat-filter" onchange="window._adminFilterEx()">
          <option value="">All Categories</option>
          ${EXERCISE_CATEGORIES.map(c=>`<option value="${c}">${c}</option>`).join('')}
        </select>
      </div>
      <div id="ex-grid" class="exercise-grid">
        ${exercises.length ? exercises.map(e=>exerciseAdminCard(e)).join('') : emptyState('fa-dumbbell','No exercises yet. Add your first one!')}
      </div>`;

    window._adminFilterEx = () => {
      const q = document.getElementById('ex-search').value.toLowerCase();
      const cat = document.getElementById('ex-cat-filter').value;
      const filtered = exercises.filter(e=>
        (!q || (e.title||'').toLowerCase().includes(q) || (e.category||'').toLowerCase().includes(q)) &&
        (!cat || e.category === cat)
      );
      document.getElementById('ex-grid').innerHTML = filtered.length
        ? filtered.map(e=>exerciseAdminCard(e)).join('')
        : emptyState('fa-search','No exercises match');
    };

    window._adminAddExercise = () => {
      window.openModal(`
        <h2 class="modal-title"><i class="fas fa-dumbbell"></i> Add Exercise</h2>
        <div class="form-row">
          <div class="form-group"><label>Title (English) *</label><input id="ex-title-en" type="text" placeholder="e.g. Dumbbell Curl"/></div>
          <div class="form-group"><label>Category *</label>
            <select id="ex-cat">
              ${EXERCISE_CATEGORIES.map(c=>`<option value="${c}">${c}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Title (Amharic)</label><input id="ex-title-am" type="text" placeholder="ሙሉ ስም..."/></div>
          <div class="form-group"><label>Title (Tigrinya)</label><input id="ex-title-ti" type="text" placeholder="ሙሉ ስም..."/></div>
        </div>
        <div class="form-group"><label>Description (English) *</label><textarea id="ex-desc-en" rows="3" placeholder="How to perform this exercise..."></textarea></div>
        <div class="form-row">
          <div class="form-group"><label>Description (Amharic)</label><textarea id="ex-desc-am" rows="2" placeholder="ትርጓሜ..."></textarea></div>
          <div class="form-group"><label>Description (Tigrinya)</label><textarea id="ex-desc-ti" rows="2" placeholder="ሓጺር መብርሂ..."></textarea></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Muscles Targeted</label><input id="ex-muscles" type="text" placeholder="e.g. Biceps, Forearms"/></div>
          <div class="form-group"><label>Difficulty</label>
            <select id="ex-diff">
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>Photo or Video *</label>
          <div class="upload-zone" id="ex-upload-zone" onclick="document.getElementById('ex-media-input').click()">
            <i class="fas fa-cloud-upload-alt"></i>
            <p>Click to upload photo or video (MP4, MOV, JPG, PNG)</p>
            <small class="text-muted">Max 100MB</small>
          </div>
          <input type="file" id="ex-media-input" accept="image/*,video/*" style="display:none" onchange="window._exPreviewMedia(this)"/>
          <div id="ex-media-preview"></div>
        </div>
        <div id="ex-upload-progress" class="hidden" style="margin-top:8px">
          <div style="display:flex;align-items:center;gap:8px;color:var(--text-secondary);font-size:0.85rem">
            <i class="fas fa-spinner fa-spin"></i> Uploading media...
          </div>
        </div>
        <div id="ex-err" class="error-msg hidden"></div>
        <div class="btn-row">
          <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
          <button class="btn btn-primary" id="ex-save-btn" onclick="window._adminSaveExercise()"><i class="fas fa-save"></i> Save Exercise</button>
        </div>`);

      window._exPreviewMedia = (input) => {
        const file = input.files[0]; if (!file) return;
        const preview = document.getElementById('ex-media-preview');
        const zone = document.getElementById('ex-upload-zone');
        zone.innerHTML = `<i class="fas fa-check-circle" style="color:var(--success)"></i><p>${file.name}</p><small class="text-muted">${(file.size/1024/1024).toFixed(1)} MB</small>`;
        if (file.type.startsWith('image/')) {
          const r = new FileReader();
          r.onload = e => { preview.innerHTML = `<img src="${e.target.result}" style="max-width:100%;max-height:160px;border-radius:8px;margin-top:8px"/>`; };
          r.readAsDataURL(file);
        } else {
          preview.innerHTML = `<video src="${URL.createObjectURL(file)}" style="max-width:100%;max-height:160px;border-radius:8px;margin-top:8px" controls muted></video>`;
        }
      };

      window._adminSaveExercise = async () => {
        const titleEn = document.getElementById('ex-title-en').value.trim();
        const category = document.getElementById('ex-cat').value;
        const descEn = document.getElementById('ex-desc-en').value.trim();
        const fileInput = document.getElementById('ex-media-input');
        const errEl = document.getElementById('ex-err');
        const btn = document.getElementById('ex-save-btn');

        if (!titleEn || !descEn) return (errEl.textContent='Title and description required', errEl.classList.remove('hidden'));
        if (!fileInput.files[0]) return (errEl.textContent='Please upload a photo or video', errEl.classList.remove('hidden'));

        btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading...';
        document.getElementById('ex-upload-progress').classList.remove('hidden');

        try {
          const file = fileInput.files[0];
          const isVideo = file.type.startsWith('video/');
          const folder = isVideo ? 'gymflow/exercises/videos' : 'gymflow/exercises/images';
          const mediaUrl = await uploadFileToCloudinary(file, folder);

          await addDoc(collection(db,'exercises'), {
            title: { en: titleEn, am: document.getElementById('ex-title-am').value.trim()||titleEn, ti: document.getElementById('ex-title-ti').value.trim()||titleEn },
            description: {
              en: descEn,
              am: document.getElementById('ex-desc-am').value.trim()||descEn,
              ti: document.getElementById('ex-desc-ti').value.trim()||descEn
            },
            category,
            muscles: document.getElementById('ex-muscles').value.trim(),
            difficulty: document.getElementById('ex-diff').value,
            mediaUrl,
            mediaType: isVideo ? 'video' : 'image',
            createdBy: userData.uid,
            createdAt: serverTimestamp()
          });
          showToast('Exercise added!','success');
          closeModal();
          renderExercisesAdmin(userData);
        } catch(e) {
          btn.disabled = false; btn.innerHTML = '<i class="fas fa-save"></i> Save Exercise';
          errEl.textContent = 'Error: ' + e.message; errEl.classList.remove('hidden');
          document.getElementById('ex-upload-progress').classList.add('hidden');
        }
      };
    };

    window._adminEditExercise = (id) => {
      const e = exercises.find(x=>x.id===id); if (!e) return;
      window.openModal(`
        <h2 class="modal-title">Edit Exercise</h2>
        <div class="form-row">
          <div class="form-group"><label>Title (English)</label><input id="ee-title-en" type="text" value="${e.title?.en||''}"/></div>
          <div class="form-group"><label>Category</label>
            <select id="ee-cat">${EXERCISE_CATEGORIES.map(c=>`<option value="${c}" ${e.category===c?'selected':''}>${c}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Title (Amharic)</label><input id="ee-title-am" type="text" value="${e.title?.am||''}"/></div>
          <div class="form-group"><label>Title (Tigrinya)</label><input id="ee-title-ti" type="text" value="${e.title?.ti||''}"/></div>
        </div>
        <div class="form-group"><label>Description (English)</label><textarea id="ee-desc-en" rows="3">${e.description?.en||''}</textarea></div>
        <div class="form-row">
          <div class="form-group"><label>Description (Amharic)</label><textarea id="ee-desc-am" rows="2">${e.description?.am||''}</textarea></div>
          <div class="form-group"><label>Description (Tigrinya)</label><textarea id="ee-desc-ti" rows="2">${e.description?.ti||''}</textarea></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Muscles Targeted</label><input id="ee-muscles" type="text" value="${e.muscles||''}"/></div>
          <div class="form-group"><label>Difficulty</label>
            <select id="ee-diff">
              ${['Beginner','Intermediate','Advanced'].map(d=>`<option value="${d}" ${e.difficulty===d?'selected':''}>${d}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
          <button class="btn btn-primary" onclick="window._adminUpdateExercise('${id}')">Save Changes</button>
        </div>`);

      window._adminUpdateExercise = async (id) => {
        await updateDoc(doc(db,'exercises',id),{
          title:{ en:document.getElementById('ee-title-en').value.trim(), am:document.getElementById('ee-title-am').value.trim(), ti:document.getElementById('ee-title-ti').value.trim() },
          description:{ en:document.getElementById('ee-desc-en').value.trim(), am:document.getElementById('ee-desc-am').value.trim(), ti:document.getElementById('ee-desc-ti').value.trim() },
          category:document.getElementById('ee-cat').value,
          muscles:document.getElementById('ee-muscles').value.trim(),
          difficulty:document.getElementById('ee-diff').value,
          updatedAt:serverTimestamp()
        });
        showToast('Updated','success'); closeModal(); renderExercisesAdmin(userData);
      };
    };

    window._adminDeleteExercise = (id) => {
      confirmAction('Delete this exercise permanently?', async () => {
        await deleteDoc(doc(db,'exercises',id));
        showToast('Deleted','info'); renderExercisesAdmin(userData);
      });
    };

  } catch(e) { container().innerHTML = `<div class="error-msg">Failed: ${e.message}</div>`; }
}

function exerciseAdminCard(e) {
  const diffColor = e.difficulty==='Beginner'?'badge-success':e.difficulty==='Advanced'?'badge-danger':'badge-warning';
  return `<div class="exercise-card">
    <div class="ex-media">
      ${e.mediaType==='video'
        ? `<video src="${e.mediaUrl}" class="ex-video" onclick="window._adminViewExercise('${e.id}')" muted loop preload="metadata"></video><div class="ex-play-btn"><i class="fas fa-play"></i></div>`
        : `<img src="${e.mediaUrl}" class="ex-img" onclick="window._adminViewExercise('${e.id}')"/>`}
    </div>
    <div class="ex-body">
      <div class="ex-badges">
        <span class="badge badge-info">${e.category||''}</span>
        <span class="badge ${diffColor}">${e.difficulty||''}</span>
      </div>
      <div class="ex-title">${e.title?.en||'Untitled'}</div>
      <div class="ex-muscles">${e.muscles?`<i class="fas fa-bullseye"></i> ${e.muscles}`:''}</div>
    </div>
    <div class="ex-footer">
      <button class="btn btn-sm btn-secondary" onclick="window._adminViewExercise('${e.id}')"><i class="fas fa-eye"></i></button>
      <button class="btn btn-sm btn-info" onclick="window._adminEditExercise('${e.id}')"><i class="fas fa-edit"></i></button>
      <button class="btn btn-sm btn-danger" onclick="window._adminDeleteExercise('${e.id}')"><i class="fas fa-trash"></i></button>
    </div>
  </div>`;
}

// Shared view function (used by admin too)
window._adminViewExercise = (id) => {
  window._openExerciseModal(id);
};

// ─── Admin: Subscription Payment Management ───────────────────────────────────
// This extends the existing renderSubscriptions function with subscription approval
// The admin can approve/reject from the existing subscriptions page (already built above)
// Additionally expose a helper for approving subscription payments
window._adminApproveSubscription = async (payId, userId, planId, role) => {
  try {
    const now = new Date();
    const expiry = new Date(now); expiry.setDate(expiry.getDate() + 30);
    const col = role === 'owner' ? 'owners' : 'users';

    await updateDoc(doc(db, 'subscriptionPayments', payId), {
      status: 'approved', approvedAt: serverTimestamp(), approvedBy: 'admin'
    });
    await updateDoc(doc(db, col, userId), {
      subscriptionPlan: planId,
      subscriptionStartAt: now,
      subscriptionExpiresAt: expiry,
      status: 'active'
    });
    // Notify the owner/user
    await addDoc(collection(db, 'messages'), {
      to: userId, from: 'admin', fromName: 'Admin', fromRole: 'admin',
      type: 'subscription-approved',
      body: `Your subscription to the ${planId.toUpperCase()} plan has been approved! Your plan is now active until ${expiry.toLocaleDateString()}.`,
      read: false, createdAt: serverTimestamp()
    });
    showToast(`${planId.toUpperCase()} plan activated for user!`, 'success');
  } catch(e) { showToast('Error: ' + e.message, 'error'); }
};

window._adminRejectSubscription = async (payId, userId, planId) => {
  try {
    await updateDoc(doc(db, 'subscriptionPayments', payId), {
      status: 'rejected', rejectedAt: serverTimestamp()
    });
    await addDoc(collection(db, 'messages'), {
      to: userId, from: 'admin', fromName: 'Admin', fromRole: 'admin',
      type: 'subscription-rejected',
      body: `Your payment for the ${planId.toUpperCase()} plan was rejected. Please check your receipt and try again, or contact support.`,
      read: false, createdAt: serverTimestamp()
    });
    showToast('Subscription payment rejected', 'info');
  } catch(e) { showToast('Error: ' + e.message, 'error'); }
};
