// User Panel - Member-facing app
import { db } from '../firebase-config.js';
import {
  collection, getDocs, doc, getDoc, addDoc, updateDoc, deleteDoc, setDoc,
  query, where, orderBy, serverTimestamp, limit
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { uploadFileToCloudinary, uploadToCloudinary } from '../cloudinary.js';
import { showToast, formatDate, formatCurrency, statusBadge, daysUntil, emptyState } from '../ui.js';
import { renderPlanner } from './planner.js';
import { renderSubscriptionPage } from './subscription.js';
import { checkUserAIAccess, checkUserPlanAccess } from '../plans.js';

const container = () => document.getElementById('page-container');

export async function loadUserPanel(page, userData) {
  switch (page) {
    case 'home':         return renderUserHome(userData);
    case 'discover':     return renderDiscover(userData);
    case 'exercises':    return renderExercisesUser(userData);
    case 'planner':      return renderPlanner(userData);
    case 'membership':   return renderMyMembership(userData);
    case 'payments':     return renderUserPayments(userData);
    case 'notifications':return renderUserNotifications(userData);
    case 'subscription': return renderSubscriptionPage(userData);
    default:             return renderUserHome(userData);
  }
}

// ─── Home ─────────────────────────────────────────────────────────────────────
async function renderUserHome(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const [membershipSnap, annSnap, msgSnap] = await Promise.all([
      getDocs(query(collection(db,'memberships'), where('userId','==',userData.uid), limit(1))),
      getDocs(query(collection(db,'announcements'), orderBy('createdAt','desc'), limit(5))),
      getDocs(query(collection(db,'messages'), where('to','==',userData.uid), limit(5)))
    ]);
    const membership = membershipSnap.empty ? null : {id:membershipSnap.docs[0].id,...membershipSnap.docs[0].data()};
    const anns = annSnap.docs.map(d=>({id:d.id,...d.data()})).filter(a=>a.target==='all'||a.target==='users');
    const msgs = msgSnap.docs.map(d=>({id:d.id,...d.data()}));
    const days = membership ? daysUntil(membership.expiresAt) : -1;

    if(membership && days<=3 && days>=0) window.showExpiryPopup(`Your membership expires in ${days} day(s). Please renew.`);
    else if(membership && days<0) window.showExpiryPopup('Your membership has expired. Please upload payment to renew.');

    const pct = membership ? Math.max(0,Math.min(100,days>0?(days/30)*100:0)) : 0;
    const barColor = days<0?'red':days<=7?'orange':'green';

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-home"></i> Home</h1>
        <span class="text-muted">Hello, ${userData.name||'Member'} 👋</span>
      </div>
      ${membership ? `
        <div class="membership-card" style="margin-bottom:20px">
          <div class="mc-gym">${membership.gymName||'Your Gym'}</div>
          <div class="mc-name">${userData.name||''}</div>
          <div class="mc-dates">
            <span><i class="fas fa-calendar-plus"></i> ${formatDate(membership.startDate)}</span>
            <span><i class="fas fa-calendar-times"></i> ${formatDate(membership.expiresAt)}</span>
          </div>
          <span class="mc-status">${days<0?'Expired':days<=7?`${days}d left`:'Active'}</span>
        </div>
        <div class="card" style="margin-bottom:20px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <span style="font-size:0.85rem;font-weight:500">Membership Progress</span>
            <span class="${days<0?'text-danger':days<=7?'text-warning':'text-success'}" style="font-size:0.85rem">${days<0?'Expired':days+'d remaining'}</span>
          </div>
          <div class="progress-bar"><div class="progress-fill ${barColor}" style="width:${pct}%"></div></div>
        </div>` :
        `<div class="card" style="margin-bottom:20px;text-align:center;padding:32px">
          <i class="fas fa-id-card" style="font-size:2.5rem;color:var(--accent);display:block;margin-bottom:12px"></i>
          <p style="margin-bottom:16px;color:var(--text-secondary)">No active membership yet.</p>
          <button class="btn btn-primary" onclick="window.navigateTo('discover')"><i class="fas fa-search"></i> Find a Gym</button>
        </div>`}
      ${msgs.length?`<div class="card" style="margin-bottom:20px">
        <div class="card-header"><span class="card-title"><i class="fas fa-envelope"></i> Messages</span></div>
        ${msgs.map(m=>`<div class="notification-item">
          <div class="notif-icon ${m.type==='warning'?'red':'blue'}"><i class="fas fa-${m.type==='warning'?'exclamation-triangle':'comment'}"></i></div>
          <div class="notif-body">
            <div class="notif-title">${m.fromName||'Gym'}</div>
            <div class="notif-text">${m.body||''}</div>
            <div class="notif-time">${formatDate(m.createdAt)}</div>
          </div>
        </div>`).join('')}
      </div>`:''}
      <div class="card">
        <div class="card-header"><span class="card-title"><i class="fas fa-bullhorn"></i> Announcements</span></div>
        ${anns.length?anns.map(a=>`<div class="notification-item">
          <div class="notif-icon blue"><i class="fas fa-bullhorn"></i></div>
          <div class="notif-body" style="flex:1">
            <div style="display:flex;justify-content:space-between;align-items:flex-start">
              <div class="notif-title">${a.title||''}</div>
              <span class="notif-time" style="flex-shrink:0;margin-left:8px">${formatDate(a.createdAt)}</span>
            </div>
            <div class="notif-text" style="margin-top:4px">${a.body||''}</div>
            ${a.imageUrl?`<img src="${a.imageUrl}" style="max-width:100%;max-height:160px;border-radius:6px;margin-top:8px;cursor:pointer" onclick="window.openModal('<div style=\\"text-align:center\\"><img src=\\"${a.imageUrl}\\" style=\\"max-width:100%;border-radius:8px\\"/></div>')" onerror="this.style.display='none'"/>`:''}
            ${a.link?`<a href="${a.link}" target="_blank" style="color:var(--accent);font-size:0.82rem;display:inline-flex;align-items:center;gap:4px;margin-top:6px"><i class="fas fa-link"></i> ${a.link}</a>`:''}
            <div style="margin-top:10px;display:flex;gap:8px;align-items:center">
              <input type="text" id="user-reply-${a.id}" placeholder="Write a reply..." style="flex:1;font-size:0.82rem"/>
              <button class="btn btn-sm btn-primary" onclick="window._userReplyAnn('${a.id}','${userData.uid}','${(userData.name||'').replace(/'/g,"\\'")}')">
                <i class="fas fa-paper-plane"></i>
              </button>
            </div>
          </div>
        </div>`).join(''):`<p class="text-muted" style="padding:12px">No announcements.</p>`}
      </div>`;

    window._userReplyAnn=async(annId,uid,name)=>{
      const input=document.getElementById(`user-reply-${annId}`);
      const body=input?.value.trim(); if(!body) return;
      await addDoc(collection(db,'announcements',annId,'replies'),{body,userId:uid,userName:name,userRole:'user',createdAt:serverTimestamp()});
      input.value=''; showToast('Reply sent','success');
    };
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Discover Gyms ────────────────────────────────────────────────────────────
async function renderDiscover(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(query(collection(db,'owners'), where('status','==','active')));
    const gyms = snap.docs.map(d=>({id:d.id,...d.data()}));

    container().innerHTML = `
      <div class="page-header"><h1 class="page-title"><i class="fas fa-search"></i> Discover Gyms</h1></div>
      <div class="filter-bar" style="margin-bottom:20px">
        <div class="search-input" style="flex:1"><i class="fas fa-search"></i><input type="text" id="gym-search" placeholder="Search gyms..." oninput="window._userFilterGyms()"></div>
        <input type="text" id="gym-city" placeholder="Filter by city..." style="max-width:160px" oninput="window._userFilterGyms()"/>
      </div>
      <div id="gyms-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px">
        ${gyms.length?gyms.map(g=>gymCard(g)).join(''):emptyState('fa-building','No gyms found')}
      </div>`;

    window._userFilterGyms=()=>{
      const q=document.getElementById('gym-search').value.toLowerCase();
      const city=document.getElementById('gym-city').value.toLowerCase();
      const f=gyms.filter(g=>(!q||(g.gymName||'').toLowerCase().includes(q)||(g.description||'').toLowerCase().includes(q))&&(!city||(g.city||'').toLowerCase().includes(city)));
      document.getElementById('gyms-grid').innerHTML=f.map(g=>gymCard(g)).join('')||emptyState('fa-building','No gyms match');
    };

    window._userViewGym=async(id)=>{
      const g=gyms.find(x=>x.id===id); if(!g) return;
      const equipSnap=await getDocs(query(collection(db,'equipment'),where('gymId','==',id)));
      const equip=equipSnap.docs.map(d=>d.data());
      const gpsUrl=g.gpsLocation?(g.gpsLocation.startsWith('http')?g.gpsLocation:`https://www.google.com/maps?q=${g.gpsLocation}`):'';

      window.openModal(`
        <h2 class="modal-title">${g.gymName||'Gym'}</h2>
        ${g.photoUrl?`<img src="${g.photoUrl}" style="width:100%;height:160px;object-fit:cover;border-radius:8px;margin-bottom:14px"/>`:''}
        <ul class="info-list">
          <li><span class="il-label">City</span><span class="il-value">${g.city||'—'}</span></li>
          <li><span class="il-label">Address</span><span class="il-value">${g.address||'—'}</span></li>
          <li><span class="il-label">Phone</span><span class="il-value">${g.phone?`<a href="tel:${g.phone}" style="color:var(--accent)">${g.phone}</a>`:'—'}</span></li>
          <li><span class="il-label">Hours</span><span class="il-value">${g.workingHours||'—'}</span></li>
          <li><span class="il-label">Monthly Fee</span><span class="il-value text-success">${g.monthlyFee?formatCurrency(g.monthlyFee):'Contact gym'}</span></li>
          <li><span class="il-label">Annual Fee</span><span class="il-value text-success">${g.annualFee?formatCurrency(g.annualFee):'—'}</span></li>
          <li><span class="il-label">Bank</span><span class="il-value">${g.bankAccount||'—'}</span></li>
        </ul>
        ${g.description?`<p style="color:var(--text-secondary);font-size:0.88rem;margin:12px 0;line-height:1.5">${g.description}</p>`:''}
        ${g.services?.length?`<div style="margin-bottom:12px"><div style="font-size:0.82rem;color:var(--text-muted);margin-bottom:6px">Services</div><div style="display:flex;flex-wrap:wrap;gap:6px">${g.services.map(s=>`<span class="badge badge-info">${s}</span>`).join('')}</div></div>`:''}
        ${equip.length?`<div style="margin-bottom:12px"><div style="font-size:0.82rem;color:var(--text-muted);margin-bottom:6px">Equipment</div><div style="display:flex;flex-wrap:wrap;gap:6px">${equip.map(e=>`<span class="badge badge-muted">${e.name||''} (${e.quantity||1})</span>`).join('')}</div></div>`:''}
        ${gpsUrl?`<a href="${gpsUrl}" target="_blank" class="btn btn-sm btn-secondary" style="margin-bottom:14px"><i class="fas fa-map-marker-alt"></i> View on Map</a>`:''}
        ${[
          g.instagram&&`<a href="${g.instagram}" target="_blank" style="color:#e1306c;margin-right:10px;font-size:1.2rem"><i class="fab fa-instagram"></i></a>`,
          g.tiktok&&`<a href="${g.tiktok}" target="_blank" style="color:var(--text-primary);margin-right:10px;font-size:1.2rem"><i class="fab fa-tiktok"></i></a>`,
          g.telegram&&`<a href="${g.telegram}" target="_blank" style="color:#0088cc;margin-right:10px;font-size:1.2rem"><i class="fab fa-telegram"></i></a>`,
          g.youtube&&`<a href="${g.youtube}" target="_blank" style="color:#ff0000;margin-right:10px;font-size:1.2rem"><i class="fab fa-youtube"></i></a>`,
          g.facebook&&`<a href="${g.facebook}" target="_blank" style="color:#1877f2;margin-right:10px;font-size:1.2rem"><i class="fab fa-facebook"></i></a>`,
          g.twitter&&`<a href="${g.twitter}" target="_blank" style="color:#1da1f2;margin-right:10px;font-size:1.2rem"><i class="fab fa-twitter"></i></a>`,
          g.linkedin&&`<a href="${g.linkedin}" target="_blank" style="color:#0077b5;margin-right:10px;font-size:1.2rem"><i class="fab fa-linkedin"></i></a>`
        ].filter(Boolean).length?`<div style="margin-bottom:14px">${[g.instagram&&`<a href="${g.instagram}" target="_blank" style="color:#e1306c;margin-right:10px;font-size:1.3rem"><i class="fab fa-instagram"></i></a>`,g.tiktok&&`<a href="${g.tiktok}" target="_blank" style="color:var(--text-primary);margin-right:10px;font-size:1.3rem"><i class="fab fa-tiktok"></i></a>`,g.telegram&&`<a href="${g.telegram}" target="_blank" style="color:#0088cc;margin-right:10px;font-size:1.3rem"><i class="fab fa-telegram"></i></a>`,g.youtube&&`<a href="${g.youtube}" target="_blank" style="color:#ff0000;margin-right:10px;font-size:1.3rem"><i class="fab fa-youtube"></i></a>`,g.facebook&&`<a href="${g.facebook}" target="_blank" style="color:#1877f2;margin-right:10px;font-size:1.3rem"><i class="fab fa-facebook"></i></a>`,g.twitter&&`<a href="${g.twitter}" target="_blank" style="color:#1da1f2;margin-right:10px;font-size:1.3rem"><i class="fab fa-twitter"></i></a>`,g.linkedin&&`<a href="${g.linkedin}" target="_blank" style="color:#0077b5;margin-right:10px;font-size:1.3rem"><i class="fab fa-linkedin"></i></a>`].filter(Boolean).join('')}</div>`:''}
        <div class="btn-row">
          <button class="btn btn-outline" onclick="closeModal()">Close</button>
          <button class="btn btn-primary" onclick="closeModal();window._userJoinGym('${g.id}','${(g.gymName||'').replace(/'/g,"\\'")}')"><i class="fas fa-dumbbell"></i> Join Gym</button>
        </div>`);
    };

    window._userJoinGym=(gymId,gymName)=>{
      window.openModal(`
        <h2 class="modal-title">Join ${gymName}</h2>
        <div class="form-group"><label>Plan</label>
          <select id="join-plan"><option value="monthly">Monthly</option><option value="quarterly">Quarterly (3 months)</option><option value="yearly">Yearly</option></select>
        </div>
        <div class="form-group"><label>Upload Payment Receipt</label>
          <div class="upload-zone" onclick="document.getElementById('join-file').click()">
            <i class="fas fa-cloud-upload-alt"></i><p>Click to upload screenshot or receipt</p>
          </div>
          <input type="file" id="join-file" accept="image/*,.pdf" style="display:none" onchange="window._joinPreview(this)"/>
          <div id="join-preview"></div>
        </div>
        <div id="join-err" class="error-msg hidden"></div>
        <div class="btn-row">
          <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
          <button class="btn btn-primary" id="join-btn" onclick="window._userSubmitJoin('${gymId}','${gymName}')">Submit Request</button>
        </div>`);
      window._joinPreview=(input)=>{
        const file=input.files[0]; if(!file) return;
        if(file.type.startsWith('image/')){
          const r=new FileReader(); r.onload=e=>{document.getElementById('join-preview').innerHTML=`<img src="${e.target.result}" style="max-width:100%;max-height:160px;border-radius:6px;margin-top:8px"/>`;};
          r.readAsDataURL(file);
        } else document.getElementById('join-preview').innerHTML=`<p class="text-muted" style="margin-top:8px"><i class="fas fa-file"></i> ${file.name}</p>`;
      };
      window._userSubmitJoin=async(gymId,gymName)=>{
        const plan=document.getElementById('join-plan').value;
        const fileInput=document.getElementById('join-file');
        const btn=document.getElementById('join-btn');
        const errEl=document.getElementById('join-err');
        btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Uploading...';
        try{
          let receiptUrl='';
          if(fileInput.files[0]){
            receiptUrl = await uploadFileToCloudinary(fileInput.files[0], 'gymflow/receipts');
          }
          await addDoc(collection(db,'payments'),{userId:userData.uid,memberName:userData.name||'',gymId,gymName,plan,amount:0,status:'pending',receiptUrl,createdAt:serverTimestamp()});
          showToast('Request submitted! Awaiting approval.','success'); closeModal(); renderUserHome(userData);
        }catch(e){btn.disabled=false;btn.innerHTML='Submit Request';errEl.textContent='Error: '+e.message;errEl.classList.remove('hidden');}
      };
    };
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

function gymCard(g) {
  return `<div class="gym-card" onclick="window._userViewGym('${g.id}')">
    <div class="gym-card-img">${g.photoUrl?`<img src="${g.photoUrl}" style="width:100%;height:100%;object-fit:cover"/>`:`<i class="fas fa-dumbbell"></i>`}</div>
    <div class="gym-card-body">
      <div class="gym-card-name">${g.gymName||'Unnamed Gym'}</div>
      <div class="gym-card-location"><i class="fas fa-map-marker-alt"></i> ${g.city||'Unknown'}</div>
      ${g.services?.length?`<div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px">${g.services.slice(0,3).map(s=>`<span class="badge badge-muted" style="font-size:0.7rem">${s}</span>`).join('')}</div>`:''}
    </div>
    <div class="gym-card-footer">
      <span class="text-muted" style="font-size:0.78rem">${g.workingHours||''}</span>
      <span class="text-success" style="font-size:0.8rem;font-weight:600">${g.monthlyFee?formatCurrency(g.monthlyFee)+'/mo':'Contact'}</span>
    </div>
  </div>`;
}

// ─── My Membership ────────────────────────────────────────────────────────────
async function renderMyMembership(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap=await getDocs(query(collection(db,'memberships'),where('userId','==',userData.uid)));
    const memberships=snap.docs.map(d=>({id:d.id,...d.data()}));
    const active=memberships.find(m=>m.membershipStatus==='active')||memberships[0];

    if(!active){
      container().innerHTML=`
        <div class="page-header"><h1 class="page-title"><i class="fas fa-id-card"></i> My Membership</h1></div>
        <div class="card" style="text-align:center;padding:48px">
          <i class="fas fa-id-card" style="font-size:3rem;color:var(--text-muted);display:block;margin-bottom:16px;opacity:0.4"></i>
          <p style="margin-bottom:16px;color:var(--text-secondary)">No active membership found.</p>
          <button class="btn btn-primary" onclick="window.navigateTo('discover')"><i class="fas fa-search"></i> Find a Gym</button>
        </div>`; return;
    }

    const days=daysUntil(active.expiresAt);
    const pct=Math.max(0,Math.min(100,days>0?(days/30)*100:0));
    const barColor=days<0?'red':days<=7?'orange':'green';

    // Load joined gym profile + recent payments in parallel
    const [gymSnap, paySnap] = await Promise.all([
      active.gymId ? getDoc(doc(db,'owners',active.gymId)) : Promise.resolve(null),
      getDocs(query(collection(db,'payments'),where('userId','==',userData.uid),limit(5)))
    ]);
    const gym = gymSnap?.exists() ? gymSnap.data() : null;
    const pays=paySnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>{
      const ta=a.createdAt?.toDate?.()??new Date(a.createdAt??0);
      const tb=b.createdAt?.toDate?.()??new Date(b.createdAt??0);
      return tb-ta;
    });

    const socialLinks = gym ? [
      gym.instagram  && `<a href="${gym.instagram}" target="_blank" style="color:#e1306c;font-size:1.2rem"><i class="fab fa-instagram"></i></a>`,
      gym.tiktok     && `<a href="${gym.tiktok}" target="_blank" style="color:var(--text-primary);font-size:1.2rem"><i class="fab fa-tiktok"></i></a>`,
      gym.telegram   && `<a href="${gym.telegram}" target="_blank" style="color:#0088cc;font-size:1.2rem"><i class="fab fa-telegram"></i></a>`,
      gym.youtube    && `<a href="${gym.youtube}" target="_blank" style="color:#ff0000;font-size:1.2rem"><i class="fab fa-youtube"></i></a>`,
      gym.facebook   && `<a href="${gym.facebook}" target="_blank" style="color:#1877f2;font-size:1.2rem"><i class="fab fa-facebook"></i></a>`,
      gym.twitter    && `<a href="${gym.twitter}" target="_blank" style="color:#1da1f2;font-size:1.2rem"><i class="fab fa-twitter"></i></a>`
    ].filter(Boolean) : [];

    container().innerHTML=`
      <div class="page-header"><h1 class="page-title"><i class="fas fa-id-card"></i> My Membership</h1></div>

      <!-- Membership Card -->
      <div class="membership-card" style="margin-bottom:20px">
        <div class="mc-gym">${active.gymName||'Your Gym'}</div>
        <div class="mc-name">${userData.name||''}</div>
        <div class="mc-dates">
          <span><i class="fas fa-calendar-plus"></i> ${formatDate(active.startDate)}</span>
          <span><i class="fas fa-calendar-times"></i> ${formatDate(active.expiresAt)}</span>
        </div>
        <span class="mc-status">${days<0?'Expired':days<=7?`${days}d left`:'Active'}</span>
      </div>

      <div class="grid-2" style="gap:16px;margin-bottom:16px">
        <!-- Membership details -->
        <div class="card">
          <div class="card-title" style="margin-bottom:14px"><i class="fas fa-info-circle"></i> Details</div>
          <ul class="info-list">
            <li><span class="il-label">Gym</span><span class="il-value">${active.gymName||'—'}</span></li>
            <li><span class="il-label">Plan</span><span class="il-value">${active.plan||'—'}</span></li>
            <li><span class="il-label">Amount</span><span class="il-value">${formatCurrency(active.amount)}</span></li>
            <li><span class="il-label">Status</span><span class="il-value">${statusBadge(days<0?'expired':active.membershipStatus||'active')}</span></li>
            <li><span class="il-label">ID Number</span><span class="il-value">${active.idNumber||'—'}</span></li>
          </ul>
        </div>
        <!-- Time remaining -->
        <div class="card">
          <div class="card-title" style="margin-bottom:14px"><i class="fas fa-clock"></i> Time Remaining</div>
          <div style="text-align:center;padding:10px 0">
            <div style="font-size:2.5rem;font-weight:700;color:${days<0?'var(--danger)':days<=7?'var(--warning)':'var(--success)'}">${days<0?0:days}</div>
            <div class="text-muted" style="margin-bottom:16px">days remaining</div>
            <div class="progress-bar"><div class="progress-fill ${barColor}" style="width:${pct}%"></div></div>
          </div>
          ${days<=7?`<button class="btn btn-primary btn-full" style="margin-top:16px" onclick="window.navigateTo('payments')"><i class="fas fa-sync-alt"></i> Renew Now</button>`:''}
        </div>
      </div>

      <!-- Joined Gym Profile -->
      ${gym?`<div class="card" style="margin-bottom:16px">
        <div class="card-header"><span class="card-title"><i class="fas fa-building"></i> Your Gym</span></div>
        ${gym.photoUrl?`<img src="${gym.photoUrl}" style="width:100%;height:160px;object-fit:cover;border-radius:8px;margin-bottom:14px"/>`:''}
        <div style="display:flex;gap:16px;flex-wrap:wrap">
          <div style="flex:1;min-width:180px">
            <ul class="info-list">
              <li><span class="il-label"><i class="fas fa-map-marker-alt"></i> Location</span><span class="il-value">${gym.city||'—'}${gym.address?', '+gym.address:''}</span></li>
              <li><span class="il-label"><i class="fas fa-phone"></i> Phone</span><span class="il-value">${gym.phone?`<a href="tel:${gym.phone}" style="color:var(--accent)">${gym.phone}</a>`:'—'}</span></li>
              <li><span class="il-label"><i class="fas fa-clock"></i> Hours</span><span class="il-value">${gym.workingHours||'—'}</span></li>
              <li><span class="il-label"><i class="fas fa-university"></i> Bank</span><span class="il-value">${gym.bankAccount||'—'}</span></li>
              ${gym.gpsLocation?`<li><span class="il-label"><i class="fas fa-map"></i> Map</span><span class="il-value"><a href="${gym.gpsLocation.startsWith('http')?gym.gpsLocation:'https://maps.google.com?q='+gym.gpsLocation}" target="_blank" style="color:var(--accent)">View on Map</a></span></li>`:''}
            </ul>
          </div>
          ${gym.description?`<div style="flex:1;min-width:180px"><p style="color:var(--text-secondary);font-size:0.88rem;line-height:1.6">${gym.description}</p></div>`:''}
        </div>
        ${gym.services?.length?`<div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:6px">${gym.services.map(s=>`<span class="badge badge-info">${s}</span>`).join('')}</div>`:''}
        ${socialLinks.length?`<div style="display:flex;gap:12px;margin-top:14px">${socialLinks.join('')}</div>`:''}
      </div>`:''}

      <!-- Payment History -->
      <div class="card">
        <div class="card-header">
          <span class="card-title"><i class="fas fa-receipt"></i> Payment History</span>
          <button class="btn btn-sm btn-primary" onclick="window.navigateTo('payments')"><i class="fas fa-upload"></i> New Payment</button>
        </div>
        ${pays.length?`<div class="table-wrap"><table>
          <thead><tr><th>Plan</th><th>Amount</th><th>Status</th><th>Date</th><th>Receipt</th></tr></thead>
          <tbody>${pays.map(p=>`<tr>
            <td>${p.plan||'—'}</td>
            <td>${formatCurrency(p.amount)}</td>
            <td>${statusBadge(p.status)}</td>
            <td>${formatDate(p.createdAt)}</td>
            <td>${p.receiptUrl?`<img src="${p.receiptUrl}" style="width:36px;height:36px;object-fit:cover;border-radius:4px;cursor:pointer;border:1px solid var(--border)" onclick="window.openModal('<div style=\\"text-align:center\\"><img src=\\"${p.receiptUrl}\\" style=\\"max-width:100%;border-radius:8px\\"/></div>')"/>`:'—'}</td>
          </tr>`).join('')}
          </tbody></table></div>`:emptyState('fa-receipt','No payments yet')}
      </div>`;
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Payments (User) ──────────────────────────────────────────────────────────
async function renderUserPayments(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const [paySnap, memSnap] = await Promise.all([
      getDocs(query(collection(db,'payments'),where('userId','==',userData.uid))),
      getDocs(query(collection(db,'memberships'),where('userId','==',userData.uid)))
    ]);
    const payments = paySnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>{
      const ta=a.createdAt?.toDate?.()??new Date(a.createdAt??0);
      const tb=b.createdAt?.toDate?.()??new Date(b.createdAt??0);
      return tb-ta;
    });
    const joinedGyms = memSnap.docs.map(d=>d.data()).filter(m=>m.gymId&&m.gymName);
    const primaryGym = joinedGyms[0]||null;

    container().innerHTML=`
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-receipt"></i> My Payments</h1>
        <button class="btn btn-primary" onclick="window._userUploadPayment()"><i class="fas fa-upload"></i> Upload Payment</button>
      </div>
      ${primaryGym?`
        <div class="card" style="margin-bottom:16px;display:flex;align-items:center;gap:14px;padding:16px 20px">
          <div style="width:44px;height:44px;border-radius:10px;background:var(--accent-light);display:flex;align-items:center;justify-content:center;flex-shrink:0">
            <i class="fas fa-building" style="color:var(--accent)"></i>
          </div>
          <div>
            <div style="font-weight:600;font-size:0.95rem">${primaryGym.gymName}</div>
            <div class="text-muted" style="font-size:0.8rem">Your gym · ${primaryGym.plan||'member'}</div>
          </div>
          <button class="btn btn-primary btn-sm" style="margin-left:auto"
            onclick="window._userUploadPayment('${primaryGym.gymId}','${(primaryGym.gymName||'').replace(/'/g,"\\'")}')">
            <i class="fas fa-paper-plane"></i> Pay Now
          </button>
        </div>`:''}
      <div class="card">
        ${payments.length?`<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:0.88rem">
          <thead><tr>
            <th style="padding:10px 12px;text-align:left;color:var(--text-muted);border-bottom:1px solid var(--border);font-size:0.75rem;text-transform:uppercase">Gym</th>
            <th style="padding:10px 12px;text-align:left;color:var(--text-muted);border-bottom:1px solid var(--border);font-size:0.75rem;text-transform:uppercase">Plan</th>
            <th style="padding:10px 12px;text-align:left;color:var(--text-muted);border-bottom:1px solid var(--border);font-size:0.75rem;text-transform:uppercase">Status</th>
            <th style="padding:10px 12px;text-align:left;color:var(--text-muted);border-bottom:1px solid var(--border);font-size:0.75rem;text-transform:uppercase">Date</th>
            <th style="padding:10px 12px;text-align:left;color:var(--text-muted);border-bottom:1px solid var(--border);font-size:0.75rem;text-transform:uppercase">Receipt / Note</th>
          </tr></thead>
          <tbody>${payments.map(p=>`<tr style="border-bottom:1px solid var(--border)">
            <td style="padding:12px">${p.gymName||'—'}</td>
            <td style="padding:12px">${p.plan||'—'}</td>
            <td style="padding:12px">${statusBadge(p.status||'pending')}</td>
            <td style="padding:12px;color:var(--text-muted);font-size:0.82rem">${formatDate(p.createdAt)}</td>
            <td style="padding:12px">
              ${p.receiptUrl
                ?`<img src="${p.receiptUrl}" style="width:48px;height:48px;object-fit:cover;border-radius:6px;cursor:pointer;border:1px solid var(--border);vertical-align:middle"
                    onclick="window.openModal('<h2 class=\\"modal-title\\">Receipt</h2><div style=\\"text-align:center\\"><img src=\\"${p.receiptUrl}\\" style=\\"max-width:100%;border-radius:8px;margin-bottom:12px\\"/>${p.note?`<p style=\\"color:var(--text-secondary)\\">${p.note}</p>`:''}</div>')"/>
                  ${p.note?`<span style="font-size:0.78rem;color:var(--text-muted);margin-left:6px">${p.note.slice(0,30)}${p.note.length>30?'...':''}</span>`:''}`
                :p.note?`<span style="font-size:0.82rem;color:var(--text-secondary)">${p.note}</span>`:'—'}
            </td>
          </tr>`).join('')}</tbody>
        </table></div>`:emptyState('fa-receipt','No payments yet')}
      </div>`;

    window._userUploadPayment=(preGymId='',preGymName='')=>{
      window.openModal(`
        <h2 class="modal-title"><i class="fas fa-upload"></i> Upload Payment</h2>
        <div class="form-group">
          <label>Search Gym</label>
          <div class="search-input" style="margin-bottom:8px">
            <i class="fas fa-search"></i>
            <input type="text" id="up-gym-search" placeholder="Type gym name..." oninput="window._upFilterGyms()"/>
          </div>
          <select id="up-gym" size="4" style="height:auto;min-height:80px">
            <option value="">— select from list —</option>
            ${joinedGyms.map(g=>`<option value="${g.gymId}" ${g.gymId===preGymId?'selected':''}>${g.gymName} (joined)</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Plan</label>
          <select id="up-plan">
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly (3 months)</option>
            <option value="yearly">Yearly</option>
          </select>
        </div>
        <div class="form-group">
          <label>Transaction Note / Reference *</label>
          <textarea id="up-note" rows="3" placeholder="e.g. CBE transfer to 1000XXXXX&#10;Reference: GYMFLOW01&#10;Amount: ETB 500"></textarea>
        </div>
        <div class="form-group">
          <label>Payment Screenshot (optional)</label>
          <div class="upload-zone" onclick="document.getElementById('up-file').click()" id="up-zone">
            <i class="fas fa-cloud-upload-alt"></i><p>Click to upload screenshot</p>
            <small class="text-muted">JPG, PNG, PDF</small>
          </div>
          <input type="file" id="up-file" accept="image/*,.pdf" style="display:none" onchange="window._upPreview(this)"/>
          <div id="up-preview"></div>
        </div>
        <div id="up-err" class="error-msg hidden"></div>
        <div class="btn-row">
          <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
          <button class="btn btn-primary" id="up-btn" onclick="window._userDoUpload()">
            <i class="fas fa-paper-plane"></i> Submit Payment
          </button>
        </div>`);

      // Load ALL gyms for search (not just joined ones)
      let allGyms = [...joinedGyms.map(g=>({id:g.gymId,name:g.gymName,joined:true}))];
      getDocs(collection(db,'owners')).then(gs=>{
        const sel=document.getElementById('up-gym'); if(!sel) return;
        gs.docs.filter(d=>!d.data().status||d.data().status==='active').forEach(d=>{
          if(!allGyms.find(g=>g.id===d.id)){
            allGyms.push({id:d.id,name:d.data().gymName||d.id,joined:false});
            const opt=document.createElement('option');opt.value=d.id;opt.textContent=d.data().gymName||d.id;sel.appendChild(opt);
          }
        });
        window._upFilterGyms=()=>{
          const q=(document.getElementById('up-gym-search')?.value||'').toLowerCase();
          const sel=document.getElementById('up-gym'); if(!sel) return;
          Array.from(sel.options).forEach(opt=>{
            opt.style.display=!q||opt.textContent.toLowerCase().includes(q)?'':'none';
          });
        };
      });

      window._upPreview=(input)=>{
        const file=input.files[0]; if(!file) return;
        document.getElementById('up-zone').innerHTML=`<i class="fas fa-check-circle" style="color:var(--success)"></i><p>${file.name}</p>`;
        if(file.type.startsWith('image/')){
          const r=new FileReader();
          r.onload=e=>{document.getElementById('up-preview').innerHTML=`<img src="${e.target.result}" style="max-width:100%;max-height:180px;border-radius:8px;margin-top:8px;cursor:pointer" onclick="window.open('${e.target.result}')"/>`;};
          r.readAsDataURL(file);
        }
      };

      window._userDoUpload=async()=>{
        const gymId=document.getElementById('up-gym').value;
        const plan=document.getElementById('up-plan').value;
        const note=document.getElementById('up-note').value.trim();
        const fileInput=document.getElementById('up-file');
        const btn=document.getElementById('up-btn');
        const errEl=document.getElementById('up-err');
        if(!gymId){errEl.textContent='Please select a gym';errEl.classList.remove('hidden');return;}
        if(!note&&!fileInput.files[0]){errEl.textContent='Add a note or upload a screenshot';errEl.classList.remove('hidden');return;}
        btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Submitting...';
        try{
          let receiptUrl='';
          if(fileInput.files[0]) receiptUrl=await uploadFileToCloudinary(fileInput.files[0],'gymflow/receipts');
          const gymData=joinedGyms.find(g=>g.gymId===gymId);
          let gymName=gymData?.gymName||'';
          if(!gymName){const gs=await getDoc(doc(db,'owners',gymId));if(gs.exists())gymName=gs.data().gymName||'';}
          await addDoc(collection(db,'payments'),{
            userId:userData.uid,memberName:userData.name||'',
            gymId,gymName,plan,amount:0,status:'pending',
            receiptUrl,note,createdAt:serverTimestamp()
          });
          showToast('Payment submitted! Awaiting approval.','success');
          closeModal(); renderUserPayments(userData);
        }catch(e){
          btn.disabled=false;btn.innerHTML='<i class="fas fa-paper-plane"></i> Submit Payment';
          errEl.textContent='Error: '+e.message;errEl.classList.remove('hidden');
        }
      };
    };
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}


// ─── Notifications ────────────────────────────────────────────────────────────
async function renderUserNotifications(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const [annSnap,paySnap,msgSnap]=await Promise.all([
      getDocs(query(collection(db,'announcements'),orderBy('createdAt','desc'),limit(20))),
      getDocs(query(collection(db,'payments'),where('userId','==',userData.uid),limit(10))),
      getDocs(query(collection(db,'messages'),where('to','==',userData.uid),limit(10)))
    ]);
    const dismissed=JSON.parse(localStorage.getItem('dismissed_anns')||'[]');
    const anns=annSnap.docs.map(d=>({id:d.id,...d.data()})).filter(a=>(a.target==='all'||a.target==='users')&&!dismissed.includes(a.id));
    const pays=paySnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>{
      const ta=a.createdAt?.toDate?.()??new Date(a.createdAt??0);
      const tb=b.createdAt?.toDate?.()??new Date(b.createdAt??0);
      return tb-ta;
    });
    const msgs=msgSnap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>{
      const ta=a.createdAt?.toDate?.()??new Date(a.createdAt??0);
      const tb=b.createdAt?.toDate?.()??new Date(b.createdAt??0);
      return tb-ta;
    });

    container().innerHTML=`
      <div class="page-header"><h1 class="page-title"><i class="fas fa-bell"></i> Notifications</h1></div>
      <div class="tab-nav">
        <button class="tab-btn active" onclick="window._uNotifTab('ann',this)">Announcements</button>
        <button class="tab-btn" onclick="window._uNotifTab('pay',this)">Payments</button>
        <button class="tab-btn" onclick="window._uNotifTab('msg',this)">Messages</button>
      </div>
      <div id="un-ann" class="card">
        ${anns.length?anns.map(a=>`<div class="notification-item" id="ann-notif-${a.id}">
          <div class="notif-icon blue" style="flex-shrink:0"><i class="fas fa-bullhorn"></i></div>
          <div class="notif-body" style="flex:1">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
              <div class="notif-title">${a.title||''}</div>
              <button onclick="window._userDismissAnn('${a.id}')" title="Dismiss"
                style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:0.85rem;flex-shrink:0;padding:2px 4px;border-radius:4px;line-height:1"
                onmouseover="this.style.color='var(--danger)'" onmouseout="this.style.color='var(--text-muted)'">
                <i class="fas fa-times"></i>
              </button>
            </div>
            <div class="notif-text" style="margin-top:3px">${a.body||''}</div>
            ${a.imageUrl?`<img src="${a.imageUrl}" style="max-width:100%;max-height:160px;border-radius:6px;margin-top:8px;cursor:pointer" onclick="window.openModal('<div style=\\"text-align:center\\"><img src=\\"${a.imageUrl}\\" style=\\"max-width:100%;border-radius:8px\\"/></div>')" onerror="this.style.display='none'"/>`:''} 
            ${a.link?`<a href="${a.link}" target="_blank" style="color:var(--accent);font-size:0.82rem;display:inline-flex;align-items:center;gap:4px;margin-top:4px"><i class="fas fa-link"></i> ${a.link}</a>`:''}
            <div class="notif-time" style="margin-top:4px">${formatDate(a.createdAt)}</div>
          </div>
        </div>`).join(''):emptyState('fa-bullhorn','No announcements')}
      </div>
      <div id="un-pay" class="card hidden">
        ${pays.length?pays.map(p=>`<div class="notification-item">
          <div class="notif-icon ${p.status==='paid'?'green':p.status==='rejected'?'red':'orange'}">
            <i class="fas fa-${p.status==='paid'?'check-circle':p.status==='rejected'?'times-circle':'clock'}"></i>
          </div>
          <div class="notif-body">
            <div class="notif-title">Payment ${p.status==='paid'?'Approved':p.status==='rejected'?'Rejected':'Pending'}</div>
            <div class="notif-text">${p.gymName||''} · ${p.plan||''} · ${formatCurrency(p.amount)}</div>
            <div class="notif-time">${formatDate(p.createdAt)}</div>
          </div>
        </div>`).join(''):emptyState('fa-receipt','No payment updates')}
      </div>
      <div id="un-msg" class="card hidden">
        ${msgs.length?msgs.map(m=>`<div class="notification-item">
          <div class="notif-icon ${m.type==='warning'?'red':'blue'}"><i class="fas fa-${m.type==='warning'?'exclamation-triangle':'comment'}"></i></div>
          <div class="notif-body">
            <div class="notif-title">${m.fromName||'Gym'}</div>
            <div class="notif-text">${m.body||''}</div>
            <div class="notif-time">${formatDate(m.createdAt)}</div>
          </div>
        </div>`).join(''):emptyState('fa-envelope','No messages')}
      </div>`;

    window._uNotifTab=(tab,btn)=>{
      document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      ['ann','pay','msg'].forEach(t=>document.getElementById(`un-${t}`).classList.toggle('hidden',t!==tab));
    };

    // Dismiss (hide) an announcement — stored in localStorage so it persists
    window._userDismissAnn=(annId)=>{
      const el=document.getElementById(`ann-notif-${annId}`);
      if(el) el.style.cssText='opacity:0;height:0;overflow:hidden;padding:0;margin:0;transition:all 0.3s';
      setTimeout(()=>{ if(el) el.remove(); },350);
      // Remember dismissed IDs in localStorage
      const dismissed=JSON.parse(localStorage.getItem('dismissed_anns')||'[]');
      if(!dismissed.includes(annId)){ dismissed.push(annId); localStorage.setItem('dismissed_anns',JSON.stringify(dismissed)); }
    };
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Exercises — User (browse + watch) ───────────────────────────────────────
const EX_CATEGORIES = [
  'Shoulders','Biceps','Triceps','Back','Chest','Legs','Abs','Glutes','Cardio','Full Body','Warm Up','Stretching'
];

async function renderExercisesUser(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(collection(db,'exercises'));
    const exercises = snap.docs.map(d=>({id:d.id,...d.data()}));

    // Detect current language
    const lang = localStorage.getItem('gymflow_lang') || 'en';

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-dumbbell"></i> Exercise Library</h1>
        <span class="text-muted">${exercises.length} exercises</span>
      </div>
      <div class="filter-bar" style="margin-bottom:20px">
        <div class="search-input" style="flex:1"><i class="fas fa-search"></i>
          <input type="text" id="uex-search" placeholder="Search exercises..." oninput="window._userFilterEx()"/>
        </div>
        <select id="uex-cat" onchange="window._userFilterEx()" style="min-width:140px">
          <option value="">All Categories</option>
          ${EX_CATEGORIES.map(c=>`<option value="${c}">${c}</option>`).join('')}
        </select>
        <select id="uex-diff" onchange="window._userFilterEx()" style="min-width:130px">
          <option value="">All Levels</option>
          <option value="Beginner">Beginner</option>
          <option value="Intermediate">Intermediate</option>
          <option value="Advanced">Advanced</option>
        </select>
      </div>
      <div class="ex-category-tabs">
        <button class="ex-cat-btn active" onclick="window._userSetCat('',this)">All</button>
        ${EX_CATEGORIES.map(c=>`<button class="ex-cat-btn" onclick="window._userSetCat('${c}',this)">${c}</button>`).join('')}
      </div>
      <div id="uex-grid" class="exercise-grid" style="margin-top:16px">
        ${exercises.length ? exercises.map(e=>exerciseUserCard(e,lang)).join('') : emptyState('fa-dumbbell','No exercises yet.')}
      </div>`;

    window._userFilterEx = () => {
      const q = document.getElementById('uex-search').value.toLowerCase();
      const cat = document.getElementById('uex-cat').value;
      const diff = document.getElementById('uex-diff').value;
      const filtered = exercises.filter(e=>
        (!q || (e.title?.en||'').toLowerCase().includes(q) || (e.title?.am||'').includes(q) || (e.category||'').toLowerCase().includes(q)) &&
        (!cat || e.category===cat) &&
        (!diff || e.difficulty===diff)
      );
      document.getElementById('uex-grid').innerHTML = filtered.length
        ? filtered.map(e=>exerciseUserCard(e,lang)).join('')
        : emptyState('fa-search','No exercises match');
    };

    window._userSetCat = (cat, btn) => {
      document.querySelectorAll('.ex-cat-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('uex-cat').value = cat;
      window._userFilterEx();
    };

    // Open exercise detail — shared globally
    window._openExerciseModal = (id) => {
      const e = exercises.find(x=>x.id===id); if (!e) return;
      const lang2 = localStorage.getItem('gymflow_lang')||'en';
      const title = e.title?.[lang2] || e.title?.en || 'Untitled';
      const desc = e.description?.[lang2] || e.description?.en || '';
      const diffColor = e.difficulty==='Beginner'?'var(--success)':e.difficulty==='Advanced'?'var(--danger)':'var(--warning)';

      window.openModal(`
        <div style="text-align:center;margin-bottom:16px">
          ${e.mediaType==='video'
            ? `<video src="${e.mediaUrl}" style="width:100%;max-height:280px;border-radius:10px;background:#000" controls autoplay muted loop></video>`
            : `<img src="${e.mediaUrl}" style="width:100%;max-height:280px;object-fit:cover;border-radius:10px"/>`}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">
          <span class="badge badge-info">${e.category||''}</span>
          <span class="badge" style="background:${diffColor}22;color:${diffColor}">${e.difficulty||''}</span>
          ${e.muscles?`<span class="badge badge-muted"><i class="fas fa-bullseye"></i> ${e.muscles}</span>`:''}
        </div>
        <h2 style="font-size:1.15rem;font-weight:700;margin-bottom:10px">${title}</h2>
        <p style="color:var(--text-secondary);font-size:0.9rem;line-height:1.7;margin-bottom:16px">${desc}</p>
        ${lang2!=='en'&&e.description?.en?`
          <details style="margin-top:8px">
            <summary style="font-size:0.82rem;color:var(--text-muted);cursor:pointer">View in English</summary>
            <p style="color:var(--text-muted);font-size:0.85rem;line-height:1.6;margin-top:8px">${e.description.en}</p>
          </details>`:''}
        ${e.title?.am&&lang2!=='am'?`
          <details style="margin-top:6px">
            <summary style="font-size:0.82rem;color:var(--text-muted);cursor:pointer">አማርኛ</summary>
            <p style="color:var(--text-muted);font-size:0.85rem;line-height:1.6;margin-top:8px">${e.description?.am||''}</p>
          </details>`:''}
        ${e.title?.ti&&lang2!=='ti'?`
          <details style="margin-top:6px">
            <summary style="font-size:0.82rem;color:var(--text-muted);cursor:pointer">ትግርኛ</summary>
            <p style="color:var(--text-muted);font-size:0.85rem;line-height:1.6;margin-top:8px">${e.description?.ti||''}</p>
          </details>`:''}
      `);
    };

  } catch(e) { container().innerHTML = `<div class="error-msg">Failed: ${e.message}</div>`; }
}

function exerciseUserCard(e, lang='en') {
  const title = e.title?.[lang] || e.title?.en || 'Untitled';
  const diffColor = e.difficulty==='Beginner'?'badge-success':e.difficulty==='Advanced'?'badge-danger':'badge-warning';
  return `<div class="exercise-card" onclick="window._openExerciseModal('${e.id}')">
    <div class="ex-media">
      ${e.mediaType==='video'
        ? `<video src="${e.mediaUrl}" class="ex-video" muted loop preload="metadata"></video><div class="ex-play-btn"><i class="fas fa-play"></i></div>`
        : `<img src="${e.mediaUrl}" class="ex-img"/>`}
    </div>
    <div class="ex-body">
      <div class="ex-badges">
        <span class="badge badge-info">${e.category||''}</span>
        <span class="badge ${diffColor}">${e.difficulty||''}</span>
      </div>
      <div class="ex-title">${title}</div>
      ${e.muscles?`<div class="ex-muscles"><i class="fas fa-bullseye"></i> ${e.muscles}</div>`:''}
    </div>
  </div>`;
}
