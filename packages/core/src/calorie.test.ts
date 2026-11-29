import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_MULTIPLIER,
  CALORIE_FLOOR,
  DEFICIT_KCAL,
  MAX_WEEKLY_LOSS_KG,
  MIN_BMI,
  addDays,
  ageOn,
  basalRate,
  bmi,
  createPlan,
  dailyBurn,
  dailyTarget,
  daysBetween,
  minGoalKg,
  reproject,
  timeline,
  weeklyLossKg,
  type PlanInput,
  type WeighIn,
} from './calorie';

const TODAY = '2026-01-10';

const man: PlanInput = {
  sex: 'male',
  birthDate: '1985-06-01', // 40 on TODAY
  heightCm: 175,
  weightKg: 90,
  goalKg: 80,
  activity: 'light',
  deficit: 'standard',
  pregnantOrBreastfeeding: false,
  medicalConditions: [],
  doctorAcknowledged: false,
};

const woman: PlanInput = {
  ...man,
  sex: 'female',
  birthDate: '1995-03-15', // 30 on TODAY
  heightCm: 160,
  weightKg: 70,
  goalKg: 60,
  activity: 'sedentary',
};

function expectPlan(input: PlanInput, today = TODAY) {
  const result = createPlan(input, today);
  if (!result.ok) throw new Error(`expected a plan, got ${result.reason}`);
  return result.plan;
}

function expectRefusal(input: PlanInput, today = TODAY) {
  const result = createPlan(input, today);
  if (result.ok) throw new Error('expected a refusal, got a plan');
  return result;
}

describe('constants', () => {
  it('match the spec', () => {
    expect(ACTIVITY_MULTIPLIER).toEqual({
      sedentary: 1.2,
      light: 1.375,
      moderate: 1.55,
      very_active: 1.725,
    });
    expect(DEFICIT_KCAL).toEqual({ gentle: 300, standard: 500, faster: 750 });
    expect(CALORIE_FLOOR).toEqual({ female: 1200, male: 1500 });
    expect(MAX_WEEKLY_LOSS_KG).toBe(1);
    expect(MIN_BMI).toBe(18.5);
  });
});

describe('dates', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-01-30', 3)).toBe('2026-02-02');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('counts days between dates', () => {
    expect(daysBetween('2026-01-01', '2026-01-15')).toBe(14);
    expect(daysBetween('2026-01-15', '2026-01-01')).toBe(-14);
  });

  it('rejects malformed dates', () => {
    expect(() => addDays('10/01/2026', 1)).toThrow();
    expect(() => daysBetween('2026-02-30', '2026-03-01')).toThrow();
  });

  it('works out age, counting the birthday itself', () => {
    expect(ageOn('2008-01-11', '2026-01-10')).toBe(17);
    expect(ageOn('2008-01-10', '2026-01-10')).toBe(18);
    expect(ageOn('2008-01-09', '2026-01-10')).toBe(18);
    expect(ageOn('2008-02-10', '2026-01-10')).toBe(17);
  });
});

describe('basal rate (Mifflin-St Jeor)', () => {
  it('man, 40, 90 kg, 175 cm', () => {
    expect(basalRate({ sex: 'male', kg: 90, cm: 175, age: 40 })).toBe(1798.75);
  });

  it('woman, 30, 70 kg, 160 cm', () => {
    expect(basalRate({ sex: 'female', kg: 70, cm: 160, age: 30 })).toBe(1389);
  });
});

describe('daily burn', () => {
  it('multiplies basal rate by activity', () => {
    expect(Math.round(dailyBurn(1798.75, 'light'))).toBe(2473);
    expect(Math.round(dailyBurn(1389, 'sedentary'))).toBe(1667);
    expect(dailyBurn(1000, 'moderate')).toBe(1550);
    expect(dailyBurn(1000, 'very_active')).toBe(1725);
  });
});

