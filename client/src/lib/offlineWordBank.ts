import type { WordBankItem } from '@thunivu/shared';

const DB_NAME = 'thunivu-offline';
const STORE_NAME = 'wordBank';
const OPT_IN_KEY = 'thunivu-offline-wordbank-optin';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Could not open IndexedDB'));
  });
}

export function isOfflineWordBankEnabled(): boolean {
  try {
    return window.localStorage.getItem(OPT_IN_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setOfflineWordBankEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(OPT_IN_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

export async function saveOfflineWordBank(items: WordBankItem[]): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      for (const item of items) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Write failed'));
    });
    db.close();
  } catch {
    // non-fatal on restricted browsers
  }
}

export async function readOfflineWordBank(): Promise<WordBankItem[]> {
  try {
    const db = await openDb();
    const rows = await new Promise<WordBankItem[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as WordBankItem[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Read failed'));
    });
    db.close();
    return rows;
  } catch {
    return [];
  }
}

/**
 * Shared-device privacy cleanup: permanently wipes the opt-in offline Word Bank
 * IndexedDB store and resets the opt-in flag. Called on logout and opt-out.
 */
export async function clearOfflineWordBank(): Promise<void> {
  setOfflineWordBankEnabled(false);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Clear failed'));
    });
    db.close();
  } catch {
    // ignore if unavailable
  }
}
