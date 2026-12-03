// 5. SAUVEGARDE SUR GITHUB
// =========================================================================
async function openGithubModal(opts) {
    const totallyEmpty = !state.docTitle && !state.h1 && !state.subhead
        && state.introParagraphs.length === 0
        && state.tableRows.length === 0
        && state.chronoSections.length === 0;
    if (totallyEmpty) {
        showToast('Aucune fiche à sauvegarder sur GitHub.');
        return;
    }

    if (!opts || !opts.skipConformityCheck) {
        const canProceed = await checkFileConformityBeforeSave('Sauver sur GitHub');
        if (!canProceed) return;
    }

    const defaultName = currentFilename ? currentFilename.replace(/\.html?$/i, '') : 'fiche_solido';
    document.getElementById('modal-github-filename').value = defaultName;
    
    document.getElementById('modal-github-error').classList.add('hidden');
    refreshGithubTokenUI();
    document.getElementById('modal-github').classList.remove('hidden');
    document.getElementById('modal-github-filename').focus();
}

function closeGithubModal() {
    document.getElementById('modal-github').classList.add('hidden');
}

// --- Jeton GitHub : lecture/écriture tolérantes (le stockage peut être bloqué selon le navigateur ou le mode « fichier local ») ---
let ghTokenMemory = '';
function getGhToken() {
    try { return localStorage.getItem('gh_token_solido') || ghTokenMemory; } catch (e) { return ghTokenMemory; }
}
function setGhToken(t) {
    ghTokenMemory = t;
    try { localStorage.setItem('gh_token_solido', t); } catch (e) { console.warn('Stockage du jeton impossible dans ce navigateur', e); }
}
function clearGhToken() {
    ghTokenMemory = '';
    try { localStorage.removeItem('gh_token_solido'); } catch (e) {}
}
function refreshGithubTokenUI() {
    const known = !!getGhToken();
    document.getElementById('modal-github-token-wrap').classList.toggle('hidden', known);
    document.getElementById('modal-github-token-known').classList.toggle('hidden', !known);
    document.getElementById('modal-github-token').value = '';
}
function resetGithubToken() {
    clearGhToken();
    refreshGithubTokenUI();
    document.getElementById('modal-github-token').focus();
}
function showGithubError(msg) {
    const el = document.getElementById('modal-github-error');
    el.textContent = msg;
    el.classList.remove('hidden');
}

// --- Envoi / Lecture sur le dépôt gourbi-solido/gourbedit60 (https://gourbi-solido.github.io/gourbedit60/) ---
const GH_REPO = 'gourbi-solido/gourbedit60';
const GH_BRANCH = 'main';
const GH_PAGES_BASE = 'https://gourbi-solido.github.io/gourbedit60/';
const ghHeaders = (token) => ({ 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + token });

function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
}

// Interroge GitHub pour dire précisément ce que le jeton peut faire sur le dépôt gourbedit60
async function diagnoseGithubToken(token) {
    let r;
    try {
        r = await fetch('https://api.github.com/repos/' + GH_REPO, { headers: ghHeaders(token) });
    } catch (e) {
        return { ok: false, msg: 'Impossible de joindre api.github.com (' + e.message + ').' };
    }
    const scopes = r.headers.get('x-oauth-scopes');
    if (r.status === 401) return { ok: false, msg: 'Jeton invalide, expiré ou révoqué (401).' };
    if (r.status === 404) return { ok: false, msg: 'Ce jeton ne voit pas le dépôt ' + GH_REPO + '. Causes fréquentes : « Resource owner » ≠ gourbi-solido, dépôt gourbedit60 non sélectionné dans « Repository access », ou jeton en attente d\'approbation par l\'organisation.' };
    if (!r.ok) return { ok: false, msg: 'Réponse inattendue de GitHub (HTTP ' + r.status + ').' };
    const j = await r.json();
    const canPush = !!(j.permissions && (j.permissions.push || j.permissions.admin));
    if (canPush) return { ok: true, msg: 'Jeton valide : il peut écrire dans ' + GH_REPO + (scopes ? ' (scopes : ' + scopes + ')' : '') + '.' };
    return { ok: false, msg: 'Le jeton voit le dépôt gourbedit60 mais en lecture seule. Ajoutez la permission « Contenu » (Contents) : lecture et écriture' + (scopes ? ' — scopes actuels : ' + scopes : '') + '.' };
}

