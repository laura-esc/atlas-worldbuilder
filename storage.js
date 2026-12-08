// Hands the open project from the home page to the studio page, inside your browser.
// (IndexedDB, because map images are too big for localStorage.)
function storage(mode, action) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("map-studio", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("current");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const transaction = db.transaction("current", mode);
      const request = action(transaction.objectStore("current"));
      transaction.oncomplete = () => { db.close(); resolve(request.result); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}
const storeSession = (session) => storage("readwrite", (s) => s.put(session, "session"));
const loadSession = () => storage("readonly", (s) => s.get("session"));
