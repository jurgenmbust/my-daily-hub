export type Section = { title: string; text: string };
export type Nutrition = {
  goal?: string | null;
  calories?: { min: number; max: number } | null;
  protein_grams?: { min: number; max: number } | null;
  fat_grams?: { min: number; max: number } | null;
  fiber_grams?: { min: number; max: number } | null;
  water_liters?: { min: number; max: number } | null;
  menus?: Section[] | null;
  guidance?: Section[] | null;
};
export type ExtendedPlan = {
  duration_weeks?: number | null;
  strength_clearance_pending?: boolean;
  guidance?: Section[] | null;
  phases?:
    | { name: string; start_week: number; end_week: number; notes: string }[]
    | null;
  nutrition?: Nutrition | null;
  source_document?: Record<string, unknown> | null;
};
export type WellnessValues = Partial<
  Record<
    | "calories"
    | "proteinGrams"
    | "fatGrams"
    | "fiberGrams"
    | "waterLiters"
    | "weightKg"
    | "waistCm"
    | "hipCm"
    | "chestCm"
    | "thighCm"
    | "sleepHours"
    | "energy"
    | "effort"
    | "abdominalPain"
    | "armPain"
    | "cardioMinutes"
    | "cardioSpeedKmh",
    number | null
  >
> & { notes?: string | null };
export type DailyEntry = {
  id: string;
  versionId: string;
  planId: string;
  date: string;
  revision: number;
  values: WellnessValues;
};
