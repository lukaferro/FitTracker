import { inject, Injectable, signal } from '@angular/core';
import {
  CATEGORY_COLOR_PALETTE,
  CoachContextPreferences,
  createDefaultCoachContext,
  createDefaultReminderPreferences,
  getDefaultSplitMeta,
  ReminderPreferences,
  sanitizeCoachContext,
  sanitizeReminderPreferences,
  SPLIT_META,
  Weekday,
  WorkoutCategory,
} from '../models';
import { AppLang, I18nService } from '../../features/shared/i18n.service';
import {
  DEFAULT_GEAR_CATALOG,
  GearItem,
  readCharacterStorageState,
  writeCharacterStorageState,
} from '../../features/shared/rpg-stats.util';
import { SupabaseService } from './supabase.service';

const PREFERENCES_ROW_ID = 'default';
const CATEGORIES_STORAGE_KEY = 'fittracker_categories_v1';
const ONBOARDING_STORAGE_KEY = 'fittracker_onboarding_completed_v1';
export const COACH_CONTEXT_STORAGE_KEY = 'fittracker_coach_context_v1';
export const REMINDERS_STORAGE_KEY = 'fittracker_reminders_v1';

interface UserPreferencesRow {
  id: string;
  language: string;
  equipped_gear_ids: unknown;
  custom_gear: unknown;
  onboarding_completed?: boolean;
  coach_context?: unknown;
  reminder_preferences?: unknown;
  updated_at?: string;
}

interface WorkoutCategoryRow {
  id: string;
  label: string;
  short_label: string;
  color_hex: string;
  is_custom: boolean;
}

const DEFAULT_CATEGORIES: readonly WorkoutCategory[] = [
  {
    id: 'UPPER',
    label: SPLIT_META['UPPER'].label,
    shortLabel: SPLIT_META['UPPER'].shortLabel,
    colorHex: SPLIT_META['UPPER'].accentHex,
    isCustom: false,
  },
  {
    id: 'LOWER',
    label: SPLIT_META['LOWER'].label,
    shortLabel: SPLIT_META['LOWER'].shortLabel,
    colorHex: SPLIT_META['LOWER'].accentHex,
    isCustom: false,
  },
  {
    id: 'FULL_BODY',
    label: SPLIT_META['FULL_BODY'].label,
    shortLabel: SPLIT_META['FULL_BODY'].shortLabel,
    colorHex: SPLIT_META['FULL_BODY'].accentHex,
    isCustom: false,
  },
];

@Injectable({
  providedIn: 'root',
})
export class UserPreferencesService {
  private readonly supabase = inject(SupabaseService).client;
  private readonly i18n = inject(I18nService);

  private hasLoadedOnce = false;

  readonly equippedGearIds = signal<string[]>(
    readCharacterStorageState().equippedGearIds
  );
  readonly customGear = signal<GearItem[]>(
    readCharacterStorageState().customGear
  );
  readonly categories = signal<WorkoutCategory[]>(
    this.readLocalCategories()
  );
  readonly onboardingCompleted = signal<boolean>(
    this.readLocalOnboardingFlag()
  );
  readonly coachContext = signal<CoachContextPreferences>(
    this.readLocalCoachContext()
  );
  readonly reminderPreferences = signal<ReminderPreferences>(
    this.readLocalReminderPreferences()
  );
  readonly hasLoadedPreferences = signal(false);
  readonly isSyncing = signal(false);
  readonly cloudSynced = signal(false);

