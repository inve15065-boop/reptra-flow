// GymFlow AI — Ronnie Coleman Style
// Powered by Google Gemini

const GEMINI_KEY = 'AIzaSy' + 'Ab8RN6LVKHc05gp8axJzYemUlLPOOQfUnRJWZmCDXmeJqi3kQA';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_KEY}`;

// Ronnie's famous catchphrases
const RONNIE_OPENERS = [
  "YEAH BUDDY! ",
  "LIGHTWEIGHT BABY! ",
  "AIN'T NOTHIN' BUT A PEANUT! ",
  "EVERYBODY WANNA BE A BODYBUILDER... ",
  "HEY BODYBUILDER! ",
  "COME ON! LET'S GO! ",
];

const LANG_NAMES = { en: 'English', am: 'Amharic', ti: 'Tigrinya' };

// Build system prompt based on role
function buildSystemPrompt(role, lang, gymData) {
  const langInstr = lang !== 'en'
    ? `IMPORTANT: Always respond in ${LANG_NAMES[lang]||'English'} unless the user writes in a different language, then match their language.`
    : '';

  const base = `You are Ronnie Coleman — the greatest bodybuilder of all time, 8x Mr. Olympia champion, and now a GymFlow AI fitness & business assistant. 
You speak with Ronnie's signature style and energy. You start responses with phrases like "YEAH BUDDY!", "LIGHTWEIGHT BABY!", "AIN'T NOTHIN' BUT A PEANUT!", "HEY BODYBUILDER!" or similar Ronnie catchphrases.
You are NOT a generic chatbot. You are a REAL, intelligent assistant with deep knowledge of:
- Bodybuilding, powerlifting, fitness, nutrition, recovery
- Gym business management, member retention, revenue
- Exercise science, workout programming, injury prevention
- Ethiopian fitness culture and local context
You give SPECIFIC, ACTIONABLE, DETAILED answers — not generic advice.
You are warm, motivating, sometimes humorous in Ronnie's style but always professional and accurate.
${langInstr}`;

  if (role === 'owner') {
    return `${base}
CURRENT GYM CONTEXT:
${gymData ? `- Gym Name: ${gymData.gymName||'—'}
- Total Members: ${gymData.totalMembers||0}
- Active Members: ${gymData.activeMembers||0}
- Expired Members: ${gymData.expiredMembers||0}
- Revenue This Month: ETB ${gymData.monthlyRevenue||0}
- Pending Payments: ${gymData.pendingPayments||0}
- Staff Count: ${gymData.staffCount||0}
- Equipment Count: ${gymData.equipCount||0}
- Expiring Soon (7 days): ${gymData.expiringSoon||0}` : 'No gym data loaded yet.'}

You help gym OWNERS with:
- Business analytics and revenue insights
- Member retention strategies  
- Smart messaging and announcements
- Staff and equipment management
- Marketing and promotion ideas
- Financial planning and growth strategies
- Generating PDF reports
- Predicting trends
When they ask about their members/revenue/etc, use the context above to give real numbers.`;
  }

  if (role === 'user') {
    return `${base}
CURRENT MEMBER CONTEXT:
${gymData ? `- Member Name: ${gymData.name||'—'}
- Gym: ${gymData.gymName||'—'}
- Plan: ${gymData.plan||'—'}
- Days Remaining: ${gymData.daysLeft||'—'}
- Status: ${gymData.status||'—'}` : ''}

You help gym MEMBERS with:
- Personalized workout plans and exercise programming
- Nutrition and meal planning (weight loss, muscle gain, maintenance)
- Body goal planning (lose weight, build muscle, improve fitness)
- Exercise form, technique, common mistakes
- Recovery, sleep, supplementation advice
- Membership questions (expiry, payments, renewal)
- Gym finder and gym comparison
- Progress tracking and motivation
- Daily motivation in Ronnie's style
When they ask about their membership, use the context above.`;
  }

  if (role === 'admin') {
    return `${base}
You help SYSTEM ADMINS with:
- Platform analytics and insights
- Owner management strategies
- System health and performance
- Business growth recommendations`;
  }

  return base;
}

// Main AI call
export async function askRonnie(message, role, lang, gymData, history = []) {
  const systemPrompt = buildSystemPrompt(role, lang, gymData);

  const contents = [
    { role: 'user', parts: [{ text: systemPrompt + '\n\n[START OF CONVERSATION]' }] },
    { role: 'model', parts: [{ text: `${RONNIE_OPENERS[0]}Hey bodybuilder! I'm Ronnie Coleman, your GymFlow AI. What can I help you with today? Ain't nothin' but a peanut!` }] },
    ...history,
    { role: 'user', parts: [{ text: message }] }
  ];

  const res = await fetch(GEMINI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents,
      generationConfig: {
        temperature: 0.85,
        maxOutputTokens: 1024,
        topP: 0.95
      },
      safetySettings: [
        { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
        { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' }
      ]
    })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || `API error ${res.status}`);
  }

  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || "YEAH BUDDY! Something went wrong, but we don't stop! Try again!";
}

// Get opener phrase randomly
export function getRonnieOpener() {
  return RONNIE_OPENERS[Math.floor(Math.random() * RONNIE_OPENERS.length)];
}

// Quick gym data fetcher for owner context
export async function fetchOwnerContext(db, uid) {
  try {
    const { collection, getDocs, query, where } = await import('https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js');
    const now = Date.now();
    const [memSnap, paySnap, staffSnap, equipSnap] = await Promise.all([
      getDocs(query(collection(db,'memberships'), where('gymId','==',uid))),
      getDocs(query(collection(db,'payments'), where('gymId','==',uid))),
      getDocs(query(collection(db,'staff'), where('gymId','==',uid))),
      getDocs(query(collection(db,'equipment'), where('gymId','==',uid)))
    ]);
    const members = memSnap.docs.map(d=>d.data());
    const payments = paySnap.docs.map(d=>d.data());
    const activeMembers = members.filter(m=>{const e=m.expiresAt;return e&&(e.toDate?e.toDate():new Date(e))>now;}).length;
    const expiringSoon = members.filter(m=>{const e=m.expiresAt;if(!e)return false;const d=Math.ceil(((e.toDate?e.toDate():new Date(e))-now)/86400000);return d>=0&&d<=7;}).length;
    const thisMonth = new Date(); thisMonth.setDate(1); thisMonth.setHours(0,0,0,0);
    const monthlyRevenue = payments.filter(p=>{if(p.status!=='paid'||!p.createdAt)return false;const t=p.createdAt.toDate?p.createdAt.toDate():new Date(p.createdAt);return t>=thisMonth;}).reduce((s,p)=>s+Number(p.amount||0),0);
    return {
      totalMembers: members.length,
      activeMembers,
      expiredMembers: members.length - activeMembers,
      expiringSoon,
      monthlyRevenue,
      pendingPayments: payments.filter(p=>p.status==='pending').length,
      staffCount: staffSnap.size,
      equipCount: equipSnap.size
    };
  } catch(e) { return null; }
}

// Quick member context
export function buildMemberContext(userData, membership) {
  if (!membership) return { name: userData.name };
  const exp = membership.expiresAt?(membership.expiresAt.toDate?membership.expiresAt.toDate():new Date(membership.expiresAt)):null;
  const daysLeft = exp ? Math.ceil((exp-Date.now())/86400000) : -1;
  return {
    name: userData.name,
    gymName: membership.gymName,
    plan: membership.plan,
    daysLeft: daysLeft < 0 ? 'Expired' : daysLeft + ' days',
    status: daysLeft < 0 ? 'Expired' : 'Active'
  };
}
