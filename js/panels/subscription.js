// Subscription Panel — shown to both owners and users
import { db } from '../firebase-config.js';
import {
  doc, getDoc, addDoc, updateDoc, getDocs,
  collection, query, where, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { uploadFileToCloudinary } from '../cloudinary.js';
import { showToast, formatDate, statusBadge, emptyState } from '../ui.js';
import {
  OWNER_PLANS, USER_PLANS, PAYMENT_INFO,
  getSubscriptionDaysLeft, getSubscriptionProgress, planBadge
} from '../plans.js';

const container = () => document.getElementById('page-container');

// ─── Main entry ───────────────────────────────────────────────────────────────
export async function renderSubscriptionPage(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading...</span></div>`;
  try {
    const role = userData.role;
    const plans = role === 'owner' ? OWNER_PLANS : USER_PLANS;
    const currentPlanId = userData.subscriptionPlan || 'free';
    const currentPlan = plans[currentPlanId] || plans.free;
    const daysLeft = getSubscriptionDaysLeft(userData);
    const progress = getSubscriptionProgress(userData);

    // Load subscription history
    const histSnap = await getDocs(query(
      collection(db, 'subscriptionPayments'),
      where('userId', '==', userData.uid)
    ));
    const history = histSnap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b)=>{
      const ta = a.createdAt?.toDate?.() ?? new Date(a.createdAt ?? 0);
      const tb = b.createdAt?.toDate?.() ?? new Date(b.createdAt ?? 0);
      return tb - ta;
    });

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-crown"></i> Subscription</h1>
        ${planBadge(currentPlanId, role)}
      </div>

      <!-- Current Plan Status -->
      <div class="card sub-status-card" style="margin-bottom:20px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div>
            <div style="font-size:0.82rem;color:var(--text-muted);margin-bottom:4px">Current Plan</div>
            <div style="font-size:1.4rem;font-weight:800;color:${currentPlan.color}">${currentPlan.name}</div>
            ${currentPlanId !== 'free' ? `
              <div style="font-size:0.85rem;color:var(--text-secondary);margin-top:4px">
                ${daysLeft > 0 ? `<i class="fas fa-clock" style="color:var(--warning)"></i> ${daysLeft} days remaining`
                  : daysLeft === 0 ? '<i class="fas fa-exclamation-circle" style="color:var(--danger)"></i> Expires today'
                  : '<i class="fas fa-times-circle" style="color:var(--danger)"></i> Expired'}
              </div>` : '<div class="text-muted" style="font-size:0.82rem;margin-top:4px">No expiry — usage based</div>'}
          </div>
          ${currentPlanId !== 'free' ? `
            <div style="flex:1;min-width:200px;max-width:320px">
              <div style="display:flex;justify-content:space-between;font-size:0.78rem;margin-bottom:4px">
                <span class="text-muted">30-day cycle</span>
                <span>${progress}% used</span>
              </div>
              <div class="progress-bar">
                <div class="progress-fill ${progress>=90?'red':progress>=70?'orange':'green'}" style="width:${progress}%"></div>
              </div>
            </div>` : ''}
        </div>
        ${currentPlanId === 'free' ? `
          <div style="margin-top:14px;padding:12px;background:var(--accent-light);border-radius:8px;font-size:0.85rem">
            <i class="fas fa-info-circle" style="color:var(--accent)"></i>
            You are on the <strong>Free Plan</strong>. Upgrade to unlock more features.
          </div>` : ''}
      </div>

      <!-- Plan Cards -->
      <div style="margin-bottom:24px">
        <h2 style="font-size:1rem;font-weight:700;margin-bottom:16px">
          ${role === 'owner' ? 'Gym Owner Plans' : 'Member Plans'}
        </h2>
        <div class="sub-plans-grid">
          ${Object.values(plans).map(plan => renderPlanCard(plan, currentPlanId, role)).join('')}
        </div>
      </div>

      <!-- Payment History -->
      <div class="card">
        <div class="card-header">
          <span class="card-title"><i class="fas fa-history"></i> Payment History</span>
        </div>
        ${history.length ? `
          <div class="table-wrap"><table>
            <thead><tr><th>Plan</th><th>Amount</th><th>Status</th><th>Note</th><th>Date</th><th>Receipt</th></tr></thead>
            <tbody>${history.map(h => `<tr>
              <td>${planBadge(h.planId, role)}</td>
              <td>ETB ${h.amount?.toLocaleString() || 0}</td>
              <td>${statusBadge(h.status || 'pending')}</td>
              <td style="font-size:0.8rem;color:var(--text-muted)">${h.note || '—'}</td>
              <td>${formatDate(h.createdAt)}</td>
              <td>${h.receiptUrl
                ? `<img src="${h.receiptUrl}" style="width:40px;height:40px;object-fit:cover;border-radius:6px;cursor:pointer;border:1px solid var(--border)"
                     onclick="window.openModal('<h2 class=\\"modal-title\\">Receipt</h2><div style=\\"text-align:center\\"><img src=\\"${h.receiptUrl}\\" style=\\"max-width:100%;border-radius:8px\\"/></div>')"/>`
                : '—'}</td>
            </tr>`).join('')}</tbody>
          </table></div>` : emptyState('fa-receipt', 'No subscription payments yet')}
      </div>`;

    // Wire upgrade buttons
    window._subUpgrade = (planId) => showUpgradeFlow(planId, role, userData, currentPlanId);

  } catch(e) {
    container().innerHTML = `<div class="error-msg">Failed: ${e.message}</div>`;
  }
}

