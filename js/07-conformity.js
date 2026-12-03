// 4. NAVIGATION ENTRE MODES (ÉDITION / APERÇU) & EXPORTATION
// =========================================================================
function switchMode(mode) {
    const viewStart = document.getElementById('view-start');
    const viewEdit = document.getElementById('view-edit');
    const viewPreview = document.getElementById('view-preview');
    const btnEdit = document.getElementById('btn-mode-edit');
    const btnPreview = document.getElementById('btn-mode-preview');

    setTimeout(updateHistoryButtons, 0);
    // Filigrane : visible partout sauf dans l'Aperçu Réel (pour ne pas fausser le rendu de la fiche)
    document.getElementById('watermark').classList.toggle('hidden', mode === 'preview' && viewStart.classList.contains('hidden'));

    if (mode === 'edit') {
        if (!viewStart.classList.contains('hidden')) return; // Ne rien faire si on est sur l'accueil
        viewEdit.classList.remove('hidden');
        viewPreview.classList.add('hidden');
        btnEdit.className = 'px-3 py-1 rounded-md text-xs font-medium bg-amber-600 text-white shadow transition flex items-center gap-1.5';
        btnPreview.className = 'px-3 py-1 rounded-md text-xs font-medium text-stone-300 hover:text-white transition flex items-center gap-1.5';
    } else {
        if (!viewStart.classList.contains('hidden')) return; // Ne rien faire si on est sur l'accueil
        viewEdit.classList.add('hidden');
        viewPreview.classList.remove('hidden');
        btnPreview.className = 'px-3 py-1 rounded-md text-xs font-medium bg-amber-600 text-white shadow transition flex items-center gap-1.5';
        btnEdit.className = 'px-3 py-1 rounded-md text-xs font-medium text-stone-300 hover:text-white transition flex items-center gap-1.5';
        updatePreviewIframe();
    }
}

function updatePreviewIframe() {
    const iframe = document.getElementById('preview-iframe');
    let html = buildOutputHTML();
    // Pour la visualisation seulement (jamais écrit dans le fichier) : page élargie de 5 cm
    const bm = html.match(/\.container\s*\{[^}]*?max-width:\s*(\d+(?:\.\d+)?)px/);
    html = html.replace('</head>', `<style>.container { max-width: calc(${bm ? bm[1] : 1100}px + 5cm); }</style></head>`);
    iframe.srcdoc = html;
}

