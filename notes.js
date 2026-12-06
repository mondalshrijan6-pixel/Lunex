function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function hydrateMediaThumbs(fs, container) {
  if (!container || typeof FileVault === 'undefined') return;
  container.querySelectorAll('img[data-vault-id]').forEach(img => {
    const id = img.getAttribute('data-vault-id');
    const file = (fs || []).find(f => String(f.id) === String(id));
    if (!file) return;
    FileVault.getUrl(file).then(url => {
      if (url && img.isConnected) img.src = url;
    });
  });
}

function setNotesSearch(val) {
  S.notesSearch = val || '';
  renderNotes(true);
}

// --- NAVIGATION & INITIALIZATION ---
function openSubjectNotes(id){
  S.currentSubjectId = id;
  S.currentFolderId = null;
  S.notesSearch = '';
  gt('notes'); // This completely skips the old popup and goes to the full page
}

function renderNotes(keepSearchFocus = false) {
  const sub = S.subjects.find(s => s.id === S.currentSubjectId);
  if (!sub) return gt('subjects');
  const fs = sub.fileSystem || [];
  const query = (S.notesSearch || '').trim().toLowerCase();
  let headerTitle = sub.name;
  let items = [];
  
  if (S.currentFolderId) {
    const folder = fs.find(f => f.id === S.currentFolderId);
    if (!folder) { S.currentFolderId = null; return renderNotes(); }
    headerTitle = folder.name;
    items = fs.filter(f => f.parentId === S.currentFolderId);
    
    $('btn-fab-1').innerHTML = '🖼️ Upload Photo';
    $('btn-fab-1').onclick = () => { hideNotesFabMenu(); $('note-upload-photo').click(); };
    $('btn-fab-2').innerHTML = '📄 Upload PDF';
    $('btn-fab-2').onclick = () => { hideNotesFabMenu(); $('note-upload-pdf').click(); };
  } else {
    items = fs.filter(f => f.parentId === null);
    
    $('btn-fab-1').innerHTML = '📁 Create Folder';
    $('btn-fab-1').onclick = () => { hideNotesFabMenu(); openFolderModal(); };
    $('btn-fab-2').innerHTML = '📝 Create Text File';
    $('btn-fab-2').onclick = () => { hideNotesFabMenu(); openTextFileModal(); };
  }

  const visibleItems = query ? items.filter(i => (i.name || '').toLowerCase().includes(query)) : items;
  
  let itemsHtml = '';
  if (items.length === 0) {
    itemsHtml = '<div style="text-align:center;padding:60px 20px;color:#9bb0a5;font-size:14px;">No items here yet.<br>Tap + to add folders, notes, photos, or PDFs!</div>';
  } else if (visibleItems.length === 0) {
    itemsHtml = `<div style="text-align:center;padding:48px 20px;color:#9bb0a5;font-size:14px;">No items match "${escapeModalText(S.notesSearch)}".</div>`;
  } else {
    if (S.currentFolderId) {
       const photos = visibleItems.filter(i => i.type === 'photo');
       const pdfs = visibleItems.filter(i => i.type === 'pdf');
       if (photos.length) {
         itemsHtml += '<div class="shdr" style="padding-top:14px;"><span style="font-size:15px;font-weight:800;color:#0d2b1a;">Photos</span></div>';
         itemsHtml += '<div class="notes-photo-grid">';
         photos.forEach(p => {
         const cachedSrc = p.data || (typeof FileVault !== 'undefined' && FileVault._urlCache[p.id]) || '';
         itemsHtml += `<div style="position:relative;aspect-ratio:1;border-radius:18px;overflow:hidden;background:var(--theme-pl);cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.06);" onclick="openPhoto('${p.id}')">
             <img data-vault-id="${p.id}" src="${cachedSrc}" alt="${escapeModalText(p.name)}" style="width:100%;height:100%;object-fit:cover;">
             <div style="position:absolute;inset:auto 0 0 0;padding:8px 10px;background:linear-gradient(transparent, rgba(13,43,26,0.78));color:#FDFBD4;font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeModalText(p.name)}</div>
           </div>`;
         });
         itemsHtml += '</div>';
       }
       if (pdfs.length) {
         itemsHtml += `<div class="shdr" style="padding-top:${photos.length?'24':'14'}px;"><span style="font-size:15px;font-weight:800;color:#0d2b1a;">PDFs</span></div>`;
         itemsHtml += '<div class="notes-grid">';
         pdfs.forEach(p => {
           const sizeTxt = formatFileSize(p.size);
           itemsHtml += `<div class="note-item-card" onclick="openPdf('${p.id}')">
             <div style="width:42px;height:42px;border-radius:12px;background:var(--theme-pl);display:flex;align-items:center;justify-content:center;font-size:22px;flex-shrink:0;">📄</div>
             <div style="flex:1;min-width:0;">
               <div style="font-size:14px;font-weight:700;color:#0d2b1a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeModalText(p.name)}</div>
               <div style="font-size:11px;color:#8ba090;margin-top:2px;">PDF Document${sizeTxt ? ' · ' + sizeTxt : ''}</div>
             </div>
             <button title="Rename" style="background:none;border:none;color:#6b8070;font-size:14px;cursor:pointer;padding:4px;" onclick="event.stopPropagation(); openRenameModal('${p.id}')">✏️</button>
             <button title="Delete" style="background:none;border:none;color:#ff5555;font-size:16px;cursor:pointer;padding:4px;" onclick="event.stopPropagation(); deleteFile('${p.id}')">🗑</button>
           </div>`;
         });
         itemsHtml += '</div>';
       }
    } else {
       itemsHtml += '<div class="notes-grid">';
       visibleItems.forEach(i => {
         const icon = i.type === 'folder' ? '📁' : '📝';
         const action = i.type === 'folder' ? `openFolder('${i.id}')` : `openTextEditor('${i.id}')`;
         const childCount = i.type === 'folder' ? fs.filter(c => c.parentId === i.id).length : 0;
         const subMeta = i.type === 'folder'
           ? `Folder · ${childCount} item${childCount === 1 ? '' : 's'}`
           : `Text Note · ${((i.content || '').trim() ? (i.content.trim().split(/\s+/).length + ' words') : 'Empty')}`;
         itemsHtml += `<div class="note-item-card" onclick="${action}">
           <div style="width:44px;height:44px;border-radius:14px;background:var(--theme-pl);display:flex;align-items:center;justify-content:center;font-size:24px;flex-shrink:0;">${icon}</div>
           <div style="flex:1;min-width:0;">
             <div style="font-size:15px;font-weight:800;color:#0d2b1a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeModalText(i.name)}</div>
             <div style="font-size:11px;color:#8ba090;margin-top:2px;">${subMeta}</div>
           </div>
           <button title="Rename" style="background:none;border:none;color:#6b8070;font-size:14px;cursor:pointer;padding:4px;" onclick="event.stopPropagation(); openRenameModal('${i.id}')">✏️</button>
           <button title="Delete" style="background:none;border:none;color:#ff5555;font-size:18px;cursor:pointer;padding:4px;" onclick="event.stopPropagation(); deleteFile('${i.id}')">🗑</button>
         </div>`;
       });
       itemsHtml += '</div>';
    }
  }
  
  $('notesbody').innerHTML = `
    <div class="sbar afu">
      <button style="background:none;border:none;cursor:pointer;font-size:13px;font-weight:700;color:var(--theme-pd);padding:4px 8px;" onclick="if(typeof handleAppBack==='function'){handleAppBack(false);}else if(S.currentFolderId){S.currentFolderId=null;S.notesSearch='';renderNotes();}else{gt('subjects');}">← Back</button>
      <div style="font-size:15px;font-weight:800;color:#0d2b1a;">${escapeModalText(headerTitle)}</div>
      <div style="font-size:11.5px;font-weight:700;color:#6b8070;min-width:48px;text-align:right;">${items.length} item${items.length === 1 ? '' : 's'}</div>
    </div>
    ${items.length > 0 ? `<div class="notes-search-wrap"><span style="opacity:.55;">🔍</span><input id="notes-search-inp" placeholder="Search ${S.currentFolderId ? 'photos or PDFs' : 'folders or notes'}..." value="${escapeModalText(S.notesSearch || '')}" oninput="setNotesSearch(this.value)">${S.notesSearch ? `<button style="background:none;border:none;color:#6b8070;cursor:pointer;font-size:13px;font-weight:800;" onclick="setNotesSearch('')">✕</button>` : ''}</div>` : ''}
    <div class="afu a1" style="padding-bottom:130px;">
      ${itemsHtml}
    </div>
    <input type="file" id="note-upload-photo" accept="image/*" style="display:none;" onchange="handleFileUpload(event, 'photo')">
    <input type="file" id="note-upload-pdf" accept="application/pdf" style="display:none;" onchange="handleFileUpload(event, 'pdf')">
  `;
  hydrateMediaThumbs(fs, $('notesbody'));
  if (keepSearchFocus && $('notes-search-inp')) {
    const inp = $('notes-search-inp');
    inp.focus();
    inp.setSelectionRange(inp.value.length, inp.value.length);
  }
}

