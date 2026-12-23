const DATABASE_NAME = 'woahsim-studio-drafts';
const STORE_NAME = 'drafts';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function transact(mode, operation) {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = operation(transaction.objectStore(STORE_NAME));
      transaction.oncomplete = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

export function saveDraft(draft) {
  return transact('readwrite', store => store.put(draft));
}

export function getDraft(id) {
  return transact('readonly', store => store.get(id));
}

export async function listDrafts(accountId) {
  const drafts = await transact('readonly', store => store.getAll());
  return drafts.filter(draft => draft.accountId === accountId).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function deleteDraft(id) {
  return transact('readwrite', store => store.delete(id));
}
