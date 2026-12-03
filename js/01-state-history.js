let currentFilename = '';
let currentFileHandle = null;      // poignée du fichier ouvert (navigateurs Chrome / Edge) : permet d'écrire dans son dossier d'origine
let pendingFileHandle = null;      // poignée du fichier en cours d'ouverture
let directSaveConfirmed = false;   // remplacement du fichier d'origine déjà confirmé pour ce fichier
let originalStyleHTML = '';
let originalScriptHTML = '';

// État structuré de la fiche Solido — TOUS les champs démarrés VIDES
let state = {
    docTitle: '',
    h1: '',
    subhead: '',
    introParagraphs: [],
    tableCols: defaultTableCols(),
    tableRows: [],
    tableColgroupHTML: '',
    tableLinkCol: -1,
    footnoteP1: '',
    footnoteP1Attr: null,
    footnoteP2Attr: null,
    chronoSections: [],
    footerForumName: '',
    footerForumUrl: '',
    footerDate: ''
};

let activePhotoTarget = { secIdx: 0, blkIdx: 0, varIdx: 0, galIdx: 0 };
let insertPosition = 0;
let rowClipboard = null;

// --- Suivi des modifications non sauvegardées ---
// On compare l'état actuel à une "photo" prise au dernier chargement / enregistrement.
let savedSnapshot = JSON.stringify(state);
function markSaved() { savedSnapshot = JSON.stringify(state); }
function isDirty() {
    const onStart = !document.getElementById('view-start').classList.contains('hidden');
    if (onStart) return false;
    return JSON.stringify(state) !== savedSnapshot;
}
// --- Menu des rubriques rétractable (état mémorisé dans ce navigateur ; replié par défaut sur écran étroit) ---
function setSidebarCollapsed(collapsed, persist) {
    document.getElementById('view-edit').classList.toggle('sidebar-collapsed', collapsed);
    const b = document.getElementById('btn-sidebar-toggle');
    if (b) { b.textContent = collapsed ? '»' : '«'; b.title = collapsed ? 'Afficher le menu des rubriques' : 'Réduire le menu des rubriques'; }
    if (persist) { try { localStorage.setItem('gourbedit_sidebar', collapsed ? '1' : '0'); } catch (e) {} }
    if (typeof fbPosition === 'function') setTimeout(fbPosition, 230);
}
function toggleSidebar() { setSidebarCollapsed(!document.getElementById('view-edit').classList.contains('sidebar-collapsed'), true); }
function initSidebar() {
    let pref = null;
    try { pref = localStorage.getItem('gourbedit_sidebar'); } catch (e) {}
    setSidebarCollapsed(pref === null ? window.innerWidth < 1100 : pref === '1', false);
}
document.addEventListener('DOMContentLoaded', initSidebar);

// --- Retour arrière / Rétablir PAR CHAMP : mini-barre ↶ ↷ affichée à côté du champ survolé ou actif ---
const fh = new Map(); // chemin dans state (ex. « state.h1 ») -> { vals: [...], i: position courante, t: horodatage de la dernière frappe }
let fhApplying = false;
const FH_PATH_OK = /^state(\.[A-Za-z_]\w*|\[\d+\])+$/;
function fbPath(el) {
    if (!el || !el.getAttribute || !/^(INPUT|TEXTAREA)$/.test(el.tagName)) return null;
    if (!el.closest || !el.closest('#view-edit')) return null;
    const dp = el.getAttribute('data-fh-path');
    if (dp && FH_PATH_OK.test(dp) && fhRead(dp) !== undefined) return dp;
    const m = (el.getAttribute('oninput') || '').match(/^\s*(state[^=]+?)\s*=\s*this\.value\s*;?\s*$/);
    return m && FH_PATH_OK.test(m[1]) ? m[1] : null;
}
function fhTokens(path) { return path.match(/[A-Za-z_]\w*|\d+/g).slice(1); }
function fhRead(path) {
    let o = state;
    for (const t of fhTokens(path)) { if (o == null) return undefined; o = o[t]; }
    return o;
}
function fhWrite(path, v) {
    const tk = fhTokens(path); let o = state;
    for (let k = 0; k < tk.length - 1; k++) { if (o == null) return; o = o[tk[k]]; }
    if (o != null) o[tk[tk.length - 1]] = v;
}
// Enregistre un changement de valeur (frappe, ou opération automatique comme le nommage des légendes)
function fhPush(path, oldV, newV, coalesce) {
    let h = fh.get(path);
    if (!h || h.vals[h.i] !== oldV) { h = { vals: [oldV], i: 0, t: 0 }; fh.set(path, h); }
    if (newV === h.vals[h.i]) return;
    h.vals.length = h.i + 1; // on abandonne l'éventuel « rétablir »
    const now = Date.now();
    if (coalesce && h.i > 0 && now - h.t < 800) h.vals[h.i] = newV; // une rafale de frappes = une seule étape
    else { h.vals.push(newV); h.i++; }
    h.t = coalesce ? now : 0;
}
function fhState(el) {
    const path = fbPath(el); if (!path) return { undo: false, redo: false };
    const h = fh.get(path);
    if (!h || h.vals[h.i] !== fhRead(path)) return { undo: false, redo: false };
    return { undo: h.i > 0, redo: h.i < h.vals.length - 1 };
}
function fhStep(el, dir) {
    const path = fbPath(el); if (!path) return;
    const h = fh.get(path);
    if (!h || h.vals[h.i] !== fhRead(path)) { fh.delete(path); fbRefreshState(); return; }
    const ni = h.i + dir;
    if (ni < 0 || ni >= h.vals.length) return;
    h.i = ni;
    el.value = h.vals[ni];
    fhApplying = true;
    try { el.dispatchEvent(new Event('input', { bubbles: true })); } finally { fhApplying = false; }
    fbRefreshState();
}

