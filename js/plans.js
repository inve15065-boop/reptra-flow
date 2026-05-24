// GymFlow Subscription Plans — Definitions & Enforcement

export const OWNER_PLANS = {
  free: {
    id: 'free', name: 'Free Plan', price: 0, currency: 'ETB',
    color: '#6b7280', badge: 'FREE',
    limits: { members: 10, equipment: 15, staff: 1, ai: false },
    features: [
      '10 members max',
      '15 equipment max',
      '1 staff account',
      'Basic payments',
      'Basic announcements',
      'No AI assistant'
    ]
  },
  pro: {
    id: 'pro', name: 'Pro Plan', price: 2500, currency: 'ETB',
    color: '#3b82f6', badge: 'PRO',
    limits: { members: 50, equipment: 100, staff: 4, ai: false },
    features: [
      '50 members max',
      '100 equipment max',
      '4 staff accounts',
      'Full payment system',
      'Announcements & inbox',
      'Export PDF reports',
      'No AI assistant'
    ]
  },
  premium: {
    id: 'premium', name: 'Premium Plan', price: 5000, currency: 'ETB',
    color: '#7c3aed', badge: 'PREMIUM',
    limits: { members: Infinity, equipment: Infinity, staff: Infinity, ai: 50 },
    features: [
      'Unlimited members',
      'Unlimited equipment',
      'Unlimited staff accounts',
      'All Pro features',
      'AI Assistant — 50 questions/day',
      'Priority support'
    ]
  }
};

export const USER_PLANS = {
  free: {
    id: 'free', name: 'Free Plan', price: 0, currency: 'ETB',
    color: '#6b7280', badge: 'FREE',
    limits: { aiQuestions: 10, planGenerations: 1, aiPerDay: false, expireDays: null },
    features: [
      '10 AI questions total',
      '1 plan generation total',
      'Usage bar shown',
      'Basic gym discovery',
      'No expiry — usage based'
    ]
  },
  pro: {
    id: 'pro', name: 'Pro Plan', price: 300, currency: 'ETB',
    color: '#3b82f6', badge: 'PRO',
    limits: { aiQuestions: 200, planGenerations: 5, aiPerDay: false, expireDays: 30 },
    features: [
      '200 AI questions total',
      '5 plan generations',
      '30-day validity',
      'Expires if unused after 30 days',
      'Full gym discovery',
      'Progress tracking'
    ]
  },
  premium: {
    id: 'premium', name: 'Premium Plan', price: 1000, currency: 'ETB',
    color: '#7c3aed', badge: 'PREMIUM',
    limits: { aiQuestions: 100, planGenerations: 2, aiPerDay: true, expireDays: 30, idleExpireDays: 3 },
    features: [
      '100 AI questions/day',
      '2 plan generations/day',
      '30-day validity (or 3 days idle)',
      'All Pro features',
      'Priority AI responses'
    ]
  }
};

// Payment details
export const PAYMENT_INFO = {
  bank: { name: 'Commercial Bank of Ethiopia (CBE)', account: '1000720015777', holder: 'GymFlow (reptra-flow)' },
  telebirr: { number: '0988460167', holder: 'GymFlow (reptra-flow)' }
};

// ─── Check owner feature access ───────────────────────────────────────────────
export function checkOwnerLimit(userData, feature, currentCount) {
  const planId = userData.subscriptionPlan || 'free';
  const plan = OWNER_PLANS[planId] || OWNER_PLANS.free;
  const limit = plan.limits[feature];
  if (limit === false) return { allowed: false, reason: 'ai', plan };
  if (limit === Infinity) return { allowed: true, plan };
  if (currentCount >= limit) return { allowed: false, reason: 'limit', limit, plan };
  return { allowed: true, plan };
}

// ─── Check user AI access ──────────────────────────────────────────────────────
export function checkUserAIAccess(userData) {
  const planId = userData.subscriptionPlan || 'free';
  const plan = USER_PLANS[planId] || USER_PLANS.free;
  const usage = userData.aiUsage || {};
  const today = new Date().toISOString().split('T')[0];

  if (plan.limits.aiPerDay) {
    const todayCount = usage[today] || 0;
    if (todayCount >= plan.limits.aiQuestions) {
      return { allowed: false, reason: 'daily_limit', resetAt: 'tomorrow', plan };
    }
  } else {
    const totalUsed = userData.aiTotalUsed || 0;
    if (totalUsed >= plan.limits.aiQuestions) {
      return { allowed: false, reason: 'total_limit', plan };
    }
  }
  return { allowed: true, plan };
}

// ─── Check user plan generator access ─────────────────────────────────────────
export function checkUserPlanAccess(userData) {
  const planId = userData.subscriptionPlan || 'free';
  const plan = USER_PLANS[planId] || USER_PLANS.free;
  const today = new Date().toISOString().split('T')[0];

  if (plan.id === 'premium') {
    const todayPlans = userData.planGenToday?.[today] || 0;
    if (todayPlans >= plan.limits.planGenerations) {
      return { allowed: false, reason: 'daily_limit', plan };
    }
  } else {
    const totalPlans = userData.totalPlansGenerated || 0;
    if (totalPlans >= plan.limits.planGenerations) {
      return { allowed: false, reason: 'total_limit', plan };
    }
  }
  return { allowed: true, plan };
}

// ─── Check subscription expiry ────────────────────────────────────────────────
export function isSubscriptionActive(userData, role) {
  const planId = userData.subscriptionPlan || 'free';
  if (planId === 'free') return true; // free never expires

  const plans = role === 'owner' ? OWNER_PLANS : USER_PLANS;
  const plan = plans[planId];
  if (!plan) return false;

  const expiry = userData.subscriptionExpiresAt;
  if (!expiry) return false;
  const expDate = expiry.toDate ? expiry.toDate() : new Date(expiry);
  return expDate > new Date();
}

// ─── Get days left in subscription ────────────────────────────────────────────
export function getSubscriptionDaysLeft(userData) {
  const expiry = userData.subscriptionExpiresAt;
  if (!expiry) return -1;
  const expDate = expiry.toDate ? expiry.toDate() : new Date(expiry);
  return Math.ceil((expDate - Date.now()) / 86400000);
}

// ─── Get cycle progress (0-100%) for 30-day bar ───────────────────────────────
export function getSubscriptionProgress(userData) {
  const start = userData.subscriptionStartAt;
  const expiry = userData.subscriptionExpiresAt;
  if (!start || !expiry) return 0;
  const startDate = start.toDate ? start.toDate() : new Date(start);
  const expDate = expiry.toDate ? expiry.toDate() : new Date(expiry);
  const total = expDate - startDate;
  const elapsed = Date.now() - startDate;
  return Math.min(100, Math.max(0, Math.round((elapsed / total) * 100)));
}

// ─── Format plan badge HTML ────────────────────────────────────────────────────
export function planBadge(planId, role = 'owner') {
  const plans = role === 'owner' ? OWNER_PLANS : USER_PLANS;
  const plan = plans[planId] || plans.free;
  return `<span style="background:${plan.color}22;color:${plan.color};border:1px solid ${plan.color}44;border-radius:20px;padding:2px 10px;font-size:0.72rem;font-weight:700">${plan.badge}</span>`;
}
