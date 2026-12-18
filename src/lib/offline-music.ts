const DB_NAME = 'bongo_downloads';
const STORE_NAME = 'songs';
const DB_VERSION = 1;

export interface OfflineSongRecord {
  id: string;
  title: string;
  artist: string;
  audio_url: string;
  cover_url: string | null;
  audio_blob: Blob;
  size: number;
  downloaded_at: number;
  content_type?: string;
}

export type OfflineSongInfo = Omit<OfflineSongRecord, 'audio_blob'>;

function openOfflineDB(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('Offline storage is not available on this device.'));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error || new Error('Could not open offline storage.'));
    request.onblocked = () => reject(new Error('Offline storage is busy. Close and reopen the app, then try again.'));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Offline storage request failed.'));
  });
}

export async function saveOfflineSong(record: OfflineSongRecord): Promise<void> {
  const db = await openOfflineDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Could not save the downloaded song.'));
      tx.onabort = () => reject(tx.error || new Error('Saving the downloaded song was interrupted.'));
    });
  } finally {
    db.close();
  }
}

export async function getOfflineAudioBlob(songId: string): Promise<Blob | null> {
  const db = await openOfflineDB();
  try {
    const record = await requestResult<OfflineSongRecord | undefined>(
      db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(songId)
    );
    return record?.audio_blob instanceof Blob && record.audio_blob.size > 0 ? record.audio_blob : null;
  } finally {
    db.close();
  }
}

export async function getOfflineSongs(): Promise<OfflineSongInfo[]> {
  const db = await openOfflineDB();
  try {
    const records = await requestResult<OfflineSongRecord[]>(
      db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll()
    );
    return records
      .filter(record => record.audio_blob instanceof Blob && record.audio_blob.size > 0)
      .map(({ audio_blob: _blob, ...info }) => info)
      .sort((a, b) => b.downloaded_at - a.downloaded_at);
  } finally {
    db.close();
  }
}

export async function deleteOfflineSong(songId: string): Promise<void> {
  const db = await openOfflineDB();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(songId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Could not remove the downloaded song.'));
      tx.onabort = () => reject(tx.error || new Error('Removing the downloaded song was interrupted.'));
    });
  } finally {
    db.close();
  }
}

export async function isSongDownloaded(songId: string): Promise<boolean> {
  return (await getOfflineAudioBlob(songId)) !== null;
}

/** Ask Android WebView / supported browsers to keep offline music storage persistent. */
export async function requestPersistentOfflineStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch (error) {
    console.warn('Persistent storage request was not granted:', error);
  }
  return false;
}

export async function getOfflineStorageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (!estimate) return null;
    return { usage: estimate.usage || 0, quota: estimate.quota || 0 };
  } catch {
    return null;
  }
}
