/**
 * Calorie engine. Pure functions, no I/O.
 *
 * Every safety rule from spec section 4 that involves numbers lives here, so the UI
 * cannot produce a plan that breaks one. `createPlan` is the only way to get a plan.
 *
 * Dates are plain 'YYYY-MM-DD' strings so results never depend on the device time zone.
 */

export type Sex = 'male' | 'female';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'very_active';
export type DeficitLevel = 'gentle' | 'standard' | 'faster';
export type MedicalCondition = 'diabetes' | 'heart' | 'kidney' | 'eating_disorder';
/** Calendar date as 'YYYY-MM-DD'. */
export type IsoDate = string;

export const ACTIVITY_MULTIPLIER: Readonly<Record<ActivityLevel, number>> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  very_active: 1.725,
};

export const DEFICIT_KCAL: Readonly<Record<DeficitLevel, number>> = {
  gentle: 300,
  standard: 500,
  faster: 750,
};

/** Rule 3: the daily target is never below this. */
export const CALORIE_FLOOR: Readonly<Record<Sex, number>> = { female: 1200, male: 1500 };
/** Rule 4: projected loss is never more than this per week. */
export const MAX_WEEKLY_LOSS_KG = 1;
/** Rule 5: lowest BMI allowed for the goal weight and for starting a plan. */
export const MIN_BMI = 18.5;
/** Rule 1. */
export const MIN_AGE = 18;
export const KCAL_PER_KG = 7700;

/** Re-projection needs this many days since the first weigh-in… */
export const TREND_MIN_DAYS = 14;
/** …and this many weigh-ins. */
export const TREND_MIN_WEIGH_INS = 4;
/**
 * A measured trend smaller than this (kg per week) is treated as flat. Under 100 g a week
 * cannot be told apart from normal day-to-day changes, and would give a date years away.
 */
export const TREND_FLAT_KG_PER_WEEK = 0.1;

const LIMITS = { heightCm: [120, 230], weightKg: [30, 300], age: [0, 110] } as const;
const MS_PER_DAY = 86_400_000;

// ---------------------------------------------------------------- dates

function toUtcMs(date: IsoDate): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) throw new RangeError(`Invalid date: ${date}`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) {
    throw new RangeError(`Invalid date: ${date}`);
  }
  return ms;
}

export function isIsoDate(date: string): boolean {
  try {
    toUtcMs(date);
    return true;
  } catch {
    return false;
  }
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(toUtcMs(date) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / MS_PER_DAY);
}