function openAllNotes(){
  const allNotes=[];
  S.subjects.forEach(sub=>{
    (sub.fileSystem||[]).forEach(n=>{
       if (n.type === 'text' || n.type === 'photo' || n.type === 'pdf') {
         allNotes.push({subject:sub.name,subjectCategory:sub.category||sub.sub||'Other', ...n});
       }
    });
  });
  const notesHtml=allNotes.length ? allNotes.map((n,idx)=>{
      const cachedSrc = n.data || (typeof FileVault !== 'undefined' && FileVault._urlCache[n.id]) || '';
      const content = n.type === 'photo' ? `<img data-vault-id="${n.id}" src="${cachedSrc}" style="max-width:100%;border-radius:10px;margin-top:6px;" />` : 
                      n.type === 'text' ? `<div style="font-size:12px;color:#52605f;margin-top:4px;max-height:120px;overflow:auto;white-space:pre-wrap;">${escapeModalText(n.content)}</div>` : 
                      `<div style="font-size:12px;color:#52605f;margin-top:4px;">📄 PDF Document${formatFileSize(n.size) ? ' · ' + formatFileSize(n.size) : ''}</div>`;
      return `<div style="background:var(--cream-soft);border:1px solid var(--cream-border);border-radius:12px;padding:8px;margin-bottom:6px;"><div style="font-size:12px;color:var(--theme-pd);font-weight:800;margin-bottom:4px;">${escapeModalText(n.subject)} (${escapeModalText(n.subjectCategory)})</div><strong>${escapeModalText(n.name)}</strong>${content}</div>`;
    }).join('') : '<div style="padding:22px;color:#9bb0a5;text-align:center;">No notes created yet across all subjects.</div>';
  $('det-inner').innerHTML=`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;"><div style="font-size:16px;font-weight:800;color:#0d2b1a;">All Notes</div><button style="background:var(--theme-pl);border:none;border-radius:12px;padding:6px 12px;cursor:pointer;" onclick="closeDet()">Close</button></div>
    <div style="max-height:380px;overflow:auto;">${notesHtml}</div>
  `;
  hydrateMediaThumbs(allNotes, $('det-inner'));
  $('det-modal').classList.add('show');
}

