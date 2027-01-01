import type {
  ActivityEntry,
  AppSettings,
  Bookmark,
  GhostExportPayload,
  PlaceSelection,
  SavedRoute,
} from '../types/ghost';
import {
  createStarterBookmarks,
  createStarterRoutes,
  DEFAULT_SETTINGS,
  INITIAL_SELECTION,
} from './presets';

const DB_NAME = 'ghost_location_studio';
const DB_VERSION = 1;
const STORE_KV = 'kv';

const KEY_BOOKMARKS = 'bookmarks';
const KEY_ROUTES = 'routes';
const KEY_HISTORY = 'history';
const KEY_SETTINGS = 'settings';
const KEY_SELECTION = 'selection';
const KEY_INITIALIZED = 'initialized_v1';

export const THEME_BOOT_KEY = 'ghost:theme';

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  if (!db) {
    try {
      const raw = localStorage.getItem(`ghost:${key}`);
      return raw ? (JSON.parse(raw) as T) : undefined;
    } catch {
      return undefined;
    }
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  if (!db) {
    try {
      localStorage.setItem(`ghost:${key}`, JSON.stringify(value));
    } catch {
      // storage quota exceeded
    }
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export interface HydratedState {
  bookmarks: Bookmark[];
  routes: SavedRoute[];
  history: ActivityEntry[];
  settings: AppSettings;
  selection: PlaceSelection;
}

export async function loadPersistedState(): Promise<HydratedState> {
  const initialized = await idbGet<boolean>(KEY_INITIALIZED);
  if (!initialized) {
    const bookmarks = createStarterBookmarks();
    const routes = createStarterRoutes();
    const settings = { ...DEFAULT_SETTINGS };
    const selection = { ...INITIAL_SELECTION };
    await Promise.all([
      idbSet(KEY_BOOKMARKS, bookmarks),
      idbSet(KEY_ROUTES, routes),
      idbSet(KEY_HISTORY, []),
      idbSet(KEY_SETTINGS, settings),
      idbSet(KEY_SELECTION, selection),
      idbSet(KEY_INITIALIZED, true),
    ]);
    syncThemeBootPref(settings.theme);
    return { bookmarks, routes, history: [], settings, selection };
  }

  const [bookmarks, routes, history, settings, selection] = await Promise.all([
    idbGet<Bookmark[]>(KEY_BOOKMARKS),
    idbGet<SavedRoute[]>(KEY_ROUTES),
    idbGet<ActivityEntry[]>(KEY_HISTORY),
    idbGet<AppSettings>(KEY_SETTINGS),
    idbGet<PlaceSelection>(KEY_SELECTION),
  ]);

  const mergedSettings: AppSettings = { ...DEFAULT_SETTINGS, ...(settings ?? {}) };
  syncThemeBootPref(mergedSettings.theme);

  return {
    bookmarks: bookmarks ?? createStarterBookmarks(),
    routes: routes ?? [],
    history: history ?? [],
    settings: mergedSettings,
    selection: selection ?? INITIAL_SELECTION,
  };
}

export function syncThemeBootPref(theme: AppSettings['theme']): void {
  try {
    localStorage.setItem(THEME_BOOT_KEY, theme);
  } catch {
    // ignore private browsing errors
  }
}

export const persistBookmarks = (data: Bookmark[]) => idbSet(KEY_BOOKMARKS, data);
export const persistRoutes = (data: SavedRoute[]) => idbSet(KEY_ROUTES, data);
export const persistHistory = (data: ActivityEntry[]) => idbSet(KEY_HISTORY, data.slice(0, 120));
export const persistSettings = (data: AppSettings) => {
  syncThemeBootPref(data.theme);
  return idbSet(KEY_SETTINGS, data);
};
export const persistSelection = (data: PlaceSelection) => idbSet(KEY_SELECTION, data);

export function buildExportPayload(state: {
  bookmarks: Bookmark[];
  routes: SavedRoute[];
  history: ActivityEntry[];
  settings: AppSettings;
}): GhostExportPayload {
  return {
    version: 1,
    app: 'GHOST',
    exportedAt: new Date().toISOString(),
    bookmarks: state.bookmarks,
    routes: state.routes,
    history: state.history,
    settings: state.settings,
  };
}

export function parseImportPayload(raw: string): GhostExportPayload | null {
  try {
    const parsed = JSON.parse(raw) as Partial<GhostExportPayload>;
    if (parsed.app !== 'GHOST' || parsed.version !== 1) return null;
    if (!Array.isArray(parsed.bookmarks) || !Array.isArray(parsed.routes)) return null;
    return {
      version: 1,
      app: 'GHOST',
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      bookmarks: parsed.bookmarks,
      routes: parsed.routes,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return null;
  }
}

export async function resetAllPersistedData(): Promise<HydratedState> {
  const bookmarks = createStarterBookmarks();
  const routes = createStarterRoutes();
  const settings = { ...DEFAULT_SETTINGS };
  const selection = { ...INITIAL_SELECTION };
  await Promise.all([
    idbSet(KEY_BOOKMARKS, bookmarks),
    idbSet(KEY_ROUTES, routes),
    idbSet(KEY_HISTORY, []),
    idbSet(KEY_SETTINGS, settings),
    idbSet(KEY_SELECTION, selection),
    idbSet(KEY_INITIALIZED, true),
  ]);
  syncThemeBootPref(settings.theme);
  return { bookmarks, routes, history: [], settings, selection };
}
