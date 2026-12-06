// --- LOCAL PRIVATE BACKEND ---
const Backend = {
  currentUser: null,
  
  init() {
    const loggedIn = localStorage.getItem('taskApp_loggedInUser');
    if (loggedIn) {
      this.currentUser = JSON.parse(loggedIn);
      this.loadUserData();
      return true;
    }
    this.currentUser = { id: 'local_workspace', name: 'Student', email: 'Personal Workspace' };
    localStorage.setItem('taskApp_loggedInUser', JSON.stringify(this.currentUser));
    this.loadUserData();
    return true;
  },
  
  logout() {
    this.saveUserData();
    localStorage.removeItem('taskApp_started');
    gt('welcome');
  },

  _quotaWarned: false,

  _safeSetItem(key, value) {
    try {
      localStorage.setItem(key, value);
      this._quotaWarned = false;
      return true;
    } catch (err) {
      if (!this._quotaWarned) {
        this._quotaWarned = true;
        const msg = 'Browser storage is full, so this change could not be saved. Try removing large files or older uploads.';
        if (typeof openAlertModal === 'function') openAlertModal('Storage Limit Reached', msg);
        else if (typeof toast === 'function') toast(msg, 4000);
        else window.alert(msg);
      }
      return false;
    }
  },

  updatePref(key, value) {
    if (!this.currentUser) return false;
    const prevValue = this.currentUser[key];
    this.currentUser[key] = value;
    const users = JSON.parse(localStorage.getItem('taskApp_users') || '{}');
    users[this.currentUser.email] = this.currentUser;
    const okUsers = this._safeSetItem('taskApp_users', JSON.stringify(users));
    const okCurr = okUsers && this._safeSetItem('taskApp_loggedInUser', JSON.stringify(this.currentUser));
    if (!okCurr) {
      this.currentUser[key] = prevValue;
      return false;
    }
    return true;
  },

  loadUserData() {
    if (!this.currentUser) return;
    const data = localStorage.getItem(`taskApp_data_${this.currentUser.id}`);
    if (data) { 
      const parsed = JSON.parse(data); 
      S.tasks = parsed.tasks || []; 
      
      S.subjects = parsed.subjects || []; 
      S.subjects = S.subjects.map(s => {
        if (!s.ac) {
          const colorDict = { STEM: { col: '#DFF7F6', ac: '#5ECFCB', tc: '#1F4F4D' }, Humanities: { col: '#E8E6FF', ac: '#9A90F5', tc: '#2E2A5E' }, Languages: { col: '#FFE4EC', ac: '#FF8FB1', tc: '#5A1F2F' }, Arts: { col: '#FFF4CC', ac: '#FFD666', tc: '#5A4A1F' }, Other: { col: '#DFF5E1', ac: '#7BC47F', tc: '#1E3D2F' } };
          const theme = colorDict[s.category] || colorDict['Other'];
          s.col = theme.col; s.ac = theme.ac; s.tc = theme.tc;
        }
        return s;
      });
      
      S.schedule = parsed.schedule || []; 
      if (Array.isArray(parsed.habits)) S.habits = parsed.habits;
      if (typeof parsed.focusMinutes === 'number') S.focusMinutes = parsed.focusMinutes;
      if (typeof parsed.focusSessions === 'number') S.focusSessions = parsed.focusSessions;
      if (typeof parsed.scratchpad === 'string') S.scratchpad = parsed.scratchpad;
      if (typeof parsed.dailyGoal === 'number') S.dailyGoal = parsed.dailyGoal;
    }
  },
  
  saveUserData() {
    if (!this.currentUser) return;
    const data = {
      tasks: S.tasks,
      subjects: S.subjects,
      schedule: S.schedule,
      habits: S.habits,
      focusMinutes: S.focusMinutes,
      focusSessions: S.focusSessions,
      scratchpad: S.scratchpad,
      dailyGoal: S.dailyGoal
    };
    this._safeSetItem(`taskApp_data_${this.currentUser.id}`, JSON.stringify(data));
  },

  exportWorkspace() {
    return {
      app: 'Lunex',
      version: 2,
      exportedAt: new Date().toISOString(),
      user: {
        name: this.currentUser?.name || 'Student',
        theme: this.currentUser?.theme || 'light',
        themeColor: this.currentUser?.themeColor || 'forest',
        avatar: this.currentUser?.avatar || ''
      },
      data: {
        tasks: S.tasks || [],
        subjects: S.subjects || [],
        schedule: S.schedule || [],
        habits: S.habits || [],
        focusMinutes: S.focusMinutes || 0,
        focusSessions: S.focusSessions || 0,
        scratchpad: S.scratchpad || '',
        dailyGoal: S.dailyGoal || 5
      }
    };
  },

  async exportWorkspaceAsync() {
    const payload = this.exportWorkspace();
    const embeddedFiles = {};
    if (typeof FileVault !== 'undefined') {
      for (const sub of (S.subjects || [])) {
        for (const item of (sub.fileSystem || [])) {
          if (item && item.storage === 'idb' && !item.data) {
            const blob = await FileVault.getBlob(item.id);
            if (blob) {
              embeddedFiles[String(item.id)] = await FileVault.blobToDataUrl(blob);
            }
          }
        }
      }
    }
    payload.embeddedFiles = embeddedFiles;
    return payload;
  },

  importWorkspace(payload) {
    const src = payload && (payload.data || payload);
    if (!src || !Array.isArray(src.tasks)) return false;
    S.tasks = src.tasks;
    if (Array.isArray(src.subjects)) S.subjects = src.subjects;
    if (Array.isArray(src.schedule)) S.schedule = src.schedule;
    if (Array.isArray(src.habits)) S.habits = src.habits;
    if (typeof src.focusMinutes === 'number') S.focusMinutes = src.focusMinutes;
    if (typeof src.focusSessions === 'number') S.focusSessions = src.focusSessions;
    if (typeof src.scratchpad === 'string') S.scratchpad = src.scratchpad;
    if (typeof src.dailyGoal === 'number') S.dailyGoal = src.dailyGoal;
    if (payload.user) {
      if (payload.user.name) this.updatePref('name', payload.user.name);
      if (payload.user.theme) this.updatePref('theme', payload.user.theme);
      if (payload.user.themeColor) this.updatePref('themeColor', payload.user.themeColor);
      if (typeof payload.user.avatar === 'string') this.updatePref('avatar', payload.user.avatar);
    }
    this.saveUserData();
    return true;
  },

  async importWorkspaceAsync(payload) {
    if (!this.importWorkspace(payload)) return false;
    const embedded = payload && payload.embeddedFiles;
    if (typeof FileVault !== 'undefined') {
      await FileVault.clearAll();
      if (embedded && typeof embedded === 'object') {
        for (const [id, dataUrl] of Object.entries(embedded)) {
          const blob = FileVault.dataUrlToBlob(dataUrl);
          if (blob) await FileVault.saveBlob(id, blob);
        }
      }
    }
    this.saveUserData();
    return true;
  }
};

