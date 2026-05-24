// Owner Panel - Full gym management
import { db } from '../firebase-config.js';
import {
  collection, getDocs, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc,
  query, where, orderBy, serverTimestamp, limit
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { uploadToCloudinary, uploadFileToCloudinary } from '../cloudinary.js';
import { showToast, formatDate, formatCurrency, statusBadge, confirmAction, emptyState, daysUntil } from '../ui.js';
import {
  createUserWithEmailAndPassword, updatePassword, getAuth
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { renderSubscriptionPage } from './subscription.js';
import { showLockedScreen } from './locked.js';
import { checkOwnerLimit, OWNER_PLANS } from '../plans.js';

const container = () => document.getElementById('page-container');

export async function loadOwnerPanel(page, userData) {
  switch (page) {
    case 'dashboard':    return renderOwnerDashboard(userData);
    case 'members':      return renderMembers(userData);
    case 'staff':        return renderStaff(userData);
    case 'equipment':    return renderEquipment(userData);
    case 'payments':     return renderPayments(userData);
    case 'gym-profile':  return renderGymProfile(userData);
    case 'announcements':return renderOwnerAnnouncements(userData);
    case 'subscription': return renderSubscriptionPage(userData);
    case 'inbox':        return renderOwnerInbox(userData);
    case 'export':       return renderExport(userData);
    default:             return renderOwnerDashboard(userData);
  }
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
async function renderOwnerDashboard(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const oid = userData.uid;
    const [membersSnap, staffSnap, paymentsSnap, equipSnap] = await Promise.all([
      getDocs(query(collection(db,'memberships'), where('gymId','==',oid))),
      getDocs(query(collection(db,'staff'), where('gymId','==',oid))),
      getDocs(query(collection(db,'payments'), where('gymId','==',oid))),
      getDocs(query(collection(db,'equipment'), where('gymId','==',oid)))
    ]);
    const now = Date.now();
    const members = membersSnap.docs.map(d=>d.data());
    const payments = paymentsSnap.docs.map(d=>d.data());
    const activeMem = members.filter(m=>{const e=m.expiresAt;if(!e)return false;return(e.toDate?e.toDate():new Date(e))>now;}).length;
    const expiredMem = members.length - activeMem;
    const revenue = payments.filter(p=>p.status==='paid').reduce((s,p)=>s+Number(p.amount||0),0);
    const expiring = members.filter(m=>{const e=m.expiresAt;if(!e)return false;const d=Math.ceil(((e.toDate?e.toDate():new Date(e))-now)/86400000);return d>=0&&d<=7;}).length;

    // Check expiring memberships and play sound
    if(expiring>0){
      try{ document.getElementById('notify-sound')?.play(); } catch(e){}
    }

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-chart-pie"></i> Dashboard</h1>
        <span class="text-muted">${userData.gymName||userData.name||''}</span>
      </div>
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon purple"><i class="fas fa-users"></i></div><div><div class="stat-value">${membersSnap.size}</div><div class="stat-label">Total Members</div></div></div>
        <div class="stat-card"><div class="stat-icon green"><i class="fas fa-check-circle"></i></div><div><div class="stat-value">${activeMem}</div><div class="stat-label">Active</div></div></div>
        <div class="stat-card"><div class="stat-icon red"><i class="fas fa-times-circle"></i></div><div><div class="stat-value">${expiredMem}</div><div class="stat-label">Expired</div></div></div>
        <div class="stat-card"><div class="stat-icon blue"><i class="fas fa-user-tie"></i></div><div><div class="stat-value">${staffSnap.size}</div><div class="stat-label">Staff</div></div></div>
        <div class="stat-card"><div class="stat-icon orange"><i class="fas fa-clock"></i></div><div><div class="stat-value">${expiring}</div><div class="stat-label">Expiring Soon</div></div></div>
        <div class="stat-card"><div class="stat-icon green"><i class="fas fa-coins"></i></div><div><div class="stat-value">${formatCurrency(revenue)}</div><div class="stat-label">Revenue</div></div></div>
        <div class="stat-card"><div class="stat-icon red"><i class="fas fa-dumbbell"></i></div><div><div class="stat-value">${equipSnap.size}</div><div class="stat-label">Equipment</div></div></div>
      </div>
      <div class="grid-2" style="gap:16px;margin-bottom:16px">
        <div class="card">
          <div class="card-header"><span class="card-title"><i class="fas fa-chart-doughnut"></i> Members Overview</span></div>
          <div class="chart-wrap"><canvas id="owner-mem-chart"></canvas></div>
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title"><i class="fas fa-chart-line"></i> Monthly Revenue</span></div>
          <div class="chart-wrap"><canvas id="owner-rev-chart"></canvas></div>
        </div>
      </div>
      <div class="grid-2" style="gap:16px">
        <div class="card">
          <div class="card-header"><span class="card-title"><i class="fas fa-clock"></i> Expiring Soon</span></div>
          ${expiring>0?`<div class="table-wrap"><table><thead><tr><th>Member</th><th>Expires</th><th>Action</th></tr></thead><tbody>
            ${membersSnap.docs.filter(d=>{const e=d.data().expiresAt;if(!e)return false;const days=Math.ceil(((e.toDate?e.toDate():new Date(e))-now)/86400000);return days>=0&&days<=7;}).map(d=>{const m={id:d.id,...d.data()};const days=Math.ceil(((m.expiresAt.toDate?m.expiresAt.toDate():new Date(m.expiresAt))-now)/86400000);
            return`<tr><td>${m.memberName||'—'}</td><td><span class="text-warning">${days}d left</span></td><td><button class="btn btn-sm btn-primary" onclick="window._ownerMessageMember('${m.id}','${(m.memberName||'').replace(/'/g,"\\'")}','${m.phone||''}')"><i class="fas fa-comment"></i></button></td></tr>`;}).join('')}
          </tbody></table></div>`:emptyState('fa-clock','No memberships expiring soon')}
        </div>
        <div class="card">
          <div class="card-header"><span class="card-title"><i class="fas fa-money-bill-wave"></i> Pending Payments</span></div>
          <div class="table-wrap"><table><thead><tr><th>Member</th><th>Amount</th><th>Action</th></tr></thead><tbody>
            ${payments.filter(p=>p.status==='pending').slice(0,5).map((p,i)=>{const id=paymentsSnap.docs.find(d=>d.data().status==='pending'&&d.data().memberName===p.memberName)?.id||'';return`<tr><td>${p.memberName||'—'}</td><td>${formatCurrency(p.amount)}</td><td><button class="btn btn-sm btn-success" onclick="window._ownerQuickApprove('${id}')"><i class="fas fa-check"></i></button></td></tr>`;}).join('')||`<tr><td colspan="3" style="text-align:center;color:var(--text-muted)">No pending</td></tr>`}
          </tbody></table></div>
        </div>
      </div>`;

    window._ownerQuickApprove=async(id)=>{
      if(!id)return;
      await updateDoc(doc(db,'payments',id),{status:'paid',approvedAt:serverTimestamp()});
      showToast('Approved','success'); renderOwnerDashboard(userData);
    };

    window._ownerMessageMember=(id,name,phone)=>{
      window.openModal(`
        <h2 class="modal-title">Contact: ${name}</h2>
        <div style="display:flex;gap:10px;margin-bottom:16px">
          ${phone?`<a href="tel:${phone}" class="btn btn-success"><i class="fas fa-phone"></i> Call</a>`:''}
        </div>
        <div class="form-group"><label>Send Message</label><textarea id="msg-body" rows="4" placeholder="Type your message..."></textarea></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="window._ownerSendMsg('${id}','${(name||'').replace(/'/g,"\\'")}')">Send</button></div>`);
      window._ownerSendMsg=async(memberId,memberName)=>{
        const body=document.getElementById('msg-body').value.trim();
        if(!body)return showToast('Enter a message','error');
        await addDoc(collection(db,'messages'),{to:memberId,from:userData.uid,fromName:userData.name||'Owner',fromRole:'owner',memberName,body,read:false,createdAt:serverTimestamp()});
        showToast('Message sent','success'); closeModal();
      };
    };

    // Charts
    requestAnimationFrame(()=>{
      const mCtx=document.getElementById('owner-mem-chart');
      const rCtx=document.getElementById('owner-rev-chart');
      if(mCtx&&window.Chart) new Chart(mCtx,{type:'doughnut',data:{labels:['Active','Expired'],datasets:[{data:[activeMem,expiredMem],backgroundColor:['#10b981','#ef4444']}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'}}}});
      if(rCtx&&window.Chart){
        const now2=new Date();
        const months=[];const monthRevenue=[];
        for(let i=5;i>=0;i--){
          const d=new Date(now2.getFullYear(),now2.getMonth()-i,1);
          const next=new Date(now2.getFullYear(),now2.getMonth()-i+1,1);
          months.push(d.toLocaleString('default',{month:'short'}));
          monthRevenue.push(payments.filter(p=>{if(p.status!=='paid'||!p.createdAt)return false;const t=p.createdAt.toDate?p.createdAt.toDate():new Date(p.createdAt);return t>=d&&t<next;}).reduce((s,p)=>s+Number(p.amount||0),0));
        }
        new Chart(rCtx,{type:'bar',data:{labels:months,datasets:[{label:'Revenue',data:monthRevenue,backgroundColor:'rgba(124,58,237,0.7)'}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true}}}});
      }
    });
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Members ──────────────────────────────────────────────────────────────────
async function renderMembers(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(query(collection(db,'memberships'), where('gymId','==',userData.uid)));
    const members = snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>{
      const ta = a.createdAt?.toDate?.()??new Date(a.createdAt??0);
      const tb = b.createdAt?.toDate?.()??new Date(b.createdAt??0);
      return tb-ta;
    });
    const now = Date.now();

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-users"></i> Members</h1>
        <button class="btn btn-primary" onclick="window._ownerAddMember()"><i class="fas fa-plus"></i> Add Member</button>
      </div>
      <div class="card">
        <div class="filter-bar">
          <div class="search-input"><i class="fas fa-search"></i><input type="text" id="mem-search" placeholder="Search name or phone..." oninput="window._ownerFilterMembers()"></div>
          <select id="mem-status-filter" onchange="window._ownerFilterMembers()">
            <option value="">All</option><option value="active">Active</option><option value="expired">Expired</option>
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Photo</th><th>Name</th><th>Phone</th><th>ID No.</th><th>Plan</th><th>Expires</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody id="members-tbody">${members.map(m=>memberRow(m,now)).join('')||`<tr><td colspan="8">${emptyState('fa-users','No members yet')}</td></tr>`}</tbody>
        </table></div>
      </div>`;

    window._ownerFilterMembers=()=>{
      const q=document.getElementById('mem-search').value.toLowerCase();
      const st=document.getElementById('mem-status-filter').value;
      const f=members.filter(m=>{
        const exp=m.expiresAt?(m.expiresAt.toDate?m.expiresAt.toDate():new Date(m.expiresAt)):null;
        const isExpired=exp?exp<now:false;
        const status=isExpired?'expired':'active';
        return(!q||(m.memberName||'').toLowerCase().includes(q)||(m.phone||'').includes(q))&&(!st||status===st);
      });
      document.getElementById('members-tbody').innerHTML=f.map(m=>memberRow(m,now)).join('')||`<tr><td colspan="8" style="text-align:center;color:var(--text-muted)">No results</td></tr>`;
    };

    window._ownerAddMember=()=>{
      // Check plan limit
      const check = checkOwnerLimit(userData, 'members', members.length);
      if (!check.allowed) {
        showLockedScreen(check.reason === 'ai' ? 'ai' : 'limit', 'members', 'owner',
          userData.subscriptionPlan || 'free', () => window.navigateTo('dashboard'));
        closeModal && closeModal(); return;
      }
      window.openModal(`
        <h2 class="modal-title">Add Member</h2>
        <div style="text-align:center;margin-bottom:16px">
          <div id="mem-photo-preview" style="width:80px;height:80px;border-radius:50%;background:var(--bg-secondary);border:2px dashed var(--border);display:flex;align-items:center;justify-content:center;margin:0 auto 8px;overflow:hidden;cursor:pointer" onclick="document.getElementById('mem-photo-input').click()">
            <i class="fas fa-camera" style="font-size:1.5rem;color:var(--text-muted)"></i>
          </div>
          <small class="text-muted">Click to add photo</small>
          <input type="file" id="mem-photo-input" accept="image/*" style="display:none" onchange="window._ownerPreviewMemberPhoto(this)"/>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Full Name *</label><input id="m-name" type="text"/></div>
          <div class="form-group"><label>Phone *</label><input id="m-phone" type="tel"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Location</label><input id="m-loc" type="text"/></div>
          <div class="form-group"><label>ID Number (Mestawekya)</label><input id="m-idnum" type="text"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Email</label><input id="m-email" type="email"/></div>
          <div class="form-group"><label>Plan</label>
            <select id="m-plan"><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Start Date *</label><input id="m-start" type="date"/></div>
          <div class="form-group"><label>Amount (ETB)</label><input id="m-amount" type="number" min="0"/></div>
        </div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" id="save-mem-btn" onclick="window._ownerSaveMember()">Save Member</button></div>`);
      document.getElementById('m-start').value=new Date().toISOString().split('T')[0];
      window._ownerPreviewMemberPhoto=(input)=>{
        const file=input.files[0]; if(!file) return;
        const reader=new FileReader();
        reader.onload=e=>{document.getElementById('mem-photo-preview').innerHTML=`<img src="${e.target.result}" style="width:100%;height:100%;object-fit:cover"/>`;};
        reader.readAsDataURL(file);
      };
      window._ownerSaveMember=async()=>{
        const name=document.getElementById('m-name').value.trim();
        const phone=document.getElementById('m-phone').value.trim();
        const loc=document.getElementById('m-loc').value.trim();
        const idNum=document.getElementById('m-idnum').value.trim();
        const email=document.getElementById('m-email').value.trim();
        const plan=document.getElementById('m-plan').value;
        const startStr=document.getElementById('m-start').value;
        const amount=Number(document.getElementById('m-amount').value)||0;
        if(!name||!phone||!startStr) return showToast('Name, phone and start date required','error');
        const btn=document.getElementById('save-mem-btn');
        btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Saving...';
        const start=new Date(startStr);
        const exp=new Date(start);
        if(plan==='monthly') exp.setMonth(exp.getMonth()+1);
        else if(plan==='quarterly') exp.setMonth(exp.getMonth()+3);
        else exp.setFullYear(exp.getFullYear()+1);
        let photoUrl='';
        const fileInput=document.getElementById('mem-photo-input');
        if(fileInput.files[0]){
          photoUrl = await uploadToCloudinary(fileInput.files[0], 'gymflow/members');
        }
        await addDoc(collection(db,'memberships'),{
          memberName:name,phone,location:loc,idNumber:idNum,email,plan,amount,photoUrl,
          gymId:userData.uid,gymName:userData.gymName||'',
          startDate:start,expiresAt:exp,membershipStatus:'active',
          createdAt:serverTimestamp()
        });
        showToast('Member added','success'); closeModal(); renderMembers(userData);
      };
    };

    window._ownerEditMember=(id)=>{
      const m=members.find(x=>x.id===id); if(!m) return;
      const expDate=m.expiresAt?(m.expiresAt.toDate?m.expiresAt.toDate():new Date(m.expiresAt)):null;
      window.openModal(`
        <h2 class="modal-title">Edit Member</h2>
        <div class="form-row">
          <div class="form-group"><label>Full Name</label><input id="em-name" type="text" value="${m.memberName||''}"/></div>
          <div class="form-group"><label>Phone</label><input id="em-phone" type="tel" value="${m.phone||''}"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Location</label><input id="em-loc" type="text" value="${m.location||''}"/></div>
          <div class="form-group"><label>ID Number</label><input id="em-idnum" type="text" value="${m.idNumber||''}"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Plan</label>
            <select id="em-plan"><option value="monthly" ${m.plan==='monthly'?'selected':''}>Monthly</option><option value="quarterly" ${m.plan==='quarterly'?'selected':''}>Quarterly</option><option value="yearly" ${m.plan==='yearly'?'selected':''}>Yearly</option></select>
          </div>
          <div class="form-group"><label>Expires</label><input id="em-exp" type="date" value="${expDate?expDate.toISOString().split('T')[0]:''}"/></div>
        </div>
        <div class="form-group"><label>Amount (ETB)</label><input id="em-amount" type="number" value="${m.amount||0}"/></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="window._ownerUpdateMember('${id}')">Save</button></div>`);
      window._ownerUpdateMember=async(id)=>{
        const expStr=document.getElementById('em-exp').value;
        await updateDoc(doc(db,'memberships',id),{
          memberName:document.getElementById('em-name').value.trim(),
          phone:document.getElementById('em-phone').value.trim(),
          location:document.getElementById('em-loc').value.trim(),
          idNumber:document.getElementById('em-idnum').value.trim(),
          plan:document.getElementById('em-plan').value,
          expiresAt:expStr?new Date(expStr):null,
          amount:Number(document.getElementById('em-amount').value)||0,
          updatedAt:serverTimestamp()
        });
        showToast('Member updated','success'); closeModal(); renderMembers(userData);
      };
    };

    window._ownerViewMember=(id)=>{
      const m=members.find(x=>x.id===id); if(!m) return;
      const exp=m.expiresAt?(m.expiresAt.toDate?m.expiresAt.toDate():new Date(m.expiresAt)):null;
      const daysLeft=exp?Math.ceil((exp-now)/86400000):-1;
      const pct=Math.max(0,Math.min(100,daysLeft>0?(daysLeft/30)*100:0));
      window.openModal(`
        <h2 class="modal-title">Member Details</h2>
        ${m.photoUrl?`<div style="text-align:center;margin-bottom:16px"><img src="${m.photoUrl}" style="width:80px;height:80px;border-radius:50%;object-fit:cover"/></div>`:''}
        <ul class="info-list">
          <li><span class="il-label">Name</span><span class="il-value">${m.memberName||'—'}</span></li>
          <li><span class="il-label">Phone</span><span class="il-value"><a href="tel:${m.phone||''}" style="color:var(--accent)">${m.phone||'—'}</a></span></li>
          <li><span class="il-label">Location</span><span class="il-value">${m.location||'—'}</span></li>
          <li><span class="il-label">ID Number</span><span class="il-value">${m.idNumber||'—'}</span></li>
          <li><span class="il-label">Plan</span><span class="il-value">${m.plan||'—'}</span></li>
          <li><span class="il-label">Amount</span><span class="il-value">${formatCurrency(m.amount)}</span></li>
          <li><span class="il-label">Start</span><span class="il-value">${formatDate(m.startDate)}</span></li>
          <li><span class="il-label">Expires</span><span class="il-value">${formatDate(m.expiresAt)}</span></li>
          <li><span class="il-label">Status</span><span class="il-value">${statusBadge(daysLeft<0?'expired':'active')}</span></li>
        </ul>
        <div style="margin-top:14px">
          <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:6px">
            <span class="text-muted">Membership period</span>
            <span class="${daysLeft<0?'text-danger':daysLeft<=7?'text-warning':'text-success'}">${daysLeft<0?'Expired':daysLeft+'d remaining'}</span>
          </div>
          <div class="progress-bar"><div class="progress-fill ${daysLeft<0?'red':daysLeft<=7?'orange':'green'}" style="width:${pct}%"></div></div>
        </div>
        <div class="btn-row" style="margin-top:16px">
          <button class="btn btn-outline" onclick="closeModal()">Close</button>
          ${m.phone?`<a href="tel:${m.phone}" class="btn btn-success"><i class="fas fa-phone"></i> Call</a>`:''}
          <button class="btn btn-primary" onclick="closeModal();window._ownerMessageMember('${id}','${(m.memberName||'').replace(/'/g,"\\'")}','${m.phone||''}')"><i class="fas fa-comment"></i> Message</button>
        </div>`);
    };

    window._ownerDeleteMember=(id)=>{
      confirmAction('Remove this member?',async()=>{
        await deleteDoc(doc(db,'memberships',id)); showToast('Removed','info'); renderMembers(userData);
      });
    };

    window._ownerMessageMember=(id,name,phone)=>{
      window.openModal(`
        <h2 class="modal-title">Contact: ${name}</h2>
        ${phone?`<a href="tel:${phone}" class="btn btn-success" style="margin-bottom:14px;display:inline-flex"><i class="fas fa-phone"></i>&nbsp;Call ${phone}</a>`:''}
        <div class="form-group"><label>Message</label><textarea id="msg-body" rows="4" placeholder="Type message..."></textarea></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="window._ownerSendMemberMsg('${id}','${(name||'').replace(/'/g,"\\'")}')">Send</button></div>`);
      window._ownerSendMemberMsg=async(memberId,memberName)=>{
        const body=document.getElementById('msg-body').value.trim();
        if(!body) return showToast('Enter a message','error');
        await addDoc(collection(db,'messages'),{to:memberId,from:userData.uid,fromName:userData.gymName||userData.name||'Gym',fromRole:'owner',memberName,body,read:false,createdAt:serverTimestamp()});
        showToast('Message sent','success'); closeModal();
      };
    };

  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

function memberRow(m, now) {
  const exp=m.expiresAt?(m.expiresAt.toDate?m.expiresAt.toDate():new Date(m.expiresAt)):null;
  const daysLeft=exp?Math.ceil((exp-now)/86400000):-1;
  const isExpired=daysLeft<0;
  const pct=Math.max(0,Math.min(100,daysLeft>0?(daysLeft/30)*100:0));
  return `<tr>
    <td><div style="width:36px;height:36px;border-radius:50%;overflow:hidden;background:var(--bg-secondary);display:flex;align-items:center;justify-content:center">
      ${m.photoUrl?`<img src="${m.photoUrl}" style="width:100%;height:100%;object-fit:cover"/>`:`<i class="fas fa-user" style="color:var(--text-muted)"></i>`}
    </div></td>
    <td><div style="font-weight:500">${m.memberName||'—'}</div><div style="font-size:0.75rem;color:var(--text-muted)">${m.location||''}</div></td>
    <td>${m.phone||'—'}</td>
    <td>${m.idNumber||'—'}</td>
    <td>${m.plan||'—'}</td>
    <td>
      <div style="font-size:0.82rem">${formatDate(m.expiresAt)}</div>
      <div class="progress-bar" style="margin-top:4px;width:80px"><div class="progress-fill ${isExpired?'red':daysLeft<=7?'orange':'green'}" style="width:${pct}%"></div></div>
      <div style="font-size:0.72rem;margin-top:2px" class="${isExpired?'text-danger':daysLeft<=7?'text-warning':'text-muted'}">${isExpired?'Expired':daysLeft+'d left'}</div>
    </td>
    <td>${statusBadge(isExpired?'expired':'active')}</td>
    <td class="td-actions">
      <button class="btn btn-sm btn-secondary" onclick="window._ownerViewMember('${m.id}')"><i class="fas fa-eye"></i></button>
      <button class="btn btn-sm btn-info" onclick="window._ownerEditMember('${m.id}')"><i class="fas fa-edit"></i></button>
      <button class="btn btn-sm btn-primary" onclick="window._ownerMessageMember('${m.id}','${(m.memberName||'').replace(/'/g,"\\'")}','${m.phone||''}')"><i class="fas fa-comment"></i></button>
      <button class="btn btn-sm btn-danger" onclick="window._ownerDeleteMember('${m.id}')"><i class="fas fa-trash"></i></button>
    </td>
  </tr>`;
}

// ─── Staff ────────────────────────────────────────────────────────────────────
async function renderStaff(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(query(collection(db,'staff'), where('gymId','==',userData.uid)));
    const staff = snap.docs.map(d=>({id:d.id,...d.data()}));
    const now = Date.now();

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-user-tie"></i> Staff</h1>
        <button class="btn btn-primary" onclick="window._ownerAddStaff()"><i class="fas fa-plus"></i> Add Staff</button>
      </div>
      <div class="card"><div class="table-wrap"><table>
        <thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Start Date</th><th>Cycle</th><th>Payment</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>${staff.map(s=>staffRow(s,now)).join('')||`<tr><td colspan="8">${emptyState('fa-user-tie','No staff yet')}</td></tr>`}</tbody>
      </table></div></div>`;

    window._ownerAddStaff=()=>{
      // Check plan limit
      const check = checkOwnerLimit(userData, 'staff', staff.length);
      if (!check.allowed) {
        showLockedScreen('limit', 'staff', 'owner',
          userData.subscriptionPlan || 'free', () => window.navigateTo('dashboard'));
        return;
      }
      window.openModal(`
        <h2 class="modal-title">Add Staff Member</h2>
        <p class="text-muted" style="font-size:0.85rem;margin-bottom:14px">Staff will use the email and password you set to log in.</p>
        <div class="form-row">
          <div class="form-group"><label>Name *</label><input id="st-name" type="text"/></div>
          <div class="form-group"><label>Role</label>
            <select id="st-role"><option value="trainer">Trainer</option><option value="receptionist">Receptionist</option><option value="cleaner">Cleaner</option><option value="manager">Manager</option></select>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Phone</label><input id="st-phone" type="tel"/></div>
          <div class="form-group"><label>Salary (ETB)</label><input id="st-salary" type="number" min="0"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Login Email *</label><input id="st-email" type="email" placeholder="staff@example.com"/></div>
          <div class="form-group"><label>Login Password *</label><input id="st-password" type="password" placeholder="Min 6 characters"/></div>
        </div>
        <div class="form-group"><label>Start Date</label><input id="st-start" type="date"/></div>
        <div id="st-err" class="error-msg hidden"></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" id="st-save-btn" onclick="window._ownerSaveStaff()"><i class="fas fa-user-plus"></i> Add Staff</button></div>`);
      document.getElementById('st-start').value=new Date().toISOString().split('T')[0];
      window._ownerSaveStaff=async()=>{
        const name=document.getElementById('st-name').value.trim();
        const email=document.getElementById('st-email').value.trim();
        const password=document.getElementById('st-password').value;
        const errEl=document.getElementById('st-err');
        if(!name||!email||!password) return (errEl.textContent='Name, email and password required',errEl.classList.remove('hidden'));
        if(password.length<6) return (errEl.textContent='Password must be at least 6 characters',errEl.classList.remove('hidden'));
        const btn=document.getElementById('st-save-btn');
        btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Creating...';
        try {
          // Create Firebase Auth account for staff
          const auth2 = getAuth();
          const cred = await createUserWithEmailAndPassword(auth2, email, password);
          const startStr=document.getElementById('st-start').value;
          const startDate=startStr?new Date(startStr):new Date();
          const cycleEnd=new Date(startDate); cycleEnd.setDate(cycleEnd.getDate()+30);
          // Save to staff collection using the new auth UID
          await setDoc(doc(db,'staff',cred.user.uid),{
            name, staffRole:document.getElementById('st-role').value,
            phone:document.getElementById('st-phone').value.trim(), email,
            salary:Number(document.getElementById('st-salary').value)||0,
            gymId:userData.uid, gymName:userData.gymName||userData.name||'',
            status:'active', role:'staff', paymentStatus:'unpaid',
            startDate, cycleEnd, createdAt:serverTimestamp()
          });
          showToast(`Staff account created. They can login with ${email}`,'success');
          closeModal(); renderStaff(userData);
        } catch(e) {
          btn.disabled=false; btn.innerHTML='<i class="fas fa-user-plus"></i> Add Staff';
          errEl.textContent='Error: '+(e.code==='auth/email-already-in-use'?'This email is already registered.':e.message);
          errEl.classList.remove('hidden');
        }
      };
    };

    window._ownerMarkStaffPaid=async(id)=>{
      const s=staff.find(x=>x.id===id); if(!s) return;
      const newCycleStart=new Date();
      const newCycleEnd=new Date(); newCycleEnd.setDate(newCycleEnd.getDate()+30);
      await updateDoc(doc(db,'staff',id),{paymentStatus:'paid',lastPaidAt:serverTimestamp(),cycleEnd:newCycleEnd,startDate:newCycleStart});
      // Generate receipt
      try{
        const {jsPDF}=window.jspdf;
        const pdf=new jsPDF();
        pdf.setFontSize(18); pdf.text('Staff Payment Receipt',14,20);
        pdf.setFontSize(12);
        pdf.text(`Name: ${s.name||''}`,14,35);
        pdf.text(`Role: ${s.staffRole||''}`,14,45);
        pdf.text(`Salary: ETB ${s.salary||0}`,14,55);
        pdf.text(`Date: ${new Date().toLocaleDateString()}`,14,65);
        pdf.text(`Gym: ${userData.gymName||''}`,14,75);
        pdf.save(`staff-receipt-${s.name||'staff'}.pdf`);
      }catch(e){}
      showToast('Staff marked as paid — receipt downloaded','success'); renderStaff(userData);
    };

    window._ownerToggleStaff=async(id,cur)=>{
      const s=cur==='suspended'?'active':'suspended';
      await updateDoc(doc(db,'staff',id),{status:s}); showToast(`Staff ${s}`,'success'); renderStaff(userData);
    };

    window._ownerDeleteStaff=(id)=>confirmAction('Remove staff member?',async()=>{
      await deleteDoc(doc(db,'staff',id)); showToast('Removed','info'); renderStaff(userData);
    });

  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

function staffRow(s, now) {
  const cycleEnd=s.cycleEnd?(s.cycleEnd.toDate?s.cycleEnd.toDate():new Date(s.cycleEnd)):null;
  const daysLeft=cycleEnd?Math.ceil((cycleEnd-now)/86400000):-1;
  const pct=Math.max(0,Math.min(100,daysLeft>0?(daysLeft/30)*100:0));
  const start=s.startDate?(s.startDate.toDate?s.startDate.toDate():new Date(s.startDate)):null;
  const daysPassed=start?Math.min(30,Math.floor((now-start.getTime())/86400000)):0;
  return `<tr>
    <td><div style="font-weight:500">${s.name||'—'}</div></td>
    <td>${s.staffRole||'—'}</td>
    <td>${s.phone||'—'}</td>
    <td>${formatDate(s.startDate)}</td>
    <td>
      <div class="progress-bar" style="width:90px"><div class="progress-fill ${daysLeft<=3?'red':daysLeft<=7?'orange':'green'}" style="width:${pct}%"></div></div>
      <div style="font-size:0.72rem;margin-top:2px" class="${daysLeft<=3?'text-danger':daysLeft<=7?'text-warning':'text-muted'}">${daysPassed}/30 days</div>
    </td>
    <td>${statusBadge(s.paymentStatus||'unpaid')}</td>
    <td>${statusBadge(s.status||'active')}</td>
    <td class="td-actions">
      ${s.paymentStatus!=='paid'?`<button class="btn btn-sm btn-success" onclick="window._ownerMarkStaffPaid('${s.id}')"><i class="fas fa-coins"></i> Pay</button>`:''}
      <button class="btn btn-sm btn-warning" onclick="window._ownerToggleStaff('${s.id}','${s.status||'active'}')"><i class="fas fa-ban"></i></button>
      <button class="btn btn-sm btn-danger" onclick="window._ownerDeleteStaff('${s.id}')"><i class="fas fa-trash"></i></button>
    </td>
  </tr>`;
}

// ─── Equipment ────────────────────────────────────────────────────────────────
async function renderEquipment(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(query(collection(db,'equipment'), where('gymId','==',userData.uid)));
    const items = snap.docs.map(d=>({id:d.id,...d.data()}));

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-dumbbell"></i> Equipment</h1>
        <button class="btn btn-primary" onclick="window._ownerAddEquip()"><i class="fas fa-plus"></i> Add</button>
      </div>
      <div class="equipment-grid" id="equip-grid">
        ${items.map(e=>`
          <div class="equipment-item">
            ${e.photoUrl?`<img src="${e.photoUrl}" style="width:100%;height:100px;object-fit:cover;border-radius:8px;margin-bottom:8px"/>`:' <i class="fas fa-dumbbell"></i>'}
            <div class="eq-name">${e.name||'—'}</div>
            <div class="eq-count">Qty: ${e.quantity||1}</div>
            <div class="eq-status" style="margin-top:6px">${statusBadge(e.condition||'good')}</div>
            ${e.notes?`<div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px">${e.notes}</div>`:''}
            <div style="margin-top:10px;display:flex;gap:6px;justify-content:center">
              <button class="btn btn-sm btn-secondary" onclick="window._ownerEditEquip('${e.id}')"><i class="fas fa-edit"></i></button>
              <button class="btn btn-sm btn-danger" onclick="window._ownerDeleteEquip('${e.id}')"><i class="fas fa-trash"></i></button>
            </div>
          </div>`).join('')||emptyState('fa-dumbbell','No equipment added')}
      </div>`;

    const equipModal=(e={})=>{
      window.openModal(`
        <h2 class="modal-title">${e.id?'Edit':'Add'} Equipment</h2>
        <div style="text-align:center;margin-bottom:12px">
          <div id="eq-photo-preview" style="width:100%;height:120px;background:var(--bg-secondary);border-radius:8px;display:flex;align-items:center;justify-content:center;cursor:pointer;overflow:hidden" onclick="document.getElementById('eq-photo-input').click()">
            ${e.photoUrl?`<img src="${e.photoUrl}" style="width:100%;height:100%;object-fit:cover"/>`:`<div style="text-align:center"><i class="fas fa-camera" style="font-size:1.5rem;color:var(--text-muted)"></i><div style="font-size:0.8rem;color:var(--text-muted);margin-top:4px">Click to upload photo</div></div>`}
          </div>
          <input type="file" id="eq-photo-input" accept="image/*" style="display:none" onchange="window._ownerPreviewEquipPhoto(this)"/>
        </div>
        <div class="form-group"><label>Name *</label><input id="eq-name" type="text" value="${e.name||''}"/></div>
        <div class="form-row">
          <div class="form-group"><label>Quantity</label><input id="eq-qty" type="number" value="${e.quantity||1}" min="1"/></div>
          <div class="form-group"><label>Condition</label>
            <select id="eq-cond">
              <option value="good" ${e.condition==='good'?'selected':''}>Good</option>
              <option value="fair" ${e.condition==='fair'?'selected':''}>Fair</option>
              <option value="needs-repair" ${e.condition==='needs-repair'?'selected':''}>Needs Repair</option>
            </select>
          </div>
        </div>
        <div class="form-group"><label>Notes</label><textarea id="eq-notes">${e.notes||''}</textarea></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" id="eq-save-btn" onclick="window._ownerSaveEquip('${e.id||''}')">Save</button></div>`);
      window._ownerPreviewEquipPhoto=(input)=>{
        const file=input.files[0]; if(!file) return;
        const reader=new FileReader();
        reader.onload=ev=>{document.getElementById('eq-photo-preview').innerHTML=`<img src="${ev.target.result}" style="width:100%;height:100%;object-fit:cover"/>`;};
        reader.readAsDataURL(file);
      };
    };

    window._ownerAddEquip=()=>{
      const check = checkOwnerLimit(userData, 'equipment', items.length);
      if (!check.allowed) {
        showLockedScreen('limit', 'equipment', 'owner',
          userData.subscriptionPlan || 'free', () => window.navigateTo('dashboard'));
        return;
      }
      equipModal();
    };
    window._ownerEditEquip=(id)=>equipModal(items.find(x=>x.id===id)||{});

    window._ownerSaveEquip=async(id)=>{
      const name=document.getElementById('eq-name').value.trim();
      if(!name) return showToast('Name required','error');
      const btn=document.getElementById('eq-save-btn');
      btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i>';
      let photoUrl=items.find(x=>x.id===id)?.photoUrl||'';
      const fileInput=document.getElementById('eq-photo-input');
      if(fileInput?.files[0]){
        photoUrl = await uploadToCloudinary(fileInput.files[0], 'gymflow/equipment');
      }
      const data={name,quantity:parseInt(document.getElementById('eq-qty').value)||1,condition:document.getElementById('eq-cond').value,notes:document.getElementById('eq-notes').value.trim(),photoUrl,gymId:userData.uid,updatedAt:serverTimestamp()};
      if(id) await updateDoc(doc(db,'equipment',id),data);
      else await addDoc(collection(db,'equipment'),{...data,createdAt:serverTimestamp()});
      showToast('Saved','success'); closeModal(); renderEquipment(userData);
    };

    window._ownerDeleteEquip=(id)=>confirmAction('Delete equipment?',async()=>{
      await deleteDoc(doc(db,'equipment',id)); showToast('Deleted','info'); renderEquipment(userData);
    });
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Payments ─────────────────────────────────────────────────────────────────
async function renderPayments(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(query(collection(db,'payments'), where('gymId','==',userData.uid)));
    const payments = snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>{
      const ta=a.createdAt?.toDate?.()??new Date(a.createdAt??0);
      const tb=b.createdAt?.toDate?.()??new Date(b.createdAt??0);
      return tb-ta;
    });
    const revenue=payments.filter(p=>p.status==='paid').reduce((s,p)=>s+Number(p.amount||0),0);
    const pending=payments.filter(p=>p.status==='pending').length;

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-money-bill-wave"></i> Payments</h1>
        <button class="btn btn-primary" onclick="window._ownerAddPayment()"><i class="fas fa-plus"></i> Record</button>
      </div>
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon green"><i class="fas fa-coins"></i></div><div><div class="stat-value">${formatCurrency(revenue)}</div><div class="stat-label">Revenue</div></div></div>
        <div class="stat-card"><div class="stat-icon orange"><i class="fas fa-clock"></i></div><div><div class="stat-value">${pending}</div><div class="stat-label">Pending</div></div></div>
        <div class="stat-card"><div class="stat-icon purple"><i class="fas fa-receipt"></i></div><div><div class="stat-value">${payments.length}</div><div class="stat-label">Total</div></div></div>
      </div>
      <div class="card">
        <div class="filter-bar">
          <div class="search-input"><i class="fas fa-search"></i><input type="text" id="pay-search" placeholder="Search member..." oninput="window._ownerFilterPayments()"></div>
          <select id="pay-status" onchange="window._ownerFilterPayments()">
            <option value="">All</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="rejected">Rejected</option>
          </select>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Member</th><th>Amount</th><th>Plan</th><th>Status</th><th>Receipt</th><th>Date</th><th>Actions</th></tr></thead>
          <tbody id="pay-tbody">${payments.map(p=>paymentRow(p)).join('')||`<tr><td colspan="7">${emptyState('fa-receipt','No payments yet')}</td></tr>`}</tbody>
        </table></div>
      </div>`;

    window._ownerFilterPayments=()=>{
      const q=document.getElementById('pay-search').value.toLowerCase();
      const st=document.getElementById('pay-status').value;
      const f=payments.filter(p=>(!q||(p.memberName||'').toLowerCase().includes(q))&&(!st||p.status===st));
      document.getElementById('pay-tbody').innerHTML=f.map(p=>paymentRow(p)).join('')||`<tr><td colspan="7" style="text-align:center;color:var(--text-muted)">No results</td></tr>`;
    };

    window._ownerApprovePayment=async(id)=>{
      const p=payments.find(x=>x.id===id); if(!p) return;
      await updateDoc(doc(db,'payments',id),{status:'paid',approvedAt:serverTimestamp()});
      // Update membership expiry
      if(p.userId){
        const memQ=await getDocs(query(collection(db,'memberships'),where('userId','==',p.userId),where('gymId','==',userData.uid)));
        if(!memQ.empty){
          const mem=memQ.docs[0].data();
          const curExp=mem.expiresAt?(mem.expiresAt.toDate?mem.expiresAt.toDate():new Date(mem.expiresAt)):new Date();
          const baseDate=curExp>new Date()?curExp:new Date();
          const newExp=new Date(baseDate);
          if(p.plan==='monthly') newExp.setMonth(newExp.getMonth()+1);
          else if(p.plan==='quarterly') newExp.setMonth(newExp.getMonth()+3);
          else if(p.plan==='yearly') newExp.setFullYear(newExp.getFullYear()+1);
          else newExp.setMonth(newExp.getMonth()+1);
          await updateDoc(doc(db,'memberships',memQ.docs[0].id),{membershipStatus:'active',expiresAt:newExp});
        }
      }
      // Generate receipt PDF
      try{
        const {jsPDF}=window.jspdf;
        const pdf=new jsPDF();
        pdf.setFontSize(20); pdf.text('Payment Receipt',14,20);
        pdf.setFontSize(12);
        pdf.text(`Gym: ${userData.gymName||''}`,14,35);
        pdf.text(`Member: ${p.memberName||''}`,14,45);
        pdf.text(`Plan: ${p.plan||''}`,14,55);
        pdf.text(`Amount: ETB ${p.amount||0}`,14,65);
        pdf.text(`Date: ${new Date().toLocaleDateString()}`,14,75);
        pdf.text(`Status: PAID`,14,85);
        pdf.save(`receipt-${p.memberName||'payment'}.pdf`);
      }catch(e){}
      showToast('Payment approved — receipt downloaded','success'); renderPayments(userData);
    };

    window._ownerRejectPayment=(id)=>confirmAction('Reject this payment?',async()=>{
      await updateDoc(doc(db,'payments',id),{status:'rejected'}); showToast('Rejected','info'); renderPayments(userData);
    });

    window._ownerViewReceipt=(url)=>window.openModal(`<h2 class="modal-title">Payment Receipt</h2><div style="text-align:center"><img src="${url}" style="max-width:100%;max-height:400px;border-radius:8px"/></div>`);

    window._ownerAddPayment=()=>{
      window.openModal(`
        <h2 class="modal-title">Record Payment</h2>
        <div class="form-row">
          <div class="form-group"><label>Member Name</label><input id="pay-mname" type="text"/></div>
          <div class="form-group"><label>Amount (ETB)</label><input id="pay-amt" type="number" min="0"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Plan</label>
            <select id="pay-plan"><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="yearly">Yearly</option></select>
          </div>
          <div class="form-group"><label>Status</label>
            <select id="pay-st"><option value="paid">Paid</option><option value="pending">Pending</option></select>
          </div>
        </div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="window._ownerSavePayment()">Save</button></div>`);
      window._ownerSavePayment=async()=>{
        const memberName=document.getElementById('pay-mname').value.trim();
        const amount=document.getElementById('pay-amt').value;
        if(!memberName||!amount) return showToast('All fields required','error');
        await addDoc(collection(db,'payments'),{memberName,amount:Number(amount),plan:document.getElementById('pay-plan').value,status:document.getElementById('pay-st').value,gymId:userData.uid,gymName:userData.gymName||'',createdAt:serverTimestamp()});
        showToast('Recorded','success'); closeModal(); renderPayments(userData);
      };
    };
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

function paymentRow(p) {
  return `<tr>
    <td>${p.memberName||'—'}</td><td>${formatCurrency(p.amount)}</td><td>${p.plan||'—'}</td>
    <td>${statusBadge(p.status||'pending')}</td>
    <td>${p.receiptUrl?`<button class="btn btn-sm btn-secondary" onclick="window._ownerViewReceipt('${p.receiptUrl}')"><i class="fas fa-image"></i></button>`:'—'}</td>
    <td>${formatDate(p.createdAt)}</td>
    <td class="td-actions">${p.status==='pending'?`
      <button class="btn btn-sm btn-success" onclick="window._ownerApprovePayment('${p.id}')"><i class="fas fa-check"></i></button>
      <button class="btn btn-sm btn-danger" onclick="window._ownerRejectPayment('${p.id}')"><i class="fas fa-times"></i></button>
    `:'<span class="text-muted">—</span>'}</td>
  </tr>`;
}

// ─── Gym Profile ──────────────────────────────────────────────────────────────
async function renderGymProfile(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDoc(doc(db,'owners',userData.uid));
    const gym = snap.exists()?snap.data():{};

    container().innerHTML = `
      <div class="page-header"><h1 class="page-title"><i class="fas fa-building"></i> Gym Profile</h1></div>
      <div class="card" style="max-width:680px">
        <div style="text-align:center;margin-bottom:20px">
          <div id="gym-photo-preview" style="width:120px;height:120px;border-radius:12px;background:var(--bg-secondary);border:2px dashed var(--border);display:flex;align-items:center;justify-content:center;margin:0 auto 8px;overflow:hidden;cursor:pointer" onclick="document.getElementById('gym-photo-input').click()">
            ${gym.photoUrl?`<img src="${gym.photoUrl}" style="width:100%;height:100%;object-fit:cover"/>`:`<div style="text-align:center"><i class="fas fa-camera" style="font-size:1.5rem;color:var(--text-muted)"></i><div style="font-size:0.8rem;color:var(--text-muted);margin-top:4px">Gym Photo</div></div>`}
          </div>
          <input type="file" id="gym-photo-input" accept="image/*" style="display:none" onchange="window._ownerPreviewGymPhoto(this)"/>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Gym Name</label><input id="gp-name" type="text" value="${gym.gymName||''}"/></div>
          <div class="form-group"><label>Phone</label><input id="gp-phone" type="tel" value="${gym.phone||''}"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>City</label><input id="gp-city" type="text" value="${gym.city||''}"/></div>
          <div class="form-group"><label>Address</label><input id="gp-address" type="text" value="${gym.address||''}"/></div>
        </div>
        <div class="form-group"><label>Description</label><textarea id="gp-desc">${gym.description||''}</textarea></div>
        <div class="form-row">
          <div class="form-group"><label>Monthly Fee (ETB)</label><input id="gp-fee-m" type="number" value="${gym.monthlyFee||''}"/></div>
          <div class="form-group"><label>Annual Fee (ETB)</label><input id="gp-fee-a" type="number" value="${gym.annualFee||''}"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Working Hours</label><input id="gp-hours" type="text" value="${gym.workingHours||''}" placeholder="6:00 AM – 10:00 PM"/></div>
          <div class="form-group"><label>Bank Account</label><input id="gp-bank" type="text" value="${gym.bankAccount||''}" placeholder="Bank name – Account no."/></div>
        </div>
        <div class="form-group">
          <label>GPS Location <span class="text-muted" style="font-size:0.8rem">(paste Google Maps link or lat,lng)</span></label>
          <input id="gp-gps" type="text" value="${gym.gpsLocation||''}" placeholder="e.g. 9.0237,38.7468 or https://maps.google.com/..."/>
        </div>
        <div id="gp-map-preview" style="margin-top:8px">
          ${gym.gpsLocation?`<a href="${gym.gpsLocation.startsWith('http')?gym.gpsLocation:`https://www.google.com/maps?q=${gym.gpsLocation}`}" target="_blank" class="btn btn-sm btn-secondary"><i class="fas fa-map-marker-alt"></i> View on Map</a>`:''}
        </div>
        <div class="form-group" style="margin-top:16px">
          <label>Services (comma separated)</label>
          <input id="gp-services" type="text" value="${(gym.services||[]).join(', ')}" placeholder="Cardio, Weights, Yoga, Sauna..."/>
        </div>
        <div class="divider"></div>
        <div style="font-size:0.82rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--text-muted);margin-bottom:12px">Social Media (optional)</div>
        <div class="form-row">
          <div class="form-group"><label><i class="fab fa-instagram" style="color:#e1306c"></i> Instagram</label><input id="gp-instagram" type="url" value="${gym.instagram||''}" placeholder="https://instagram.com/..."/></div>
          <div class="form-group"><label><i class="fab fa-tiktok"></i> TikTok</label><input id="gp-tiktok" type="url" value="${gym.tiktok||''}" placeholder="https://tiktok.com/@..."/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label><i class="fab fa-telegram" style="color:#0088cc"></i> Telegram</label><input id="gp-telegram" type="url" value="${gym.telegram||''}" placeholder="https://t.me/..."/></div>
          <div class="form-group"><label><i class="fab fa-youtube" style="color:#ff0000"></i> YouTube</label><input id="gp-youtube" type="url" value="${gym.youtube||''}" placeholder="https://youtube.com/..."/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label><i class="fab fa-facebook" style="color:#1877f2"></i> Facebook</label><input id="gp-facebook" type="url" value="${gym.facebook||''}" placeholder="https://facebook.com/..."/></div>
          <div class="form-group"><label><i class="fab fa-twitter" style="color:#1da1f2"></i> Twitter/X</label><input id="gp-twitter" type="url" value="${gym.twitter||''}" placeholder="https://twitter.com/..."/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label><i class="fab fa-linkedin" style="color:#0077b5"></i> LinkedIn</label><input id="gp-linkedin" type="url" value="${gym.linkedin||''}" placeholder="https://linkedin.com/..."/></div>
        </div>
        <div class="btn-row" style="justify-content:flex-start;margin-top:8px">
          <button class="btn btn-primary" id="gp-save-btn" onclick="window._ownerSaveProfile()"><i class="fas fa-save"></i> Save Profile</button>
        </div>
      </div>`;

    window._ownerPreviewGymPhoto=(input)=>{
      const file=input.files[0]; if(!file) return;
      const reader=new FileReader();
      reader.onload=e=>{document.getElementById('gym-photo-preview').innerHTML=`<img src="${e.target.result}" style="width:100%;height:100%;object-fit:cover"/>`;};
      reader.readAsDataURL(file);
    };

    window._ownerSaveProfile=async()=>{
      const btn=document.getElementById('gp-save-btn');
      btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Saving...';
      let photoUrl=gym.photoUrl||'';
      const fileInput=document.getElementById('gym-photo-input');
      if(fileInput?.files[0]){
        photoUrl = await uploadToCloudinary(fileInput.files[0], 'gymflow/gyms');
      }
      const servicesStr=document.getElementById('gp-services').value;
      const services=servicesStr.split(',').map(s=>s.trim()).filter(Boolean);
      const gpsRaw=document.getElementById('gp-gps').value.trim();
      await updateDoc(doc(db,'owners',userData.uid),{
        gymName:document.getElementById('gp-name').value.trim(),
        phone:document.getElementById('gp-phone').value.trim(),
        city:document.getElementById('gp-city').value.trim(),
        address:document.getElementById('gp-address').value.trim(),
        description:document.getElementById('gp-desc').value.trim(),
        monthlyFee:Number(document.getElementById('gp-fee-m').value)||0,
        annualFee:Number(document.getElementById('gp-fee-a').value)||0,
        workingHours:document.getElementById('gp-hours').value.trim(),
        bankAccount:document.getElementById('gp-bank').value.trim(),
        gpsLocation:gpsRaw, services, photoUrl,
        instagram:document.getElementById('gp-instagram').value.trim(),
        tiktok:document.getElementById('gp-tiktok').value.trim(),
        telegram:document.getElementById('gp-telegram').value.trim(),
        youtube:document.getElementById('gp-youtube').value.trim(),
        facebook:document.getElementById('gp-facebook').value.trim(),
        twitter:document.getElementById('gp-twitter').value.trim(),
        linkedin:document.getElementById('gp-linkedin').value.trim(),
        updatedAt:serverTimestamp()
      });
      btn.disabled=false; btn.innerHTML='<i class="fas fa-save"></i> Save Profile';
      if(gpsRaw){
        document.getElementById('gp-map-preview').innerHTML=`<a href="${gpsRaw.startsWith('http')?gpsRaw:`https://www.google.com/maps?q=${gpsRaw}`}" target="_blank" class="btn btn-sm btn-secondary"><i class="fas fa-map-marker-alt"></i> View on Map</a>`;
      }
      showToast('Profile saved','success');
    };
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Announcements ────────────────────────────────────────────────────────────
async function renderOwnerAnnouncements(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(query(collection(db,'announcements'),orderBy('createdAt','desc')));
    const items = snap.docs.map(d=>({id:d.id,...d.data()})).filter(a=>a.target==='all'||a.target==='owners'||a.createdBy===userData.uid);

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-bullhorn"></i> Announcements</h1>
        <button class="btn btn-primary" onclick="window._ownerPostAnn()"><i class="fas fa-plus"></i> Post</button>
      </div>
      <div id="owner-ann-list">
        ${items.map(a=>`<div class="announcement-card">
          <div class="ann-header">
            <span class="ann-title">${a.title||''}</span>
            <div style="display:flex;gap:6px;align-items:center">
              <span class="ann-date">${formatDate(a.createdAt)}</span>
              <button class="btn btn-sm btn-secondary" onclick="window._ownerViewAnnReplies('${a.id}','${(a.title||'').replace(/'/g,"\\'")}')"><i class="fas fa-comment"></i></button>
              ${a.createdBy===userData.uid?`<button class="btn btn-sm btn-danger" onclick="window._ownerDeleteAnn('${a.id}')"><i class="fas fa-trash"></i></button>`:''}
            </div>
          </div>
          <p class="ann-body">${a.body||''}</p>
          ${a.imageUrl?`<img src="${a.imageUrl}" style="max-width:100%;max-height:180px;border-radius:8px;margin-top:8px" onerror="this.style.display='none'"/>`:''}
          ${a.link?`<a href="${a.link}" target="_blank" style="color:var(--accent);font-size:0.85rem;display:block;margin-top:6px"><i class="fas fa-link"></i> ${a.link}</a>`:''}
          ${a.createdBy===userData.uid?'':
            `<div style="margin-top:10px;display:flex;gap:8px">
              <input type="text" id="reply-input-${a.id}" placeholder="Reply..." style="flex:1;font-size:0.85rem"/>
              <button class="btn btn-sm btn-primary" onclick="window._ownerReplyAnn('${a.id}')">Reply</button>
            </div>`}
        </div>`).join('')||emptyState('fa-bullhorn','No announcements')}
      </div>`;

    window._ownerPostAnn=()=>{
      window.openModal(`
        <h2 class="modal-title">Post Announcement</h2>
        <div class="form-group"><label>Title</label><input id="oa-title" type="text"/></div>
        <div class="form-group"><label>Message</label><textarea id="oa-body" rows="4"></textarea></div>
        <div class="form-group"><label>Image URL (optional)</label><input id="oa-img" type="url" placeholder="https://..."/></div>
        <div class="btn-row"><button class="btn btn-outline" onclick="closeModal()">Cancel</button><button class="btn btn-primary" onclick="window._ownerSaveAnn()">Post</button></div>`);
      window._ownerSaveAnn=async()=>{
        const title=document.getElementById('oa-title').value.trim();
        const body=document.getElementById('oa-body').value.trim();
        if(!title||!body) return showToast('Title and message required','error');
        await addDoc(collection(db,'announcements'),{title,body,imageUrl:document.getElementById('oa-img').value.trim(),target:'users',createdBy:userData.uid,gymId:userData.uid,createdAt:serverTimestamp()});
        showToast('Posted','success'); closeModal(); renderOwnerAnnouncements(userData);
      };
    };

    window._ownerReplyAnn=async(annId)=>{
      const input=document.getElementById(`reply-input-${annId}`);
      const body=input?.value.trim();
      if(!body) return showToast('Enter a reply','error');
      await addDoc(collection(db,'announcements',annId,'replies'),{body,userId:userData.uid,userName:userData.gymName||userData.name||'Owner',userRole:'owner',createdAt:serverTimestamp()});
      input.value=''; showToast('Reply posted','success');
    };

    window._ownerViewAnnReplies=async(annId,title)=>{
      const rSnap=await getDocs(query(collection(db,'announcements',annId,'replies'),orderBy('createdAt','asc')));
      const replies=rSnap.docs.map(d=>({id:d.id,...d.data()}));
      window.openModal(`<h2 class="modal-title">Replies: ${title}</h2>
        <div style="max-height:300px;overflow-y:auto">
          ${replies.length?replies.map(r=>`<div style="padding:10px 0;border-bottom:1px solid var(--border)"><div style="display:flex;justify-content:space-between"><span style="font-weight:500;font-size:0.85rem">${r.userName||'User'}</span><span class="text-muted" style="font-size:0.75rem">${formatDate(r.createdAt)}</span></div><p style="font-size:0.88rem;color:var(--text-secondary);margin-top:4px">${r.body}</p></div>`).join(''):emptyState('fa-comment','No replies yet')}
        </div>`);
    };

    window._ownerDeleteAnn=(id)=>confirmAction('Delete announcement?',async()=>{
      await deleteDoc(doc(db,'announcements',id)); showToast('Deleted','info'); renderOwnerAnnouncements(userData);
    });
  } catch(e){ container().innerHTML=`<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Export ───────────────────────────────────────────────────────────────────
async function renderExport(userData) {
  container().innerHTML = `
    <div class="page-header"><h1 class="page-title"><i class="fas fa-file-export"></i> Export Reports</h1></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px">
      ${[['Members','fa-users','_exportMembers'],['Payments','fa-coins','_exportPayments'],['Staff','fa-user-tie','_exportStaff'],['Equipment','fa-dumbbell','_exportEquipment']].map(([label,icon,fn])=>`
        <div class="card" style="text-align:center;padding:28px">
          <i class="fas ${icon}" style="font-size:2rem;color:var(--accent);display:block;margin-bottom:12px"></i>
          <div style="font-weight:600;margin-bottom:8px">${label} Report</div>
          <button class="btn btn-primary btn-sm" onclick="window.${fn}()"><i class="fas fa-download"></i> Export PDF</button>
        </div>`).join('')}
    </div>`;

  const getPDF=()=>{const{jsPDF}=window.jspdf;return new jsPDF();};

  window._exportMembers=async()=>{
    try{
      const snap=await getDocs(query(collection(db,'memberships'),where('gymId','==',userData.uid)));
      const rows=snap.docs.map(d=>{const m=d.data();return[m.memberName||'',m.phone||'',m.idNumber||'',m.plan||'',formatDate(m.expiresAt),m.membershipStatus||''];});
      const pdf=getPDF();
      pdf.setFontSize(16);pdf.text(`${userData.gymName||'Gym'} — Members`,14,15);
      pdf.autoTable({head:[['Name','Phone','ID No.','Plan','Expires','Status']],body:rows,startY:22});
      pdf.save('members.pdf'); showToast('Downloaded','success');
    }catch(e){showToast('Failed: '+e.message,'error');}
  };

  window._exportPayments=async()=>{
    try{
      const snap=await getDocs(query(collection(db,'payments'),where('gymId','==',userData.uid)));
      const rows=snap.docs.map(d=>{const p=d.data();return[p.memberName||'',formatCurrency(p.amount),p.plan||'',p.status||'',formatDate(p.createdAt)];});
      const pdf=getPDF();
      pdf.setFontSize(16);pdf.text(`${userData.gymName||'Gym'} — Payments`,14,15);
      pdf.autoTable({head:[['Member','Amount','Plan','Status','Date']],body:rows,startY:22});
      pdf.save('payments.pdf'); showToast('Downloaded','success');
    }catch(e){showToast('Failed: '+e.message,'error');}
  };

  window._exportStaff=async()=>{
    try{
      const snap=await getDocs(query(collection(db,'staff'),where('gymId','==',userData.uid)));
      const rows=snap.docs.map(d=>{const s=d.data();return[s.name||'',s.staffRole||'',s.phone||'',s.salary?`ETB ${s.salary}`:'—',s.status||'',formatDate(s.startDate)];});
      const pdf=getPDF();
      pdf.setFontSize(16);pdf.text(`${userData.gymName||'Gym'} — Staff`,14,15);
      pdf.autoTable({head:[['Name','Role','Phone','Salary','Status','Start Date']],body:rows,startY:22});
      pdf.save('staff.pdf'); showToast('Downloaded','success');
    }catch(e){showToast('Failed: '+e.message,'error');}
  };

  window._exportEquipment=async()=>{
    try{
      const snap=await getDocs(query(collection(db,'equipment'),where('gymId','==',userData.uid)));
      const rows=snap.docs.map(d=>{const e=d.data();return[e.name||'',String(e.quantity||1),e.condition||'',e.notes||''];});
      const pdf=getPDF();
      pdf.setFontSize(16);pdf.text(`${userData.gymName||'Gym'} — Equipment`,14,15);
      pdf.autoTable({head:[['Name','Qty','Condition','Notes']],body:rows,startY:22});
      pdf.save('equipment.pdf'); showToast('Downloaded','success');
    }catch(e){showToast('Failed: '+e.message,'error');}
  };
}

// ─── Owner Subscription (upload payment proof to admin) ───────────────────────
async function renderOwnerSubscription(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const ownerSnap = await getDoc(doc(db,'owners',userData.uid));
    const owner = ownerSnap.exists() ? ownerSnap.data() : {};
    const subExp = owner.subscriptionExpiresAt ? (owner.subscriptionExpiresAt.toDate ? owner.subscriptionExpiresAt.toDate() : new Date(owner.subscriptionExpiresAt)) : null;
    const daysLeft = subExp ? Math.ceil((subExp - Date.now()) / 86400000) : -1;
    const startAt = owner.subscriptionStartAt ? (owner.subscriptionStartAt.toDate ? owner.subscriptionStartAt.toDate() : new Date(owner.subscriptionStartAt)) : null;
    const daysPassed = startAt ? Math.min(30, Math.floor((Date.now() - startAt.getTime()) / 86400000)) : 0;
    const pct = Math.min(100, Math.round((daysPassed / 30) * 100));

    // Load previous subscription payments
    const subPaySnap = await getDocs(query(
      collection(db,'ownerSubscriptions'),
      where('ownerId','==',userData.uid),
      orderBy('createdAt','desc')
    ));
    const subPays = subPaySnap.docs.map(d=>({id:d.id,...d.data()}));

    container().innerHTML = `
      <div class="page-header"><h1 class="page-title"><i class="fas fa-credit-card"></i> My Subscription</h1></div>

      <!-- Payment Instructions Card — shown prominently at top -->
      <div class="card" style="margin-bottom:20px;border:1px solid var(--accent);background:linear-gradient(135deg,rgba(124,58,237,0.08),rgba(79,70,229,0.05))">
        <div class="card-header">
          <span class="card-title" style="color:var(--accent)"><i class="fas fa-info-circle"></i> How to Pay for Your Subscription</span>
        </div>
        <p style="font-size:0.88rem;color:var(--text-secondary);margin-bottom:16px">
          To activate or renew your GymFlow subscription, transfer the payment using one of the methods below, then upload your receipt.
        </p>
        <div class="grid-2" style="gap:12px">
          <!-- Bank Transfer -->
          <div style="background:var(--bg-secondary);border-radius:10px;padding:16px;border:1px solid var(--border)">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
              <div style="width:36px;height:36px;background:rgba(16,185,129,0.15);border-radius:8px;display:flex;align-items:center;justify-content:center">
                <i class="fas fa-university" style="color:var(--success)"></i>
              </div>
              <span style="font-weight:700;font-size:0.9rem">Bank Transfer</span>
            </div>
            <ul style="list-style:none;font-size:0.85rem">
              <li style="padding:6px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
                <span style="color:var(--text-muted)">Bank</span>
                <span style="font-weight:600">Commercial Bank of Ethiopia</span>
              </li>
              <li style="padding:6px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
                <span style="color:var(--text-muted)">Account Number</span>
                <span style="font-weight:700;font-size:1rem;color:var(--accent);letter-spacing:0.05em" onclick="navigator.clipboard.writeText('1000720015777');window.showToast&&window.showToast('Copied!','success')" style="cursor:pointer">
                  1000720015777 <i class="fas fa-copy" style="font-size:0.75rem;opacity:0.6"></i>
                </span>
              </li>
              <li style="padding:6px 0;display:flex;justify-content:space-between">
                <span style="color:var(--text-muted)">Account Name</span>
                <span style="font-weight:600">GymFlow — reptra-flow</span>
              </li>
            </ul>
          </div>
          <!-- Telebirr -->
          <div style="background:var(--bg-secondary);border-radius:10px;padding:16px;border:1px solid var(--border)">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
              <div style="width:36px;height:36px;background:rgba(59,130,246,0.15);border-radius:8px;display:flex;align-items:center;justify-content:center">
                <i class="fas fa-mobile-alt" style="color:var(--info)"></i>
              </div>
              <span style="font-weight:700;font-size:0.9rem">Telebirr</span>
            </div>
            <ul style="list-style:none;font-size:0.85rem">
              <li style="padding:6px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between">
                <span style="color:var(--text-muted)">Telebirr Number</span>
                <span style="font-weight:700;font-size:1rem;color:var(--info);letter-spacing:0.05em">
                  +251 988 460 167 <i class="fas fa-copy" style="font-size:0.75rem;opacity:0.6;cursor:pointer" onclick="navigator.clipboard.writeText('+251988460167');window.showToast&&window.showToast('Copied!','success')"></i>
                </span>
              </li>
              <li style="padding:6px 0;display:flex;justify-content:space-between">
                <span style="color:var(--text-muted)">Account Name</span>
                <span style="font-weight:600">GymFlow — reptra-flow</span>
              </li>
            </ul>
            <div style="margin-top:10px">
              <a href="tel:+251988460167" class="btn btn-sm btn-info btn-full" style="justify-content:center">
                <i class="fas fa-phone"></i> Call / Send via Telebirr
              </a>
            </div>
          </div>
        </div>
        <div style="margin-top:12px;padding:10px 14px;background:rgba(245,158,11,0.1);border-radius:8px;border:1px solid rgba(245,158,11,0.3)">
          <p style="font-size:0.82rem;color:var(--warning);margin:0">
            <i class="fas fa-exclamation-triangle"></i>
            After paying, upload your receipt below. Your account will be activated within 24 hours after admin approval.
          </p>
        </div>
      </div>

      <div class="grid-2" style="gap:16px;margin-bottom:20px">
        <div class="card">
          <div class="card-title" style="margin-bottom:14px"><i class="fas fa-info-circle"></i> Subscription Status</div>
          <ul class="info-list">
            <li><span class="il-label">Status</span><span class="il-value">${statusBadge(owner.status||'active')}</span></li>
            <li><span class="il-label">Expires</span><span class="il-value ${daysLeft<=3?'text-danger':daysLeft<=7?'text-warning':''}">${subExp ? formatDate(owner.subscriptionExpiresAt) : 'Not set'}</span></li>
            <li><span class="il-label">Days Remaining</span><span class="il-value">${daysLeft > 0 ? daysLeft + ' days' : daysLeft === 0 ? 'Expires today' : 'Expired'}</span></li>
          </ul>
          <div style="margin-top:14px">
            <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:6px">
              <span class="text-muted">30-day cycle</span>
              <span>${daysPassed}/30 days</span>
            </div>
            <div class="progress-bar">
              <div class="progress-fill ${pct >= 90 ? 'red' : pct >= 70 ? 'orange' : 'green'}" style="width:${pct}%"></div>
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-title" style="margin-bottom:14px"><i class="fas fa-upload"></i> Upload Payment Receipt</div>
          <div class="form-group">
            <label>Amount Paid (ETB)</label>
            <input type="number" id="sub-amount" placeholder="0" min="0"/>
          </div>
          <div class="form-group">
            <label>Payment Receipt *</label>
            <div class="upload-zone" onclick="document.getElementById('sub-receipt-input').click()">
              <i class="fas fa-cloud-upload-alt"></i>
              <p>Click to upload screenshot or receipt</p>
            </div>
            <input type="file" id="sub-receipt-input" accept="image/*,.pdf" style="display:none" onchange="window._ownerSubPreview(this)"/>
            <div id="sub-preview"></div>
          </div>
          <div class="form-group">
            <label>Transaction Reference (optional)</label>
            <input type="text" id="sub-note" placeholder="e.g. CBE reference: 123456..."/>
          </div>
          <button class="btn btn-primary btn-full" id="sub-submit-btn" onclick="window._ownerSubmitSubscription()">
            <i class="fas fa-paper-plane"></i> Submit to Admin
          </button>
        </div>
      </div>
      <div class="card">
        <div class="card-header"><span class="card-title"><i class="fas fa-history"></i> Subscription History</span></div>
        ${subPays.length ? `<div class="table-wrap"><table>
          <thead><tr><th>Amount</th><th>Status</th><th>Note</th><th>Submitted</th><th>Receipt</th></tr></thead>
          <tbody>${subPays.map(p=>`<tr>
            <td>${formatCurrency(p.amount)}</td>
            <td>${statusBadge(p.status||'pending')}</td>
            <td>${p.note||'—'}</td>
            <td>${formatDate(p.createdAt)}</td>
            <td>${p.receiptUrl?`<button class="btn btn-sm btn-secondary" onclick="window.openModal('<h2 class=\\"modal-title\\">Receipt</h2><div style=\\"text-align:center\\"><img src=\\"${p.receiptUrl}\\" style=\\"max-width:100%;border-radius:8px\\"/></div>')"><i class="fas fa-image"></i></button>`:'—'}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : emptyState('fa-receipt','No subscription payments yet')}
      </div>`;

    window._ownerSubPreview = (input) => {
      const file = input.files[0]; if (!file) return;
      if (file.type.startsWith('image/')) {
        const r = new FileReader();
        r.onload = e => { document.getElementById('sub-preview').innerHTML = `<img src="${e.target.result}" style="max-width:100%;max-height:160px;border-radius:8px;margin-top:8px"/>`; };
        r.readAsDataURL(file);
      } else {
        document.getElementById('sub-preview').innerHTML = `<p class="text-muted" style="margin-top:6px"><i class="fas fa-file"></i> ${file.name}</p>`;
      }
    };

    window._ownerSubmitSubscription = async () => {
      const amount = Number(document.getElementById('sub-amount').value) || 0;
      const note = document.getElementById('sub-note').value.trim();
      const fileInput = document.getElementById('sub-receipt-input');
      const btn = document.getElementById('sub-submit-btn');
      btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';
      try {
        let receiptUrl = '';
        if (fileInput.files[0]) {
          receiptUrl = await uploadFileToCloudinary(fileInput.files[0], 'gymflow/subscriptions');
        }
        await addDoc(collection(db,'ownerSubscriptions'), {
          ownerId: userData.uid,
          ownerName: userData.name || '',
          gymName: userData.gymName || '',
          amount, note, receiptUrl,
          status: 'pending',
          createdAt: serverTimestamp()
        });
        showToast('Payment submitted! Admin will review shortly.', 'success');
        renderOwnerSubscription(userData);
      } catch(e) {
        btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Submit to Admin';
        showToast('Error: ' + e.message, 'error');
      }
    };
  } catch(e) { container().innerHTML = `<div class="error-msg">Failed: ${e.message}</div>`; }
}

// ─── Owner Inbox (messages from members + admin) ──────────────────────────────
async function renderOwnerInbox(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const snap = await getDocs(query(
      collection(db,'messages'),
      where('to','==',userData.uid),
      orderBy('createdAt','desc')
    ));
    const messages = snap.docs.map(d=>({id:d.id,...d.data()}));
    const unread = messages.filter(m=>!m.read).length;

    // Mark all as read
    for (const m of messages.filter(x=>!x.read)) {
      updateDoc(doc(db,'messages',m.id), {read:true}).catch(()=>{});
    }

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-envelope"></i> Inbox ${unread>0?`<span class="badge badge-danger" style="margin-left:6px">${unread}</span>`:''}</h1>
      </div>
      <div class="card">
        ${messages.length ? messages.map(m=>`
          <div class="notification-item ${!m.read?'notif-unread':''}">
            <div class="notif-icon ${m.fromRole==='admin'?'red':m.type==='payment-report'?'orange':'blue'}">
              <i class="fas fa-${m.fromRole==='admin'?'shield-alt':m.type==='payment-report'?'coins':'comment'}"></i>
            </div>
            <div class="notif-body" style="flex:1">
              <div style="display:flex;justify-content:space-between">
                <div class="notif-title">${m.fromName||'Unknown'} <span class="badge badge-muted" style="font-size:0.7rem">${m.fromRole||''}</span></div>
                <div class="notif-time">${formatDate(m.createdAt)}</div>
              </div>
              <div class="notif-text">${m.body||''}</div>
              ${m.type==='payment-report'&&m.paymentId?`<button class="btn btn-sm btn-success" style="margin-top:8px" onclick="window._ownerApproveFromInbox('${m.paymentId}','${m.id}')"><i class="fas fa-check"></i> Approve Payment</button>`:''}
            </div>
          </div>`).join('')
        : emptyState('fa-envelope','No messages yet')}
      </div>`;

    window._ownerApproveFromInbox = async (paymentId, msgId) => {
      await updateDoc(doc(db,'payments',paymentId), {status:'paid', approvedAt: serverTimestamp()});
      await updateDoc(doc(db,'messages',msgId), {resolved: true});
      showToast('Payment approved','success');
      renderOwnerInbox(userData);
    };
  } catch(e) { container().innerHTML = `<div class="error-msg">Failed: ${e.message}</div>`; }
}
