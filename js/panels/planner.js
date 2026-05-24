// AI Planner Panel — imports and renders inside user panel container
import { db } from '../firebase-config.js';
import {
  doc, getDoc, setDoc, addDoc, updateDoc,
  collection, getDocs, query, where, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { uploadToCloudinary } from '../cloudinary.js';
import { showToast, formatDate, emptyState } from '../ui.js';
import { generateWorkoutPlan, generateNutritionPlan, generateWeeklyAdjustment } from '../planner.js';

const container = () => document.getElementById('page-container');

// ─── Main entry ───────────────────────────────────────────────────────────────
export async function renderPlanner(userData) {
  container().innerHTML = `<div class="loading-spinner"><i class="fas fa-spinner fa-spin"></i><span>Loading Planner...</span></div>`;
  try {
    // Load saved profile + plans
    const profileSnap = await getDoc(doc(db,'plannerProfiles',userData.uid));
    const profile = profileSnap.exists() ? profileSnap.data() : null;

    const plansSnap = await getDocs(query(
      collection(db,'plannerPlans'),
      where('userId','==',userData.uid),
      orderBy('createdAt','desc')
    ));
    const plans = plansSnap.docs.map(d=>({id:d.id,...d.data()}));
    const latestWorkout = plans.find(p=>p.type==='workout');
    const latestNutrition = plans.find(p=>p.type==='nutrition');

    // Load progress logs
    const progressSnap = await getDocs(query(
      collection(db,'progressLogs'),
      where('userId','==',userData.uid),
      orderBy('logDate','desc')
    ));
    const progressLogs = progressSnap.docs.map(d=>({id:d.id,...d.data()}));

    container().innerHTML = `
      <div class="page-header">
        <h1 class="page-title"><i class="fas fa-brain"></i> AI Fitness Planner</h1>
        <span class="badge badge-info" style="font-size:0.78rem">Powered by Gemini AI</span>
      </div>

      <!-- Tab nav -->
      <div class="tab-nav" style="margin-bottom:0">
        <button class="tab-btn active" onclick="window._planTab('setup',this)"><i class="fas fa-user-cog"></i> Setup</button>
        <button class="tab-btn" onclick="window._planTab('workout',this)"><i class="fas fa-dumbbell"></i> Workout Plan</button>
        <button class="tab-btn" onclick="window._planTab('nutrition',this)"><i class="fas fa-apple-alt"></i> Nutrition Plan</button>
        <button class="tab-btn" onclick="window._planTab('progress',this)"><i class="fas fa-chart-line"></i> Progress</button>
      </div>

      <!-- SETUP TAB -->
      <div id="plan-setup" class="planner-tab-content">
        ${renderSetupForm(profile, userData)}
      </div>

      <!-- WORKOUT TAB -->
      <div id="plan-workout" class="planner-tab-content hidden">
        ${latestWorkout ? renderPlanDisplay(latestWorkout, 'workout') : renderEmptyPlanState('workout')}
      </div>

      <!-- NUTRITION TAB -->
      <div id="plan-nutrition" class="planner-tab-content hidden">
        ${latestNutrition ? renderPlanDisplay(latestNutrition, 'nutrition') : renderEmptyPlanState('nutrition')}
      </div>

      <!-- PROGRESS TAB -->
      <div id="plan-progress" class="planner-tab-content hidden">
        ${renderProgressSection(progressLogs, profile)}
      </div>`;

    // Tab switcher
    window._planTab = (tab, btn) => {
      document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.planner-tab-content').forEach(el=>el.classList.add('hidden'));
      document.getElementById(`plan-${tab}`)?.classList.remove('hidden');
    };

    // Focus area checkboxes
    window._planToggleFocus = (val) => {
      const btn = document.querySelector(`[data-focus="${val}"]`);
      btn?.classList.toggle('focus-active');
    };

    // Equipment checkboxes
    window._planToggleEquip = (val) => {
      const btn = document.querySelector(`[data-equip="${val}"]`);
      btn?.classList.toggle('equip-active');
    };

    // Save profile
    window._planSaveProfile = async () => {
      const p = collectProfileForm();
      if (!p.name || !p.age || !p.height || !p.weight) {
        showToast('Please fill in all required fields','error'); return;
      }
      await setDoc(doc(db,'plannerProfiles',userData.uid), {...p, userId:userData.uid, updatedAt:serverTimestamp()});
      showToast('Profile saved!','success');
    };

    // Generate workout plan
    window._planGenerateWorkout = async () => {
      const p = collectProfileForm();
      if (!p.name||!p.age||!p.height||!p.weight) { showToast('Fill in your profile first','error'); return; }
      const btn = document.getElementById('gen-workout-btn');
      btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Generating...';
      const wTab = document.querySelector('[onclick="_planTab(\'workout\',this)"]') ||
                   document.querySelectorAll('.tab-btn')[1];
      try {
        await setDoc(doc(db,'plannerProfiles',userData.uid),{...p,userId:userData.uid,updatedAt:serverTimestamp()});
        const planText = await generateWorkoutPlan(p);
        await addDoc(collection(db,'plannerPlans'),{
          userId:userData.uid, type:'workout', content:planText,
          profile:p, createdAt:serverTimestamp()
        });
        showToast('Workout plan generated!','success');
        renderPlanner(userData);
        setTimeout(()=>{
          document.querySelectorAll('.tab-btn')[1]?.click();
        },300);
      } catch(e) {
        showToast('Error: '+e.message,'error');
        btn.disabled=false; btn.innerHTML='<i class="fas fa-dumbbell"></i> Generate Workout Plan';
      }
    };

    // Generate nutrition plan
    window._planGenerateNutrition = async () => {
      const p = collectProfileForm();
      if (!p.name||!p.age||!p.height||!p.weight) { showToast('Fill in your profile first','error'); return; }
      const btn = document.getElementById('gen-nutrition-btn');
      btn.disabled=true; btn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Generating...';
      try {
        await setDoc(doc(db,'plannerProfiles',userData.uid),{...p,userId:userData.uid,updatedAt:serverTimestamp()});
        const planText = await generateNutritionPlan(p);
        await addDoc(collection(db,'plannerPlans'),{
          userId:userData.uid, type:'nutrition', content:planText,
          profile:p, createdAt:serverTimestamp()
        });
        showToast('Nutrition plan generated!','success');
        renderPlanner(userData);
        setTimeout(()=>{
          document.querySelectorAll('.tab-btn')[2]?.click();
        },300);
      } catch(e) {
        showToast('Error: '+e.message,'error');
        btn.disabled=false; btn.innerHTML='<i class="fas fa-apple-alt"></i> Generate Nutrition Plan';
      }
    };

    // Log progress
    window._planLogProgress = async () => {
      const weight = parseFloat(document.getElementById('log-weight')?.value)||0;
      const bodyFat = parseFloat(document.getElementById('log-bf')?.value)||0;
      const waist = parseFloat(document.getElementById('log-waist')?.value)||0;
      const chest = parseFloat(document.getElementById('log-chest')?.value)||0;
      const arm = parseFloat(document.getElementById('log-arm')?.value)||0;
      const thigh = parseFloat(document.getElementById('log-thigh')?.value)||0;
      const energy = parseInt(document.getElementById('log-energy')?.value)||3;
      const notes = document.getElementById('log-notes')?.value.trim()||'';
      const workoutsCompleted = parseInt(document.getElementById('log-workouts')?.value)||0;

      if (!weight) { showToast('Enter your current weight','error'); return; }

      // Photo uploads
      let photos = {};
      const photoBtn = document.getElementById('log-photo-btn');
      if (photoBtn) photoBtn.disabled = true;

      for (const view of ['front','side','back']) {
        const input = document.getElementById(`log-photo-${view}`);
        if (input?.files[0]) {
          try {
            photos[view] = await uploadToCloudinary(input.files[0], `gymflow/progress/${userData.uid}`);
          } catch(e) {}
        }
      }

      await addDoc(collection(db,'progressLogs'),{
        userId:userData.uid, weight, bodyFat, waist, chest, arm, thigh,
        energy, notes, workoutsCompleted, photos,
        logDate: serverTimestamp(), createdAt: serverTimestamp()
      });

      // AI weekly adjustment if enough logs
      const allLogs = [...progressLogs];
      if (allLogs.length >= 1 && profile) {
        const startWeight = allLogs[allLogs.length-1]?.weight || weight;
        try {
          const adjustBtn = document.getElementById('log-adjust-btn');
          if (adjustBtn) { adjustBtn.disabled=true; adjustBtn.innerHTML='<i class="fas fa-spinner fa-spin"></i> Analyzing...'; }
          const adjustment = await generateWeeklyAdjustment(profile, {
            startWeight, currentWeight:weight,
            currentCalories: profile.targetCalories||2000,
            currentVolume: `${profile.daysPerWeek} days/week`,
            workoutsCompleted, workoutsPlanned: profile.daysPerWeek||3,
            energyLevel: energy, painNotes: notes
          });
          await addDoc(collection(db,'plannerPlans'),{
            userId:userData.uid, type:'adjustment', content:adjustment,
            createdAt:serverTimestamp()
          });
          showToast('Progress logged + AI adjustment ready!','success');
        } catch(e) {
          showToast('Progress logged!','success');
        }
      } else {
        showToast('Progress logged!','success');
      }
      renderPlanner(userData);
      setTimeout(()=>{ document.querySelectorAll('.tab-btn')[3]?.click(); },300);
    };

    // Regenerate plan
    window._planRegenerate = async (type) => {
      if (type==='workout') await window._planGenerateWorkout();
      else await window._planGenerateNutrition();
    };

    // Pre-fill profile if exists
    if (profile) prefillProfileForm(profile);

    // Build progress chart if logs exist
    if (progressLogs.length > 1) {
      requestAnimationFrame(() => buildProgressCharts(progressLogs));
    }

  } catch(e) {
    container().innerHTML = `<div class="error-msg">Failed to load planner: ${e.message}</div>`;
  }
}

// ─── Setup Form HTML ──────────────────────────────────────────────────────────
function renderSetupForm(profile, userData) {
  const p = profile || {};
  return `
    <div class="planner-setup-grid">

      <!-- Left: Profile + Workout -->
      <div>
        <div class="card" style="margin-bottom:16px">
          <div class="card-header"><span class="card-title"><i class="fas fa-user"></i> Personal Information</span></div>
          <div class="form-row">
            <div class="form-group"><label>Full Name *</label><input id="pl-name" type="text" value="${p.name||userData.name||''}"/></div>
            <div class="form-group"><label>Age *</label><input id="pl-age" type="number" min="10" max="100" value="${p.age||''}"/></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Gender</label>
              <select id="pl-gender">
                <option value="Male" ${p.gender==='Male'?'selected':''}>Male</option>
                <option value="Female" ${p.gender==='Female'?'selected':''}>Female</option>
                <option value="Other" ${p.gender==='Other'?'selected':''}>Other</option>
              </select>
            </div>
            <div class="form-group"><label>Height (cm) *</label><input id="pl-height" type="number" min="100" max="250" value="${p.height||''}"/></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Weight (kg) *</label><input id="pl-weight" type="number" min="30" max="300" value="${p.weight||''}"/></div>
            <div class="form-group"><label>Experience Level</label>
              <select id="pl-exp">
                <option value="Beginner" ${p.experience==='Beginner'?'selected':''}>Beginner</option>
                <option value="Intermediate" ${p.experience==='Intermediate'?'selected':''}>Intermediate</option>
                <option value="Advanced" ${p.experience==='Advanced'?'selected':''}>Advanced</option>
              </select>
            </div>
          </div>
        </div>

        <div class="card" style="margin-bottom:16px">
          <div class="card-header"><span class="card-title"><i class="fas fa-dumbbell"></i> Workout Settings</span></div>
          <div class="form-group"><label>Fitness Goal</label>
            <select id="pl-goal">
              ${['Lose Weight','Burn Fat','Build Muscle','Gain Weight','Increase Strength','Improve Endurance','General Fitness','Athletic Performance'].map(g=>`<option value="${g}" ${p.goal===g?'selected':''}>${g}</option>`).join('')}
            </select>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Training Location</label>
              <select id="pl-location">
                <option value="Gym" ${p.location==='Gym'?'selected':''}>Gym</option>
                <option value="Home" ${p.location==='Home'?'selected':''}>Home</option>
                <option value="Both" ${p.location==='Both'?'selected':''}>Both</option>
              </select>
            </div>
            <div class="form-group"><label>Days Per Week</label>
              <select id="pl-days">
                ${[1,2,3,4,5,6,7].map(d=>`<option value="${d}" ${p.daysPerWeek==d?'selected':''}>${d} day${d>1?'s':''}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Session Duration</label>
              <select id="pl-duration">
                ${['15 minutes','30 minutes','45 minutes','60 minutes','90+ minutes'].map(d=>`<option value="${d}" ${p.duration===d?'selected':''}>${d}</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Workout Style</label>
              <select id="pl-style">
                ${['Bodybuilding','Powerlifting','Strength Training','CrossFit','HIIT','Functional Fitness','Calisthenics'].map(s=>`<option value="${s}" ${p.style===s?'selected':''}>${s}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-group"><label>Focus Areas (tap to select)</label>
            <div class="focus-area-grid">
              ${['Chest','Back','Shoulders','Arms','Legs','Glutes','Core','Full Body'].map(area=>`
                <button type="button" class="focus-btn ${(p.focusAreas||[]).includes(area)?'focus-active':''}" data-focus="${area}" onclick="window._planToggleFocus('${area}')">${area}</button>
              `).join('')}
            </div>
          </div>
          <div class="form-group"><label>Available Equipment</label>
            <div class="equip-grid">
              ${['Dumbbells','Barbell','Bench','Resistance Bands','Pull-up Bar','Treadmill','Kettlebells','Cable Machine','Full Gym','No Equipment'].map(eq=>`
                <button type="button" class="equip-btn ${(p.equipment||[]).includes(eq)?'equip-active':''}" data-equip="${eq}" onclick="window._planToggleEquip('${eq}')">${eq}</button>
              `).join('')}
            </div>
          </div>
          <div class="form-group"><label>Injuries / Physical Limitations</label>
            <input id="pl-injuries" type="text" value="${p.injuries||''}" placeholder="e.g. Back pain, Knee pain, Shoulder issues..."/>
          </div>
        </div>
      </div>

      <!-- Right: Nutrition -->
      <div>
        <div class="card" style="margin-bottom:16px">
          <div class="card-header"><span class="card-title"><i class="fas fa-apple-alt"></i> Nutrition Settings</span></div>
          <div class="form-group"><label>Nutrition Goal</label>
            <select id="pl-nutgoal">
              ${['Fat Loss','Muscle Gain','Weight Gain','Maintenance'].map(g=>`<option value="${g}" ${p.nutritionGoal===g?'selected':''}>${g}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Activity Level</label>
            <select id="pl-activity">
              ${['Sedentary','Lightly Active','Moderately Active','Very Active','Athlete'].map(a=>`<option value="${a}" ${p.activityLevel===a?'selected':''}>${a}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Dietary Preference</label>
            <select id="pl-diet">
              ${['No Preference','Vegetarian','Vegan','Halal','Keto','Low Carb','High Protein'].map(d=>`<option value="${d}" ${p.dietaryPref===d?'selected':''}>${d}</option>`).join('')}
            </select>
          </div>
          <div class="form-group"><label>Allergies</label>
            <div class="focus-area-grid">
              ${['Nuts','Milk','Eggs','Seafood','Gluten','None'].map(a=>`
                <button type="button" class="focus-btn ${(p.allergies||[]).includes(a)?'focus-active':''}" data-focus="allergy-${a}" onclick="document.querySelector('[data-focus=\\"allergy-${a}\\"]').classList.toggle('focus-active')">${a}</button>
              `).join('')}
            </div>
          </div>
          <div class="form-row">
            <div class="form-group"><label>Meals Per Day</label>
              <select id="pl-meals">
                ${['2','3','4','5','6+'].map(m=>`<option value="${m}" ${p.mealsPerDay===m?'selected':''}>${m} meals</option>`).join('')}
              </select>
            </div>
            <div class="form-group"><label>Budget</label>
              <select id="pl-budget">
                ${['Low','Medium','High'].map(b=>`<option value="${b}" ${p.budget===b?'selected':''}>${b}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="form-group"><label>Foods You Like</label>
            <input id="pl-likes" type="text" value="${p.foodLikes||''}" placeholder="e.g. Injera, Eggs, Chicken, Rice..."/></div>
          <div class="form-group"><label>Foods You Dislike</label>
            <input id="pl-dislikes" type="text" value="${p.foodDislikes||''}" placeholder="e.g. Fish, Liver..."/></div>
        </div>

        <!-- Action Buttons -->
        <div class="card">
          <div class="card-header"><span class="card-title"><i class="fas fa-magic"></i> Generate Plans</span></div>
          <p class="text-muted" style="font-size:0.85rem;margin-bottom:14px">Fill in your profile above, then generate your personalized plans. Each plan is uniquely created by Gemini AI based on your exact data.</p>
          <div style="display:flex;flex-direction:column;gap:10px">
            <button class="btn btn-primary" id="gen-workout-btn" onclick="window._planGenerateWorkout()">
              <i class="fas fa-dumbbell"></i> Generate Workout Plan
            </button>
            <button class="btn btn-success" id="gen-nutrition-btn" onclick="window._planGenerateNutrition()">
              <i class="fas fa-apple-alt"></i> Generate Nutrition Plan
            </button>
            <button class="btn btn-secondary" onclick="window._planSaveProfile()">
              <i class="fas fa-save"></i> Save Profile Only
            </button>
          </div>
          ${p.updatedAt?`<p class="text-muted" style="font-size:0.75rem;margin-top:10px">Last saved: ${formatDate(p.updatedAt)}</p>`:''}
        </div>
      </div>
    </div>`;
}

// ─── Plan Display ─────────────────────────────────────────────────────────────
function renderPlanDisplay(plan, type) {
  const icon = type==='workout'?'fa-dumbbell':'fa-apple-alt';
  const color = type==='workout'?'var(--accent)':'var(--success)';
  // Convert markdown to HTML
  const html = markdownToHtml(plan.content||'');
  return `
    <div class="card" style="margin-top:16px">
      <div class="card-header">
        <span class="card-title" style="color:${color}"><i class="fas ${icon}"></i> ${type==='workout'?'Workout Plan':'Nutrition Plan'}</span>
        <div style="display:flex;gap:8px">
          <span class="text-muted" style="font-size:0.78rem;align-self:center">${formatDate(plan.createdAt)}</span>
          <button class="btn btn-sm btn-outline" onclick="window._planRegenerate('${type}')"><i class="fas fa-sync-alt"></i> Regenerate</button>
          <button class="btn btn-sm btn-secondary" onclick="window._exportPlan('${plan.id}','${type}')"><i class="fas fa-download"></i> PDF</button>
        </div>
      </div>
      <div class="planner-output">${html}</div>
    </div>`;
}

function renderEmptyPlanState(type) {
  const icon = type==='workout'?'fa-dumbbell':'fa-apple-alt';
  const label = type==='workout'?'Workout Plan':'Nutrition Plan';
  return `
    <div class="card" style="margin-top:16px;text-align:center;padding:48px">
      <i class="fas ${icon}" style="font-size:3rem;color:var(--text-muted);display:block;margin-bottom:16px;opacity:0.3"></i>
      <h3 style="margin-bottom:8px">No ${label} Yet</h3>
      <p class="text-muted" style="margin-bottom:20px;font-size:0.9rem">Fill in your profile in the Setup tab, then click Generate.</p>
      <button class="btn btn-primary" onclick="document.querySelectorAll('.tab-btn')[0].click()">
        <i class="fas fa-user-cog"></i> Go to Setup
      </button>
    </div>`;
}

// ─── Progress Section ─────────────────────────────────────────────────────────
function renderProgressSection(logs, profile) {
  return `
    <div class="planner-progress-grid" style="margin-top:16px">
      <!-- Log entry form -->
      <div class="card">
        <div class="card-header"><span class="card-title"><i class="fas fa-plus-circle"></i> Log Today's Progress</span></div>
        <div class="form-row">
          <div class="form-group"><label>Weight (kg) *</label><input id="log-weight" type="number" step="0.1" placeholder="e.g. 78.5"/></div>
          <div class="form-group"><label>Body Fat %</label><input id="log-bf" type="number" step="0.1" placeholder="e.g. 18"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Waist (cm)</label><input id="log-waist" type="number" placeholder="e.g. 82"/></div>
          <div class="form-group"><label>Chest (cm)</label><input id="log-chest" type="number" placeholder="e.g. 98"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Arm (cm)</label><input id="log-arm" type="number" placeholder="e.g. 35"/></div>
          <div class="form-group"><label>Thigh (cm)</label><input id="log-thigh" type="number" placeholder="e.g. 55"/></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>Workouts Completed This Week</label><input id="log-workouts" type="number" min="0" max="7" placeholder="e.g. 4"/></div>
          <div class="form-group"><label>Energy Level (1-5)</label>
            <select id="log-energy">
              ${[1,2,3,4,5].map(n=>`<option value="${n}">${n} — ${'⭐'.repeat(n)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group"><label>Notes / Pain / Feedback</label>
          <textarea id="log-notes" rows="2" placeholder="How did you feel? Any pain or discomfort?"></textarea>
        </div>
        <div class="form-group">
          <label>Progress Photos (optional)</label>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">
            ${['front','side','back'].map(view=>`
              <div>
                <div style="font-size:0.75rem;color:var(--text-muted);margin-bottom:4px;text-transform:capitalize">${view}</div>
                <label style="display:block;background:var(--bg-secondary);border:1px dashed var(--border);border-radius:8px;padding:12px;text-align:center;cursor:pointer;font-size:0.78rem;color:var(--text-muted)">
                  <i class="fas fa-camera" style="display:block;font-size:1.2rem;margin-bottom:4px"></i>
                  Tap to add
                  <input type="file" id="log-photo-${view}" accept="image/*" style="display:none" onchange="document.getElementById('log-photo-${view}-prev').src=URL.createObjectURL(this.files[0]);document.getElementById('log-photo-${view}-prev').style.display='block'"/>
                </label>
                <img id="log-photo-${view}-prev" style="display:none;width:100%;height:60px;object-fit:cover;border-radius:6px;margin-top:4px"/>
              </div>`).join('')}
          </div>
        </div>
        <button class="btn btn-primary btn-full" id="log-save-btn" onclick="window._planLogProgress()">
          <i class="fas fa-save"></i> Log Progress ${logs.length>=1?'+ Get AI Adjustment':''}
        </button>
        ${logs.length>=1?`<p class="text-muted" style="font-size:0.75rem;margin-top:8px;text-align:center">AI will analyze your progress and adjust your plan</p>`:''}
      </div>

      <!-- History + Charts -->
      <div>
        ${logs.length>0?`
          <div class="card" style="margin-bottom:16px">
            <div class="card-header"><span class="card-title"><i class="fas fa-chart-line"></i> Weight Progress</span></div>
            <div class="chart-wrap"><canvas id="weight-chart"></canvas></div>
          </div>
          <div class="card">
            <div class="card-header"><span class="card-title"><i class="fas fa-history"></i> Progress History</span></div>
            <div style="max-height:320px;overflow-y:auto">
              ${logs.slice(0,10).map(l=>`
                <div style="padding:12px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
                  <div>
                    <div style="font-weight:600;font-size:0.88rem">${formatDate(l.logDate||l.createdAt)}</div>
                    <div class="text-muted" style="font-size:0.78rem">${l.notes||''}</div>
                    ${l.photos&&Object.keys(l.photos).length?`<div style="display:flex;gap:4px;margin-top:4px">${Object.entries(l.photos).map(([k,v])=>`<img src="${v}" style="width:32px;height:32px;border-radius:4px;object-fit:cover;cursor:pointer" onclick="window.openModal('<div style=\\"text-align:center\\"><img src=\\"${v}\\" style=\\"max-width:100%;border-radius:8px\\"/></div>')"/>`).join('')}</div>`:'' }
                  </div>
                  <div style="text-align:right">
                    <div style="font-size:1.1rem;font-weight:700">${l.weight}kg</div>
                    ${l.bodyFat?`<div class="text-muted" style="font-size:0.75rem">${l.bodyFat}% BF</div>`:''}
                  </div>
                </div>`).join('')}
            </div>
          </div>`
        :`<div class="card" style="text-align:center;padding:40px">${emptyState('fa-chart-line','No progress logged yet. Add your first entry!')}</div>`}
      </div>
    </div>`;
}

// ─── Collect form data ────────────────────────────────────────────────────────
function collectProfileForm() {
  const focusAreas = Array.from(document.querySelectorAll('.focus-btn.focus-active'))
    .filter(b=>!b.dataset.focus.startsWith('allergy-'))
    .map(b=>b.dataset.focus);
  const equipment = Array.from(document.querySelectorAll('.equip-btn.equip-active'))
    .map(b=>b.dataset.equip);
  const allergies = Array.from(document.querySelectorAll('[data-focus^="allergy-"].focus-active'))
    .map(b=>b.dataset.focus.replace('allergy-',''));

  return {
    name: document.getElementById('pl-name')?.value.trim()||'',
    age: parseInt(document.getElementById('pl-age')?.value)||0,
    gender: document.getElementById('pl-gender')?.value||'Male',
    height: parseFloat(document.getElementById('pl-height')?.value)||0,
    weight: parseFloat(document.getElementById('pl-weight')?.value)||0,
    experience: document.getElementById('pl-exp')?.value||'Beginner',
    goal: document.getElementById('pl-goal')?.value||'General Fitness',
    location: document.getElementById('pl-location')?.value||'Gym',
    daysPerWeek: parseInt(document.getElementById('pl-days')?.value)||3,
    duration: document.getElementById('pl-duration')?.value||'60 minutes',
    style: document.getElementById('pl-style')?.value||'Bodybuilding',
    focusAreas, equipment,
    injuries: document.getElementById('pl-injuries')?.value.trim()||'',
    nutritionGoal: document.getElementById('pl-nutgoal')?.value||'Maintenance',
    activityLevel: document.getElementById('pl-activity')?.value||'Moderately Active',
    dietaryPref: document.getElementById('pl-diet')?.value||'No Preference',
    allergies,
    mealsPerDay: document.getElementById('pl-meals')?.value||'3',
    budget: document.getElementById('pl-budget')?.value||'Medium',
    foodLikes: document.getElementById('pl-likes')?.value.trim()||'',
    foodDislikes: document.getElementById('pl-dislikes')?.value.trim()||''
  };
}

function prefillProfileForm(p) {
  const set = (id,val) => { const el=document.getElementById(id); if(el) el.value=val||''; };
  set('pl-name',p.name); set('pl-age',p.age); set('pl-height',p.height); set('pl-weight',p.weight);
  set('pl-gender',p.gender); set('pl-exp',p.experience); set('pl-goal',p.goal);
  set('pl-location',p.location); set('pl-days',p.daysPerWeek); set('pl-duration',p.duration);
  set('pl-style',p.style); set('pl-injuries',p.injuries);
  set('pl-nutgoal',p.nutritionGoal); set('pl-activity',p.activityLevel);
  set('pl-diet',p.dietaryPref); set('pl-meals',p.mealsPerDay); set('pl-budget',p.budget);
  set('pl-likes',p.foodLikes); set('pl-dislikes',p.foodDislikes);
  (p.focusAreas||[]).forEach(f=>document.querySelector(`[data-focus="${f}"]`)?.classList.add('focus-active'));
  (p.equipment||[]).forEach(e=>document.querySelector(`[data-equip="${e}"]`)?.classList.add('equip-active'));
  (p.allergies||[]).forEach(a=>document.querySelector(`[data-focus="allergy-${a}"]`)?.classList.add('focus-active'));
}

// ─── Charts ───────────────────────────────────────────────────────────────────
function buildProgressCharts(logs) {
  const ctx = document.getElementById('weight-chart');
  if (!ctx || !window.Chart) return;
  const sorted = [...logs].reverse();
  const labels = sorted.map(l=>formatDate(l.logDate||l.createdAt));
  const weights = sorted.map(l=>l.weight);
  new window.Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Weight (kg)', data: weights,
        borderColor: 'var(--accent)', backgroundColor: 'rgba(124,58,237,0.1)',
        fill: true, tension: 0.4, pointRadius: 4
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: false } }
    }
  });
}

// ─── PDF Export ───────────────────────────────────────────────────────────────
window._exportPlan = async (planId, type) => {
  try {
    const snap = await getDoc(doc(db,'plannerPlans',planId));
    if (!snap.exists()) return;
    const content = snap.data().content||'';
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();
    const title = type==='workout'?'Workout Plan':'Nutrition Plan';
    pdf.setFontSize(16); pdf.text(`GymFlow AI — ${title}`,14,15);
    pdf.setFontSize(9);
    const lines = pdf.splitTextToSize(content.replace(/[*#>`]/g,''),182);
    let y = 25;
    lines.forEach(line => {
      if (y > 280) { pdf.addPage(); y = 15; }
      pdf.text(line, 14, y); y += 5;
    });
    pdf.save(`${type}-plan.pdf`);
    showToast('PDF downloaded!','success');
  } catch(e) { showToast('Export failed: '+e.message,'error'); }
};

// ─── Markdown to HTML (simple) ────────────────────────────────────────────────
function markdownToHtml(text) {
  return text
    .replace(/^## (.*?)$/gm,'<h2 class="plan-h2">$1</h2>')
    .replace(/^### (.*?)$/gm,'<h3 class="plan-h3">$1</h3>')
    .replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>')
    .replace(/\*(.*?)\*/g,'<em>$1</em>')
    .replace(/^---$/gm,'<hr/>')
    .replace(/^\| (.*) \|$/gm,(match,row)=>{
      const cells=row.split(' | ');
      return `<tr>${cells.map(c=>`<td>${c}</td>`).join('')}</tr>`;
    })
    .replace(/(<tr>.*<\/tr>)/gs,m=>`<div class="table-wrap"><table>${m}</table></div>`)
    .replace(/^- (.*?)$/gm,'<li>$1</li>')
    .replace(/(<li>.*<\/li>)/gs,m=>`<ul>${m}</ul>`)
    .replace(/\n\n/g,'</p><p>')
    .replace(/^(?!<[ht]|<u|<li|<hr)(.+)$/gm,'<p>$1</p>');
}