  async loadPreferences(force = false): Promise<void> {
    if (this.hasLoadedOnce && !force) {
      return;
    }

    this.isSyncing.set(true);
    try {
      const [prefsRes, catsRes] = await Promise.all([
        this.supabase
          .from('user_preferences')
          .select('*')
          .eq('id', PREFERENCES_ROW_ID)
          .maybeSingle(),
        this.supabase
          .from('workout_categories')
          .select('*')
          .order('created_at', { ascending: true }),
      ]);

      let anyCloudSuccess = false;

      if (!prefsRes.error && prefsRes.data) {
        anyCloudSuccess = true;
        const row = prefsRes.data as UserPreferencesRow;
        if (row.language === 'it' || row.language === 'en') {
          this.i18n.setLang(row.language);
        }

        const cloudCustom = this.sanitizeGearArray(row.custom_gear);
        const validIds = new Set([
          ...DEFAULT_GEAR_CATALOG.map((g) => g.id),
          ...cloudCustom.map((g) => g.id),
        ]);
        const cloudEquipped = this.sanitizeStringArray(
          row.equipped_gear_ids,
          DEFAULT_GEAR_CATALOG.filter((g) => g.defaultEquipped).map((g) => g.id)
        ).filter((id) => validIds.has(id));

        this.equippedGearIds.set(cloudEquipped);
        this.customGear.set(cloudCustom);
        writeCharacterStorageState({
          equippedGearIds: cloudEquipped,
          customGear: cloudCustom,
        });

        if (typeof row.onboarding_completed === 'boolean') {
          this.onboardingCompleted.set(row.onboarding_completed);
          this.writeLocalOnboardingFlag(row.onboarding_completed);
        }

        if (row.coach_context !== undefined && row.coach_context !== null) {
          const sanitizedCoach = sanitizeCoachContext(row.coach_context);
          this.coachContext.set(sanitizedCoach);
          this.writeLocalCoachContext(sanitizedCoach);
        }

        if (
          row.reminder_preferences !== undefined &&
          row.reminder_preferences !== null
        ) {
          const sanitizedReminders = sanitizeReminderPreferences(
            row.reminder_preferences
          );
          this.reminderPreferences.set(sanitizedReminders);
          this.writeLocalReminderPreferences(sanitizedReminders);
        }
      }

      if (!catsRes.error && Array.isArray(catsRes.data)) {
        anyCloudSuccess = true;
        const merged = this.mergeCategories(catsRes.data as WorkoutCategoryRow[]);
        this.categories.set(merged);
        this.writeLocalCategories(merged);
      }

      this.cloudSynced.set(anyCloudSuccess);
      this.hasLoadedOnce = true;
    } catch {
      this.cloudSynced.set(false);
    } finally {
      this.hasLoadedPreferences.set(true);
      this.isSyncing.set(false);
    }
  }

  async completeOnboarding(): Promise<void> {
    this.onboardingCompleted.set(true);
    this.writeLocalOnboardingFlag(true);
    await this.upsertPreferencesRow({ onboarding_completed: true });
  }

  async saveLanguage(lang: AppLang): Promise<void> {
    this.i18n.setLang(lang);
    await this.upsertPreferencesRow({ language: lang });
  }

  async saveCoachContext(next: CoachContextPreferences): Promise<void> {
    const clean = sanitizeCoachContext(next);
    this.coachContext.set(clean);
    this.writeLocalCoachContext(clean);
    await this.upsertPreferencesRow({ coach_context: clean });
  }

  async recordSplitChoice(
    splitType: string,
    date: Date = new Date()
  ): Promise<void> {
    const normalized = splitType.trim().toUpperCase();
    if (!normalized) {
      return;
    }
    const weekday = date.getDay() as Weekday;
    const current = this.coachContext();
    const existing = current.learnedWeekdayPatterns.find(
      (p) => p.splitType.toUpperCase() === normalized && p.weekday === weekday
    );
    const nowIso = date.toISOString();
    const nextPatterns = existing
      ? current.learnedWeekdayPatterns.map((p) =>
          p.splitType.toUpperCase() === normalized && p.weekday === weekday
            ? { ...p, count: p.count + 1, lastChosenAt: nowIso }
            : p
        )
      : [
          ...current.learnedWeekdayPatterns,
          { splitType: normalized, weekday, count: 1, lastChosenAt: nowIso },
        ];

    await this.saveCoachContext({
      ...current,
      learnedWeekdayPatterns: nextPatterns,
    });
  }

  async resetLearnedPatterns(): Promise<void> {
    const current = this.coachContext();
    await this.saveCoachContext({
      ...current,
      learnedWeekdayPatterns: [],
    });
  }

  async saveReminderPreferences(next: ReminderPreferences): Promise<void> {
    const clean = sanitizeReminderPreferences(next);
    this.reminderPreferences.set(clean);
    this.writeLocalReminderPreferences(clean);
    await this.upsertPreferencesRow({ reminder_preferences: clean });
  }

  async saveGearState(
    equippedIds: readonly string[],
    customItems: readonly GearItem[]
  ): Promise<void> {
    const cleanIds = [...equippedIds];
    const cleanCustom = customItems.map((g) => ({ ...g, isCustom: true }));

    this.equippedGearIds.set(cleanIds);
    this.customGear.set(cleanCustom);
    writeCharacterStorageState({
      equippedGearIds: cleanIds,
      customGear: cleanCustom,
    });

    await this.upsertPreferencesRow({
      equipped_gear_ids: cleanIds,
      custom_gear: cleanCustom,
    });
  }