// ─── Plan Card ────────────────────────────────────────────────────────────────
function renderPlanCard(plan, currentPlanId, role) {
  const isCurrent = plan.id === currentPlanId;
  const isUpgrade = getPlanRank(plan.id) > getPlanRank(currentPlanId);
  return `
    <div class="sub-plan-card ${isCurrent ? 'sub-plan-current' : ''} ${plan.id === 'premium' ? 'sub-plan-featured' : ''}"
         style="--plan-color:${plan.color}">
      ${plan.id === 'premium' ? '<div class="sub-plan-popular">✨ Most Popular</div>' : ''}
      <div class="sub-plan-header">
        <div class="sub-plan-name" style="color:${plan.color}">${plan.name}</div>
        <div class="sub-plan-price">
          ${plan.price === 0 ? '<span style="font-size:1.4rem;font-weight:800">Free</span>'
            : `<span style="font-size:1.4rem;font-weight:800">ETB ${plan.price.toLocaleString()}</span>
               <span style="font-size:0.78rem;color:var(--text-muted)">/30 days</span>`}
        </div>
      </div>
      <ul class="sub-plan-features">
        ${plan.features.map(f => `<li><i class="fas fa-check" style="color:${plan.color}"></i> ${f}</li>`).join('')}
      </ul>
      <div class="sub-plan-action">
        ${isCurrent
          ? `<button class="btn btn-secondary btn-full" disabled><i class="fas fa-check-circle"></i> Current Plan</button>`
          : isUpgrade
          ? `<button class="btn btn-primary btn-full" style="background:${plan.color};border-color:${plan.color}"
               onclick="window._subUpgrade('${plan.id}')">
               <i class="fas fa-arrow-up"></i> Upgrade to ${plan.name}
             </button>`
          : `<button class="btn btn-outline btn-full" onclick="window._subUpgrade('${plan.id}')">
               <i class="fas fa-sync-alt"></i> Switch to ${plan.name}
             </button>`}
      </div>
    </div>`;
}

function getPlanRank(planId) {
  return { free: 0, pro: 1, premium: 2 }[planId] || 0;
}