// =========================================================================
// 4b. ANALYSE DE CONFORMITÉ & STANDARDISATION (MODELE_ETUDE_VIERGE.html)
// =========================================================================
function foldColName(label) {
    return String(label || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
}
function looseColKey(label) {
    return foldColName(label)
        .replace(/[.\-_/:()]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

const REF_ID_BUILD_COLS = [
    { label: 'FABRICANT', role: 'fabricant', stdIdx: 0 },
    { label: 'SÉRIE', role: 'serie', stdIdx: 1 },
    { label: 'Réf.', role: 'ref', stdIdx: 2 },
    { label: 'ID', role: 'id', stdIdx: 3 },
    { label: 'Rang', role: 'rang', stdIdx: 4 },
    { label: 'Sous rang', role: 'sousRang', stdIdx: 5 },
    { label: 'Réf. ID', role: 'refId', stdIdx: 6 }
];

function analyzeTableStandardConformity() {
    const stdCols = defaultTableCols();
    const curCols = Array.isArray(state.tableCols) ? state.tableCols : [];
    const currentCount = curCols.length;
    const expectedCount = stdCols.length;
    const countDiff = currentCount !== expectedCount;

    const stdKeyToIndices = new Map();
    stdCols.forEach((sc, idx) => {
        const k = foldColName(sc.label);
        if (!stdKeyToIndices.has(k)) stdKeyToIndices.set(k, []);
        stdKeyToIndices.get(k).push(idx);
    });

    const matchedStdIndices = new Set();
    const matchedSrcForStd = new Array(stdCols.length).fill(-1);
    const curToStd = new Array(curCols.length).fill(-1);
    const extraCols = [];

    curCols.forEach((cc, srcIdx) => {
        const k = foldColName(cc.label);
        const candidates = stdKeyToIndices.get(k) || [];
        const availStdIdx = candidates.find(si => !matchedStdIndices.has(si));
        if (availStdIdx !== undefined) {
            matchedStdIndices.add(availStdIdx);
            matchedSrcForStd[availStdIdx] = srcIdx;
            curToStd[srcIdx] = availStdIdx;
        } else {
            extraCols.push({ srcIdx, label: cc.label || ('Colonne ' + (srcIdx + 1)) });
        }
    });

    const missingCols = [];
    stdCols.forEach((sc, stdIdx) => {
        if (matchedSrcForStd[stdIdx] < 0) {
            missingCols.push({ stdIdx, label: sc.label, role: colRole(sc.label) });
        }
    });

    // Vérification de l'ordre :
    // - Si même nombre et mêmes noms : position exacte différente
    // - Sinon : inversion d'ordre relatif entre les colonnes standard présentes
    const orderMismatches = [];
    if (!countDiff && missingCols.length === 0 && extraCols.length === 0) {
        curCols.forEach((cc, srcIdx) => {
            const stdIdx = curToStd[srcIdx];
            if (stdIdx !== srcIdx) {
                orderMismatches.push({
                    label: stdCols[srcIdx].label,
                    foundLabel: cc.label,
                    currentPos: srcIdx + 1,
                    expectedPos: stdIdx + 1
                });
            }
        });
    } else {
        const presentSeq = curToStd.map((stdIdx, srcIdx) => ({ stdIdx, srcIdx })).filter(x => x.stdIdx >= 0);
        let maxStdSeen = -1;
        presentSeq.forEach((item, seqPos) => {
            if (item.stdIdx < maxStdSeen) {
                const prevHigher = presentSeq.slice(0, seqPos).find(p => p.stdIdx > item.stdIdx);
                orderMismatches.push({
                    label: stdCols[item.stdIdx].label,
                    currentPos: item.srcIdx + 1,
                    expectedPos: item.stdIdx + 1,
                    afterLabel: prevHigher ? stdCols[prevHigher.stdIdx].label : ''
                });
            } else {
                maxStdSeen = item.stdIdx;
            }
        });
    }

    // Vérification spécifique des 7 colonnes nécessaires pour la construction du Réf. ID
    const refIdColumnsStatus = REF_ID_BUILD_COLS.map(def => {
        const exactSrc = matchedSrcForStd[def.stdIdx];
        const roleSrc = exactSrc >= 0 ? exactSrc : curCols.findIndex(c => colRole(c.label) === def.role);
        return {
            label: def.label,
            role: def.role,
            stdIdx: def.stdIdx,
            present: roleSrc >= 0,
            exactMatch: exactSrc >= 0,
            srcIdx: roleSrc,
            srcLabel: roleSrc >= 0 ? (curCols[roleSrc]?.label || def.label) : ''
        };
    });
    const missingRefIdBuildCols = refIdColumnsStatus.filter(s => !s.present);
    const autoRefIdReady = hasAutoRefIdFormula();

    const missingFabricant = !refIdColumnsStatus.find(s => s.role === 'fabricant')?.present;
    const missingSerie = !refIdColumnsStatus.find(s => s.role === 'serie')?.present;
    const missingFabSerie = missingFabricant || missingSerie;

    const isStandard = !countDiff && missingCols.length === 0 && extraCols.length === 0 && orderMismatches.length === 0;

    return {
        isStandard,
        currentCount,
        expectedCount,
        countDiff,
        missingCols,
        extraCols,
        orderMismatches,
        refIdColumnsStatus,
        missingRefIdBuildCols,
        autoRefIdReady,
        missingFabricant,
        missingSerie,
        missingFabSerie,
        matchedSrcForStd,
        curToStd
    };
}

function analyzeRefIdValuesCompleteness() {
    const rows = Array.isArray(state.tableRows) ? state.tableRows : [];
    const realRows = [];
    rows.forEach((r, idx) => {
        const refV = tableCell(idx, 'ref');
        const refIdV = tableCell(idx, 'refId');
        const vehV = tableCell(idx, 'vehicule');
        const nonTpl = [refV, refIdV, vehV].some(v => v && !isPlaceholderCellVal(v) && !/^\[/.test(v));
        if (nonTpl) realRows.push(idx);
    });
    if (realRows.length === 0) {
        return { hasRealRows: false, emptyFab: false, emptySerie: false, emptyFabOrSerie: false };
    }
    const fabIdx = roleIdx('fabricant');
    const serieIdx = roleIdx('serie');
    const emptyFab = fabIdx < 0 || realRows.every(i => !tableCell(i, 'fabricant'));
    const emptySerie = serieIdx < 0 || realRows.every(i => !tableCell(i, 'serie'));
    return {
        hasRealRows: true,
        emptyFab,
        emptySerie,
        emptyFabOrSerie: emptyFab || emptySerie
    };
}

function formatRefIdConstructionCheckHTML(report) {
    const list = report.refIdColumnsStatus || [];
    const presentCount = list.filter(s => s.present).length;
    const chips = list.map(s => {
        if (s.present) {
            return `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">${escapeHtml(s.label)} ✓</span>`;
        }
        return `<span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 text-red-800 border border-red-300 font-semibold">${escapeHtml(s.label)} ✗</span>`;
    }).join(' ');
    const formulaBadge = report.autoRefIdReady
        ? '<span class="text-emerald-700 font-semibold">Calcul auto Réf. ID actif</span>'
        : '<span class="text-red-700 font-semibold">Calcul auto Réf. ID impossible (colonnes manquantes)</span>';
    return `
        <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-stone-800">Colonnes pour la construction du Réf. ID (${presentCount}/${list.length}) :</span>
            <span class="text-[11px]">${formulaBadge}</span>
        </div>
        <div class="flex flex-wrap gap-1.5 pt-1">${chips}</div>
        <div class="text-[11px] text-stone-500">Formule attendue : <code>FABRICANT - SÉRIE - Réf. - ID+Rang [- Sous rang]</code> → <code>Réf. ID</code></div>
    `;
}

function computeAutoStandardMappings(report) {
    const stdCols = defaultTableCols();
    const curCols = Array.isArray(state.tableCols) ? state.tableCols : [];
    const mapping = new Array(stdCols.length).fill(-1);
    const usedSrc = new Set();

    // 1. Correspondance exacte (insensible aux accents/casse)
    stdCols.forEach((sc, stdIdx) => {
        if (report && report.matchedSrcForStd && report.matchedSrcForStd[stdIdx] >= 0) {
            const srcIdx = report.matchedSrcForStd[stdIdx];
            mapping[stdIdx] = srcIdx;
            usedSrc.add(srcIdx);
        }
    });

    // 2. Correspondance souple (ponctuation / tirets)
    stdCols.forEach((sc, stdIdx) => {
        if (mapping[stdIdx] >= 0) return;
        const targetKey = looseColKey(sc.label);
        const foundIdx = curCols.findIndex((cc, si) => !usedSrc.has(si) && looseColKey(cc.label) === targetKey);
        if (foundIdx >= 0) {
            mapping[stdIdx] = foundIdx;
            usedSrc.add(foundIdx);
        }
    });

    // 3. Correspondance par rôle sémantique (ex : BOÎTE -> CONDITIONNEMENT, DATE -> DATE PROD)
    stdCols.forEach((sc, stdIdx) => {
        if (mapping[stdIdx] >= 0) return;
        const stdRole = colRole(sc.label);
        if (!stdRole) return;
        const foundIdx = curCols.findIndex((cc, si) => !usedSrc.has(si) && colRole(cc.label) === stdRole);
        if (foundIdx >= 0) {
            mapping[stdIdx] = foundIdx;
            usedSrc.add(foundIdx);
        }
    });

    // 4. Alias complémentaires courants (ex : MODÈLE -> VÉHICULE)
    const vehStdIdx = stdCols.findIndex(c => foldColName(c.label) === foldColName('VÉHICULE'));
    if (vehStdIdx >= 0 && mapping[vehStdIdx] < 0) {
        const modIdx = curCols.findIndex((cc, si) => !usedSrc.has(si) && /^modeles?$/.test(foldColName(cc.label)));
        if (modIdx >= 0) {
            mapping[vehStdIdx] = modIdx;
            usedSrc.add(modIdx);
        }
    }

    return mapping;
}

function formatConformityDifferencesHTML(report) {
    const items = [];
    if (report.countDiff) {
        items.push(`<div><strong>Nombre de colonnes différent :</strong> ${report.currentCount} colonne(s) actuellement au lieu de ${report.expectedCount} dans <code>MODELE_ETUDE_VIERGE.html</code>.</div>`);
    }
    if (report.missingCols.length > 0) {
        const preview = report.missingCols.slice(0, 12).map(c => `<span class="inline-block px-1.5 py-0.5 rounded bg-white border border-stone-300 font-semibold">${escapeHtml(c.label)}</span>`).join(' ');
        const more = report.missingCols.length > 12 ? ` <span class="text-stone-500">… et ${report.missingCols.length - 12} autre(s)</span>` : '';
        items.push(`<div><strong>Colonnes manquantes (${report.missingCols.length}) :</strong> <div class="mt-1 flex flex-wrap gap-1">${preview}${more}</div></div>`);
    }
    if (report.extraCols.length > 0) {
        const extras = report.extraCols.map(c => `<span class="inline-block px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 font-semibold">${escapeHtml(c.label)}</span>`).join(' ');
        items.push(`<div><strong>Colonnes non standard / noms différents (${report.extraCols.length}) :</strong> <div class="mt-1 flex flex-wrap gap-1">${extras}</div></div>`);
    }
    if (report.orderMismatches.length > 0) {
        const orders = report.orderMismatches.map(o => o.afterLabel
            ? `${escapeHtml(o.label)} (placée après ${escapeHtml(o.afterLabel)})`
            : `${escapeHtml(o.label)} (pos. ${o.currentPos} au lieu de ${o.expectedPos})`
        ).join(', ');
        items.push(`<div><strong>Ordre des colonnes différent :</strong> ${orders}.</div>`);
    }
    if (items.length === 0) {
        items.push('<div>Le tableau est conforme au modèle standard.</div>');
    }
    return items.join('');
}

function formatGourbigestMissingMessage(report) {
    const missRefBuild = (report.missingRefIdBuildCols || []).map(c => `<strong>${escapeHtml(c.label)}</strong>`);
    if (report.missingFabSerie) {
        const fabSerieMiss = [];
        if (report.missingFabricant) fabSerieMiss.push('<strong>FABRICANT</strong>');
        if (report.missingSerie) fabSerieMiss.push('<strong>SÉRIE</strong>');
        const otherMiss = (report.missingRefIdBuildCols || []).filter(c => c.role !== 'fabricant' && c.role !== 'serie').map(c => `<strong>${escapeHtml(c.label)}</strong>`);
        const extraNote = otherMiss.length ? ` Il manque également ${otherMiss.join(', ')} pour la construction automatique du Réf. ID.` : '';
        return `Il manque ${fabSerieMiss.length > 1 ? 'les colonnes' : 'la colonne'} ${fabSerieMiss.join(' et ')} : le <strong>« Réf. ID »</strong> est incomplet et cette fiche ne sera pas exploitable pour le référentiel de <strong>GOURBIGEST</strong> (gestionnaire des voitures miniatures).${extraNote}`;
    }
    if (missRefBuild.length > 0) {
        return `Il manque ${missRefBuild.length > 1 ? 'des colonnes nécessaires' : 'une colonne nécessaire'} à la construction du <strong>« Réf. ID »</strong> : ${missRefBuild.join(', ')}.`;
    }
    return '';
}

let standardizeState = null;

function sampleValueForSourceCol(srcIdx) {
    if (srcIdx < 0 || !Array.isArray(state.tableRows)) return '';
    for (let r = 0; r < Math.min(state.tableRows.length, 6); r++) {
        const v = plainCell(cellOf(r, srcIdx).t);
        if (v && !isPlaceholderCellVal(v)) {
            return v.length > 26 ? v.slice(0, 26) + '…' : v;
        }
    }
    return '';
}

function renderStandardizeMappingRows() {
    const tbody = document.getElementById('std-mapping-tbody');
    const unmappedSummaryEl = document.getElementById('std-unmapped-summary');
    const unmappedWarnEl = document.getElementById('std-unmapped-warning');
    if (!tbody || !standardizeState) return;

    const stdCols = defaultTableCols();
    const curCols = Array.isArray(state.tableCols) ? state.tableCols : [];
    const mapping = standardizeState.mapping;
    const usedCounts = new Map();
    mapping.forEach(si => { if (si >= 0) usedCounts.set(si, (usedCounts.get(si) || 0) + 1); });

    tbody.innerHTML = stdCols.map((sc, stdIdx) => {
        const mappedSrc = mapping[stdIdx];
        const isFabOrSerie = (foldColName(sc.label) === foldColName('FABRICANT') || foldColName(sc.label) === foldColName('SÉRIE'));
        const isKeyRef = (foldColName(sc.label) === foldColName('Réf.') || foldColName(sc.label) === foldColName('ID') || foldColName(sc.label) === foldColName('Rang') || foldColName(sc.label) === foldColName('Réf. ID'));

        let badgeHTML = '';
        if (mappedSrc < 0) {
            badgeHTML = isFabOrSerie
                ? `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-red-100 text-red-800 border border-red-200">Manquante (GOURBIGEST)</span>`
                : `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-stone-100 text-stone-600 border border-stone-200">Absente — sera créée</span>`;
        } else {
            const srcLabel = curCols[mappedSrc]?.label || '';
            const exactName = foldColName(srcLabel) === foldColName(sc.label);
            if (exactName && mappedSrc === stdIdx) {
                badgeHTML = `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-800">Conforme (pos. ${stdIdx + 1})</span>`;
            } else if (exactName) {
                badgeHTML = `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-800">Déplacée (${mappedSrc + 1} → ${stdIdx + 1})</span>`;
            } else {
                badgeHTML = `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">Renommée / associée</span>`;
            }
        }

        const optionsHTML = `<option value="-1">(Aucune — colonne vide)</option>` + curCols.map((cc, si) => {
            const sample = sampleValueForSourceCol(si);
            const labelTxt = `${si + 1}. ${cc.label || ('Colonne ' + (si + 1))}${sample ? ' — ex : « ' + sample + ' »' : ''}`;
            return `<option value="${si}" ${mappedSrc === si ? 'selected' : ''}>${escapeHtml(labelTxt)}</option>`;
        }).join('');

        return `
            <tr class="${mappedSrc < 0 && isFabOrSerie ? 'bg-red-50/40' : ''}">
                <td class="px-3 py-1.5 text-center font-mono text-stone-400">${stdIdx + 1}</td>
                <td class="px-3 py-1.5 font-semibold text-stone-800">
                    ${escapeHtml(sc.label)}
                    ${isFabOrSerie ? '<span class="ml-1 text-[10px] font-bold text-red-700">(GOURBIGEST)</span>' : (isKeyRef ? '<span class="ml-1 text-[10px] text-amber-700 font-medium">(Réf. ID)</span>' : '')}
                </td>
                <td class="px-3 py-1.5">${badgeHTML}</td>
                <td class="px-3 py-1.5">
                    <select onchange="updateStandardizeMapping(${stdIdx}, this.value)" class="w-full px-2 py-1 rounded-lg border ${mappedSrc >= 0 ? 'border-stone-300 bg-white text-stone-800' : 'border-stone-200 bg-stone-50 text-stone-500'} text-xs focus:ring-2 focus:ring-amber-500 outline-none">
                        ${optionsHTML}
                    </select>
                </td>
            </tr>
        `;
    }).join('');

    const unmappedNonEmpty = [];
    const unmappedAll = [];
    curCols.forEach((cc, si) => {
        if (!usedCounts.has(si)) {
            const lbl = cc.label || ('Colonne ' + (si + 1));
            unmappedAll.push(lbl);
            const hasData = state.tableRows.some((r, ri) => !!plainCell(cellOf(ri, si).t));
            if (hasData) unmappedNonEmpty.push(lbl);
        }
    });

    if (unmappedSummaryEl) {
        unmappedSummaryEl.textContent = unmappedAll.length === 0
            ? 'Toutes les colonnes du fichier sont associées.'
            : `${unmappedAll.length} colonne(s) source(s) non associée(s)`;
    }
    if (unmappedWarnEl) {
        if (unmappedNonEmpty.length > 0) {
            unmappedWarnEl.innerHTML = `<strong>Attention :</strong> les colonnes suivantes contiennent des données mais ne sont associées à aucune colonne standard : <strong>${unmappedNonEmpty.map(escapeHtml).join(', ')}</strong>. Associez-les ci-dessus (par ex. vers <em>REMARQUES</em> ou <em>ACCESSOIRES</em>) si vous souhaitez conserver leur contenu.`;
            unmappedWarnEl.classList.remove('hidden');
        } else {
            unmappedWarnEl.classList.add('hidden');
            unmappedWarnEl.innerHTML = '';
        }
    }
}

function updateStandardizeMapping(stdIdx, rawSrcIdx) {
    if (!standardizeState) return;
    const parsed = parseInt(rawSrcIdx, 10);
    standardizeState.mapping[stdIdx] = Number.isNaN(parsed) ? -1 : parsed;
    renderStandardizeMappingRows();
}

function resetStandardizeMappings() {
    if (!standardizeState) return;
    standardizeState.mapping = computeAutoStandardMappings(standardizeState.report);
    renderStandardizeMappingRows();
}

function openStandardizeModal(opts) {
    opts = opts || {};
    const report = opts.report || analyzeTableStandardConformity();
    const modal = document.getElementById('modal-standardize');
    if (!modal) return Promise.resolve('cancelled');

    if (standardizeState && typeof standardizeState.resolve === 'function') {
        const prevResolve = standardizeState.resolve;
        standardizeState = null;
        prevResolve('cancelled');
    }

    const mapping = computeAutoStandardMappings(report);
    standardizeState = {
        source: opts.source || 'load',
        report,
        mapping,
        resolve: null
    };

    const subEl = document.getElementById('std-modal-subtitle');
    if (subEl) {
        subEl.textContent = `Fichier : ${currentFilename || 'Fiche en cours'} — ${report.currentCount} colonne(s) détectée(s) vs ${report.expectedCount} attendues`;
    }

    const refIdCheckEl = document.getElementById('std-refid-check');
    if (refIdCheckEl) {
        refIdCheckEl.innerHTML = formatRefIdConstructionCheckHTML(report);
    }

    const sumEl = document.getElementById('std-diff-summary');
    if (sumEl) {
        sumEl.innerHTML = `<div class="font-bold text-amber-900 mb-1">Différences détectées par rapport au modèle MODELE_ETUDE_VIERGE.html :</div>` + formatConformityDifferencesHTML(report);
    }

    const alertBox = document.getElementById('std-gourbigest-alert');
    const alertText = document.getElementById('std-gourbigest-alert-text');
    if (alertBox && alertText) {
        const msg = formatGourbigestMissingMessage(report);
        if (msg) {
            alertText.innerHTML = msg + ' Vous pouvez renseigner les codes par défaut ci-dessous ou les compléter dans le tableau après standardisation.';
            alertBox.classList.remove('hidden');
        } else {
            alertBox.classList.add('hidden');
            alertText.innerHTML = '';
        }
    }

    const fabInput = document.getElementById('std-default-fab');
    const serieInput = document.getElementById('std-default-serie');
    const extractCb = document.getElementById('std-extract-segments');
    const hideEmptyCb = document.getElementById('std-hide-new-empty');
    if (fabInput) fabInput.value = '';
    if (serieInput) serieInput.value = '';
    if (extractCb) extractCb.checked = true;
    if (hideEmptyCb) hideEmptyCb.checked = false;

    renderStandardizeMappingRows();
    modal.classList.remove('hidden');

    return new Promise((resolve) => {
        if (standardizeState) standardizeState.resolve = resolve;
        else resolve('cancelled');
    });
}

function closeStandardizeModal(outcome) {
    const modal = document.getElementById('modal-standardize');
    if (modal) modal.classList.add('hidden');
    const resolver = standardizeState ? standardizeState.resolve : null;
    standardizeState = null;
    if (typeof resolver === 'function') resolver(outcome || 'cancelled');
}

function cancelStandardizeModal() {
    closeStandardizeModal('cancelled');
    showToast('Standardisation annulée : le tableau d\'origine est conservé tel quel pour votre édition.', 5500);
}

function applyTableStandardization(mapping, options) {
    options = options || {};
    const stdCols = defaultTableCols();
    const oldCols = Array.isArray(state.tableCols) ? state.tableCols : [];
    const oldRows = Array.isArray(state.tableRows) ? state.tableRows : [];
    const hadLinkCol = state.tableLinkCol >= 0;

    // 1. Résoudre les valeurs réelles (en tenant compte des fusions m=true) avant réorganisation
    const resolvedSrc = oldRows.map(() => new Array(oldCols.length).fill(''));
    for (let sci = 0; sci < oldCols.length; sci++) {
        let lastVal = '';
        for (let r = 0; r < oldRows.length; r++) {
            const c = oldRows[r]?.cells?.[sci];
            if (!c) { resolvedSrc[r][sci] = ''; lastVal = ''; continue; }
            if (r > 0 && c.m) {
                resolvedSrc[r][sci] = lastVal;
            } else {
                lastVal = c.t || '';
                resolvedSrc[r][sci] = lastVal;
            }
        }
    }

    // 2. Construire les 29 colonnes standard
    const newCols = stdCols.map((sc, stdIdx) => {
        const srcIdx = mapping[stdIdx];
        const wasHidden = (srcIdx >= 0 && oldCols[srcIdx]) ? !!oldCols[srcIdx].hidden : false;
        return {
            label: sc.label,
            th: sc.th,
            td: sc.td,
            hidden: wasHidden
        };
    });

    // 3. Remapper chaque ligne
    const newRows = oldRows.map((oldRow, rIdx) => {
        const cells = stdCols.map((sc, stdIdx) => {
            const srcIdx = mapping[stdIdx];
            if (srcIdx >= 0 && oldRow.cells && oldRow.cells[srcIdx]) {
                const srcCell = oldRow.cells[srcIdx];
                const copy = {
                    t: (rIdx > 0 && srcCell.m) ? resolvedSrc[rIdx][srcIdx] : (srcCell.t || ''),
                    m: (rIdx > 0) ? !!srcCell.m : false,
                    a: (srcCell.a !== undefined && srcCell.a !== null && srcCell.a !== '') ? srcCell.a : sc.td
                };
                if (srcCell.h) copy.h = srcCell.h;
                return copy;
            }
            return { t: '', m: false, a: sc.td };
        });
        const nr = { cells };
        if (oldRow.trAttr) nr.trAttr = oldRow.trAttr;
        return nr;
    });

    state.tableCols = newCols;
    state.tableRows = newRows;
    state.tableColgroupHTML = '';
    const refIdIdx = roleIdx('refId');
    state.tableLinkCol = (hadLinkCol && refIdIdx >= 0) ? refIdIdx : (state.chronoSections.length > 0 && refIdIdx >= 0 ? refIdIdx : -1);

    // 4. Extraire ID, Rang, Sous rang (et Réf./FAB/SÉRIE si présents dans Réf. ID) pour les colonnes créées vides
    const fabIdx = roleIdx('fabricant');
    const serieIdx = roleIdx('serie');
    const refIdx = roleIdx('ref');
    const idIdx = roleIdx('id');
    const rangIdx = roleIdx('rang');
    const sousRangIdx = roleIdx('sousRang');

    if (options.extractSegments && refIdIdx >= 0) {
        for (let r = 0; r < state.tableRows.length; r++) {
            const refIdText = plainCell(cellOf(r, refIdIdx).t);
            if (!refIdText) continue;
            const parsed = parseRefIdSegments(refIdText, r);
            if (!parsed) continue;
            if (fabIdx >= 0 && !plainCell(cellOf(r, fabIdx).t) && parsed.fabricant) {
                state.tableRows[r].cells[fabIdx].t = parsed.fabricant.toUpperCase();
            }
            if (serieIdx >= 0 && !plainCell(cellOf(r, serieIdx).t) && parsed.serie) {
                state.tableRows[r].cells[serieIdx].t = parsed.serie.toUpperCase();
            }
            if (refIdx >= 0 && !plainCell(cellOf(r, refIdx).t) && parsed.ref) {
                state.tableRows[r].cells[refIdx].t = parsed.ref.toUpperCase();
            }
            if (idIdx >= 0 && !plainCell(cellOf(r, idIdx).t) && parsed.id) {
                state.tableRows[r].cells[idIdx].t = parsed.id;
            }
            if (rangIdx >= 0 && !plainCell(cellOf(r, rangIdx).t) && parsed.rang) {
                state.tableRows[r].cells[rangIdx].t = parsed.rang.toUpperCase();
            }
            if (sousRangIdx >= 0 && !plainCell(cellOf(r, sousRangIdx).t) && parsed.sousRang) {
                state.tableRows[r].cells[sousRangIdx].t = parsed.sousRang;
            }
        }
    }

    // 5. Appliquer FABRICANT / SÉRIE par défaut si renseignés dans la modale
    const defFab = String(options.defaultFab || '').trim().toUpperCase().slice(0, 3);
    const defSerie = String(options.defaultSerie || '').trim().toUpperCase().slice(0, 8);
    if (defFab && fabIdx >= 0) {
        for (let r = 0; r < state.tableRows.length; r++) {
            if (!plainCell(cellOf(r, fabIdx).t)) {
                state.tableRows[r].cells[fabIdx].t = defFab;
                state.tableRows[r].cells[fabIdx].m = false;
            }
        }
    }
    if (defSerie && serieIdx >= 0) {
        for (let r = 0; r < state.tableRows.length; r++) {
            if (!plainCell(cellOf(r, serieIdx).t)) {
                state.tableRows[r].cells[serieIdx].t = defSerie;
                state.tableRows[r].cells[serieIdx].m = false;
            }
        }
    }

    applyAutoTableMerges();

    // Recalculer Réf. ID uniquement si FABRICANT/SÉRIE ont été fournis (sans jamais effacer un Réf. ID existant si computeRowRefId renvoie '')
    if ((defFab || defSerie) && refIdIdx >= 0 && hasAutoRefIdFormula()) {
        for (let r = 0; r < state.tableRows.length; r++) {
            const cell = state.tableRows[r].cells[refIdIdx];
            if (!cell) continue;
            const oldVal = cell.t || '';
            const newVal = cell.m ? (state.tableRows[r - 1]?.cells[refIdIdx]?.t || '') : computeRowRefId(r);
            if (newVal && newVal !== oldVal) {
                cell.t = newVal;
                if (!cell.m && oldVal) propagateRefIdChange(oldVal, newVal, r);
                state.tableRows[r]._lastRefId = newVal;
            }
        }
    }

    // 6. Optionnel : masquer les nouvelles colonnes techniques entièrement vides (hors FABRICANT/SÉRIE/Réf/ID/Rang/Sous rang/Réf. ID)
    if (options.hideEmptyNewCols) {
        const keepVisibleRoles = new Set(['fabricant', 'serie', 'ref', 'id', 'rang', 'sousRang', 'refId', 'cond', 'vehicule', 'date', 'couleur', 'remarques']);
        state.tableCols.forEach((col, ci) => {
            if (mapping[ci] >= 0) return;
            if (keepVisibleRoles.has(colRole(col.label))) return;
            const allEmpty = state.tableRows.every((r, rIdx) => !plainCell(cellOf(rIdx, ci).t));
            if (allEmpty) col.hidden = true;
        });
    }

    renderTableEditor();
    renderChronoSections();
    histCheck('');
}

function confirmStandardizeModal() {
    if (!standardizeState) return;
    const fabVal = document.getElementById('std-default-fab')?.value || '';
    const serieVal = document.getElementById('std-default-serie')?.value || '';
    const extractSeg = !!document.getElementById('std-extract-segments')?.checked;
    const hideNew = !!document.getElementById('std-hide-new-empty')?.checked;
    const mappingCopy = standardizeState.mapping.slice();

    applyTableStandardization(mappingCopy, {
        defaultFab: fabVal,
        defaultSerie: serieVal,
        extractSegments: extractSeg,
        hideEmptyNewCols: hideNew
    });
    closeStandardizeModal('standardized');
    showToast('Tableau standardisé au format MODELE_ETUDE_VIERGE.html (29 colonnes).', 6000);
}

const REQUIRED_MODEL_CSS_CLASSES = [
    '.chrono-section', '.date-badge', '.box-card', '.variant-block',
    '.box-dates', '.variant-date', '.variant-recap', '.desc', '.photos', '.photo-item'
];

function isAnnexSection(sec) {
    if (!sec) return false;
    if (sec.id && sec.id.startsWith('chap-')) return false;
    if (/^R[ée]f\.?\b/i.test((sec.title || '').trim())) return false;
    for (const blk of (sec.blocks || [])) {
        if (blk.blockGroupRef && /^R[ée]f\.?\s*ID\s*:/i.test(blk.blockGroupRef)) return false;
        for (const v of (blk.variants || [])) {
            if (extractVariantRefId(v.title)) return false;
        }
    }
    return (sec.blocks || []).length > 0 || !!(sec.title || '').trim();
}

function computeExpectedSectionGroupKey(sec) {
    const distinctMetas = getDistinctGroupMetasInSection(sec);
    if (distinctMetas.length > 0 && distinctMetas[0].groupKey) {
        return distinctMetas[0].groupKey;
    }
    const ciRefId = roleIdx('refId');
    const matchedRows = findMatchingTableRowsForSection(sec);
    for (const rIdx of matchedRows) {
        if (ciRefId >= 0) {
            const rRefId = plainCell(cellOf(rIdx, ciRefId).t);
            if (rRefId) {
                const meta = extractGroupMetaFromRefId(rRefId, rIdx);
                if (meta && meta.groupKey) return meta.groupKey;
            }
        }
        const grp = buildSectionRefGroupFromRow(rIdx);
        if (grp) return grp.replace(/\(x\)$/i, '').trim();
    }
    for (const blk of (sec.blocks || [])) {
        for (const v of (blk.variants || [])) {
            const vRef = extractVariantRefId(v.title) || plainCell(v.title);
            if (!vRef) continue;
            const meta = extractGroupMetaFromRefId(vRef);
            if (meta && meta.groupKey) return meta.groupKey;
            const parts = vRef.split('-');
            if (parts.length >= 2) {
                const tail = parts[parts.length - 1];
                if (/^\d{2}$/.test(tail) && parts.length >= 3) {
                    const mid = parts[parts.length - 2].replace(/[A-Z]+$/i, '');
                    return parts.slice(0, -2).concat([mid]).join('-');
                }
                const cleanedTail = tail.replace(/[A-Z]+$/i, '');
                if (cleanedTail) return parts.slice(0, -1).concat([cleanedTail]).join('-');
            }
        }
        if (blk.blockGroupRef) {
            const m = plainCell(blk.blockGroupRef).match(/^R[ée]f\.?\s*ID\s*:\s*(.+)$/i);
            if (m) {
                const rawGrp = m[1].replace(/\(x\)$/i, '').trim();
                const mAlpha = rawGrp.match(/^(.*?-\d{1,2})[A-Z]+$/i);
                return mAlpha ? mAlpha[1] : rawGrp;
            }
        }
    }
    if (sec.id && sec.id.startsWith('chap-')) return sec.id.replace(/^chap-/i, '');
    return '';
}

function computeSectionVariantRecapExpected(sec, blk, v) {
    let rIdx = -1;
    const linked = variantLinkedRow.get(v);
    if (linked) rIdx = state.tableRows.indexOf(linked);
    const vRef = extractVariantRefId(v && v.title ? v.title : '');
    if (rIdx < 0 && vRef) rIdx = findRowByRefId(vRef);
    if (rIdx < 0) return '';
    return buildVariantRecapFromRow(rIdx);
}

function analyzeSectionsStandardConformity() {
    const issues = [];
    const cssIssues = [];
    const sectionIssues = [];
    const secs = Array.isArray(state.chronoSections) ? state.chronoSections : [];

    const styleText = originalStyleHTML || '';
    if (srcText !== null && !styleText.trim()) {
        cssIssues.push('Balise <style> du modèle absente dans l\'en-tête HTML.');
    } else if (styleText.trim()) {
        const missingCss = REQUIRED_MODEL_CSS_CLASSES.filter(cls => {
            const esc = cls.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return !new RegExp(esc + '\\b').test(styleText);
        });
        if (missingCss.length > 0) {
            cssIssues.push(`Classes CSS du modèle manquantes : ${missingCss.join(', ')}.`);
        }
    }

    const hasTplToken = (val) => /\[[^\]]+\]/.test(plainCell(val || ''));
    const ciRefId = roleIdx('refId');
    const realTableRows = [];
    (state.tableRows || []).forEach((_, ri) => {
        if (ciRefId < 0) return;
        const val = plainCell(cellOf(ri, ciRefId).t);
        if (val && !isPlaceholderCellVal(val) && !hasTplToken(val)) realTableRows.push({ ri, val });
    });
    const hasRealTableData = realTableRows.length > 0;

    if (secs.length === 0 && hasRealTableData) {
        sectionIssues.push(`Aucune section détaillée présente alors que le tableau contient ${realTableRows.length} ligne(s).`);
    }

    const idSeen = new Map();
    let missingIdsCount = 0;
    let missingDateBadgeCount = 0;
    let missingBlockDatesCount = 0;
    let missingVariantDateCount = 0;
    let missingVariantRecapCount = 0;
    let invalidGroupRefCount = 0;
    let invalidTitleCount = 0;
    let flatVariantCount = 0;
    let flatAnnexConvertCount = 0;
    let legacyMarkupCount = 0;

    secs.forEach((sec, si) => {
        const label = inferSectionRefGroup(sec) || sec.title || `Section ${si + 1}`;
        const annex = isAnnexSection(sec);

        if (sec.noCard && (sec.blocks || []).length > 0) {
            legacyMarkupCount++;
            sectionIssues.push(`Section « ${label} » sans conteneur .box-card.`);
        }
        if (sec._hasLegacyMarkup || sec.secAttr || sec.cardAttr ||
            (sec.blocks || []).some(b => b.vbAttr || (b.variants || []).some(v => v.descAttr))) {
            legacyMarkupCount++;
            sectionIssues.push(`Section « ${label} » : balisage ou attributs HTML non conformes au modèle.`);
        }

        if (annex) {
            if (!sec.flat) {
                flatAnnexConvertCount++;
                sectionIssues.push(`Section annexe « ${label} » à uniformiser en bloc simple (.box-card sans variantes imbriquées).`);
            }
            return;
        }

        if (sec.flat) {
            flatVariantCount++;
            sectionIssues.push(`Section « ${label} » en bloc simple au lieu du modèle structuré par variantes (.variant-block + .variant-recap).`);
        }

        if (hasRealTableData) {
            if (!sec.id || !sec.id.startsWith('chap-')) {
                missingIdsCount++;
                sectionIssues.push(`Section « ${label} » sans ancre id="chap-…" reliée au tableau.`);
            } else {
                idSeen.set(sec.id, (idSeen.get(sec.id) || 0) + 1);
            }
        }

        const titleTrim = (sec.title || '').trim();
        const isPlaceholderTitle = /\[R[ÉE]F[ÉE]RENCE\]|\[Code Bo[îi]te\]/i.test(titleTrim);
        if (!isPlaceholderTitle && (!titleTrim || !/^R[ée]f\.?\s+\S+\s*:\s*\S+/i.test(titleTrim))) {
            invalidTitleCount++;
            sectionIssues.push(`Titre de section non standard (« ${titleTrim || 'vide'} » — format attendu : « Réf. X : Boîte »).`);
        }

        const matchedRows = findMatchingTableRowsForSection(sec);
        let rowDateCond = '';
        let rowDateProd = '';
        for (const rIdx of matchedRows) {
            if (!rowDateCond) {
                const dc = tableCell(rIdx, 'dateCond');
                if (dc && !isPlaceholderCellVal(dc) && !hasTplToken(dc) && dc !== '-') rowDateCond = dc;
            }
            if (!rowDateProd) {
                const dp = tableCell(rIdx, 'date');
                if (dp && !isPlaceholderCellVal(dp) && !hasTplToken(dp) && dp !== '-') rowDateProd = dp;
            }
        }
        const anyBlkDate = ((sec.blocks || []).find(b => b.blockDates && b.blockDates.trim()) || {}).blockDates || '';
        const expectedCondDate = rowDateCond || anyBlkDate || sec.dateBadge || '';
        if (expectedCondDate && !isPlaceholderCellVal(expectedCondDate) && !hasTplToken(expectedCondDate)) {
            if (!sec.dateBadge || !sec.dateBadge.trim() || sec.dbEmpty) {
                missingDateBadgeCount++;
                sectionIssues.push(`Section « ${label} » : pastille .date-badge manquante dans le titre.`);
            }
        }

        (sec.blocks || []).forEach((blk, bi) => {
            if (!blk.blockName || !blk.blockName.trim()) {
                sectionIssues.push(`Section « ${label} », sous-boîte ${bi + 1} : nom du conditionnement manquant.`);
            }
            if (expectedCondDate && !isPlaceholderCellVal(expectedCondDate) && !hasTplToken(expectedCondDate) && (!blk.blockDates || !blk.blockDates.trim() || blk.bdEmpty)) {
                missingBlockDatesCount++;
                sectionIssues.push(`Section « ${label} », sous-boîte « ${blk.blockName || (bi + 1)} » : pastille .box-dates manquante.`);
            }
            const grpRef = (blk.blockGroupRef || '').trim();
            if (!sec.flat && hasRealTableData && (!grpRef || !/^R[ée]f\.?\s*ID\s*:\s*.+\(x\)$/i.test(grpRef))) {
                invalidGroupRefCount++;
                sectionIssues.push(`Section « ${label} », sous-boîte « ${blk.blockName || (bi + 1)} » : référence de groupe « ${grpRef || 'vide'} » (format attendu : « Réf. ID : X-Y(x) »).`);
            }

            let blkRowProd = rowDateProd;
            if (!blkRowProd && typeof findMatchingTableRowsForBlock === 'function') {
                const bRows = findMatchingTableRowsForBlock(sec, blk);
                for (const rIdx of bRows) {
                    const dp = tableCell(rIdx, 'date');
                    if (dp && !isPlaceholderCellVal(dp) && !hasTplToken(dp) && dp !== '-') { blkRowProd = dp; break; }
                }
            }
            if (blkRowProd && (!blk.blockGroupDate || !blk.blockGroupDate.trim())) {
                missingVariantDateCount++;
                sectionIssues.push(`Section « ${label} », sous-boîte « ${blk.blockName || (bi + 1)} » : date de production (.variant-date) manquante alors que le tableau indique « ${blkRowProd} ».`);
            }

            (blk.variants || []).forEach((v, vi) => {
                const vRef = extractVariantRefId(v.title);
                if (!sec.flat && hasRealTableData && (!v.title || !/^R[ée]f\.?\s*ID\s*:\s*\S+/i.test(v.title.trim()))) {
                    invalidTitleCount++;
                    sectionIssues.push(`Section « ${label} », variante ${vi + 1} : libellé attendu « Réf. ID : … ».`);
                }
                const expectedRecap = computeSectionVariantRecapExpected(sec, blk, v);
                const hasSubText = !!stripOuterParens(v.subtitle);
                if (!sec.flat && (hasSubText || expectedRecap)) {
                    if (!v.hadVariantRecap) {
                        missingVariantRecapCount++;
                    }
                }
            });
        });
    });

    if (missingVariantRecapCount > 0) {
        sectionIssues.push(`${missingVariantRecapCount} variante(s) n'ont pas d'encadré récapitulatif standard (.variant-recap).`);
    }

    idSeen.forEach((count, cid) => {
        if (count > 1) sectionIssues.push(`Identifiant d'ancre « ${cid} » utilisé ${count} fois.`);
    });

    let tableLinksMissing = false;
    if (hasRealTableData && ciRefId >= 0) {
        if (state.tableLinkCol < 0) {
            tableLinksMissing = true;
            sectionIssues.push('La colonne « Réf. ID » du tableau n\'est pas encore reliée par des liens cliquables vers les sections (#chap-…).');
        }
        // Vérifie aussi les Réf. ID du tableau sans section correspondante
        const presentRefKeys = new Set();
        const presentChapIds = new Set();
        secs.forEach(sec => {
            if (sec && sec.id) presentChapIds.add(String(sec.id));
            (sec?.blocks || []).forEach(blk => {
                (blk?.variants || []).forEach(v => {
                    const rid = extractVariantRefId(v && v.title ? v.title : '');
                    if (rid) presentRefKeys.add(refKey(rid));
                });
            });
        });
        const unlinkedRefs = [];
        const seenRefs = new Set();
        realTableRows.forEach(({ val }) => {
            const rk = refKey(val);
            if (seenRefs.has(rk)) return;
            seenRefs.add(rk);
            if (!presentRefKeys.has(rk) && !presentChapIds.has(chapSlug(val))) {
                unlinkedRefs.push(val);
            }
        });
        if (unlinkedRefs.length > 0) {
            sectionIssues.push(`${unlinkedRefs.length} Réf. ID du tableau sans chapitre correspondant (${unlinkedRefs.slice(0, 6).join(', ')}${unlinkedRefs.length > 6 ? '…' : ''}).`);
        }
    }

    issues.push(...cssIssues, ...sectionIssues);
    return {
        isStandard: issues.length === 0,
        cssIssues,
        sectionIssues,
        issues,
        sectionCount: secs.length,
        hasRealTableData,
        tableLinksMissing,
        missingIdsCount,
        missingDateBadgeCount,
        missingBlockDatesCount,
        missingVariantDateCount,
        missingVariantRecapCount,
        invalidGroupRefCount,
        invalidTitleCount,
        flatVariantCount,
        flatAnnexConvertCount,
        legacyMarkupCount
    };
}

function formatSectionConformityDifferencesHTML(report) {
    if (!report || report.isStandard) {
        return '<div class="text-emerald-800 font-medium">✅ La mise en forme et les CSS des sections sont conformes à <code>MODELE_ETUDE_VIERGE.html</code>.</div>';
    }
    const items = [];
    if (report.cssIssues && report.cssIssues.length > 0) {
        items.push(`<div><strong>Styles CSS :</strong> ${report.cssIssues.map(escapeHtml).join(' ')}</div>`);
    }
    if (report.sectionIssues && report.sectionIssues.length > 0) {
        const maxShow = 14;
        const listHtml = report.sectionIssues.slice(0, maxShow).map(msg => `<li class="ml-4 list-disc">${escapeHtml(msg)}</li>`).join('');
        const extra = report.sectionIssues.length > maxShow ? `<div class="text-stone-500 mt-1">… et ${report.sectionIssues.length - maxShow} autre(s) différence(s).</div>` : '';
        items.push(`<div><strong>Mise en forme des sections (${report.sectionIssues.length}) :</strong><ul class="mt-1 space-y-0.5">${listHtml}</ul>${extra}</div>`);
    }
    return items.join('');
}

function applySectionsStandardization(options) {
    options = options || {};
    const applyCss = options.applyCss !== false;
    const standardizeStructure = options.standardizeStructure !== false;
    const fixIdsAndLinks = options.fixIdsAndLinks !== false;
    const updateRecap = options.updateRecap !== false;
    const sortAll = options.sortAll !== false;

    if (applyCss) {
        const modelAssets = getModeleViergeAssets();
        if (modelAssets.style) originalStyleHTML = modelAssets.style;
        if (modelAssets.script) originalScriptHTML = modelAssets.script;
    }

    const secs = Array.isArray(state.chronoSections) ? state.chronoSections : [];
    const ciRefId = roleIdx('refId');

    if (standardizeStructure) {
        srcNonFaithful = new Set();
        secs.forEach(sec => {
            sec.secAttr = '';
            sec.cardAttr = '';
            sec.noCard = false;
            sec.dbEmpty = false;
            delete sec._hasLegacyMarkup;
            delete sec._src;

            const annex = isAnnexSection(sec);
            if (annex) {
                sec.flat = true;
                (sec.blocks || []).forEach(blk => {
                    blk.vbAttr = '';
                    blk.bdEmpty = false;
                    if (!blk.variants || blk.variants.length === 0) {
                        blk.variants = [{ title: '', subtitle: '', hadVariantRecap: false, descAttr: '', galleries: [{ legend: '', paras: [], parasAfter: [], photos: [] }] }];
                    }
                    blk.variants.forEach(v => {
                        v.descAttr = '';
                        v.hadVariantRecap = false;
                        (v.galleries || []).forEach(gal => {
                            if (!Array.isArray(gal.paras)) gal.paras = [];
                            if (!Array.isArray(gal.parasAfter)) gal.parasAfter = [];
                            if (gal.legend && gal.legend.trim()) {
                                const lgHtml = escapeHtml(gal.legend.trim());
                                if (!gal.paras.some(p => plainCell(p.t) === gal.legend.trim())) {
                                    gal.paras.unshift({ t: lgHtml, a: ' class="legend"' });
                                }
                                gal.legend = '';
                            }
                        });
                    });
                });
                return;
            }

            const wasFlat = !!sec.flat;
            sec.flat = false;
            const matchedRows = findMatchingTableRowsForSection(sec);

            // Récupérer infos du tableau
            let tblRef = '', tblCond = '', tblDateCond = '', tblDateProd = '';
            for (const rIdx of matchedRows) {
                if (!tblRef) tblRef = tableCell(rIdx, 'ref');
                if (!tblCond) tblCond = tableCell(rIdx, 'cond');
                if (!tblDateCond) {
                    const dc = tableCell(rIdx, 'dateCond');
                    if (dc && !isPlaceholderCellVal(dc) && dc !== '-') tblDateCond = dc;
                }
                if (!tblDateProd) {
                    const dp = tableCell(rIdx, 'date');
                    if (dp && !isPlaceholderCellVal(dp) && dp !== '-') tblDateProd = dp;
                }
            }

            const expectedGrpKey = computeExpectedSectionGroupKey(sec);
            if (!tblRef && expectedGrpKey && expectedGrpKey.includes('-')) {
                tblRef = expectedGrpKey.split('-')[0];
            }

            // Titre de section conforme : Réf. <réf> : <libellé>
            const curTitle = (sec.title || '').trim();
            const mMissingColon = curTitle.match(/^(R[ée]f\.?\s+[A-Za-z0-9_-]+)\s+([^:].*)$/i);
            if (mMissingColon && !/^\s*:/.test(mMissingColon[2])) {
                sec.title = `${mMissingColon[1].replace(/^r[ée]f\.?\s*/i, 'Réf. ')} : ${mMissingColon[2].trim()}`;
            } else if (!curTitle || !/^R[ée]f\.?\s+\S+\s*:\s*\S+/i.test(curTitle) || /\[Code Bo[îi]te\]|\[R[ÉE]F[ÉE]RENCE\]/i.test(curTitle)) {
                const refPart = tblRef || (expectedGrpKey ? expectedGrpKey.split('-')[0] : '') || '[RÉFÉRENCE]';
                const blkFirstName = (sec.blocks && sec.blocks[0] && sec.blocks[0].blockName) ? sec.blocks[0].blockName.trim() : '';
                const labelPart = blkFirstName || tblCond || expectedGrpKey || '[Code Boîte]';
                if (refPart !== '[RÉFÉRENCE]' || !curTitle) {
                    sec.title = `Réf. ${refPart} : ${labelPart}`;
                }
            }

            // Pastille .date-badge : depuis sec.dateBadge, blk.blockDates ou tableau DATE COND
            const firstBlkDates = ((sec.blocks || []).find(b => b.blockDates && b.blockDates.trim()) || {}).blockDates || '';
            const chosenDateCond = stripOuterParens(sec.dateBadge || '') || stripOuterParens(tblDateCond || '') || stripOuterParens(firstBlkDates || '');
            if (chosenDateCond && !isPlaceholderCellVal(chosenDateCond)) {
                sec.dateBadge = chosenDateCond;
            }

            (sec.blocks || []).forEach(blk => {
                blk.vbAttr = '';
                blk.bdEmpty = false;
                if (!blk.blockName || !blk.blockName.trim()) {
                    blk.blockName = tblCond || (sec.title.includes(':') ? sec.title.split(':').slice(1).join(':').trim() : '');
                }
                if ((!blk.blockDates || !blk.blockDates.trim()) && chosenDateCond && !isPlaceholderCellVal(chosenDateCond)) {
                    blk.blockDates = `(${chosenDateCond})`;
                }
                let blkProd = tblDateProd;
                if (!blkProd && typeof findMatchingTableRowsForBlock === 'function') {
                    const bRows = findMatchingTableRowsForBlock(sec, blk);
                    for (const rIdx of bRows) {
                        const dp = tableCell(rIdx, 'date');
                        if (dp && !isPlaceholderCellVal(dp) && dp !== '-') { blkProd = dp; break; }
                    }
                }
                if ((!blk.blockGroupDate || !blk.blockGroupDate.trim()) && blkProd) {
                    blk.blockGroupDate = formatProdDate(blkProd);
                }

                (blk.variants || []).forEach((v, vi) => {
                    v.descAttr = '';
                    if (wasFlat) {
                        (v.galleries || []).forEach(gal => {
                            if (Array.isArray(gal.parasAfter) && gal.parasAfter.length > 0) {
                                gal.paras = (gal.paras || []).concat(gal.parasAfter);
                                gal.parasAfter = [];
                            }
                            delete gal.nph;
                        });
                        if (!extractVariantRefId(v.title) && matchedRows[vi] !== undefined && ciRefId >= 0) {
                            const rid = plainCell(cellOf(matchedRows[vi], ciRefId).t);
                            if (rid) v.title = 'Réf. ID : ' + rid;
                        }
                    }
                    const vRef = extractVariantRefId(v.title);
                    if (vRef && !/^R[ée]f\.?\s*ID\s*:/i.test((v.title || '').trim())) {
                        v.title = 'Réf. ID : ' + vRef;
                    }
                });
            });
        });
    }

    if (fixIdsAndLinks) {
        secs.forEach(sec => {
            if (isAnnexSection(sec)) return;
            const grpKey = computeExpectedSectionGroupKey(sec);
            if (grpKey && !/\[/.test(grpKey)) {
                const slug = chapSlug(grpKey);
                if (slug) sec.id = slug;
                const refGrpDisplay = grpKey.endsWith('(x)') ? grpKey : (grpKey + '(x)');
                sec.refGroup = refGrpDisplay;
                (sec.blocks || []).forEach(blk => {
                    blk.blockGroupRef = 'Réf. ID : ' + refGrpDisplay;
                });
            }
        });

        if (ciRefId >= 0 && (state.tableRows || []).length > 0) {
            const hasRealRows = state.tableRows.some((_, ri) => {
                const val = plainCell(cellOf(ri, ciRefId).t);
                return val && !isPlaceholderCellVal(val) && !/\[[^\]]+\]/.test(val);
            });
            if (hasRealRows && state.chronoSections.length > 0) {
                state.tableLinkCol = ciRefId;
                const chapIds = new Set(state.chronoSections.map(s => s.id).filter(Boolean));
                const varToChap = new Map();
                state.chronoSections.forEach(s => {
                    if (!s.id) return;
                    (s.blocks || []).forEach(b => (b.variants || []).forEach(v => {
                        const vr = extractVariantRefId(v.title);
                        if (vr && !varToChap.has(refKey(vr))) varToChap.set(refKey(vr), s.id);
                    }));
                });
                state.tableRows.forEach((r, ri) => {
                    const c = r.cells && r.cells[ciRefId];
                    if (!c || !c.t) return;
                    const rk = refKey(c.t);
                    const mapped = varToChap.get(rk) || chapSlug(c.t);
                    if (mapped && chapIds.has(mapped)) c.h = '#' + mapped;
                });
            }
        }
    }

    if (updateRecap) {
        secs.forEach(sec => {
            if (sec.flat || isAnnexSection(sec)) return;
            (sec.blocks || []).forEach(blk => {
                (blk.variants || []).forEach(v => {
                    v.hadVariantRecap = true;
                    const recap = computeSectionVariantRecapExpected(sec, blk, v);
                    if (!recap || isPlaceholderCellVal(recap)) return;
                    const curSub = stripOuterParens(v.subtitle || '');
                    const parsedCur = parseRecapSubtitleToColMap(curSub);
                    if (!curSub || /\[Couleur/i.test(curSub)) {
                        v.subtitle = recap;
                    } else if (!parsedCur.isStructured) {
                        // Si l'ancien sous-titre n'est qu'une valeur simple déjà incluse dans le récap (ex: « vert » -> « couleur : vert »)
                        const curLower = curSub.toLowerCase();
                        if (recap.toLowerCase().includes(curLower)) {
                            v.subtitle = recap;
                        } else {
                            v.subtitle = recap + ' — ' + curSub;
                        }
                    } else {
                        v.subtitle = recap;
                    }
                    const parsedNext = parseRecapSubtitleToColMap(v.subtitle);
                    if (parsedNext.matched) variantRecapCols.set(v, new Set(parsedNext.map.keys()));
                });
            });
        });
    }

    if (sortAll) {
        secs.forEach(sec => { if (!sec.flat) sortSectionVariantsAlphabetically(sec); });
        sortChronoSectionsLogically();
    }

    if (srcText !== null) {
        srcNonFaithful = computeNonFaithful();
    }
    renderTableEditor();
    renderChronoSections();
    histCheck('');
}

let standardizeSectionsState = null;

function openStandardizeSectionsModal(opts) {
    opts = opts || {};
    const report = opts.report || analyzeSectionsStandardConformity();
    const modal = document.getElementById('modal-standardize-sections');
    if (!modal) return Promise.resolve('cancelled');

    if (standardizeSectionsState && typeof standardizeSectionsState.resolve === 'function') {
        const prevResolve = standardizeSectionsState.resolve;
        standardizeSectionsState = null;
        prevResolve('cancelled');
    }

    standardizeSectionsState = {
        source: opts.source || 'load',
        report,
        resolve: null
    };

    const subEl = document.getElementById('stdsec-modal-subtitle');
    if (subEl) {
        subEl.textContent = `Fichier : ${currentFilename || 'Fiche en cours'} — ${report.sectionCount} section(s) analysée(s)`;
    }

    const sumEl = document.getElementById('stdsec-summary');
    if (sumEl) {
        if (report.isStandard) {
            sumEl.className = 'rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-900 space-y-1';
            sumEl.innerHTML = '<strong>✅ Sections déjà conformes :</strong> la mise en forme et les CSS de cette fiche respectent déjà le modèle <code>MODELE_ETUDE_VIERGE.html</code>. Vous pouvez néanmoins réappliquer la mise en forme ou fermer cette fenêtre.';
        } else {
            sumEl.className = 'rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-stone-800 space-y-1';
            sumEl.innerHTML = `<strong>⚠ Mise en forme non uniforme détectée (${report.issues.length} point(s)) :</strong> certaines sections ou feuilles de style ne suivent pas encore le format de <code>MODELE_ETUDE_VIERGE.html</code>. Souhaitez-vous uniformiser cette fiche maintenant ?`;
        }
    }

    const diffEl = document.getElementById('stdsec-diff-list');
    if (diffEl) {
        diffEl.innerHTML = formatSectionConformityDifferencesHTML(report);
    }

    const cbCss = document.getElementById('stdsec-opt-css');
    const cbStruct = document.getElementById('stdsec-opt-structure');
    const cbIds = document.getElementById('stdsec-opt-ids-links');
    const cbRecap = document.getElementById('stdsec-opt-recap');
    const cbSort = document.getElementById('stdsec-opt-sort');
    if (cbCss) cbCss.checked = true;
    if (cbStruct) cbStruct.checked = true;
    if (cbIds) cbIds.checked = true;
    if (cbRecap) cbRecap.checked = true;
    if (cbSort) cbSort.checked = true;

    modal.classList.remove('hidden');
    return new Promise((resolve) => {
        if (standardizeSectionsState) standardizeSectionsState.resolve = resolve;
        else resolve('cancelled');
    });
}

function closeStandardizeSectionsModal(outcome) {
    const modal = document.getElementById('modal-standardize-sections');
    if (modal) modal.classList.add('hidden');
    const resolver = standardizeSectionsState ? standardizeSectionsState.resolve : null;
    standardizeSectionsState = null;
    if (typeof resolver === 'function') resolver(outcome || 'cancelled');
}

function cancelStandardizeSectionsModal() {
    const wasNonStd = standardizeSectionsState && standardizeSectionsState.report && !standardizeSectionsState.report.isStandard;
    closeStandardizeSectionsModal('cancelled');
    if (wasNonStd) {
        showToast('Mise en forme des sections conservée telle quelle pour votre édition.', 5500);
    }
}

function confirmStandardizeSectionsModal() {
    if (!standardizeSectionsState) return;
    const applyCss = !!document.getElementById('stdsec-opt-css')?.checked;
    const standardizeStructure = !!document.getElementById('stdsec-opt-structure')?.checked;
    const fixIdsAndLinks = !!document.getElementById('stdsec-opt-ids-links')?.checked;
    const updateRecap = !!document.getElementById('stdsec-opt-recap')?.checked;
    const sortAll = !!document.getElementById('stdsec-opt-sort')?.checked;

    applySectionsStandardization({
        applyCss,
        standardizeStructure,
        fixIdsAndLinks,
        updateRecap,
        sortAll
    });
    closeStandardizeSectionsModal('standardized');
    showToast('Mise en forme des sections uniformisée selon MODELE_ETUDE_VIERGE.html.', 6500);
}

function openSectionFormattingControl() {
    const report = analyzeSectionsStandardConformity();
    return openStandardizeSectionsModal({ source: 'manual', report });
}

let conformityWarnResolver = null;
function resolveConformityWarn(choice) {
    const modal = document.getElementById('modal-conformity-warn');
    if (modal) modal.classList.add('hidden');
    const r = conformityWarnResolver;
    conformityWarnResolver = null;
    if (typeof r === 'function') r(choice || 'cancel');
}

function askConformityBeforeSave(actionLabel, tableReport, secReport) {
    if (conformityWarnResolver) {
        const prev = conformityWarnResolver;
        conformityWarnResolver = null;
        prev('cancel');
    }
    const modal = document.getElementById('modal-conformity-warn');
    if (!modal) return Promise.resolve('proceed');

    const tblNonStd = !!(tableReport && !tableReport.isStandard);
    const secNonStd = !!(secReport && !secReport.isStandard);

    let title = 'Fiche non conforme — ' + actionLabel;
    if (tblNonStd && !secNonStd) title = 'Tableau non standard — ' + actionLabel;
    else if (!tblNonStd && secNonStd) title = 'Mise en forme des sections non conforme — ' + actionLabel;
    document.getElementById('cw-title').textContent = title;

    const partsLabel = (tblNonStd && secNonStd)
        ? 'le tableau et la mise en forme des sections'
        : (tblNonStd ? 'le tableau' : 'la mise en forme des sections');
    document.getElementById('cw-intro').innerHTML = `Dans la fiche <strong>${escapeHtml(currentFilename || 'en cours')}</strong>, ${partsLabel} présentent encore des différences par rapport à <code>MODELE_ETUDE_VIERGE.html</code> :`;

    const cwRefIdEl = document.getElementById('cw-refid-check');
    const cwDiffEl = document.getElementById('cw-diff-list');
    const cwSecDiffEl = document.getElementById('cw-sec-diff-list');
    const gbBox = document.getElementById('cw-gourbigest-box');

    if (tblNonStd) {
        if (cwRefIdEl) {
            cwRefIdEl.innerHTML = formatRefIdConstructionCheckHTML(tableReport);
            cwRefIdEl.classList.remove('hidden');
        }
        if (cwDiffEl) {
            cwDiffEl.innerHTML = formatConformityDifferencesHTML(tableReport);
            cwDiffEl.classList.remove('hidden');
        }
        const gbMsg = formatGourbigestMissingMessage(tableReport);
        if (gbBox) {
            if (gbMsg) {
                gbBox.innerHTML = `<strong>⚠ Référentiel GOURBIGEST :</strong> ${gbMsg}`;
                gbBox.classList.remove('hidden');
            } else {
                gbBox.classList.add('hidden');
                gbBox.innerHTML = '';
            }
        }
    } else {
        if (cwRefIdEl) { cwRefIdEl.classList.add('hidden'); cwRefIdEl.innerHTML = ''; }
        if (cwDiffEl) { cwDiffEl.classList.add('hidden'); cwDiffEl.innerHTML = ''; }
        if (gbBox) { gbBox.classList.add('hidden'); gbBox.innerHTML = ''; }
    }

    if (cwSecDiffEl) {
        if (secNonStd) {
            cwSecDiffEl.innerHTML = formatSectionConformityDifferencesHTML(secReport);
            cwSecDiffEl.classList.remove('hidden');
        } else {
            cwSecDiffEl.classList.add('hidden');
            cwSecDiffEl.innerHTML = '';
        }
    }

    document.getElementById('cw-btn-std-table')?.classList.toggle('hidden', !tblNonStd);
    document.getElementById('cw-btn-std-sections')?.classList.toggle('hidden', !secNonStd);
    document.getElementById('cw-btn-std-both')?.classList.toggle('hidden', !(tblNonStd && secNonStd));

    const proceedBtn = document.getElementById('cw-btn-proceed');
    if (proceedBtn) proceedBtn.textContent = actionLabel + ' quand même';

    modal.classList.remove('hidden');
    return new Promise((resolve) => {
        conformityWarnResolver = resolve;
    });
}

async function checkFileConformityBeforeSave(actionLabel) {
    const tableReport = analyzeTableStandardConformity();
    const secReport = analyzeSectionsStandardConformity();
    if (tableReport.isStandard && secReport.isStandard) return true;

    const choice = await askConformityBeforeSave(actionLabel, tableReport, secReport);
    if (choice === 'proceed') return true;
    if (choice === 'standardize' || choice === 'standardize-table') {
        const res = await openStandardizeModal({ source: 'save', report: tableReport });
        if (res === 'standardized') {
            showToast('Tableau standardisé. Vérifiez les données puis relancez « ' + actionLabel + ' ».', 6500);
        }
        return false;
    }
    if (choice === 'standardize-sections') {
        const res = await openStandardizeSectionsModal({ source: 'save', report: secReport });
        if (res === 'standardized') {
            showToast('Sections uniformisées selon le modèle. Vérifiez puis relancez « ' + actionLabel + ' ».', 6500);
        }
        return false;
    }
    if (choice === 'standardize-both') {
        await openStandardizeModal({ source: 'save', report: tableReport });
        const freshSec = analyzeSectionsStandardConformity();
        if (!freshSec.isStandard) {
            await openStandardizeSectionsModal({ source: 'save', report: freshSec });
        }
        showToast('Uniformisation terminée. Vérifiez la fiche puis relancez « ' + actionLabel + ' ».', 6500);
        return false;
    }
    return false;
}

const checkTableConformityBeforeSave = checkFileConformityBeforeSave;

// Enregistre dans le fichier d'origine (même dossier, même nom) quand le navigateur le permet ; sinon « Enregistrer sous… » / téléchargement
async function saveToFile() {
    const totallyEmpty = !state.docTitle && !state.h1 && !state.subhead
        && state.introParagraphs.length === 0 && state.tableRows.length === 0 && state.chronoSections.length === 0;
    if (totallyEmpty) { showToast('Aucune fiche chargée ou créée : rien à enregistrer.'); return; }

    const canProceed = await checkFileConformityBeforeSave('Enregistrer');
    if (!canProceed) return;

    if (currentFileHandle && typeof currentFileHandle.createWritable === 'function') {
        try {
            if (!directSaveConfirmed) {
                const ok = await askConfirm('Enregistrer dans le fichier d\'origine',
                    'Le fichier <strong>' + escapeHtml(currentFileHandle.name) + '</strong> va être remplacé, dans son dossier d\'origine, par la version modifiée.<br><br><span class="text-xs text-stone-500">Le navigateur peut vous demander une autorisation d\'écriture la première fois.</span>',
                    'Remplacer le fichier');
                if (!ok) return;
                directSaveConfirmed = true;
            }
            let perm = await currentFileHandle.queryPermission({ mode: 'readwrite' });
            if (perm !== 'granted') perm = await currentFileHandle.requestPermission({ mode: 'readwrite' });
            if (perm !== 'granted') { directSaveConfirmed = false; showToast('Autorisation d\'écriture refusée. Utilisez « Enregistrer sous… ».', 7000); return; }
            const writable = await currentFileHandle.createWritable();
            await writable.write(new Blob([buildOutputHTML()], { type: 'text/html;charset=utf-8' }));
            await writable.close();
            markSaved();
            showToast('Enregistré dans « ' + currentFileHandle.name + ' » (dossier d\'origine).');
            return;
        } catch (err) {
            console.error(err);
            showToast('Enregistrement direct impossible (' + (err && err.message ? err.message : err) + '). Utilisez « Enregistrer sous… ».', 9000);
            return;
        }
    }

    if (typeof window.showSaveFilePicker === 'function') { await exportHTML({ skipConformityCheck: true }); return; }   // pas de fichier d'origine : « Enregistrer sous… »

    // Navigateur sans accès aux dossiers (Firefox, Safari) : téléchargement avec le nom du fichier d'origine
    document.getElementById('modal-export-filename').value = currentFilename ? currentFilename.replace(/\.html?$/i, '') : 'fiche_solido';
    await confirmExport();
    if (!window._downloadHintShown) {
        window._downloadHintShown = true;
        showToast('Ce navigateur ne peut pas écrire dans le dossier d\'origine : le fichier a été téléchargé. Pour choisir le dossier à chaque fois, activez « Toujours demander où enregistrer les fichiers » dans les paramètres de Firefox ; pour un enregistrement direct, utilisez Chrome ou Edge.', 14000);
    }
}

async function exportHTML(opts) {
    const totallyEmpty = !state.docTitle && !state.h1 && !state.subhead
        && state.introParagraphs.length === 0
        && state.tableRows.length === 0
        && state.chronoSections.length === 0;
    if (totallyEmpty) {
        showToast('Aucune fiche chargée ou créée. Impossible d\'exporter une fiche vide.');
        return;
    }

    if (!opts || !opts.skipConformityCheck) {
        const canProceed = await checkFileConformityBeforeSave('Télécharger');
        if (!canProceed) return;
    }

    const defaultName = currentFilename ? currentFilename.replace(/\.html?$/i, '') : 'fiche_solido';
    document.getElementById('modal-export-filename').value = defaultName;
    
    document.getElementById('modal-export').classList.remove('hidden');
    document.getElementById('modal-export-filename').focus();
}

function closeExportModal() {
    document.getElementById('modal-export').classList.add('hidden');
}

async function confirmExport() {
    let filename = document.getElementById('modal-export-filename').value.trim();
    if (!filename) filename = 'fiche_solido';
    if (!filename.match(/\.html?$/i)) filename += '.html';

    const html = buildOutputHTML();
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });

    if (window.showSaveFilePicker) {
        try {
            const handle = await window.showSaveFilePicker({
                suggestedName: filename,
                startIn: currentFileHandle || 'documents',   // la boîte de dialogue s'ouvre dans le dossier du fichier d'origine
                types: [{
                    description: 'Fichier HTML',
                    accept: { 'text/html': ['.html', '.htm'] }
                }]
            });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            
            closeExportModal();
            showToast('Fichier enregistré avec succès !');
            markSaved();
            currentFilename = handle.name;
            currentFileHandle = handle;          // les prochains « Enregistrer » écrivent dans ce fichier
            directSaveConfirmed = true;
            document.getElementById('current-filename').textContent = 'Fichier : ' + currentFilename + ' (enregistrement direct possible)';
            return;
        } catch (err) {
            if (err.name === 'AbortError') return;
            console.warn('showSaveFilePicker non supporté ou bloqué, fallback vers le téléchargement classique.', err);
        }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    closeExportModal();
    showToast('Fichier "' + filename + '" téléchargé !');
    markSaved();
    currentFilename = filename;
    document.getElementById('current-filename').textContent = 'Fichier : ' + currentFilename;
}

// =========================================================================
