import type {
  ActivityLevel,
  DayPlan,
  DeficitLevel,
  HeightUnit,
  IsoDate,
  KitchenMeasure,
  Limits,
  MealType,
  MedicalCondition,
  Nutrition,
  ScanResult,
  Sex,
  Tier,
  WeightUnit,
} from '@bitelens/core';

export interface Profile {
  sex: Sex;
  birthDate: IsoDate;
  heightCm: number;
  activity: ActivityLevel;
  deficit: DeficitLevel;
  pregnantOrBreastfeeding: boolean;
  medicalConditions: MedicalCondition[];
  doctorAcknowledged: boolean;
  /** 'log_only' = photo logging without a deficit (no weight-loss plan). */
  mode: 'lose' | 'log_only';
  vegetarian: boolean;
  weightUnit: WeightUnit;
  heightUnit: HeightUnit;
  locale: string;
}

export interface Goal {
  startKg: number;
  goalKg: number;
  dailyTargetKcal: number;
  createdOn: IsoDate;
}

export interface Weight {
  id: string;
  kg: number;
  date: IsoDate;
}

export interface Recipe {
  slug: string;
  title: string;
  mealType: MealType;
  servings: number;
  prepMinutes: number;
  steps: string[];
  tags: string[];
  reviewed: boolean;
  imageUrl: string | null;
  sortOrder: number;
  nutrition: Nutrition;
  ingredients: { name: string; grams: number; measure: KitchenMeasure }[];
}

export interface FoodItem {
  slug: string;
  name: string;
  /** per 100 g */
  nutrition: Nutrition;
  measure: KitchenMeasure;
}

export interface LogItem {
  name: string;
  calories: number;
  portion_grams?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
}

export interface MealLog {
  id: string;
  date: IsoDate;
  source: 'scan' | 'recipe' | 'manual';
  slot: MealType | null;
  items: LogItem[];
  totalKcal: number;
  photoPath: string | null;
}

export type NewMealLog = Omit<MealLog, 'id'>;

export type ScanOutcome =
  | { ok: true; result: ScanResult; photoPath: string | null; sample: boolean }
  | { ok: false; error: 'scan_limit_reached' | 'scan_failed' | 'not_signed_in' | 'busy_try_again' };

export interface AuthApi {
  /** Null when signed out. In local mode this is always 'local'. */
  getUserId(): Promise<string | null>;
  onChange(listener: (userId: string | null) => void): () => void;
  signInEmail(email: string, password: string): Promise<void>;
  signUpEmail(email: string, password: string): Promise<{ needsEmailConfirm: boolean }>;
  signInApple(): Promise<void>;
  signInGoogle(): Promise<void>;
  signOut(): Promise<void>;
  /** Deletes the account and all of its data (rule 10). */
  deleteAccount(): Promise<void>;
}

/** Everything the screens need from storage. Two implementations: Supabase and on-device. */
export interface Backend {
  mode: 'supabase' | 'local';
  auth: AuthApi;
  getProfile(): Promise<Profile | null>;
  saveProfile(profile: Profile): Promise<void>;
  listGoals(): Promise<Goal[]>;
  saveGoal(goal: Goal): Promise<void>;
  listWeights(): Promise<Weight[]>;
  addWeight(kg: number, date: IsoDate): Promise<void>;
  listRecipes(): Promise<Recipe[]>;
  listFoods(): Promise<FoodItem[]>;
  listMealLogs(date: IsoDate): Promise<MealLog[]>;
  addMealLog(log: NewMealLog): Promise<void>;
  deleteMealLog(id: string): Promise<void>;
  listDayPlans(from: IsoDate, to: IsoDate): Promise<DayPlan[]>;
  saveDayPlan(plan: DayPlan): Promise<void>;
  getLimits(): Promise<Limits>;
  getTier(): Promise<Tier>;
  getScansUsed(date: IsoDate): Promise<number>;
  /** Compresses, uploads and scans a photo. */
  scanMeal(photo: { uri: string; width: number; height: number }): Promise<ScanOutcome>;
}
