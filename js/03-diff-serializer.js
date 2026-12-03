// ENREGISTREMENT SANS ALTÉRATION : le fichier d'origine est restitué tel quel ; seules les zones
// que l'utilisateur a modifiées sont réécrites (titre, introduction, tableau, chapitres, pied de page).
// ---------------------------------------------------------------------------------------------
function domSig(node) {
    if (node.nodeType === 3) { const t = node.textContent.replace(/\s+/g, ' ').trim(); return t ? 'T:' + t : ''; }
    if (node.nodeType !== 1) return '';
    const attrs = Array.from(node.attributes).map(a => a.name + '=' + a.value.replace(/\s+/g, ' ').trim()).sort().join(';');
    return '<' + node.tagName + ' ' + attrs + '>' + Array.from(node.childNodes).map(domSig).filter(Boolean).join('|') + '</>';
}
function regionSnap() {
    return {
        docTitle: state.docTitle, h1: state.h1, subhead: state.subhead,
        style: originalStyleHTML || '',
        intro: JSON.stringify(state.introParagraphs),
        table: JSON.stringify([state.tableCols, state.tableRows, state.tableLinkCol, state.tableColgroupHTML]),
        foot: JSON.stringify([state.footerForumName, state.footerForumUrl, state.footerDate, state.footnoteP1, state.footnoteP1Attr, state.footnoteP2Attr]),
        secs: state.chronoSections.map(sc => JSON.stringify(sc))
    };
}
function isSourceModified() {
    const cur = regionSnap(), base = srcBase;
    if (!base) return true;
    for (const k of ['docTitle', 'h1', 'subhead', 'style', 'intro', 'table', 'foot']) if (cur[k] !== base[k]) return true;
    if (cur.secs.length !== base.secs.length) return true;
    return cur.secs.some((x, i) => x !== base.secs[i]);
}
// Un chapitre = son <div class="chrono-section"> + tout ce qui le suit jusqu'au chapitre suivant (cadre, commentaires…)
function chapterGroups(root) {
    const stop = (n) => n.nodeType === 1 && (n.classList.contains('chrono-section') || n.classList.contains('footnote') || n.classList.contains('lightbox') || n.tagName === 'SCRIPT');
    const groups = Array.from(root.querySelectorAll('.chrono-section')).map(el => {
        const nodes = [el];
        let n = el.nextSibling;
        while (n && !stop(n)) { nodes.push(n); n = n.nextSibling; }
        return { nodes };
    });
    // commentaires / espaces en fin de groupe : ils annoncent le chapitre suivant
    for (let k = 0; k < groups.length - 1; k++) {
        const moved = [];
        while (groups[k].nodes.length > 1) {
            const l = groups[k].nodes[groups[k].nodes.length - 1];
            if (l.nodeType === 8 || (l.nodeType === 3 && !l.textContent.trim())) moved.unshift(groups[k].nodes.pop()); else break;
        }
        groups[k + 1].nodes = moved.concat(groups[k + 1].nodes);
    }
    return groups;
}
// Chapitres d'origine que le générateur ne saurait pas reproduire à l'identique
function computeNonFaithful() {
    const out = new Set();
    try {
        const og = chapterGroups(new DOMParser().parseFromString(srcText, 'text/html'));
        const gg = chapterGroups(new DOMParser().parseFromString(buildFinalHTML(), 'text/html'));
        const sg = (g) => g.nodes.map(domSig).filter(Boolean).join('#');
        og.forEach((g, k) => { if (!gg[k] || sg(g) !== sg(gg[k])) out.add(k); });
    } catch (e) { console.warn('Contrôle de structure impossible', e); }
    return out;
}
// --- Réécriture dans le TEXTE d'origine : tout ce qui n'est pas modifié reste identique à l'octet près ---
// Masque commentaires, <script> et <style> (même longueur) pour ne pas confondre leur contenu avec des balises
function maskHtml(t) {
    return t.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, m => m.replace(/[^\s]/g, ' '));
}
function elementEnd(m, openIdx, tag) {
    const re = new RegExp('<(/?)' + tag + '\\b[^>]*>', 'gi');
    re.lastIndex = openIdx;
    let depth = 0, mm;
    while ((mm = re.exec(m))) {
        if (mm[1]) { depth--; if (depth === 0) return mm.index + mm[0].length; }
        else if (!/\/>$/.test(mm[0])) depth++;
    }
    return -1;
}
// Plage d'un élément : { start, openEnd, closeStart, end } (premier élément <tag> portant la classe, ou simplement le premier <tag>)
function findEl(t, tag, cls) {
    const m = maskHtml(t);
    const re = cls ? new RegExp('<' + tag + '\\b[^>]*class="[^"]*\\b' + cls + '\\b[^"]*"[^>]*>', 'i') : new RegExp('<' + tag + '\\b[^>]*>', 'i');
    const mm = re.exec(m);
    if (!mm) return null;
    const end = elementEnd(m, mm.index, tag);
    if (end < 0) return null;
    const closeStart = m.lastIndexOf('</', end - 1);
    return { start: mm.index, openEnd: mm.index + mm[0].length, closeStart, end };
}
function innerOf(t, tag, cls) { const r = findEl(t, tag, cls); return r ? t.slice(r.openEnd, r.closeStart) : null; }
function setInner(t, tag, cls, inner) { const r = findEl(t, tag, cls); return r ? t.slice(0, r.openEnd) + inner + t.slice(r.closeStart) : t; }
// Chapitres : <div class="chrono-section"> + cadre <div class="box-card"> qui le suit, avec les commentaires qui le précèdent
function chapterRanges(t) {
    const m = maskHtml(t), out = [];
    const reSec = /<div\b[^>]*class="[^"]*\bchrono-section\b[^"]*"[^>]*>/gi;
    let mm;
    while ((mm = reSec.exec(m))) {
        const start = mm.index;
        const e1 = elementEnd(m, start, 'div');
        if (e1 < 0) continue;
        let end = e1;
        const nx = /^\s*<div\b[^>]*class="[^"]*\bbox-card\b[^"]*"[^>]*>/i.exec(m.slice(e1));
        if (nx) { const cardStart = e1 + nx[0].search(/<div/i); const e2 = elementEnd(m, cardStart, 'div'); if (e2 > 0) end = e2; }
        const before = t.slice(Math.max(0, start - 600), start);
        const cm = /(?:<!--[\s\S]*?-->\s*)+$/.exec(before);
        const first = out.length ? out[out.length - 1].end : 0;
        out.push({ start: Math.max(first, cm ? start - cm[0].length : start), end });
        reSec.lastIndex = end;
    }
    return out;
}
function patchSource() {
    const gen = buildFinalHTML();
    const cur = regionSnap(), base = srcBase;
    let out = srcText;

    if (cur.docTitle !== base.docTitle) { const g = innerOf(gen, 'title'); if (g !== null) out = setInner(out, 'title', null, g); }
    if (cur.h1 !== base.h1) out = setInner(out, 'h1', null, state.h1);
    if (cur.subhead !== base.subhead) out = setInner(out, 'div', 'subhead', state.subhead);

    if (cur.intro !== base.intro) {
        const g = innerOf(gen, 'div', 'intro-text'), o = findEl(out, 'div', 'intro-text');
        if (o && g !== null) out = setInner(out, 'div', 'intro-text', g);
        else if (o && g === null) out = out.slice(0, o.start) + out.slice(o.end);
        else if (!o && g !== null) {
            const anchor = findEl(out, 'div', 'table-container') || findEl(out, 'table', 'custom-table');
            const ge = findEl(gen, 'div', 'intro-text');
            if (anchor && ge) out = out.slice(0, anchor.start) + gen.slice(ge.start, ge.end) + '\n\n        ' + out.slice(anchor.start);
        }
    }
    if (cur.table !== base.table) {
        const g = innerOf(gen, 'table', 'custom-table');
        if (g !== null && findEl(out, 'table', 'custom-table')) out = setInner(out, 'table', 'custom-table', g);
    }

    // chapitres : un chapitre inchangé est recopié tel quel, un chapitre modifié ou nouveau est réécrit
    const og = chapterRanges(srcText), gg = chapterRanges(gen);
    const oRanges = chapterRanges(out);               // positions dans le texte déjà partiellement modifié (intro / tableau)
    const items = state.chronoSections.map((sec, i) => {
        const unchanged = sec._src !== undefined && og[sec._src] && base.secs[sec._src] === JSON.stringify(sec);
        return unchanged ? srcText.slice(og[sec._src].start, og[sec._src].end) : (gg[i] ? gen.slice(gg[i].start, gg[i].end) : '');
    });
    const sepDefault = '\n\n        ';
    if (oRanges.length) {
        const seps = oRanges.slice(0, -1).map((r, k) => out.slice(r.end, oRanges[k + 1].start));
        const prefix = out.slice(0, oRanges[0].start), suffix = out.slice(oRanges[oRanges.length - 1].end);
        let mid = '';
        items.forEach((it, i) => { mid += (i ? (seps[Math.min(i - 1, seps.length - 1)] ?? sepDefault) : '') + it; });
        out = prefix + mid + suffix;
    } else if (items.length) {
        const fn = findEl(out, 'div', 'footnote');
        const at = fn ? fn.start : (findEl(out, 'div', 'table-container') || { end: out.length }).end;
        out = out.slice(0, at) + (fn ? '' : sepDefault) + items.join(sepDefault) + sepDefault + out.slice(at);
    }

    if (cur.foot !== base.foot) {
        const g = innerOf(gen, 'div', 'footnote'), o = findEl(out, 'div', 'footnote');
        if (o && g !== null) out = setInner(out, 'div', 'footnote', g);
        else if (o && g === null) out = out.slice(0, o.start) + out.slice(o.end);
        else if (!o && g !== null) {
            const ge = findEl(gen, 'div', 'footnote');
            const rs = chapterRanges(out);
            const at = rs.length ? rs[rs.length - 1].end : (findEl(out, 'div', 'table-container') || { end: out.length }).end;
            out = out.slice(0, at) + '\n\n        ' + gen.slice(ge.start, ge.end) + out.slice(at);
        }
    }
    if (cur.style !== base.style && originalStyleHTML) {
        const headRange = findEl(out, 'head', null);
        if (headRange) {
            let headInner = out.slice(headRange.openEnd, headRange.closeStart);
            let styleReplaced = false;
            headInner = headInner.replace(/<style\b([^>]*)>[\s\S]*?<\/style>/gi, (m, attrs) => {
                if (/id\s*=\s*["']gourbedit-largeur["']/i.test(attrs || '')) return m;
                if (!styleReplaced) { styleReplaced = true; return originalStyleHTML; }
                return '';
            });
            if (!styleReplaced) headInner = headInner + '\n    ' + originalStyleHTML + '\n';
            out = out.slice(0, headRange.openEnd) + headInner + out.slice(headRange.closeStart);
        }
    }
    if (out.includes('class="variant-recap"') && !/\.variant-recap\b/.test(out)) {
        out = out.replace(/<\/style>/i, `        ${VARIANT_RECAP_CSS}\n    </style>`);
    }
    return out;
}
// Fichier à enregistrer / afficher : l'original tel quel s'il n'a pas été modifié, sinon l'original corrigé zone par zone
function buildOutputHTML() {
    if (srcText === null) return buildFinalHTML();
    if (!isSourceModified()) return srcText;
    try { return patchSource(); }
    catch (err) {
        console.error('Préservation impossible, régénération complète', err);
        showToast('Attention : la structure d\'origine n\'a pas pu être préservée (' + err.message + ').', 9000);
        return buildFinalHTML();
    }
}

// Compare la fiche d'origine et la fiche régénérée (ignore espaces et ordre des attributs) et liste les zones qui diffèrent
function fidelityCheck(origHtml) {
    const sig = (node) => {
        if (node.nodeType === 3) { const t = node.textContent.replace(/\s+/g, ' ').trim(); return t ? 'T:' + t : ''; }
        if (node.nodeType !== 1) return '';
        const attrs = Array.from(node.attributes).map(a => a.name + '=' + a.value.replace(/\s+/g, ' ').trim()).sort().join(';');
        return '<' + node.tagName + ' ' + attrs + '>' + Array.from(node.childNodes).map(sig).filter(Boolean).join('|') + '</>';
    };
    const P = (h) => new DOMParser().parseFromString(h, 'text/html');
    const A = P(origHtml), B = P(buildFinalHTML());
    const diffs = [];
    const one = (label, sel) => {
        const x = A.querySelector(sel), y = B.querySelector(sel);
        if ((x ? sig(x) : '') !== (y ? sig(y) : '')) diffs.push(label);
    };
    const many = (label, sel) => {
        const a = Array.from(A.querySelectorAll(sel)).map(sig), b = Array.from(B.querySelectorAll(sel)).map(sig);
        if (a.length !== b.length) { diffs.push(label); return; }
        const bad = a.findIndex((x, i) => x !== b[i]);
        if (bad >= 0) diffs.push(label + ' n°' + (bad + 1));
    };
    one('titre', '.container h1'); one('sous-titre', '.subhead'); one('introduction', '.intro-text');
    one('tableau', '.custom-table'); one('pied de page', '.footnote');
    many('section chronologique', '.chrono-section'); many('galeries', '.box-card');
    const sa = Array.from(A.querySelectorAll('head style')).filter(e => e.id !== 'gourbedit-largeur').map(sig).join(), sb = Array.from(B.querySelectorAll('head style')).filter(e => e.id !== 'gourbedit-largeur').map(sig).join();
    if (sa !== sb) diffs.push('styles CSS');
    if (diffs.length) console.warn('Fidélité : zones différentes de l\'original →', diffs);
    return diffs;
}

function showToast(msg, ms) {
    const toast = document.getElementById('toast');
    document.getElementById('toast-msg').textContent = msg;
    toast.classList.remove('hidden');
    clearTimeout(window._toastTimer);
    window._toastTimer = setTimeout(() => toast.classList.add('hidden'), ms || 3000);
}

// Gestion du glisser-déposer pour l'ouverture de fichiers
function setupDragAndDrop() {
    const overlay = document.getElementById('drag-overlay');
    if (!overlay) return; // Sécurité

    // 1. Afficher l'overlay UNIQUEMENT si on glisse un fichier
    document.addEventListener('dragover', function(e) {
        if (e.dataTransfer && e.dataTransfer.types && e.dataTransfer.types.includes('Files')) {
            e.preventDefault(); // Nécessaire pour autoriser le drop
            overlay.classList.remove('hidden');
        }
    });

    // 2. Cacher l'overlay quand on quitte la zone
    document.addEventListener('dragleave', function(e) {
        // relatedTarget === null signifie qu'on quitte la fenêtre du navigateur
        if (e.relatedTarget === null) {
            overlay.classList.add('hidden');
        }
    });

    // 3. Traiter le dépôt
    document.addEventListener('drop', function(e) {
        // On vérifie qu'il y a bien un fichier
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            e.preventDefault();
            overlay.classList.add('hidden');
            
            const file = e.dataTransfer.files[0];
            if (file && (file.name.toLowerCase().endsWith('.html') || file.name.toLowerCase().endsWith('.htm'))) {
                loadFile(file);
            } else {
                if (typeof showToast === 'function') {
                    showToast('Veuillez déposer un fichier .html valide.');
                } else {
                    alert('Veuillez déposer un fichier .html valide.');
                }
            }
        }
    });
}

function handleFileUpload(event) {
    if (event.target.files && event.target.files[0]) {
        loadFile(event.target.files[0]);
    }
    // Permet de re-sélectionner le même fichier ensuite (sinon l'événement ne se redéclenche pas)
    event.target.value = '';
}

function loadFile(file, handle) {
    if (!file.name.match(/\.html?$/i)) {
        showToast('Veuillez sélectionner un fichier .html valide.');
        return;
    }
    // Modale si la fiche en cours contient des modifications non sauvegardées
    const alreadyConfirmed = openConfirmed;
    openConfirmed = false;
    if (isDirty() && !alreadyConfirmed) {
        askConfirm(
            'Modifications non sauvegardées',
            'La fiche en cours contient des modifications non sauvegardées.<br><br>Ouvrir <strong>' + escapeHtml(file.name) + '</strong> la remplacera et ces modifications seront perdues.',
            'Ouvrir quand même'
        ).then(function(ok) { if (ok) doLoadFile(file, handle); });
        return;
    }
    doLoadFile(file, handle);
}

function chaptersMissingIds() {
    if (state.tableLinkCol < 0 || !Array.isArray(state.tableRows)) return [];
    const presentRefKeys = new Set();
    const presentChapIds = new Set();
    (state.chronoSections || []).forEach(sec => {
        if (sec && sec.id) presentChapIds.add(String(sec.id));
        (sec?.blocks || []).forEach(blk => {
            (blk?.variants || []).forEach(v => {
                const rid = extractVariantRefId(v && v.title ? v.title : '');
                if (rid) presentRefKeys.add(refKey(rid));
            });
        });
    });
    const missing = [];
    const seen = new Set();
    state.tableRows.forEach((r, ri) => {
        const val = plainCell(cellOf(ri, state.tableLinkCol).t);
        if (!val || isPlaceholderCellVal(val)) return;
        const rk = refKey(val);
        if (seen.has(rk)) return;
        seen.add(rk);
        if (!presentRefKeys.has(rk) && !presentChapIds.has(chapSlug(val))) {
            missing.push(val);
        }
    });
    return missing;
}

async function loadHTMLTextIntoEditor(htmlText, filename, handle, sourceLabel) {
    currentFilename = filename;
    currentFileHandle = handle || null;
    directSaveConfirmed = false;
    const suffix = currentFileHandle
        ? ' (enregistrement direct possible)'
        : (sourceLabel ? ' (' + sourceLabel + ')' : '');
    document.getElementById('current-filename').textContent = 'Fichier : ' + currentFilename + suffix;

    parseHTMLToState(htmlText);
    insertPosition = 0;
    rowClipboard = null;

    // Masquer l'accueil, afficher l'éditeur
    document.getElementById('view-start').classList.add('hidden');
    document.getElementById('view-edit').classList.remove('hidden');
    document.getElementById('view-preview').classList.add('hidden');

    renderAllEditors();
    switchMode('edit');
    markSaved();
    histReset();
    srcText = htmlText;
    srcBase = regionSnap();
    srcNonFaithful = computeNonFaithful();
    renderChronoSections();   // affiche les repères ⚠ des chapitres à structure particulière

    let nf = 0, nm = 0, dupIds = [];
    try {
        nf = srcNonFaithful ? srcNonFaithful.size : 0;
        nm = typeof chaptersMissingIds === 'function' ? chaptersMissingIds().length : 0;
        const idCount = {};
        (state.chronoSections || []).forEach(sc => { if (sc.id) idCount[sc.id] = (idCount[sc.id] || 0) + 1; });
        dupIds = Object.keys(idCount).filter(k => idCount[k] > 1);
    } catch (diagErr) {
        console.warn('Diagnostic chapitres au chargement :', diagErr);
    }

    let anyModalShown = false;
    const conformityReport = analyzeTableStandardConformity();
    if (!conformityReport.isStandard) {
        anyModalShown = true;
        await openStandardizeModal({ source: 'load', report: conformityReport });
    }

    const secReport = analyzeSectionsStandardConformity();
    if (!secReport.isStandard) {
        anyModalShown = true;
        await openStandardizeSectionsModal({ source: 'load', report: secReport });
    }

    if (!anyModalShown) {
        const valCheck = analyzeRefIdValuesCompleteness();
        if (valCheck.emptyFabOrSerie) {
            showToast('Tableau et sections conformes au modèle, mais FABRICANT et/ou SÉRIE sont vides : le Réf. ID reste incomplet pour GOURBIGEST.', 8000);
        } else {
            showToast('Fiche chargée (tableau et sections conformes à MODELE_ETUDE_VIERGE.html).'
                + (nf ? ' ⚠ ' + nf + ' chapitre(s) ont une structure particulière : elle sera normalisée si vous les modifiez.' : '')
                + (dupIds.length ? ' Identifiant de chapitre en double : ' + dupIds.join(', ') + '.' : '')
                + (nm && state.tableLinkCol >= 0 ? ' ' + nm + ' Réf. ID du tableau n\'ont pas de chapitre (bouton « 🔗 Chapitres auto »).' : ''), 9000);
        }
    }
}

function doLoadFile(file, handle) {
    const reader = new FileReader();
    reader.onload = function(e) {
        loadHTMLTextIntoEditor(e.target.result, file.name, handle || null, '');
    };
    reader.readAsText(file, 'UTF-8');
}

// =========================================================================