describe('daily target', () => {
  it('subtracts the deficit and rounds to the nearest 10', () => {
    const t = dailyTarget(2473.28, 'standard', 'male');
    expect(t.targetKcal).toBe(1970);
    expect(t.floorApplied).toBe(false);
    expect(t.actualDeficitKcal).toBeCloseTo(503.28, 2);
  });

  it('clamps to 1,200 for women (rule 3)', () => {
    const t = dailyTarget(1666.8, 'standard', 'female');
    expect(t.targetKcal).toBe(1200);
    expect(t.floorApplied).toBe(true);
    expect(t.actualDeficitKcal).toBeCloseTo(466.8, 2);
  });

  it('clamps to 1,500 for men (rule 3)', () => {
    const t = dailyTarget(2000, 'faster', 'male');
    expect(t.targetKcal).toBe(1500);
    expect(t.actualDeficitKcal).toBe(500);
  });

  it('never returns a negative deficit when burn is below the floor', () => {
    const t = dailyTarget(1100, 'gentle', 'female');
    expect(t.targetKcal).toBe(1200);
    expect(t.actualDeficitKcal).toBe(0);
  });

  it('never goes below the floor for any deficit level or burn', () => {
    for (const sex of ['male', 'female'] as const) {
      for (const deficit of ['gentle', 'standard', 'faster'] as const) {
        for (let burn = 900; burn <= 4500; burn += 37) {
          expect(dailyTarget(burn, deficit, sex).targetKcal).toBeGreaterThanOrEqual(
            CALORIE_FLOOR[sex],
          );
        }
      }
    }
  });
});

describe('weekly loss', () => {
  it('is deficit × 7 ÷ 7,700', () => {
    expect(weeklyLossKg(503.28)).toBeCloseTo(0.4575, 3);
    expect(weeklyLossKg(466.8)).toBeCloseTo(0.4244, 3);
  });

  it('is capped at 1.0 kg for any deficit above 1,100 (rule 4)', () => {
    expect(weeklyLossKg(1100)).toBe(1);
    for (const d of [1101, 1500, 2500, 10000]) expect(weeklyLossKg(d)).toBe(1);
  });

  it('is zero for a zero or negative deficit', () => {
    expect(weeklyLossKg(0)).toBe(0);
    expect(weeklyLossKg(-200)).toBe(0);
  });
});

describe('BMI', () => {
  it('computes kg / m²', () => {
    expect(bmi(50, 170)).toBeCloseTo(17.3, 1);
    expect(bmi(90, 175)).toBeCloseTo(29.39, 2);
  });

  it('finds the lowest allowed goal weight for a height', () => {
    const min = minGoalKg(170);
    expect(bmi(min, 170)).toBeGreaterThanOrEqual(18.5);
    expect(bmi(min - 0.1, 170)).toBeLessThan(18.5);
  });
});

describe('timeline', () => {
  it('man 90 → 80 kg: 22 weeks, range 18–26', () => {
    const t = timeline(10, 0.4575, TODAY);
    expect(t).not.toBeNull();
    expect(t?.weeks).toBe(22);
    expect(t?.minWeeks).toBe(18);
    expect(t?.maxWeeks).toBe(26);
    expect(t?.earliestDate).toBe(addDays(TODAY, 18 * 7));
    expect(t?.latestDate).toBe(addDays(TODAY, 26 * 7));
  });

  it('is at least one week', () => {
    const t = timeline(0.1, 1, TODAY);
    expect(t?.weeks).toBe(1);
    expect(t?.minWeeks).toBe(1);
    expect(t?.maxWeeks).toBe(1);
  });

  it('returns null when there is no loss or nothing to lose', () => {
    expect(timeline(10, 0, TODAY)).toBeNull();
    expect(timeline(0, 0.5, TODAY)).toBeNull();
    expect(timeline(-2, 0.5, TODAY)).toBeNull();
  });

  it('never assumes more than 1.0 kg per week (rule 4)', () => {
    expect(timeline(10, 3, TODAY)?.weeks).toBe(10);
  });
});