let fbTarget = null, fbBar = null, fbBarHover = false, fbTimer = null;
function fbEnsureBar() {
    if (fbBar) return fbBar;
    fbBar = document.createElement('div');
    fbBar.id = 'field-undo-bar';
    fbBar.style.cssText = 'position:fixed;z-index:45;display:none;gap:2px;padding:2px;background:#292524;border-radius:8px;box-shadow:0 2px 8px rgba(0,0,0,.35);';
    const mk = (label, title, dir) => {
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = label; b.title = title; b.dataset.dir = dir;
        b.style.cssText = 'width:26px;height:24px;border-radius:6px;color:#fff;font-size:15px;line-height:1;background:transparent;cursor:pointer;border:0;';
        b.addEventListener('mousedown', e => e.preventDefault()); // garde le focus dans le champ
        b.addEventListener('click', () => { if (fbTarget && fbTarget.isConnected) fhStep(fbTarget, Number(dir)); });
        return b;
    };
    fbBar.appendChild(mk('↶', 'Retour arrière sur ce champ', -1));
    fbBar.appendChild(mk('↷', 'Rétablir sur ce champ', 1));
    fbBar.addEventListener('mouseenter', () => { fbBarHover = true; clearTimeout(fbTimer); });
    fbBar.addEventListener('mouseleave', () => { fbBarHover = false; fbSchedule(); });
    document.body.appendChild(fbBar);
    return fbBar;
}
function fbRefreshState() {
    if (!fbBar || !fbTarget) return;
    const st = fhState(fbTarget);
    [[0, st.undo], [1, st.redo]].forEach(([k, on]) => {
        const b = fbBar.children[k]; b.disabled = !on; b.style.opacity = on ? '1' : '.3'; b.style.cursor = on ? 'pointer' : 'default';
    });
}
function fbPosition() {
    if (!fbBar || !fbTarget) return;
    if (!fbTarget.isConnected) { fbHide(); return; }
    const r = fbTarget.getBoundingClientRect();
    if (r.bottom < 75 || r.top > window.innerHeight) { fbBar.style.display = 'none'; return; }
    fbBar.style.display = 'flex';
    const bw = fbBar.offsetWidth || 62;
    let top = r.top - 30; if (top < 75) top = r.bottom + 4;
    fbBar.style.top = Math.round(top) + 'px';
    fbBar.style.left = Math.round(Math.min(Math.max(6, r.right - bw), window.innerWidth - bw - 6)) + 'px';
}
function fbShow(el) { fbEnsureBar(); fbTarget = el; fbPosition(); fbRefreshState(); }
function fbHide() { if (fbBar) fbBar.style.display = 'none'; fbTarget = null; }
function fbSchedule() {
    clearTimeout(fbTimer);
    fbTimer = setTimeout(() => {
        if (fbBarHover) return;
        const a = document.activeElement;
        if (fbPath(a)) fbShow(a); else fbHide();
    }, 350);
}
document.addEventListener('focusin', e => { if (fbPath(e.target)) { clearTimeout(fbTimer); fbShow(e.target); } });
document.addEventListener('focusout', () => fbSchedule());
document.addEventListener('mouseover', e => { if (fbPath(e.target)) { clearTimeout(fbTimer); fbShow(e.target); } });
document.addEventListener('mouseout', e => { if (fbPath(e.target)) fbSchedule(); });
window.addEventListener('resize', fbPosition);
document.addEventListener('scroll', fbPosition, true);
// Enregistrement des frappes : avant l'événement (ancienne valeur) puis juste après (nouvelle valeur)
document.addEventListener('input', function(e) {
    if (fhApplying) return;
    const path = fbPath(e.target);
    if (!path) return;
    // Phase de capture : le champ contient déjà la nouvelle valeur, mais state porte encore l'ancienne
    fhPush(path, fhRead(path), e.target.value, true);
    const el = e.target;
    setTimeout(function() { if (fbTarget === el) fbRefreshState(); }, 0);
}, true);

