const DB_NAME = 'bongo_downloads';
const STORE_NAME = 'songs';

function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Returns the locally stored audio file, or null when this song is not downloaded. */
export async function getOfflineAudioBlob(songId: string): Promise<Blob | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await openOfflineDB();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(songId);
      request.onsuccess = () => resolve(request.result?.audio_blob instanceof Blob ? request.result.audio_blob : null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function isSongDownloaded(songId: string): Promise<boolean> {
  return (await getOfflineAudioBlob(songId)) !== null;
}