/** Age in whole years on `today`. */
export function ageOn(birthDate: IsoDate, today: IsoDate): number {
  toUtcMs(birthDate);
  toUtcMs(today);
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

// ---------------------------------------------------------------- formulas

/** Mifflin-St Jeor basal rate in kcal per day. */
export function basalRate(p: { sex: Sex; kg: number; cm: number; age: number }): number {
  return 10 * p.kg + 6.25 * p.cm - 5 * p.age + (p.sex === 'male' ? 5 : -161);
}

export function dailyBurn(basalKcal: number, activity: ActivityLevel): number {
  return basalKcal * ACTIVITY_MULTIPLIER[activity];
}

export interface DailyTarget {
  targetKcal: number;
  /** Burn minus target. Smaller than the chosen deficit when the floor applies. Never negative. */
  actualDeficitKcal: number;
  floorApplied: boolean;
}

/** Burn minus deficit, clamped to the calorie floor, then rounded to the nearest 10. */
export function dailyTarget(burnKcal: number, deficit: DeficitLevel, sex: Sex): DailyTarget {
  const floor = CALORIE_FLOOR[sex];
  const raw = burnKcal - DEFICIT_KCAL[deficit];
  const floorApplied = raw < floor;
  const targetKcal = Math.max(floor, Math.round(Math.max(raw, floor) / 10) * 10);
  return {
    targetKcal,
    actualDeficitKcal: Math.max(0, burnKcal - targetKcal),
    floorApplied,
  };
}

/** Projected loss in kg per week, capped at 1.0 (rule 4). */
export function weeklyLossKg(actualDeficitKcal: number): number {
  if (!(actualDeficitKcal > 0)) return 0;
  return Math.min(MAX_WEEKLY_LOSS_KG, (actualDeficitKcal * 7) / KCAL_PER_KG);
}

export function bmi(kg: number, cm: number): number {
  const m = cm / 100;
  return kg / (m * m);
}

/** Lowest goal weight (to 0.1 kg) that keeps BMI at 18.5 or higher for this height. */
export function minGoalKg(cm: number): number {
  const m = cm / 100;
  return Math.ceil(MIN_BMI * m * m * 10 - 1e-9) / 10;
}

export interface Timeline {
  weeks: number;
  /** Always shown as a range with the word "estimated" (rule 7). */
  minWeeks: number;
  maxWeeks: number;
  earliestDate: IsoDate;
  latestDate: IsoDate;
}

/** Null when there is nothing to lose or no loss to project from. */
export function timeline(kgToLose: number, lossPerWeekKg: number, from: IsoDate): Timeline | null {
  const rate = Math.min(MAX_WEEKLY_LOSS_KG, lossPerWeekKg);
  if (!(kgToLose > 0) || !(rate > 0)) return null;
  const weeks = Math.max(1, Math.round(kgToLose / rate));
  const minWeeks = Math.max(1, Math.round(weeks * 0.8));
  const maxWeeks = Math.max(minWeeks, Math.round(weeks * 1.2));
  return {
    weeks,
    minWeeks,
    maxWeeks,
    earliestDate: addDays(from, minWeeks * 7),
    latestDate: addDays(from, maxWeeks * 7),
  };
}

// ---------------------------------------------------------------- plan

export interface PlanInput {
  sex: Sex;
  birthDate: IsoDate;
  heightCm: number;
  weightKg: number;
  goalKg: number;
  activity: ActivityLevel;
  deficit: DeficitLevel;
  pregnantOrBreastfeeding: boolean;
  medicalConditions: readonly MedicalCondition[];
  /** The user tapped to continue past "Please check this plan with your doctor" (rule 6). */
  doctorAcknowledged: boolean;
}

export interface Plan {
  createdOn: IsoDate;
  basalKcal: number;
  burnKcal: number;
  targetKcal: number;
  actualDeficitKcal: number;
  floorApplied: boolean;
  weeklyLossKg: number;
  startKg: number;
  goalKg: number;
  timeline: Timeline;
  /** True when a medical condition was reported; keep showing the doctor note. */
  doctorCheckAdvised: boolean;
}

export type PlanRefusalReason =
  | 'invalid_input'
  | 'under_18'
  | 'pregnant_or_breastfeeding'
  | 'current_bmi_too_low'
  | 'goal_not_below_current'
  | 'goal_bmi_too_low'
  | 'doctor_ack_required'
  | 'no_safe_deficit';

export interface PlanRefusal {
  ok: false;
  reason: PlanRefusalReason;
  /** Photo logging without a deficit may still be offered. */
  loggingAllowed: boolean;
  /** Set for `goal_bmi_too_low`. */
  goalBmi?: number;
  minGoalKg?: number;
}

export type PlanResult = { ok: true; plan: Plan } | PlanRefusal;

function refuse(
  reason: PlanRefusalReason,
  loggingAllowed: boolean,
  extra: Pick<PlanRefusal, 'goalBmi' | 'minGoalKg'> = {},
): PlanRefusal {
  return { ok: false, reason, loggingAllowed, ...extra };
}

function inRange(value: number, [min, max]: readonly [number, number]): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

/**
 * The only way to get a weight-loss plan. Checks run in a fixed order so the kindest,
 * most important message wins: age first, then pregnancy, then weight safety.
 */
export function createPlan(input: PlanInput, today: IsoDate): PlanResult {
  if (
    !isIsoDate(today) ||
    !isIsoDate(input.birthDate) ||
    !inRange(input.heightCm, LIMITS.heightCm) ||
    !inRange(input.weightKg, LIMITS.weightKg) ||
    !Number.isFinite(input.goalKg) ||
    input.goalKg <= 0
  ) {
    return refuse('invalid_input', false);
  }
  const age = ageOn(input.birthDate, today);
  if (!inRange(age, LIMITS.age)) return refuse('invalid_input', false);

  if (age < MIN_AGE) return refuse('under_18', false);
  if (input.pregnantOrBreastfeeding) return refuse('pregnant_or_breastfeeding', true);
  if (bmi(input.weightKg, input.heightCm) < MIN_BMI) return refuse('current_bmi_too_low', true);
  if (input.goalKg >= input.weightKg) return refuse('goal_not_below_current', true);

  const lowestGoal = minGoalKg(input.heightCm);
  if (input.goalKg < lowestGoal) {
    return refuse('goal_bmi_too_low', true, {
      goalBmi: bmi(input.goalKg, input.heightCm),
      minGoalKg: lowestGoal,
    });
  }

  const doctorCheckAdvised = input.medicalConditions.length > 0;
  if (doctorCheckAdvised && !input.doctorAcknowledged) return refuse('doctor_ack_required', true);

  const basalKcal = basalRate({ sex: input.sex, kg: input.weightKg, cm: input.heightCm, age });
  const burnKcal = dailyBurn(basalKcal, input.activity);
  const target = dailyTarget(burnKcal, input.deficit, input.sex);
  const loss = weeklyLossKg(target.actualDeficitKcal);
  const line = timeline(input.weightKg - input.goalKg, loss, today);
  if (!line) return refuse('no_safe_deficit', true);

  return {
    ok: true,
    plan: {
      createdOn: today,
      basalKcal,
      burnKcal,
      ...target,
      weeklyLossKg: loss,
      startKg: input.weightKg,
      goalKg: input.goalKg,
      timeline: line,
      doctorCheckAdvised,
    },
  };
}

// ---------------------------------------------------------------- re-projection

export interface WeighIn {
  date: IsoDate;
  kg: number;
}

export type PausedSuggestion = 'log_every_meal' | 'check_portions';

export type Projection =
  | { status: 'formula' | 'trend'; weeklyLossKg: number; currentKg: number; timeline: Timeline }
  | { status: 'paused'; currentKg: number; suggestion: PausedSuggestion }
  | { status: 'reached'; currentKg: number };

function mean(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Goal-date projection from real weigh-ins.
 *
 * Before 14 days and 4 weigh-ins: the plan's formula rate, from the latest weight.
 * After: the measured trend — the average of the latest 7 days of weigh-ins compared with
 * the 7-day average from two weeks earlier — capped at 1.0 kg per week. A flat or rising
 * trend returns `paused` with one suggestion and no date.
 */
export function reproject(
  plan: Pick<Plan, 'startKg' | 'goalKg' | 'weeklyLossKg'>,
  weighIns: readonly WeighIn[],
  today: IsoDate,
): Projection {
  const sorted = weighIns
    .filter((w) => Number.isFinite(w.kg) && daysBetween(w.date, today) >= 0)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  if (first && last && sorted.length >= TREND_MIN_WEIGH_INS) {
    const day = (w: WeighIn) => daysBetween(first.date, w.date);
    const lastDay = day(last);
    const tail = sorted.filter((w) => day(w) >= lastDay - 6);
    // Compare with the week that ended two weeks earlier, so a recent stall shows up quickly.
    // With no weigh-ins in that week, fall back to the first week of the plan.
    const earlier = sorted.filter((w) => day(w) >= lastDay - 20 && day(w) <= lastDay - 14);
    const head = earlier.length > 0 ? earlier : sorted.filter((w) => day(w) <= 6);
    const spanDays = mean(tail.map(day)) - mean(head.map(day));

    if (daysBetween(first.date, today) >= TREND_MIN_DAYS && spanDays >= 7) {
      const currentKg = mean(tail.map((w) => w.kg));
      if (currentKg <= plan.goalKg) return { status: 'reached', currentKg };

      const trend = ((mean(head.map((w) => w.kg)) - currentKg) / spanDays) * 7;
      if (trend < TREND_FLAT_KG_PER_WEEK) {
        return {
          status: 'paused',
          currentKg,
          suggestion: trend < -TREND_FLAT_KG_PER_WEEK ? 'check_portions' : 'log_every_meal',
        };
      }
      const rate = Math.min(MAX_WEEKLY_LOSS_KG, trend);
      // rate > 0 and currentKg > goalKg, so a timeline always exists here.
      const line = timeline(currentKg - plan.goalKg, rate, today) as Timeline;
      return { status: 'trend', weeklyLossKg: rate, currentKg, timeline: line };
    }
  }

  const currentKg = last ? last.kg : plan.startKg;
  const line = timeline(currentKg - plan.goalKg, plan.weeklyLossKg, today);
  if (!line) return { status: 'reached', currentKg };
  return { status: 'formula', weeklyLossKg: plan.weeklyLossKg, currentKg, timeline: line };
}