// --- Retour arrière / Rétablir sur l'ensemble des zones modifiables ---
// Principe : après chaque action de l'utilisateur, on compare l'état à la dernière "photo" ; s'il a changé, l'ancienne photo est empilée.
let histUndo = [], histRedo = [], histLast = null, histLastKey = '', histLastTime = 0, histTypingKey = '', histTypingAt = 0;
const histKeys = new WeakMap(); let histKeyCounter = 0;
function histKeyOf(el) { if (!histKeys.has(el)) histKeys.set(el, ++histKeyCounter); return 'el' + histKeys.get(el); }
function histReset() {
    histUndo = []; histRedo = []; histLast = JSON.stringify(state); histLastKey = ''; histLastTime = 0;
    fh.clear();
    updateHistoryButtons();
}
function histCheck(key) {
    // Un clic et une frappe quasi simultanés : la modification appartient à la frappe
    if (!key && Date.now() - histTypingAt < 30) key = histTypingKey;
    if (histLast === null) { histLast = JSON.stringify(state); return; }
    const cur = JSON.stringify(state);
    if (cur === histLast) return;
    const now = Date.now();
    // Une série de frappes dans le même champ ne forme qu'une seule étape de retour arrière
    const merge = key && key === histLastKey && (now - histLastTime) < 1500 && histUndo.length > 0;
    if (!merge) { histUndo.push(histLast); if (histUndo.length > 150) histUndo.shift(); }
    histRedo = [];
    histLast = cur; histLastKey = key; histLastTime = now;
    updateHistoryButtons();
}
function updateHistoryButtons() { fbRefreshState(); }
function histApply(snap) {
    const area = document.getElementById('editor-scroll-area');
    const top = area ? area.scrollTop : 0;
    state = JSON.parse(snap);
    histLast = snap; histLastKey = '';
    renderAllEditors();
    if (area) area.scrollTop = top;
    updateHistoryButtons();
}
function undoChange() {
    histCheck('');
    if (histUndo.length === 0) return;
    histRedo.push(JSON.stringify(state));
    histApply(histUndo.pop());
    showToast('↶ Retour arrière effectué.', 1500);
}
function redoChange() {
    histCheck('');
    if (histRedo.length === 0) return;
    histUndo.push(JSON.stringify(state));
    histApply(histRedo.pop());
    showToast('↷ Modification rétablie.', 1500);
}
['input', 'change', 'click'].forEach(function(t) {
    document.addEventListener(t, function(e) {
        const el = e.target;
        const typing = t === 'input' && el && /^(INPUT|TEXTAREA)$/.test(el.tagName);
        const key = typing ? histKeyOf(el) : '';
        if (typing) { histTypingKey = key; histTypingAt = Date.now(); }
        setTimeout(function() { histCheck(key); }, 0);
    }, true);
});
// Raccourcis clavier (hors champ de saisie, où le Ctrl+Z natif du navigateur reste actif)
document.addEventListener('keydown', function(e) {
    if (!(e.ctrlKey || e.metaKey)) return;
    const t = e.target;
    if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (document.getElementById('view-edit').classList.contains('hidden')) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undoChange(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redoChange(); }
});
