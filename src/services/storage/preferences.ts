import type { AppSettings } from '@/src/types';
import { DEFAULT_SETTINGS } from '@/src/utils/defaults';

const SETTINGS_KEY = 'forticise_settings_v1';
const ACTIVE_ENV_KEY = 'forticise_active_env_v1';
const ONBOARDED_KEY = 'forticise_seeded_v1';

export function loadSettings(): AppSettings {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_SETTINGS };
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function loadActiveEnvironmentId(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(ACTIVE_ENV_KEY) || null;
  } catch {
    return null;
  }
}

export function saveActiveEnvironmentId(id: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (id) {
      localStorage.setItem(ACTIVE_ENV_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_ENV_KEY);
    }
  } catch {
    // Ignore quota errors
  }
}

export function hasSeededWorkspace(): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(ONBOARDED_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markWorkspaceSeeded(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(ONBOARDED_KEY, 'true');
  } catch {
    // Ignore quota errors
  }
}

export function clearLocalPreferences(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(SETTINGS_KEY);
    localStorage.removeItem(ACTIVE_ENV_KEY);
    localStorage.removeItem(ONBOARDED_KEY);
  } catch {
    // Ignore
  }
}