  async ensureCategory(label: string): Promise<WorkoutCategory> {
    const cleanLabel = label.trim();
    const normalized = cleanLabel.toUpperCase();
    const existing = this.categories().find(
      (c) =>
        c.id.toUpperCase() === normalized ||
        c.label.toUpperCase() === normalized ||
        c.shortLabel.toUpperCase() === normalized
    );

    if (existing) {
      return existing;
    }

    const usedColors = new Set(
      this.categories().map((c) => c.colorHex.toUpperCase())
    );
    const nextColor =
      CATEGORY_COLOR_PALETTE.find((hex) => !usedColors.has(hex.toUpperCase())) ??
      CATEGORY_COLOR_PALETTE[
        this.categories().length % CATEGORY_COLOR_PALETTE.length
      ];

    const formatted =
      cleanLabel.length <= 1
        ? cleanLabel.toUpperCase()
        : cleanLabel.charAt(0).toUpperCase() + cleanLabel.slice(1);

    const created = await this.upsertCategory(formatted, nextColor);
    return (
      created ?? {
        id: 'FULL_BODY',
        label: formatted || 'Full Body',
        shortLabel: (formatted || 'FULL').toUpperCase().slice(0, 12),
        colorHex: nextColor,
        isCustom: false,
      }
    );
  }

  async upsertCategory(
    label: string,
    colorHex: string,
    existingId?: string
  ): Promise<WorkoutCategory | null> {
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      return null;
    }

    const safeColor = this.normalizeHex(colorHex);
    const id = existingId?.trim() || this.slugifyCategoryId(cleanLabel);
    const existing = this.categories().find((c) => c.id === id);

    const category: WorkoutCategory = {
      id,
      label: cleanLabel,
      shortLabel: cleanLabel.toUpperCase().slice(0, 12),
      colorHex: safeColor,
      isCustom: existing ? existing.isCustom : !this.isBuiltInId(id),
    };

    const nextList = existing
      ? this.categories().map((c) => (c.id === id ? category : c))
      : [...this.categories(), category];

    this.categories.set(nextList);
    this.writeLocalCategories(nextList);

    try {
      const { error } = await this.supabase.from('workout_categories').upsert(
        {
          id: category.id,
          label: category.label,
          short_label: category.shortLabel,
          color_hex: category.colorHex,
          is_custom: category.isCustom,
        },
        { onConflict: 'id' }
      );
      this.cloudSynced.set(!error);
    } catch {
      this.cloudSynced.set(false);
    }

