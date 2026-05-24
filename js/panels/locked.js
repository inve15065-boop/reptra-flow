// Locked feature overlay — shown when user/owner hits plan limit
import { OWNER_PLANS, USER_PLANS, planBadge } from '../plans.js';

/**
 * Show a locked feature screen inside page-container
 * @param {string} reason - 'limit' | 'ai' | 'daily_limit' | 'total_limit'
 * @param {string} feature - e.g. 'members', 'staff', 'AI assistant'
 * @param {string} role - 'owner' | 'user'
 * @param {string} currentPlanId - current plan
 * @param {Function} onBack - callback for back button
 */
export function showLockedScreen(reason, feature, role, currentPlanId, onBack) {
  const container = document.getElementById('page-container');
  if (!container) return;

  const plans = role === 'owner' ? OWNER_PLANS : USER_PLANS;
  const currentPlan = plans[currentPlanId] || plans.free;

  // Find the next plan that unlocks this feature
  const planOrder = ['free','pro','premium'];
  const nextPlanId = planOrder.find(pid => {
    const p = plans[pid];
    if (!p) return false;
    if (getPlanRank(pid) <= getPlanRank(currentPlanId)) return false;
    if (feature === 'ai' && p.limits.ai !== false) return true;
    if (feature === 'members' && p.limits.members > (plans[currentPlanId]?.limits?.members || 0)) return true;
    if (feature === 'staff' && p.limits.staff > (plans[currentPlanId]?.limits?.staff || 0)) return true;
    if (feature === 'equipment' && p.limits.equipment > (plans[currentPlanId]?.limits?.equipment || 0)) return true;
    if (['aiQuestions','planGenerations'].includes(feature)) return true;
    return p.price > (currentPlan.price || 0);
  });
  const nextPlan = nextPlanId ? plans[nextPlanId] : null;

  const msgs = {
    limit: { icon: 'fa-lock', title: 'Limit Reached', color: 'var(--warning)',
      desc: `You have reached the maximum for <strong>${feature}</strong> on your ${currentPlan.name}.` },
    ai: { icon: 'fa-robot', title: 'AI Locked', color: 'var(--accent)',
      desc: 'The AI assistant is not available on your current plan.' },
    daily_limit: { icon: 'fa-moon', title: 'Daily Limit Reached', color: 'var(--info)',
      desc: `You have used all your AI questions for today. Come back tomorrow!` },
    total_limit: { icon: 'fa-lock', title: 'Usage Limit Reached', color: 'var(--warning)',
      desc: 'You have used all available AI questions on your current plan.' },
    plan_limit: { icon: 'fa-file-alt', title: 'Plan Generation Limit', color: 'var(--accent)',
      desc: 'You have reached your plan generation limit for today. Come back tomorrow!' },
    expired: { icon: 'fa-calendar-times', title: 'Subscription Expired', color: 'var(--danger)',
      desc: 'Your subscription has expired. Renew to continue using this feature.' }
  };

  const msg = msgs[reason] || msgs.limit;

  container.innerHTML = `
    <div style="max-width:520px;margin:60px auto;text-align:center;padding:20px">
      <div style="width:80px;height:80px;border-radius:50%;background:${msg.color}22;
                  display:flex;align-items:center;justify-content:center;margin:0 auto 20px;
                  border:2px solid ${msg.color}44">
        <i class="fas ${msg.icon}" style="font-size:2rem;color:${msg.color}"></i>
      </div>
      <h2 style="font-size:1.4rem;font-weight:800;margin-bottom:10px">${msg.title}</h2>
      <p style="color:var(--text-secondary);margin-bottom:24px;line-height:1.6">${msg.desc}</p>

      ${nextPlan ? `
        <div style="background:var(--bg-card);border:1px solid ${nextPlan.color}44;border-radius:12px;padding:20px;margin-bottom:24px;text-align:left">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
            <span style="font-weight:700;color:${nextPlan.color}">${nextPlan.name}</span>
            <span style="font-weight:800;color:${nextPlan.color}">
              ${nextPlan.price === 0 ? 'Free' : 'ETB ' + nextPlan.price.toLocaleString() + '/30d'}
            </span>
          </div>
          <ul style="list-style:none;font-size:0.85rem">
            ${nextPlan.features.slice(0,4).map(f=>`<li style="padding:3px 0"><i class="fas fa-check" style="color:var(--success);margin-right:6px"></i>${f}</li>`).join('')}
          </ul>
        </div>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          <button class="btn btn-outline" onclick="(${onBack.toString()})()">
            <i class="fas fa-arrow-left"></i> Back to Dashboard
          </button>
          <button class="btn btn-primary" style="background:${nextPlan.color};border-color:${nextPlan.color}"
            onclick="window.navigateTo('subscription')">
            <i class="fas fa-crown"></i> View Plans
          </button>
        </div>` : `
        <div style="display:flex;gap:10px;justify-content:center">
          <button class="btn btn-outline" onclick="(${onBack.toString()})()">
            <i class="fas fa-arrow-left"></i> Back to Dashboard
          </button>
          <button class="btn btn-primary" onclick="window.navigateTo('subscription')">
            <i class="fas fa-crown"></i> View Subscription
          </button>
        </div>`}
    </div>`;
}

function getPlanRank(planId) {
  return { free: 0, pro: 1, premium: 2 }[planId] || 0;
}

// ─── Toast-style lock notification (non-blocking) ─────────────────────────────
export function showLockToast(feature, role, currentPlanId) {
  const plans = role === 'owner' ? OWNER_PLANS : USER_PLANS;
  const plan = plans[currentPlanId] || plans.free;
  window.showToast?.(`${feature} limit reached on ${plan.name}. <a href="#" onclick="navigateTo('subscription')" style="color:#fff;text-decoration:underline">Upgrade</a>`, 'warning', 5000);
}