// --- FAB MENU ---
function toggleNotesFab() {
  const menu = $('notes-fab-menu'); const fab = $('fab-notes');
  if (menu.style.display === 'none') {
    menu.style.display = 'flex';
    setTimeout(() => { menu.classList.add('show'); fab.style.transform = 'rotate(45deg)'; }, 10);
  } else { hideNotesFabMenu(); }
}

function hideNotesFabMenu() {
  const menu = $('notes-fab-menu'); const fab = $('fab-notes');
  if (menu) {
    menu.classList.remove('show');
    if (fab) fab.style.transform = 'rotate(0deg)';
    setTimeout(() => { menu.style.display = 'none'; }, 250);
  }
}

// --- FILES & FOLDERS LOGIC ---
function openFolderModal() {
  $('det-inner').innerHTML = `
    <div style="margin-bottom:10px;">
      <div style="font-size:18px;font-weight:800;color:#0d2b1a;margin-bottom:16px;">📁 Create New Folder</div>
      <label class="flabel">Chapter Name</label>
      <input class="inp" id="new-folder-name" placeholder="e.g. Chapter 1" style="margin-bottom:16px;">
      <button class="btn-p" onclick="confirmCreateFolder()">Create Folder</button>
    </div>
  `;
  $('det-modal').classList.add('show');
  setTimeout(() => { if($('new-folder-name')) $('new-folder-name').focus(); }, 100);
}
function confirmCreateFolder() {
  const name = $('new-folder-name').value; if (!name || !name.trim()) return toast('Please enter a folder name');
  const sub = S.subjects.find(s => s.id === S.currentSubjectId); sub.fileSystem = sub.fileSystem || [];
  sub.fileSystem.push({ id: 'f'+Date.now(), type: 'folder', name: name.trim(), parentId: null });
  closeDet(); renderNotes(); toast('✓ Folder created');
}
function openTextFileModal() {
  $('det-inner').innerHTML = `
    <div style="margin-bottom:10px;">
      <div style="font-size:18px;font-weight:800;color:#0d2b1a;margin-bottom:16px;">📝 Create Text File</div>
      <label class="flabel">File Name</label>
      <input class="inp" id="new-file-name" placeholder="e.g. Lecture Notes" style="margin-bottom:16px;">
      <button class="btn-p" onclick="confirmCreateTextFile()">Create File</button>
    </div>
  `;
  $('det-modal').classList.add('show');
  setTimeout(() => { if($('new-file-name')) $('new-file-name').focus(); }, 100);
}
function confirmCreateTextFile() {
  const name = $('new-file-name').value; if (!name || !name.trim()) return toast('Please enter a file name');
  const sub = S.subjects.find(s => s.id === S.currentSubjectId); sub.fileSystem = sub.fileSystem || [];
  const newId = 't'+Date.now(); sub.fileSystem.push({ id: newId, type: 'text', name: name.trim(), content: '', parentId: null });
  closeDet(); openTextEditor(newId);
}
function openFolder(id) { S.currentFolderId = id; S.notesSearch = ''; renderNotes(); if (typeof pushNavSnapshot === 'function') pushNavSnapshot(); }