describe('createPlan — spec test vectors', () => {
  it('man, 40, 90 kg, 175 cm, light, standard', () => {
    const p = expectPlan(man);
    expect(p.basalKcal).toBe(1798.75);
    expect(Math.round(p.burnKcal)).toBe(2473);
    expect(p.targetKcal).toBe(1970);
    expect(p.weeklyLossKg).toBeCloseTo(0.45, 1);
    expect(p.timeline.weeks).toBe(22);
    expect(p.timeline.minWeeks).toBe(18);
    expect(p.timeline.maxWeeks).toBe(26);
    expect(p.startKg).toBe(90);
    expect(p.goalKg).toBe(80);
  });

  it('woman, 30, 70 kg, 160 cm, sedentary, standard', () => {
    const p = expectPlan(woman);
    expect(p.basalKcal).toBe(1389);
    expect(Math.round(p.burnKcal)).toBe(1667);
    expect(p.targetKcal).toBe(1200);
    expect(p.floorApplied).toBe(true);
    expect(p.weeklyLossKg).toBeCloseTo(0.42, 2);
  });

  it('refuses age 17 (rule 1)', () => {
    const r = expectRefusal({ ...man, birthDate: '2008-06-01' });
    expect(r.reason).toBe('under_18');
    expect(r.loggingAllowed).toBe(false);
  });

  it('refuses 170 cm with goal 50 kg, BMI 17.3 (rule 5)', () => {
    const r = expectRefusal({ ...man, heightCm: 170, weightKg: 70, goalKg: 50 });
    expect(r.reason).toBe('goal_bmi_too_low');
    expect(r.goalBmi).toBeCloseTo(17.3, 1);
    expect(r.minGoalKg).toBe(minGoalKg(170));
  });
});

