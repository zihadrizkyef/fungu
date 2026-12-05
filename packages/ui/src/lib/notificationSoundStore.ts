/**
 * Penyimpanan blob audio untuk bunyi notifikasi milik user.
 *
 * Blob tidak disimpan di localStorage karena file audio bisa beberapa MB dan
 * localStorage hanya untuk teks kecil. IndexedDB juga tersedia di Desktop dan Web,
 * jadi tidak perlu IPC baru ke main process. Bila IndexedDB tidak tersedia,
 * operasi gagal dan pemanggil menampilkan pesan; pemutaran tetap jatuh ke bunyi bawaan.
 */

const DATABASE_NAME = "zcode-notification-sounds";
const STORE_NAME = "sounds";
const CUSTOM_SOUND_KEY = "custom";
const DATABASE_VERSION = 1;

function indexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined" && indexedDB !== null;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!indexedDbAvailable()) {
      reject(new Error("IndexedDB is not available"));
      return;
    }

    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = operation(transaction.objectStore(STORE_NAME));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("IndexedDB transaction aborted"));
    });
  } finally {
    database.close();
  }
}

export async function saveCustomNotificationSoundBlob(blob: Blob): Promise<void> {
  await withStore("readwrite", (store) => store.put(blob, CUSTOM_SOUND_KEY));
}

export async function loadCustomNotificationSoundBlob(): Promise<Blob | null> {
  try {
    const value = await withStore<unknown>("readonly", (store) =>
      store.get(CUSTOM_SOUND_KEY),
    );
    return value instanceof Blob ? value : null;
  } catch {
    return null;
  }
}

export async function deleteCustomNotificationSoundBlob(): Promise<void> {
  try {
    await withStore("readwrite", (store) => store.delete(CUSTOM_SOUND_KEY));
  } catch {
    // Blob yang sudah tidak ada sama dengan tujuan pembersihan; jangan gagalkan UI.
  }
}