// ─── Upgrade Flow ─────────────────────────────────────────────────────────────
function showUpgradeFlow(planId, role, userData, currentPlanId) {
  const plans = role === 'owner' ? OWNER_PLANS : USER_PLANS;
  const plan = plans[planId];
  if (!plan || plan.price === 0) return;

  window.openModal(`
    <h2 class="modal-title"><i class="fas fa-crown" style="color:${plan.color}"></i> Upgrade to ${plan.name}</h2>
    <div style="background:var(--bg-secondary);border-radius:10px;padding:16px;margin-bottom:16px">
      <div style="font-size:1.2rem;font-weight:700;color:${plan.color};margin-bottom:8px">
        ETB ${plan.price.toLocaleString()} / 30 days
      </div>
      <ul style="list-style:none;font-size:0.85rem">
        ${plan.features.map(f => `<li style="padding:4px 0"><i class="fas fa-check" style="color:var(--success);margin-right:6px"></i>${f}</li>`).join('')}
      </ul>
    </div>

    <!-- Payment Instructions -->
    <div style="background:rgba(124,58,237,0.08);border:1px solid rgba(124,58,237,0.3);border-radius:10px;padding:16px;margin-bottom:16px">
      <div style="font-weight:700;margin-bottom:12px;font-size:0.9rem"><i class="fas fa-info-circle" style="color:var(--accent)"></i> How to Pay</div>
      <div style="font-size:0.85rem;color:var(--text-secondary);margin-bottom:12px">
        Transfer <strong>ETB ${plan.price.toLocaleString()}</strong> using one of these methods, then upload your receipt below.
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <div style="background:var(--bg-card);border-radius:8px;padding:12px">
          <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:6px"><i class="fas fa-university"></i> Bank Transfer</div>
          <div style="font-size:0.88rem;font-weight:600">CBE</div>
          <div style="font-size:0.85rem;color:var(--accent);font-weight:700;letter-spacing:0.05em;cursor:pointer"
               onclick="navigator.clipboard.writeText('${PAYMENT_INFO.bank.account}');showToast('Copied!','success')">
            ${PAYMENT_INFO.bank.account} <i class="fas fa-copy" style="font-size:0.75rem;opacity:0.7"></i>
          </div>
          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">${PAYMENT_INFO.bank.holder}</div>
        </div>
        <div style="background:var(--bg-card);border-radius:8px;padding:12px">
          <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:6px"><i class="fas fa-mobile-alt"></i> Telebirr</div>
          <div style="font-size:0.88rem;font-weight:600">Telebirr</div>
          <div style="font-size:0.85rem;color:var(--info);font-weight:700;cursor:pointer"
               onclick="navigator.clipboard.writeText('${PAYMENT_INFO.telebirr.number}');showToast('Copied!','success')">
            ${PAYMENT_INFO.telebirr.number} <i class="fas fa-copy" style="font-size:0.75rem;opacity:0.7"></i>
          </div>
          <div style="font-size:0.75rem;color:var(--text-muted);margin-top:2px">${PAYMENT_INFO.telebirr.holder}</div>
        </div>
      </div>
    </div>

    <!-- Upload -->
    <div class="form-group">
      <label>Transaction Note / Reference</label>
      <textarea id="sub-pay-note" rows="2" placeholder="e.g. CBE transfer ref: 123456 — ETB ${plan.price.toLocaleString()}"></textarea>
    </div>
    <div class="form-group">
      <label>Upload Receipt Screenshot</label>
      <div class="upload-zone" onclick="document.getElementById('sub-pay-file').click()" id="sub-pay-zone">
        <i class="fas fa-cloud-upload-alt"></i>
        <p>Click to upload screenshot or receipt</p>
      </div>
      <input type="file" id="sub-pay-file" accept="image/*,.pdf" style="display:none" onchange="window._subPayPreview(this)"/>
      <div id="sub-pay-preview"></div>
    </div>
    <div id="sub-pay-err" class="error-msg hidden"></div>
    <div class="btn-row">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-primary" id="sub-pay-btn" onclick="window._subSubmitPayment('${planId}','${plan.price}','${role}','${userData.uid}','${(userData.name||'').replace(/'/g,"\\'")}')">
        <i class="fas fa-paper-plane"></i> Submit to Admin
      </button>
    </div>`);

  window._subPayPreview = (input) => {
    const file = input.files[0]; if (!file) return;
    document.getElementById('sub-pay-zone').innerHTML =
      `<i class="fas fa-check-circle" style="color:var(--success)"></i><p>${file.name}</p>`;
    if (file.type.startsWith('image/')) {
      const r = new FileReader();
      r.onload = e => {
        document.getElementById('sub-pay-preview').innerHTML =
          `<img src="${e.target.result}" style="max-width:100%;max-height:160px;border-radius:8px;margin-top:8px"/>`;
      };
      r.readAsDataURL(file);
    }
  };

  window._subSubmitPayment = async (planId, price, role, uid, name) => {
    const note = document.getElementById('sub-pay-note').value.trim();
    const fileInput = document.getElementById('sub-pay-file');
    const btn = document.getElementById('sub-pay-btn');
    const errEl = document.getElementById('sub-pay-err');
    if (!note && !fileInput.files[0]) {
      errEl.textContent = 'Please add a note or upload a receipt screenshot';
      errEl.classList.remove('hidden'); return;
    }
    btn.disabled = true; btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Submitting...';
    try {
      let receiptUrl = '';
      if (fileInput.files[0]) {
        receiptUrl = await uploadFileToCloudinary(fileInput.files[0], 'gymflow/subscriptions');
      }
      await addDoc(collection(db, 'subscriptionPayments'), {
        userId: uid, userName: name, role, planId,
        amount: Number(price), note, receiptUrl,
        status: 'pending', createdAt: serverTimestamp()
      });
      closeModal();
      showToast('Payment submitted! Admin will review and activate your plan shortly.', 'success', 5000);
    } catch(e) {
      btn.disabled = false; btn.innerHTML = '<i class="fas fa-paper-plane"></i> Submit to Admin';
      errEl.textContent = 'Error: ' + e.message; errEl.classList.remove('hidden');
    }
  };
}