function openRenameModal(id) {
  const sub = S.subjects.find(s => s.id === S.currentSubjectId);
  if (!sub || !sub.fileSystem) return;
  const item = sub.fileSystem.find(f => String(f.id) === String(id));
  if (!item) return;
  $('det-inner').innerHTML = `
    <div style="margin-bottom:10px;">
      <div style="font-size:18px;font-weight:800;color:#0d2b1a;margin-bottom:16px;">✏️ Rename Item</div>
      <label class="flabel">New Name</label>
      <input class="inp" id="rename-item-inp" value="${escapeModalText(item.name)}" style="margin-bottom:16px;">
      <button class="btn-p" onclick="confirmRenameItem('${item.id}')">Save Name</button>
    </div>
  `;
  $('det-modal').classList.add('show');
  setTimeout(() => { if ($('rename-item-inp')) { $('rename-item-inp').focus(); $('rename-item-inp').select(); } }, 80);
}

function confirmRenameItem(id) {
  const val = ($('rename-item-inp')?.value || '').trim();
  if (!val) return toast('Please enter a name');
  const sub = S.subjects.find(s => s.id === S.currentSubjectId);
  const item = sub && sub.fileSystem && sub.fileSystem.find(f => String(f.id) === String(id));
  if (!item) return closeDet();
  item.name = val;
  Backend.saveUserData();
  closeDet();
  renderNotes();
  toast('✓ Renamed');
}

