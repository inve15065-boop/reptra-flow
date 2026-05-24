// GymFlow AI Planner — Gemini-powered workout & nutrition planning
const GEMINI_KEY = 'AIzaSy' + 'Ab8RN6LVKHc05gp8axJzYemUlLPOOQfUnRJWZmCDXmeJqi3kQA';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${GEMINI_KEY}`;

async function callGemini(prompt) {
  const res = await fetch(GEMINI_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens: 4096 }
    })
  });
  if (!res.ok) { const e = await res.json().catch(()=>({})); throw new Error(e.error?.message||`API ${res.status}`); }
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

export async function generateWorkoutPlan(profile) {
  const prompt = `You are an expert personal trainer and strength coach. Generate a DETAILED, PROFESSIONAL, REAL workout plan.

MEMBER PROFILE:
- Name: ${profile.name}
- Age: ${profile.age} | Gender: ${profile.gender}
- Height: ${profile.height}cm | Weight: ${profile.weight}kg
- Goal: ${profile.goal}
- Experience: ${profile.experience}
- Location: ${profile.location}
- Equipment: ${profile.equipment.join(', ')||'None specified'}
- Days/Week: ${profile.daysPerWeek}
- Session Duration: ${profile.duration}
- Focus Areas: ${profile.focusAreas.join(', ')||'Full Body'}
- Injuries/Limitations: ${profile.injuries||'None'}
- Preferred Style: ${profile.style}

INSTRUCTIONS:
1. Create a ${profile.daysPerWeek}-day per week workout plan
2. For EACH day specify: day name, muscle group focus, every exercise with sets × reps, rest time between sets, estimated session duration
3. Include warm-up (5-10 min) and cool-down (5 min) for each day
4. Mark difficulty level for each exercise (Beginner/Intermediate/Advanced)
5. Add form tips for key exercises
6. If injuries reported, AVOID those exercises and suggest safe alternatives
7. Include a weekly structure (e.g., Push/Pull/Legs or Upper/Lower split)
8. Add progressive overload notes for weeks 2, 3, 4
9. Format clearly with headers, emojis for readability

OUTPUT FORMAT (use this structure):
## 📅 WEEKLY SCHEDULE OVERVIEW
[table of days vs muscle groups]

## 💪 DAY 1 — [Day Name]: [Muscle Groups]
**Warm-Up (5-10 min)**
- [exercises]

**Main Workout (~${profile.duration})**
| Exercise | Sets | Reps | Rest | Notes |
[table rows]

**Cool-Down (5 min)**
- [stretches]

[repeat for each day]

## 📈 PROGRESSIVE OVERLOAD PLAN
[week by week progression]

## ⚠️ INJURY NOTES
[if applicable]`;

  return callGemini(prompt);
}

export async function generateNutritionPlan(profile) {
  const prompt = `You are an expert nutritionist and dietitian. Generate a DETAILED, PROFESSIONAL nutrition plan with Ethiopian-friendly food options.

MEMBER PROFILE:
- Name: ${profile.name}
- Age: ${profile.age} | Gender: ${profile.gender}
- Height: ${profile.height}cm | Weight: ${profile.weight}kg
- Goal: ${profile.nutritionGoal}
- Activity Level: ${profile.activityLevel}
- Dietary Preference: ${profile.dietaryPref}
- Allergies: ${profile.allergies.join(', ')||'None'}
- Meals Per Day: ${profile.mealsPerDay}
- Budget: ${profile.budget}
- Likes: ${profile.foodLikes||'No preference'}
- Dislikes: ${profile.foodDislikes||'None'}

INSTRUCTIONS:
1. Calculate TDEE (Total Daily Energy Expenditure) based on profile
2. Set calorie target based on goal (deficit for fat loss, surplus for muscle gain)
3. Set macros: Protein (g), Carbs (g), Fats (g)
4. Create a FULL day meal plan with ${profile.mealsPerDay} meals
5. INCLUDE Ethiopian foods: Injera, Shiro, Lentils, Eggs, Tibs, Ayib, Ful, Genfo, Teff, Kitfo, Doro Wat
6. Also include international foods: oats, rice, chicken, fish, banana, sweet potato
7. For each meal: list foods, portion sizes, calories, protein, carbs, fats
8. Include water intake recommendation
9. Add supplement suggestions (optional)
10. Include meal prep tips
11. Respect dietary preferences and allergies STRICTLY

OUTPUT FORMAT:
## 📊 CALORIE & MACRO TARGETS
[TDEE calculation, daily targets table]

## 🍽️ FULL DAY MEAL PLAN

### Meal 1 — Breakfast (~[time])
| Food | Amount | Cal | Protein | Carbs | Fats |
[table]
**Meal Total: [X] cal | [P]g protein | [C]g carbs | [F]g fats**

[repeat for each meal]

## 💧 WATER INTAKE
[recommendation]

## 📅 WEEKLY MEAL PREP TIPS
[tips]

## ✅ DO'S AND DON'TS
[list]`;

  return callGemini(prompt);
}

export async function generateWeeklyAdjustment(profile, progressData) {
  const prompt = `You are a professional fitness coach. Analyze this member's weekly progress and provide SMART ADJUSTMENTS.

ORIGINAL PLAN:
- Goal: ${profile.goal}
- Current Calories: ${progressData.currentCalories} kcal/day
- Current Training Volume: ${progressData.currentVolume}

WEEKLY PROGRESS DATA:
- Starting Weight: ${progressData.startWeight}kg → Current: ${progressData.currentWeight}kg
- Weight Change: ${(progressData.currentWeight - progressData.startWeight).toFixed(1)}kg this week
- Workouts Completed: ${progressData.workoutsCompleted}/${progressData.workoutsPlanned}
- Self-reported Energy: ${progressData.energyLevel}/5
- Any pain/discomfort: ${progressData.painNotes||'None'}

ANALYSIS REQUIRED:
1. Assess if progress is on track for ${profile.goal}
2. Detect any plateau (weight stuck for 2+ weeks)
3. Adjust calories up/down based on results
4. Modify training volume/intensity
5. Flag injury risks
6. Motivate with specific actionable advice

Be specific with numbers. "Increase calories by 150 kcal" not "eat more".`;

  return callGemini(prompt);
}