async function testGithubToken() {
    document.getElementById('modal-github-error').classList.add('hidden');
    const info = document.getElementById('modal-github-info');
    info.classList.add('hidden');
    const token = document.getElementById('modal-github-token').value.trim() || getGhToken();
    if (!token) { showGithubError('Collez d\'abord votre jeton.'); return; }
    info.textContent = 'Vérification en cours…'; info.classList.remove('hidden');
    const d = await diagnoseGithubToken(token);
    info.classList.add('hidden');
    if (d.ok) { info.textContent = '✅ ' + d.msg; info.classList.remove('hidden'); }
    else showGithubError(d.msg);
}

async function confirmGithubSave() {
    document.getElementById('modal-github-info').classList.add('hidden');
    const errEl = document.getElementById('modal-github-error');
    errEl.classList.add('hidden');

    let filename = document.getElementById('modal-github-filename').value.trim();
    if (!filename) {
        showGithubError('Veuillez saisir un nom de fichier.');
        return;
    }
    // Lettres, chiffres, point, tiret et underscore uniquement : accents retirés, espaces → _
    const wanted = filename;
    filename = filename.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/\.html?$/i, '')
        .replace(/\s+/g, '_').replace(/[^A-Za-z0-9._-]/g, '').replace(/^[._]+/, '');
    if (!filename) {
        showGithubError('Nom de fichier invalide : utilisez des lettres, chiffres, tirets ou underscores.');
        return;
    }
    filename += '.html';
    if (filename !== wanted && filename !== wanted + '.html') {
        document.getElementById('modal-github-filename').value = filename.replace(/\.html$/i, '');
    }

    const typedToken = document.getElementById('modal-github-token').value.trim();
    const token = typedToken || getGhToken();
    if (!token) {
        refreshGithubTokenUI();
        showGithubError('Saisissez votre jeton d\'accès GitHub (PAT) pour envoyer la fiche.');
        document.getElementById('modal-github-token').focus();
        return;
    }

    const btn = document.getElementById('btn-github-submit');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Envoi en cours…';

    const url = 'https://api.github.com/repos/' + GH_REPO + '/contents/' + encodeURIComponent(filename);
    const fail = async (response) => {
        let detail = '';
        try { const j = await response.json(); detail = j && j.message ? ' — ' + j.message : ''; } catch (e) {}
        console.error('GitHub', response.status, detail);
        if (response.status === 401) {
            clearGhToken(); refreshGithubTokenUI();
            showGithubError('Jeton refusé (401) : expiré, révoqué ou mal collé. Saisissez-en un nouveau.' + detail);
        } else if (response.status === 403 || response.status === 404) {
            const d = await diagnoseGithubToken(token);
            showGithubError('GitHub refuse l\'envoi (' + response.status + detail + '). ' + d.msg);
        } else {
            showGithubError('Erreur GitHub HTTP ' + response.status + detail);
        }
    };

    try {
        const content = utf8ToBase64(buildOutputHTML());
        let result = null;

        // Jusqu'à 2 essais : si le fichier a changé entre-temps (409/422), on relit son identifiant (sha) et on recommence
        for (let attempt = 0; attempt < 2; attempt++) {
            let sha = null, existed = false;
            let rGet;
            try {
                rGet = await fetch(url + '?ref=' + GH_BRANCH, { headers: ghHeaders(token) });
            } catch (netErr) {
                console.error(netErr);
                showGithubError('Impossible de joindre api.github.com (' + netErr.message + ').'
                    + (location.protocol === 'file:' ? ' Page ouverte en local (file://) : vérifiez votre connexion et désactivez temporairement les bloqueurs de publicité / extensions de confidentialité pour cette page.' : ' Vérifiez votre connexion et vos bloqueurs de publicité.'));
                return;
            }
            if (rGet.ok) { sha = (await rGet.json()).sha; existed = true; }
            else if (rGet.status !== 404) { await fail(rGet); return; }

            const body = {
                message: (existed ? 'Mise à jour de la fiche : ' : 'Ajout de la fiche : ') + filename,
                content: content,
                branch: GH_BRANCH
            };
            if (sha) body.sha = sha;
            const rPut = await fetch(url, {
                method: 'PUT',
                headers: Object.assign({ 'Content-Type': 'application/json' }, ghHeaders(token)),
                body: JSON.stringify(body)
            });
            if (rPut.ok) { result = { existed }; break; }
            if ((rPut.status === 409 || rPut.status === 422) && attempt === 0) continue;
            await fail(rPut);
            return;
        }

        // Succès : on mémorise le jeton seulement maintenant
        setGhToken(token);
        closeGithubModal();
        showToast(`Fiche "${filename}" ${result.existed ? 'mise à jour' : 'enregistrée'} dans ${GH_REPO}.`);
        markSaved();
        currentFilename = filename;
        document.getElementById('current-filename').textContent = 'Fichier : ' + currentFilename + ' (GitHub)';
    } catch (err) {
        console.error(err);
        showGithubError('Erreur inattendue : ' + err.message);
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

// =========================================================================
// 5b. OUVERTURE DEPUIS GITHUB (https://gourbi-solido.github.io/gourbedit60/)
// =========================================================================
let ghOpenFilesCache = [];

function base64ToUtf8(b64) {
    const bin = atob(String(b64 || '').replace(/\s+/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
}

function parseGithubOpenTarget(rawInput) {
    let val = String(rawInput || '').trim();
    if (!val) return { ok: false, reason: 'Veuillez saisir ou sélectionner un nom de fichier .html.' };

    if (/^https?:\/\//i.test(val)) {
        const lower = val.toLowerCase();
        const baseLower = GH_PAGES_BASE.toLowerCase();
        if (lower.startsWith(baseLower)) {
            val = val.slice(GH_PAGES_BASE.length);
        } else {
            try {
                const u = new URL(val);
                val = u.pathname.replace(/^\/+/, '');
                if (val.toLowerCase().startsWith('gourbedit60/')) val = val.slice('gourbedit60/'.length);
            } catch (e) {
                return { ok: false, reason: 'URL GitHub invalide.' };
            }
        }
    }

    val = val.split('#')[0].split('?')[0].replace(/^\/+/, '').trim();
    if (!val) return { ok: false, reason: 'Veuillez préciser le nom du fichier .html après ' + GH_PAGES_BASE };
    if (!/\.html?$/i.test(val)) val += '.html';

    const cleanPath = val.split('/').map(s => s.trim()).filter(Boolean).join('/');
    if (!cleanPath || cleanPath.includes('..')) {
        return { ok: false, reason: 'Chemin de fichier invalide.' };
    }
    const filename = cleanPath.split('/').pop();
    const encodedPath = cleanPath.split('/').map(encodeURIComponent).join('/');
    return {
        ok: true,
        cleanPath,
        filename,
        pagesUrl: GH_PAGES_BASE + encodedPath,
        apiUrl: 'https://api.github.com/repos/' + GH_REPO + '/contents/' + encodedPath + '?ref=' + GH_BRANCH
    };
}

function showGithubOpenError(msg) {
    const el = document.getElementById('modal-github-open-error');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
}

function openGithubOpenModal() {
    const errEl = document.getElementById('modal-github-open-error');
    const infoEl = document.getElementById('modal-github-open-info');
    const filterEl = document.getElementById('modal-github-open-filter');
    const inputEl = document.getElementById('modal-github-open-filename');
    const tokenWrap = document.getElementById('modal-github-open-token-wrap');
    if (errEl) errEl.classList.add('hidden');
    if (infoEl) infoEl.classList.add('hidden');
    if (filterEl) filterEl.value = '';
    if (tokenWrap) tokenWrap.classList.add('hidden');
    if (inputEl) {
        inputEl.value = (currentFilename && currentFilename !== 'aucun fichier chargé') ? currentFilename : '';
    }
    document.getElementById('modal-github-open').classList.remove('hidden');
    refreshGithubFilesList(ghOpenFilesCache.length === 0);
    if (inputEl) inputEl.focus();
}

function closeGithubOpenModal() {
    document.getElementById('modal-github-open').classList.add('hidden');
}

const GH_ITEM_ACTIVE_CLASSES = ['bg-amber-100', 'text-amber-900', 'font-semibold'];
const GH_ITEM_IDLE_CLASSES = ['bg-white', 'hover:bg-amber-50', 'text-stone-700'];

function selectGithubOpenFile(path) {
    const inputEl = document.getElementById('modal-github-open-filename');
    if (inputEl) inputEl.value = path;
    const errEl = document.getElementById('modal-github-open-error');
    if (errEl) errEl.classList.add('hidden');
    const listEl = document.getElementById('modal-github-open-list');
    if (!listEl) return;
    const buttons = listEl.querySelectorAll('button[data-gh-file]');
    if (!buttons || buttons.length === 0) {
        renderGithubOpenFilesList();
        return;
    }
    const curVal = String(path || '').trim().toLowerCase();
    buttons.forEach(btn => {
        const name = (btn.getAttribute('data-gh-file') || '').trim().toLowerCase();
        const isSelected = Boolean(name) && (curVal === name || curVal === (GH_PAGES_BASE + name).toLowerCase());
        GH_ITEM_ACTIVE_CLASSES.forEach(c => btn.classList.toggle(c, isSelected));
        GH_ITEM_IDLE_CLASSES.forEach(c => btn.classList.toggle(c, !isSelected));
    });
}

function isHiddenGithubListFile(filename) {
    const base = String(filename || '')
        .split('/').pop()
        .replace(/\.html?$/i, '')
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .trim().toLowerCase();
    if (!base) return true;
    return /(^|[-_.\s])(index|ann?onces?)([-_.\s]|$)/.test(base);
}

function renderGithubOpenFilesList() {
    const listEl = document.getElementById('modal-github-open-list');
    if (!listEl) return;
    const q = (document.getElementById('modal-github-open-filter')?.value || '').trim().toLowerCase();
    const curVal = (document.getElementById('modal-github-open-filename')?.value || '').trim().toLowerCase();

    const filtered = ghOpenFilesCache.filter(item => !isHiddenGithubListFile(item.name) && (!q || item.name.toLowerCase().includes(q)));
    if (filtered.length === 0) {
        listEl.innerHTML = `<div class="px-3 py-4 text-center text-xs text-stone-500">${
            ghOpenFilesCache.length === 0
                ? 'Aucun fichier listé automatiquement. Saisissez le nom du fichier ci-dessus.'
                : 'Aucun fichier ne correspond à « ' + escapeHtml(q) + ' ».'
        }</div>`;
        return;
    }

    listEl.innerHTML = filtered.map(item => {
        const selected = curVal === item.name.toLowerCase() || curVal === (GH_PAGES_BASE + item.name).toLowerCase();
        return `<button type="button" data-gh-file="${escapeAttr(item.name)}" onclick="selectGithubOpenFile(this.getAttribute('data-gh-file'))" ondblclick="event.preventDefault(); selectGithubOpenFile(this.getAttribute('data-gh-file')); confirmGithubOpen();"
            class="w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition select-none ${selected ? 'bg-amber-100 text-amber-900 font-semibold' : 'bg-white hover:bg-amber-50 text-stone-700'}">
            <span class="truncate text-xs sm:text-sm">${escapeHtml(item.name)}</span>
            <span class="text-[11px] text-stone-400 shrink-0">${item.sizeLabel || '.html'}</span>
        </button>`;
    }).join('');
}

async function applyGithubOpenTokenAndRefresh() {
    const tok = (document.getElementById('modal-github-open-token')?.value || '').trim();
    if (!tok) {
        showGithubOpenError('Saisissez un jeton GitHub valide.');
        return;
    }
    setGhToken(tok);
    document.getElementById('modal-github-open-error').classList.add('hidden');
    await refreshGithubFilesList(true);
}

async function refreshGithubFilesList(forceFetch) {
    const listEl = document.getElementById('modal-github-open-list');
    if (!forceFetch && ghOpenFilesCache.length > 0) {
        renderGithubOpenFilesList();
        return;
    }
    if (listEl) {
        listEl.innerHTML = '<div class="px-3 py-4 text-center text-xs text-stone-500">Chargement des fichiers depuis GitHub…</div>';
    }

    const token = getGhToken();
    const headers = { 'Accept': 'application/vnd.github+json' };
    if (token) headers['Authorization'] = 'Bearer ' + token;

    try {
        let r = await fetch('https://api.github.com/repos/' + GH_REPO + '/contents/?ref=' + GH_BRANCH, { headers });
        if ((r.status === 401 || r.status === 403) && token) {
            // Réessayer sans jeton si le dépôt est public et que le jeton mémorisé a expiré
            r = await fetch('https://api.github.com/repos/' + GH_REPO + '/contents/?ref=' + GH_BRANCH, { headers: { 'Accept': 'application/vnd.github+json' } });
        }
        if (r.ok) {
            const data = await r.json();
            if (Array.isArray(data)) {
                ghOpenFilesCache = data
                    .filter(it => it && it.type === 'file' && /\.html?$/i.test(it.name || '') && !isHiddenGithubListFile(it.name))
                    .map(it => ({
                        name: it.name,
                        sizeLabel: it.size ? (it.size >= 1024 ? Math.round(it.size / 1024) + ' Ko' : it.size + ' o') : '.html'
                    }))
                    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' }));
                document.getElementById('modal-github-open-token-wrap')?.classList.add('hidden');
                renderGithubOpenFilesList();
                return;
            }
        } else if (r.status === 401 || r.status === 403 || r.status === 404) {
            document.getElementById('modal-github-open-token-wrap')?.classList.remove('hidden');
        }
    } catch (e) {
        console.warn('API GitHub indisponible pour le listing, repli sur GitHub Pages', e);
    }

    // Repli : tenter de lister les liens .html depuis https://gourbi-solido.github.io/gourbedit60/
    try {
        const rPages = await fetch(GH_PAGES_BASE, { cache: 'no-store' });
        if (rPages.ok) {
            const indexHtml = await rPages.text();
            const seen = new Set();
            const links = [];
            const re = /href\s*=\s*["']([^"'#?]+\.html?)["']/gi;
            let m;
            while ((m = re.exec(indexHtml)) !== null) {
                const rawHref = m[1].replace(/^\.\//, '').replace(/^\/gourbedit60\//i, '').replace(/^\/+/, '');
                if (!rawHref || /^https?:/i.test(rawHref) || seen.has(rawHref.toLowerCase())) continue;
                const decodedHref = decodeURIComponent(rawHref);
                if (isHiddenGithubListFile(decodedHref)) continue;
                seen.add(rawHref.toLowerCase());
                links.push({ name: decodedHref, sizeLabel: '.html' });
            }
            ghOpenFilesCache = links.sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' }));
            renderGithubOpenFilesList();
            return;
        }
    } catch (e2) {
        console.warn('Listing GitHub Pages impossible', e2);
    }

    ghOpenFilesCache = [];
    if (listEl) {
        listEl.innerHTML = '<div class="px-3 py-4 text-center text-xs text-stone-500">Liste automatique indisponible : saisissez le nom du fichier .html ci-dessus (ex. : 46_rolls-royce.html).</div>';
    }
}

let ghOpenInFlight = false;

async function confirmGithubOpen() {
    if (ghOpenInFlight) return;
    const errEl = document.getElementById('modal-github-open-error');
    const infoEl = document.getElementById('modal-github-open-info');
    if (errEl) errEl.classList.add('hidden');
    if (infoEl) infoEl.classList.add('hidden');

    const rawVal = document.getElementById('modal-github-open-filename')?.value || '';
    const target = parseGithubOpenTarget(rawVal);
    if (!target.ok) {
        showGithubOpenError(target.reason);
        document.getElementById('modal-github-open-filename')?.focus();
        return;
    }

    ghOpenInFlight = true;
    const btn = document.getElementById('btn-github-open-submit');
    const originalHTML = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Chargement…'; }

    try {
        let htmlText = '';
        let lastStatus = 0;

        // 1) Lecture directe via https://gourbi-solido.github.io/gourbedit60/<fichier>
        try {
            const rPages = await fetch(target.pagesUrl, { cache: 'no-store' });
            lastStatus = rPages.status;
            if (rPages.ok) {
                htmlText = await rPages.text();
            }
        } catch (netErr) {
            console.warn('Fetch GitHub Pages échoué, tentative via API GitHub', netErr);
        }

        // 2) Repli via l'API Contents de GitHub (utile si dépôt privé ou mise à jour récente non encore déployée sur Pages)
        if (!htmlText) {
            const token = getGhToken();
            const headers = { 'Accept': 'application/vnd.github+json' };
            if (token) headers['Authorization'] = 'Bearer ' + token;
            try {
                let rApi = await fetch(target.apiUrl, { headers });
                if ((rApi.status === 401 || rApi.status === 403) && token) {
                    rApi = await fetch(target.apiUrl, { headers: { 'Accept': 'application/vnd.github+json' } });
                }
                lastStatus = rApi.status;
                if (rApi.ok) {
                    const j = await rApi.json();
                    if (j && j.content) {
                        htmlText = base64ToUtf8(j.content);
                    } else if (j && j.download_url) {
                        const rRaw = await fetch(j.download_url);
                        if (rRaw.ok) htmlText = await rRaw.text();
                    }
                } else if (rApi.status === 401 || rApi.status === 403) {
                    document.getElementById('modal-github-open-token-wrap')?.classList.remove('hidden');
                }
            } catch (apiErr) {
                console.warn('API GitHub échouée', apiErr);
            }
        }

        if (!htmlText) {
            if (lastStatus === 404) {
                showGithubOpenError('Fichier introuvable à l\'adresse : ' + target.pagesUrl);
            } else if (lastStatus === 401 || lastStatus === 403) {
                showGithubOpenError('Accès refusé par GitHub (' + lastStatus + '). Si le dépôt est privé, saisissez votre jeton ci-dessus.');
            } else {
                showGithubOpenError('Impossible de charger « ' + target.filename + ' » depuis ' + GH_PAGES_BASE + (lastStatus ? ' (HTTP ' + lastStatus + ')' : ' (vérifiez votre connexion Internet).'));
            }
            return;
        }

        if (isDirty()) {
            const ok = await askConfirm(
                'Modifications non sauvegardées',
                'La fiche en cours contient des modifications non sauvegardées.<br><br>Ouvrir <strong>' + escapeHtml(target.filename) + '</strong> depuis GitHub la remplacera et ces modifications seront perdues.',
                'Ouvrir quand même'
            );
            if (!ok) return;
        }

         closeGithubOpenModal();
         try {
           loadHTMLTextIntoEditor(htmlText, target.filename, null, 'GitHub');
           await loadHTMLTextIntoEditor(htmlText, target.filename, null, 'GitHub');
         } catch (loadErr) {
            console.error(loadErr);
               showToast('Erreur lors du chargement de la fiche : ' + (loadErr && loadErr.message ? loadErr.message : loadErr), 9000);
               document.getElementById('modal-github-open')?.classList.remove('hidden');
           showGithubOpenError('Erreur lors du chargement : ' + (loadErr && loadErr.message ? loadErr.message : loadErr));

        }
    } catch (err) {
        console.error(err);
        showGithubOpenError('Erreur inattendue : ' + (err && err.message ? err.message : err));
    } finally {
        ghOpenInFlight = false;
        if (btn) { btn.disabled = false; btn.innerHTML = originalHTML; }
    }
}

function resolveEditorFileLabelText(pathname) {
    const raw = String(pathname || '').split('?')[0].split('#')[0];
    const seg = raw.split(/[/\\]/).pop() || '';
    let decoded = seg;
    try { decoded = decodeURIComponent(seg); } catch (e) {}
    const trimmed = decoded.trim();
    if (/\.html?$/i.test(trimmed)) {
        const base = trimmed.replace(/\.html?$/i, '').trim();
        if (base) return base;
    }
    return 'gourbedit_V059.1.6';
}

function updateEditorFileLabel() {
    const el = document.getElementById('editor-file-label');
    if (!el) return;
    const p = (typeof window !== 'undefined' && window.location) ? window.location.pathname : '';
    el.textContent = resolveEditorFileLabelText(p);
}

document.addEventListener('DOMContentLoaded', updateEditorFileLabel);
updateEditorFileLabel();

function scrollToSection(id) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}
function escapeAttr(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

// La synchronisation temps réel (Sous-boîte, DATE COND, Réf.-ID(x), DATE PROD) est gérée par syncTableToSections.
