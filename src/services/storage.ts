import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  DEFAULT_USER_SETTINGS,
  INITIAL_STARTER_BASKET,
} from '../data/saStaples';
import type {
  BasketItem,
  ElectricityPurchaseLog,
  LoyaltyCard,
  PriceHistoryEntry,
  ScannedReceipt,
  StapleItem,
  UserSettings,
} from '../types';

interface RandSenseDB extends DBSchema {
  kv: {
    key: string;
    value: unknown;
  };
}

const DB_NAME = 'randsense_sa_db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const FALLBACK_PREFIX = 'randsense_sa_v1_';

const KEYS = {
  BASKET: 'basket_items',
  CUSTOM_STAPLES: 'custom_staples',
  PRICE_HISTORY: 'price_history',
  RECEIPTS: 'scanned_receipts',
  LOYALTY_CARDS: 'loyalty_cards',
  ELECTRICITY_LOGS: 'electricity_logs',
  SETTINGS: 'user_settings',
  INITIALIZED: 'user_initialized_v1',
} as const;

let dbPromise: Promise<IDBPDatabase<RandSenseDB>> | null = null;

async function getDb(): Promise<IDBPDatabase<RandSenseDB> | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return null;
  }
  if (!dbPromise) {
    dbPromise = openDB<RandSenseDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      },
    });
  }
  try {
    return await dbPromise;
  } catch {
    return null;
  }
}

async function readItem<T>(key: string, fallback: T): Promise<T> {
  const db = await getDb();
  if (db) {
    try {
      const value = await db.get(STORE_NAME, key);
      if (value !== undefined) {
        return value as T;
      }
    } catch {
      // Fallback to localStorage below
    }
  }
  try {
    const raw = window.localStorage.getItem(`${FALLBACK_PREFIX}${key}`);
    if (raw !== null) {
      return JSON.parse(raw) as T;
    }
  } catch {
    // Ignore storage read issues
  }
  return fallback;
}

async function writeItem<T>(key: string, value: T): Promise<void> {
  const db = await getDb();
  if (db) {
    try {
      await db.put(STORE_NAME, value, key);
    } catch {
      // Continue to localStorage backup
    }
  }
  try {
    window.localStorage.setItem(`${FALLBACK_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore quota errors
  }
}

export interface AppPersistedState {
  basket: BasketItem[];
  customStaples: StapleItem[];
  priceHistory: PriceHistoryEntry[];
  receipts: ScannedReceipt[];
  loyaltyCards: LoyaltyCard[];
  electricityLogs: ElectricityPurchaseLog[];
  settings: UserSettings;
}

export async function loadPersistedState(): Promise<AppPersistedState> {
  const initialized = await readItem<boolean>(KEYS.INITIALIZED, false);

  const [
    basket,
    customStaples,
    priceHistory,
    receipts,
    loyaltyCards,
    electricityLogs,
    savedSettings,
  ] = await Promise.all([
    readItem<BasketItem[]>(
      KEYS.BASKET,
      initialized ? [] : INITIAL_STARTER_BASKET
    ),
    readItem<StapleItem[]>(KEYS.CUSTOM_STAPLES, []),
    readItem<PriceHistoryEntry[]>(KEYS.PRICE_HISTORY, []),
    readItem<ScannedReceipt[]>(KEYS.RECEIPTS, []),
    readItem<LoyaltyCard[]>(KEYS.LOYALTY_CARDS, []),
    readItem<ElectricityPurchaseLog[]>(KEYS.ELECTRICITY_LOGS, []),
    readItem<Partial<UserSettings>>(KEYS.SETTINGS, {}),
  ]);

  if (!initialized) {
    await writeItem(KEYS.INITIALIZED, true);
    await writeItem(KEYS.BASKET, INITIAL_STARTER_BASKET);
  }

  const settings: UserSettings = {
    ...DEFAULT_USER_SETTINGS,
    ...savedSettings,
    storeDistancesKm: {
      ...DEFAULT_USER_SETTINGS.storeDistancesKm,
      ...(savedSettings.storeDistancesKm ?? {}),
    },
    customTariffBlocks:
      savedSettings.customTariffBlocks && savedSettings.customTariffBlocks.length > 0
        ? savedSettings.customTariffBlocks
        : DEFAULT_USER_SETTINGS.customTariffBlocks,
  };

  return {
    basket,
    customStaples,
    priceHistory,
    receipts,
    loyaltyCards,
    electricityLogs,
    settings,
  };
}

export const storageRepo = {
  saveBasket: (items: BasketItem[]) => writeItem(KEYS.BASKET, items),
  saveCustomStaples: (items: StapleItem[]) => writeItem(KEYS.CUSTOM_STAPLES, items),
  savePriceHistory: (items: PriceHistoryEntry[]) => writeItem(KEYS.PRICE_HISTORY, items),
  saveReceipts: (items: ScannedReceipt[]) => writeItem(KEYS.RECEIPTS, items),
  saveLoyaltyCards: (cards: LoyaltyCard[]) => writeItem(KEYS.LOYALTY_CARDS, cards),
  saveElectricityLogs: (logs: ElectricityPurchaseLog[]) =>
    writeItem(KEYS.ELECTRICITY_LOGS, logs),
  saveSettings: (settings: UserSettings) => writeItem(KEYS.SETTINGS, settings),

  async clearAllUserData(): Promise<AppPersistedState> {
    const emptyState: AppPersistedState = {
      basket: [],
      customStaples: [],
      priceHistory: [],
      receipts: [],
      loyaltyCards: [],
      electricityLogs: [],
      settings: { ...DEFAULT_USER_SETTINGS },
    };

    await Promise.all([
      writeItem(KEYS.BASKET, emptyState.basket),
      writeItem(KEYS.CUSTOM_STAPLES, emptyState.customStaples),
      writeItem(KEYS.PRICE_HISTORY, emptyState.priceHistory),
      writeItem(KEYS.RECEIPTS, emptyState.receipts),
      writeItem(KEYS.LOYALTY_CARDS, emptyState.loyaltyCards),
      writeItem(KEYS.ELECTRICITY_LOGS, emptyState.electricityLogs),
      writeItem(KEYS.SETTINGS, emptyState.settings),
      writeItem(KEYS.INITIALIZED, true),
    ]);

    return emptyState;
  },
};