describe('createPlan — safety rules', () => {
  it('refuses when pregnant or breastfeeding but allows logging (rule 2)', () => {
    const r = expectRefusal({ ...woman, pregnantOrBreastfeeding: true });
    expect(r.reason).toBe('pregnant_or_breastfeeding');
    expect(r.loggingAllowed).toBe(true);
  });

  it('checks age before anything else', () => {
    const r = expectRefusal({
      ...woman,
      birthDate: '2010-01-01',
      pregnantOrBreastfeeding: true,
    });
    expect(r.reason).toBe('under_18');
  });

  it('refuses when current BMI is under 18.5 (rule 5)', () => {
    const r = expectRefusal({ ...woman, heightCm: 170, weightKg: 52, goalKg: 51 });
    expect(r.reason).toBe('current_bmi_too_low');
    expect(r.loggingAllowed).toBe(true);
  });

  it('accepts a goal exactly at the BMI floor', () => {
    const goal = minGoalKg(170);
    const p = expectPlan({ ...man, heightCm: 170, weightKg: 70, goalKg: goal });
    expect(p.goalKg).toBe(goal);
  });

  it('refuses a goal that is not below the current weight', () => {
    expect(expectRefusal({ ...man, goalKg: 90 }).reason).toBe('goal_not_below_current');
    expect(expectRefusal({ ...man, goalKg: 95 }).reason).toBe('goal_not_below_current');
  });

  it('requires a doctor acknowledgement for each medical condition (rule 6)', () => {
    for (const c of ['diabetes', 'heart', 'kidney', 'eating_disorder'] as const) {
      const r = expectRefusal({ ...man, medicalConditions: [c] });
      expect(r.reason).toBe('doctor_ack_required');
      const p = expectPlan({ ...man, medicalConditions: [c], doctorAcknowledged: true });
      expect(p.doctorCheckAdvised).toBe(true);
    }
    expect(expectPlan(man).doctorCheckAdvised).toBe(false);
  });

  it('refuses when the calorie floor leaves no deficit', () => {
    const r = expectRefusal({
      ...woman,
      birthDate: '1946-01-01',
      heightCm: 150,
      weightKg: 45,
      goalKg: 42,
    });
    expect(r.reason).toBe('no_safe_deficit');
    expect(r.loggingAllowed).toBe(true);
  });

  it('rejects impossible measurements and dates', () => {
    expect(expectRefusal({ ...man, heightCm: 20 }).reason).toBe('invalid_input');
    expect(expectRefusal({ ...man, heightCm: 300 }).reason).toBe('invalid_input');
    expect(expectRefusal({ ...man, weightKg: 10 }).reason).toBe('invalid_input');
    expect(expectRefusal({ ...man, weightKg: 500 }).reason).toBe('invalid_input');
    expect(expectRefusal({ ...man, goalKg: Number.NaN }).reason).toBe('invalid_input');
    expect(expectRefusal({ ...man, birthDate: 'yesterday' }).reason).toBe('invalid_input');
    expect(expectRefusal({ ...man, birthDate: '2030-01-01' }).reason).toBe('invalid_input');
    expect(expectRefusal({ ...man, birthDate: '1890-01-01' }).reason).toBe('invalid_input');
  });

  it('never produces a target below the floor or a loss above 1.0 kg/week', () => {
    for (const sex of ['male', 'female'] as const) {
      for (const activity of ['sedentary', 'light', 'moderate', 'very_active'] as const) {
        for (const deficit of ['gentle', 'standard', 'faster'] as const) {
          for (const weightKg of [55, 75, 110, 180, 290]) {
            const result = createPlan(
              { ...man, sex, activity, deficit, weightKg, heightCm: 172, goalKg: 55 },
              TODAY,
            );
            if (!result.ok) continue;
            expect(result.plan.targetKcal).toBeGreaterThanOrEqual(CALORIE_FLOOR[sex]);
            expect(result.plan.targetKcal % 10).toBe(0);
            expect(result.plan.weeklyLossKg).toBeLessThanOrEqual(1);
            expect(result.plan.weeklyLossKg).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});

/** Daily weigh-ins from `startKg`, changing `perWeek` kg each week, every `step` days. */
function series(startKg: number, perWeek: number, days: number, step = 1): WeighIn[] {
  const out: WeighIn[] = [];
  for (let d = 0; d <= days; d += step) {
    out.push({ date: addDays(TODAY, d), kg: startKg - (perWeek * d) / 7 });
  }
  return out;
}

describe('reproject', () => {
  const plan = expectPlan(man);

  it('uses the formula before 14 days have passed', () => {
    const r = reproject(plan, series(90, 0.8, 10), addDays(TODAY, 10));
    expect(r.status).toBe('formula');
    if (r.status !== 'formula') return;
    expect(r.weeklyLossKg).toBe(plan.weeklyLossKg);
  });

  it('uses the formula with fewer than 4 weigh-ins', () => {
    const weighIns = [
      { date: TODAY, kg: 90 },
      { date: addDays(TODAY, 10), kg: 89 },
      { date: addDays(TODAY, 20), kg: 88 },
    ];
    expect(reproject(plan, weighIns, addDays(TODAY, 20)).status).toBe('formula');
  });

  it('uses the formula with no weigh-ins at all', () => {
    const r = reproject(plan, [], TODAY);
    if (r.status !== 'formula') throw new Error(r.status);
    expect(r.currentKg).toBe(90);
    expect(r.timeline.weeks).toBe(22);
  });

  it('formula timeline shrinks as weight comes down', () => {
    const r = reproject(plan, series(90, 0.5, 7), addDays(TODAY, 7));
    if (r.status !== 'formula') throw new Error(r.status);
    expect(r.currentKg).toBeLessThan(90);
    expect(r.timeline.weeks).toBeLessThan(22);
  });

  it('switches to the real trend after 14 days and 4 weigh-ins', () => {
    const today = addDays(TODAY, 28);
    const r = reproject(plan, series(90, 0.7, 28), today);
    expect(r.status).toBe('trend');
    if (r.status !== 'trend') return;
    expect(r.weeklyLossKg).toBeCloseTo(0.7, 1);
    // about 87.5 kg now (smoothed) → 80 kg at 0.7 kg/week ≈ 11 weeks
    expect(r.timeline.weeks).toBeGreaterThanOrEqual(10);
    expect(r.timeline.weeks).toBeLessThanOrEqual(12);
    expect(r.timeline.earliestDate > today).toBe(true);
  });

  it('a faster real trend moves the date earlier, a slower one later', () => {
    const today = addDays(TODAY, 28);
    const fast = reproject(plan, series(90, 0.8, 28), today);
    const slow = reproject(plan, series(90, 0.2, 28), today);
    if (fast.status !== 'trend' || slow.status !== 'trend') throw new Error('expected trend');
    expect(fast.timeline.latestDate < slow.timeline.latestDate).toBe(true);
  });

  it('caps the real trend at 1.0 kg per week (rule 4)', () => {
    const r = reproject(plan, series(90, 2.5, 21), addDays(TODAY, 21));
    if (r.status !== 'trend') throw new Error(r.status);
    expect(r.weeklyLossKg).toBe(1);
  });

  it('pauses the date when weight is flat', () => {
    const r = reproject(plan, series(90, 0, 21), addDays(TODAY, 21));
    expect(r.status).toBe('paused');
    if (r.status !== 'paused') return;
    expect(r.suggestion).toBe('log_every_meal');
    expect('timeline' in r).toBe(false);
  });

  it('pauses the date when weight is rising', () => {
    const r = reproject(plan, series(90, -0.4, 21), addDays(TODAY, 21));
    expect(r.status).toBe('paused');
    if (r.status !== 'paused') return;
    expect(r.suggestion).toBe('check_portions');
  });

  it('works with sparse weigh-ins in any order', () => {
    const weighIns = series(90, 0.5, 28, 7).reverse();
    const r = reproject(plan, weighIns, addDays(TODAY, 28));
    expect(r.status).toBe('trend');
    if (r.status !== 'trend') return;
    expect(r.weeklyLossKg).toBeCloseTo(0.5, 1);
  });

  it('pauses when weight came down early and then stalled for three weeks', () => {
    const weighIns = [
      ...series(90, 0.7, 14),
      ...series(88.6, 0, 21).map((w) => ({ ...w, date: addDays(w.date, 15) })),
    ];
    const r = reproject(plan, weighIns, addDays(TODAY, 36));
    expect(r.status).toBe('paused');
  });

  it('falls back to the first week when the comparison week has no weigh-ins', () => {
    const weighIns = [
      { date: TODAY, kg: 90 },
      { date: addDays(TODAY, 1), kg: 90 },
      { date: addDays(TODAY, 2), kg: 90 },
      { date: addDays(TODAY, 30), kg: 88 },
    ];
    const r = reproject(plan, weighIns, addDays(TODAY, 30));
    if (r.status !== 'trend') throw new Error(r.status);
    expect(r.weeklyLossKg).toBeCloseTo((2 / 29) * 7, 2);
  });

  it('ignores weigh-ins dated after today', () => {
    const weighIns = [...series(90, 0.5, 21), { date: addDays(TODAY, 60), kg: 60 }];
    const r = reproject(plan, weighIns, addDays(TODAY, 21));
    if (r.status !== 'trend') throw new Error(r.status);
    expect(r.currentKg).toBeGreaterThan(85);
  });

  it('reports the goal as reached', () => {
    const r = reproject(plan, series(81, 0.7, 21), addDays(TODAY, 21));
    expect(r.status).toBe('reached');
  });

  it('reports reached before the trend window too', () => {
    const r = reproject(plan, [{ date: TODAY, kg: 79.5 }], TODAY);
    expect(r.status).toBe('reached');
  });
});