// IndexedDB binary store for Photos & PDFs (avoids 5MB localStorage Base64 bloat)
const FileVault = {
  _dbPromise: null,
  _urlCache: {},

  _open() {
    if (this._dbPromise) return this._dbPromise;
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    this._dbPromise = new Promise(resolve => {
      try {
        const req = indexedDB.open('lunex_files_db', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
    return this._dbPromise;
  },

  blobToDataUrl(blob) {
    return new Promise(resolve => {
      try {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result || '');
        reader.onerror = () => resolve('');
        reader.readAsDataURL(blob);
      } catch (e) {
        resolve('');
      }
    });
  },

  dataUrlToBlob(dataUrl) {
    try {
      if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.includes(',')) return null;
      const parts = dataUrl.split(',');
      const mimeMatch = parts[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
      const bin = atob(parts[1]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Blob([bytes], { type: mime });
    } catch (e) {
      return null;
    }
  },

  async saveBlob(id, blob) {
    const db = await this._open();
    if (!db) return false;
    return new Promise(resolve => {
      try {
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').put(blob, String(id));
        tx.oncomplete = () => {
          if (this._urlCache[id]) { URL.revokeObjectURL(this._urlCache[id]); delete this._urlCache[id]; }
          this._urlCache[id] = URL.createObjectURL(blob);
          resolve(true);
        };
        tx.onerror = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  },

  async getBlob(id) {
    const db = await this._open();
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const tx = db.transaction('files', 'readonly');
        const req = tx.objectStore('files').get(String(id));
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  },

  async getUrl(fileRecord) {
    if (!fileRecord) return '';
    if (fileRecord.data) return fileRecord.data;
    if (this._urlCache[fileRecord.id]) return this._urlCache[fileRecord.id];
    const blob = await this.getBlob(fileRecord.id);
    if (!blob) return '';
    const url = URL.createObjectURL(blob);
    this._urlCache[fileRecord.id] = url;
    return url;
  },

  async deleteMany(ids) {
    const list = (ids || []).map(String);
    list.forEach(id => {
      if (this._urlCache[id]) { URL.revokeObjectURL(this._urlCache[id]); delete this._urlCache[id]; }
    });
    const db = await this._open();
    if (!db || !list.length) return;
    try {
      const tx = db.transaction('files', 'readwrite');
      const store = tx.objectStore('files');
      list.forEach(id => store.delete(id));
    } catch (e) {}
  },

  async clearAll() {
    Object.keys(this._urlCache).forEach(id => {
      URL.revokeObjectURL(this._urlCache[id]);
      delete this._urlCache[id];
    });
    const db = await this._open();
    if (!db) return;
    return new Promise(resolve => {
      try {
        const tx = db.transaction('files', 'readwrite');
        tx.objectStore('files').clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (e) {
        resolve();
      }
    });
  }
};

// Auto-save database continuously in the background
setInterval(() => {
  if (Backend.currentUser) Backend.saveUserData();
}, 1500);