    return category;
  }

  async deleteCategory(categoryId: string): Promise<void> {
    if (this.isBuiltInId(categoryId)) {
      return;
    }

    const nextList = this.categories().filter((c) => c.id !== categoryId);
    this.categories.set(nextList);
    this.writeLocalCategories(nextList);

    try {
      const { error } = await this.supabase
        .from('workout_categories')
        .delete()
        .eq('id', categoryId);
      this.cloudSynced.set(!error);
    } catch {
      this.cloudSynced.set(false);
    }
  }

  getCategoryMeta(splitType: string): WorkoutCategory {
    const normalized = splitType.trim().toUpperCase();
    const found =
      this.categories().find((c) => c.id === splitType) ??
      this.categories().find((c) => c.id.toUpperCase() === normalized) ??
      this.categories().find((c) => c.shortLabel.toUpperCase() === normalized);

    if (found) {
      return found;
    }

    const fallback = getDefaultSplitMeta(splitType);
    return {
      id: splitType,
      label: fallback.label,
      shortLabel: fallback.shortLabel,
      colorHex: fallback.accentHex,
      isCustom: true,
    };
  }

  hexToRgba(hex: string, alpha: number): string {
    const clean = hex.replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
      return `rgba(6, 182, 212, ${alpha})`;
    }
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  private async upsertPreferencesRow(
    partial: Partial<UserPreferencesRow>
  ): Promise<void> {
    try {
      const payload: Record<string, unknown> = {
        id: PREFERENCES_ROW_ID,
        language: this.i18n.lang(),
        equipped_gear_ids: this.equippedGearIds(),
        custom_gear: this.customGear(),
        onboarding_completed: this.onboardingCompleted(),
        coach_context: this.coachContext(),
        reminder_preferences: this.reminderPreferences(),
        updated_at: new Date().toISOString(),
        ...partial,
      };
      let { error } = await this.supabase
        .from('user_preferences')
        .upsert(payload, { onConflict: 'id' });

      if (
        error &&
        this.isMissingPreferenceColumnError(error, [
          'coach_context',
          'reminder_preferences',
        ])
      ) {
        const {
          coach_context: _c,
          reminder_preferences: _r,
          ...legacyPayload
        } = payload;
        ({ error } = await this.supabase
          .from('user_preferences')
          .upsert(legacyPayload, { onConflict: 'id' }));
      }
      this.cloudSynced.set(!error);
    } catch {
      this.cloudSynced.set(false);
    }
  }

  private isMissingPreferenceColumnError(
    error: unknown,
    columns: readonly string[]
  ): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const errObj = error as { code?: string; message?: string; details?: string };
    const code = errObj.code ?? '';
    const text = `${errObj.message ?? ''} ${errObj.details ?? ''}`.toLowerCase();
    if (code !== '42703' && code !== 'PGRST204' && !text.includes('column')) {
      return false;
    }
    return columns.some((c) => text.includes(c.toLowerCase()));
  }

  private readLocalReminderPreferences(): ReminderPreferences {
    if (typeof localStorage === 'undefined') {
      return createDefaultReminderPreferences();
    }
    try {
      const raw = localStorage.getItem(REMINDERS_STORAGE_KEY);
      if (!raw) {
        return createDefaultReminderPreferences();
      }
      return sanitizeReminderPreferences(JSON.parse(raw));
    } catch {
      return createDefaultReminderPreferences();
    }
  }

  private writeLocalReminderPreferences(prefs: ReminderPreferences): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota errors
    }
  }

  private readLocalCoachContext(): CoachContextPreferences {
    if (typeof localStorage === 'undefined') {
      return createDefaultCoachContext();
    }
    try {
      const raw = localStorage.getItem(COACH_CONTEXT_STORAGE_KEY);
      if (!raw) {
        return createDefaultCoachContext();
      }
      return sanitizeCoachContext(JSON.parse(raw));
    } catch {
      return createDefaultCoachContext();
    }
  }

  private writeLocalCoachContext(context: CoachContextPreferences): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(COACH_CONTEXT_STORAGE_KEY, JSON.stringify(context));
    } catch {
      // Ignore storage quota errors
    }
  }

  private mergeCategories(rows: WorkoutCategoryRow[]): WorkoutCategory[] {
    const byId = new Map<string, WorkoutCategory>();
    for (const def of DEFAULT_CATEGORIES) {
      byId.set(def.id, def);
    }
    for (const row of rows) {
      if (!row.id || !row.label) {
        continue;
      }
      byId.set(row.id, {
        id: row.id,
        label: row.label,
        shortLabel: row.short_label || row.label.toUpperCase().slice(0, 12),
        colorHex: this.normalizeHex(row.color_hex),
        isCustom: Boolean(row.is_custom),
      });
    }
    return Array.from(byId.values());
  }

  private readLocalCategories(): WorkoutCategory[] {
    if (typeof localStorage === 'undefined') {
      return [...DEFAULT_CATEGORIES];
    }
    try {
      const raw = localStorage.getItem(CATEGORIES_STORAGE_KEY);
      if (!raw) {
        return [...DEFAULT_CATEGORIES];
      }
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return [...DEFAULT_CATEGORIES];
      }
      const map = new Map<string, WorkoutCategory>();
      for (const def of DEFAULT_CATEGORIES) {
        map.set(def.id, def);
      }
      for (const item of parsed) {
        if (
          item &&
          typeof item === 'object' &&
          typeof (item as WorkoutCategory).id === 'string' &&
          typeof (item as WorkoutCategory).label === 'string'
        ) {
          const cat = item as WorkoutCategory;
          map.set(cat.id, {
            id: cat.id,
            label: cat.label,
            shortLabel: cat.shortLabel || cat.label.toUpperCase().slice(0, 12),
            colorHex: this.normalizeHex(cat.colorHex),
            isCustom: Boolean(cat.isCustom),
          });
        }
      }
      return Array.from(map.values());
    } catch {
      return [...DEFAULT_CATEGORIES];
    }
  }

  private writeLocalCategories(categories: readonly WorkoutCategory[]): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
    } catch {
      // Ignore storage quota errors
    }
  }

  private sanitizeStringArray(raw: unknown, fallback: string[]): string[] {
    if (!Array.isArray(raw)) {
      return fallback;
    }
    return raw.filter((item): item is string => typeof item === 'string');
  }

  private sanitizeGearArray(raw: unknown): GearItem[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw
      .filter(
        (item): item is GearItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as GearItem).id === 'string' &&
          typeof (item as GearItem).name === 'string' &&
          typeof (item as GearItem).bonusLabel === 'string' &&
          typeof (item as GearItem).icon === 'string'
      )
      .map((item) => ({ ...item, isCustom: true }));
  }

  private slugifyCategoryId(label: string): string {
    const base = label
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 20);
    return `${base || 'CAT'}_${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  private normalizeHex(hex: string): string {
    return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toUpperCase() : CATEGORY_COLOR_PALETTE[0];
  }

  private isBuiltInId(id: string): boolean {
    return id === 'UPPER' || id === 'LOWER' || id === 'FULL_BODY';
  }

  private readLocalOnboardingFlag(): boolean {
    if (typeof localStorage === 'undefined') {
      return false;
    }
    try {
      return localStorage.getItem(ONBOARDING_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  }

  private writeLocalOnboardingFlag(completed: boolean): void {
    if (typeof localStorage === 'undefined') {
      return;
    }
    try {
      localStorage.setItem(ONBOARDING_STORAGE_KEY, completed ? 'true' : 'false');
    } catch {
      // Ignore storage quota errors
    }
  }
}
