import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createPlan,
  type ActivityLevel,
  type HeightUnit,
  type IsoDate,
  type MedicalCondition,
  type PlanInput,
  type PlanResult,
  type Sex,
  type WeightUnit,
} from '@bitelens/core';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { backend } from '../data/backend';
import type { Profile } from '../data/types';

export interface Answers {
  goal: 'lose' | 'log' | null;
  sex: Sex | null;
  birthDate: IsoDate | null;
  heightCm: number | null;
  weightKg: number | null;
  goalKg: number | null;
  activity: ActivityLevel | null;
  vegetarian: boolean | null;
  pregnantOrBreastfeeding: boolean;
  medicalConditions: MedicalCondition[];
  /** Null until the medical question has been answered. */
  medicalAnswered: boolean;
  doctorAcknowledged: boolean;
  weightUnit: WeightUnit;
  heightUnit: HeightUnit;
}

const blank: Answers = {
  goal: null,
  sex: null,
  birthDate: null,
  heightCm: null,
  weightKg: null,
  goalKg: null,
  activity: null,
  vegetarian: null,
  pregnantOrBreastfeeding: false,
  medicalConditions: [],
  medicalAnswered: false,
  doctorAcknowledged: false,
  weightUnit: 'kg',
  heightUnit: 'cm',
};

interface OnboardingState {
  answers: Answers;
  /** True once the quiz is finished and waiting to be saved to the account. */
  pending: boolean;
  set: (patch: Partial<Answers>) => void;
  setPending: (pending: boolean) => void;
  reset: () => void;
}

export const useOnboarding = create<OnboardingState>()(
  persist(
    (set) => ({
      answers: blank,
      pending: false,
      set: (patch) => set((s) => ({ answers: { ...s.answers, ...patch } })),
      setPending: (pending) => set({ pending }),
      reset: () => set({ answers: blank, pending: false }),
    }),
    { name: 'bitelens.onboarding.v1', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** Engine input from the answers, or null while required answers are missing. */
export function planInput(a: Answers): PlanInput | null {
  if (!a.sex || !a.birthDate || !a.heightCm || !a.weightKg || !a.goalKg || !a.activity) return null;
  return {
    sex: a.sex,
    birthDate: a.birthDate,
    heightCm: a.heightCm,
    weightKg: a.weightKg,
    goalKg: a.goalKg,
    activity: a.activity,
    deficit: 'standard',
    pregnantOrBreastfeeding: a.pregnantOrBreastfeeding,
    medicalConditions: a.medicalConditions,
    doctorAcknowledged: a.doctorAcknowledged,
  };
}

export function planFromAnswers(a: Answers, today: IsoDate): PlanResult | null {
  const input = planInput(a);
  return input ? createPlan(input, today) : null;
}

/**
 * Saves the finished quiz to the account: profile, first weigh-in and, for a weight-loss
 * plan, the goal. The plan is rebuilt by the engine here, so nothing unsafe can be saved.
 */
export async function commitOnboarding(today: IsoDate, locale: string): Promise<void> {
  const { answers: a, reset } = useOnboarding.getState();
  if (!a.sex || !a.birthDate || !a.heightCm || !a.weightKg || !a.activity)
    throw new Error('incomplete');

  const result = a.goal === 'lose' ? planFromAnswers(a, today) : null;
  const plan = result?.ok ? result.plan : null;
  const profile: Profile = {
    sex: a.sex,
    birthDate: a.birthDate,
    heightCm: a.heightCm,
    activity: a.activity,
    deficit: 'standard',
    pregnantOrBreastfeeding: a.pregnantOrBreastfeeding,
    medicalConditions: a.medicalConditions,
    doctorAcknowledged: a.doctorAcknowledged,
    mode: plan ? 'lose' : 'log_only',
    vegetarian: a.vegetarian ?? false,
    weightUnit: a.weightUnit,
    heightUnit: a.heightUnit,
    locale,
  };
  await backend.saveProfile(profile);
  await backend.addWeight(a.weightKg, today);
  if (plan) {
    await backend.saveGoal({
      startKg: plan.startKg,
      goalKg: plan.goalKg,
      dailyTargetKcal: plan.targetKcal,
      createdOn: today,
    });
  }
  reset();
}