function openConfirmModal(title, msg, onConfirm, confirmLabel = 'Delete', isDanger = true) {
  const btnStyle = isDanger
    ? 'background:#ffe8e8;color:#d03030;'
    : 'background:var(--theme-pd);color:white;';
  $('det-inner').innerHTML = `
    <div style="margin-bottom:10px;text-align:center;">
      <div style="font-size:32px;margin-bottom:12px;">${isDanger ? '⚠️' : '📦'}</div>
      <div style="font-size:18px;font-weight:800;color:#0d2b1a;margin-bottom:8px;">${escapeModalText(title)}</div>
      <div style="font-size:14px;color:#6b8070;margin-bottom:24px;line-height:1.5;">${escapeModalText(msg)}</div>
      <div style="display:flex;gap:12px;">
        <button style="flex:1;padding:13px;border-radius:14px;border:none;background:var(--theme-pl);color:var(--theme-pd);font-weight:800;font-size:14px;cursor:pointer;font-family:inherit;" onclick="closeDet()">Cancel</button>
        <button style="flex:1;padding:13px;border-radius:14px;border:none;${btnStyle}font-weight:800;font-size:14px;cursor:pointer;font-family:inherit;" id="confirm-del-btn">${escapeModalText(confirmLabel)}</button>
      </div>
    </div>
  `;
  $('det-modal').classList.add('show');
  $('confirm-del-btn').onclick = () => { closeDet(); onConfirm(); };
}

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function escapeModalText(str) {
  return String(str || '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

function openAlertModal(title, msg, onOk) {
  const inner = $('det-inner');
  const modal = $('det-modal');
  if (!inner || !modal) {
    window.alert(`${title}\n\n${msg}`);
    if (onOk) onOk();
    return;
  }
  inner.innerHTML = `
    <div style="margin-bottom:10px;text-align:center;">
      <div style="font-size:32px;margin-bottom:12px;">⚠️</div>
      <div style="font-size:18px;font-weight:800;color:#0d2b1a;margin-bottom:8px;">${escapeModalText(title)}</div>
      <div style="font-size:14px;color:#6b8070;margin-bottom:24px;line-height:1.5;">${escapeModalText(msg)}</div>
      <button class="btn-p" style="width:100%;" id="alert-ok-btn">OK, Got It</button>
    </div>
  `;
  modal.classList.add('show');
  $('alert-ok-btn').onclick = () => {
    closeDet();
    if (onOk) onOk();
  };
}

function validateUploadSize(file, inputEl, onOk) {
  if (!file) return false;
  if (file.size > MAX_UPLOAD_BYTES) {
    if (inputEl) inputEl.value = '';
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    openAlertModal(
      'File Too Large',
      `"${file.name}" is ${sizeMb} MB, which exceeds the 5 MB upload limit. Please choose a file smaller than 5 MB.`,
      onOk
    );
    return false;
  }
  return true;
}

function deleteFile(id) {
  openConfirmModal('Delete Item', 'Are you sure you want to permanently delete this item?', () => {
    const sub = S.subjects.find(s => s.id === S.currentSubjectId);
    if (!sub || !sub.fileSystem) return;
    const removedIds = sub.fileSystem.filter(f => String(f.id) === String(id) || String(f.parentId) === String(id)).map(f => f.id);
    sub.fileSystem = sub.fileSystem.filter(f => String(f.id) !== String(id) && String(f.parentId) !== String(id));
    if (typeof FileVault !== 'undefined') FileVault.deleteMany(removedIds);
    Backend.saveUserData();
    renderNotes();
    toast('Item deleted');
  });
}

async function handleFileUpload(event, type) {
  const file = event.target.files[0];
  if (!validateUploadSize(file, event.target)) return;
  const sub = S.subjects.find(s => s.id === S.currentSubjectId);
  if (!sub) return;
  sub.fileSystem = sub.fileSystem || [];
  const fileId = type.charAt(0) + Date.now();
  event.target.value = '';

  if (typeof FileVault !== 'undefined') {
    const storedInIdb = await FileVault.saveBlob(fileId, file);
    if (storedInIdb) {
      sub.fileSystem.push({ id: fileId, type: type, name: file.name, size: file.size, mime: file.type, storage: 'idb', parentId: S.currentFolderId });
      Backend.saveUserData();
      renderNotes();
      toast(`✓ ${type === 'pdf' ? 'PDF' : 'Photo'} uploaded`);
      return;
    }
  }

  const reader = new FileReader();
  reader.onload = e => {
    sub.fileSystem.push({ id: fileId, type: type, name: file.name, size: file.size, data: e.target.result, parentId: S.currentFolderId });
    Backend.saveUserData();
    renderNotes();
    toast(`✓ ${type === 'pdf' ? 'PDF' : 'Photo'} uploaded`);
  };
  reader.readAsDataURL(file);
}

// --- TEXT EDITOR ---
function updateEditorMeta() {
  const txt = ($('editor-textarea') && $('editor-textarea').value) || '';
  const words = txt.trim() ? txt.trim().split(/\s+/).length : 0;
  const chars = txt.length;
  if ($('editor-meta')) $('editor-meta').textContent = `${words} word${words === 1 ? '' : 's'} · ${chars} chars`;
}
function openTextEditor(id) {
  const sub = S.subjects.find(s => s.id === S.currentSubjectId);
  if (!sub || !sub.fileSystem) return;
  const file = sub.fileSystem.find(f => String(f.id) === String(id));
  if (!file) return;
  S.currentFileId = id;
  $('editor-title').textContent = file.name;
  $('editor-textarea').value = file.content || '';
  updateEditorMeta();
  gt('editor');
}
function saveEditor() {
  const sub = S.subjects.find(s => s.id === S.currentSubjectId);
  const file = sub && sub.fileSystem && sub.fileSystem.find(f => String(f.id) === String(S.currentFileId));
  if (file) {
    file.content = $('editor-textarea').value;
    Backend.saveUserData();
    toast('✓ Notes saved!');
  }
}
function closeEditor() {
  if (typeof handleAppBack === 'function' && S.tab === 'editor') {
    handleAppBack(false);
  } else {
    saveEditor();
    gt('notes');
  }
}
function renderEditor() {}

// --- IMAGE & PDF VIEWER ---
async function openPhoto(id) {
  const sub = S.subjects.find(s => s.id === S.currentSubjectId);
  const file = sub && sub.fileSystem && sub.fileSystem.find(f => String(f.id) === String(id));
  if (!file) return;
  S.currentFileId = id;
  const url = typeof FileVault !== 'undefined' ? await FileVault.getUrl(file) : (file.data || '');
  if (!url) return toast('Could not load photo');
  $('fs-img').src = url;
  $('img-modal').classList.add('show');
}
function closeImgModal() { $('img-modal').classList.remove('show'); if (!($('pdf-modal') && $('pdf-modal').classList.contains('show'))) S.currentFileId = null; }

async function downloadPhoto(e) {
  if (e) e.stopPropagation();
  const sub = S.subjects.find(s => s.id === S.currentSubjectId); if (!sub) return;
  const file = sub.fileSystem.find(f => String(f.id) === String(S.currentFileId)); if (!file) return;
  const url = typeof FileVault !== 'undefined' ? await FileVault.getUrl(file) : (file.data || '');
  if (!url) return toast('File unavailable');
  const a = document.createElement('a');
  a.href = url; a.download = file.name; a.click();
}

function deletePhoto(e) {
  if (e) e.stopPropagation();
  openConfirmModal('Delete Photo', 'Are you sure you want to permanently delete this photo?', () => {
    const sub = S.subjects.find(s => s.id === S.currentSubjectId); if (!sub || !sub.fileSystem) return;
    if (typeof FileVault !== 'undefined') FileVault.deleteMany([S.currentFileId]);
    sub.fileSystem = sub.fileSystem.filter(f => String(f.id) !== String(S.currentFileId));
    Backend.saveUserData();
    closeImgModal(); renderNotes(); toast('Photo deleted');
  });
}

async function openPdf(id) {
  const sub = S.subjects.find(s => s.id === S.currentSubjectId);
  const file = sub && sub.fileSystem && sub.fileSystem.find(f => String(f.id) === String(id));
  if (!file) return;
  S.currentFileId = id;
  const url = typeof FileVault !== 'undefined' ? await FileVault.getUrl(file) : (file.data || '');
  if (!url) return toast('Could not load PDF');
  if ($('pdf-modal') && $('fs-pdf')) {
    if ($('pdf-modal-title')) $('pdf-modal-title').textContent = file.name;
    $('fs-pdf').src = url;
    $('pdf-modal').classList.add('show');
  } else {
    const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
  }
}

function closePdfModal() {
  if ($('pdf-modal')) $('pdf-modal').classList.remove('show');
  if ($('fs-pdf')) $('fs-pdf').src = 'about:blank';
  S.currentFileId = null;
}

async function downloadPdf(e) {
  if (e) e.stopPropagation();
  const sub = S.subjects.find(s => s.id === S.currentSubjectId); if (!sub) return;
  const file = sub.fileSystem.find(f => String(f.id) === String(S.currentFileId)); if (!file) return;
  const url = typeof FileVault !== 'undefined' ? await FileVault.getUrl(file) : (file.data || '');
  if (!url) return toast('File unavailable');
  const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
}

function deletePdf(e) {
  if (e) e.stopPropagation();
  openConfirmModal('Delete PDF', 'Are you sure you want to permanently delete this PDF?', () => {
    const sub = S.subjects.find(s => s.id === S.currentSubjectId); if (!sub || !sub.fileSystem) return;
    if (typeof FileVault !== 'undefined') FileVault.deleteMany([S.currentFileId]);
    sub.fileSystem = sub.fileSystem.filter(f => String(f.id) !== String(S.currentFileId));
    Backend.saveUserData();
    closePdfModal(); renderNotes(); toast('PDF deleted');
  });
}