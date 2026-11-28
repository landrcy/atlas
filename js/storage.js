/* ==========================================================================
   js/storage.js — Local Per-Person Persistence (IndexedDB Photos + Metadata)
   Supports hundreds of real travel photos without localStorage 5MB overflow,
   plus full portable .atlas.json export/import backups.
   ========================================================================== */

window.AtlasStorage = (() => {
  const PINS_KEY = 'atlas_pins_v1';
  const PREFS_KEY = 'atlas_prefs_v1';
  const DB_NAME = 'atlas_media_v1';
  const PHOTO_STORE = 'photos';

  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve) => {
      if (!('indexedDB' in window)) {
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(PHOTO_STORE)) {
            db.createObjectStore(PHOTO_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function uid(prefix = 'id') {
    if (window.crypto && crypto.randomUUID) {
      return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
    }
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  /* ------------------------------------------------------------------------
     Pin Metadata & Preferences (localStorage — instant sync boot)
     ------------------------------------------------------------------------ */

  function loadPins() {
    try {
      const raw = localStorage.getItem(PINS_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function savePins(pins) {
    try {
      localStorage.setItem(PINS_KEY, JSON.stringify(pins));
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadPrefs() {
    const defaults = {
      style: 'earth',
      units: 'mi',
      showLine: true,
      autoSpin: true,
    };
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch (_) {
      return defaults;
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  /* ------------------------------------------------------------------------
     Client-Side Image Compression + IndexedDB Storage
     ------------------------------------------------------------------------ */

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Could not read image'));
      reader.readAsDataURL(file);
    });
  }

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = src;
    });
  }

  function renderResizedDataUrl(img, maxDim, quality) {
    let w = img.naturalWidth || img.width;
    let h = img.naturalHeight || img.height;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  }

  async function compressImageFile(file) {
    const rawUrl = await readFileAsDataUrl(file);
    const img = await loadImageElement(rawUrl);
    const full = renderResizedDataUrl(img, 1440, 0.84);
    const thumb = renderResizedDataUrl(img, 260, 0.78);
    return {
      id: uid('ph'),
      name: file.name || 'photo.jpg',
      full,
      thumb,
      createdAt: Date.now(),
    };
  }

  async function putPhoto(photoRecord) {
    const db = await openDB();
    if (!db) return photoRecord;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(PHOTO_STORE, 'readwrite');
        tx.objectStore(PHOTO_STORE).put(photoRecord);
        tx.oncomplete = () => resolve(photoRecord);
        tx.onerror = () => resolve(photoRecord);
      } catch (_) {
        resolve(photoRecord);
      }
    });
  }

  async function getPhoto(id) {
    const db = await openDB();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(PHOTO_STORE, 'readonly');
        const req = tx.objectStore(PHOTO_STORE).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function getPhotosByIds(ids) {
    if (!ids || !ids.length) return [];
    const results = await Promise.all(ids.map((id) => getPhoto(id)));
    return results.filter(Boolean);
  }

  async function deletePhotosByIds(ids) {
    if (!ids || !ids.length) return;
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(PHOTO_STORE, 'readwrite');
        const store = tx.objectStore(PHOTO_STORE);
        for (const id of ids) store.delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  async function clearAllPhotos() {
    const db = await openDB();
    if (!db) return;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(PHOTO_STORE, 'readwrite');
        tx.objectStore(PHOTO_STORE).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (_) {
        resolve();
      }
    });
  }

  /* ------------------------------------------------------------------------
     Export & Import Portable .atlas.json Backup (Pins + Photos)
     ------------------------------------------------------------------------ */

  async function exportBackup(pins, prefs) {
    const allPhotoIds = [];
    for (const pin of pins) {
      for (const pid of pin.photoIds || []) allPhotoIds.push(pid);
    }
    const photos = await getPhotosByIds(allPhotoIds);
    return {
      app: 'atlas',
      version: 1,
      exportedAt: new Date().toISOString(),
      prefs,
      pins,
      photos,
    };
  }

  async function importBackup(payload) {
    if (!payload || !Array.isArray(payload.pins)) {
      throw new Error('Invalid atlas backup file');
    }
    const photos = Array.isArray(payload.photos) ? payload.photos : [];
    for (const ph of photos) {
      if (ph && ph.id && ph.full) {
        await putPhoto(ph);
      }
    }
    const cleanPins = payload.pins
      .filter((p) => p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)))
      .map((p) => ({
        id: p.id || uid('pin'),
        title: String(p.title || 'Pinned Place').slice(0, 120),
        country: String(p.country || ''),
        lat: Number(p.lat),
        lng: Number(p.lng),
        date: String(p.date || ''),
        time: String(p.time || ''),
        blurb: String(p.blurb || '').slice(0, 2000),
        color: String(p.color || '#d94f30'),
        photoIds: Array.isArray(p.photoIds) ? p.photoIds : [],
        thumbUrl: typeof p.thumbUrl === 'string' ? p.thumbUrl : '',
        createdAt: Number(p.createdAt) || Date.now(),
      }));
    savePins(cleanPins);
    return cleanPins;
  }

  return {
    uid,
    loadPins,
    savePins,
    loadPrefs,
    savePrefs,
    compressImageFile,
    putPhoto,
    getPhoto,
    getPhotosByIds,
    deletePhotosByIds,
    clearAllPhotos,
    exportBackup,
    importBackup,
  };
})();
