// 2. RENDU DE L'INTERFACE D'ÉDITION
// =========================================================================
function renderAllEditors() {
    document.getElementById('inp-doc-title').value = state.docTitle;
    document.getElementById('inp-h1').value = state.h1;
    document.getElementById('inp-subhead').value = state.subhead;
    renderIntroParagraphs();

    renderTableEditor();
    renderChronoSections();

    document.getElementById('inp-forum-name').value = state.footerForumName;
    document.getElementById('inp-forum-url').value = state.footerForumUrl;
    document.getElementById('inp-footer-date').value = state.footerDate;
}

// --- Rendu Paragraphes d'intro ---
function renderIntroParagraphs() {
    const container = document.getElementById('intro-paragraphs-list');
    container.innerHTML = '';
    if (state.introParagraphs.length === 0) {
        container.innerHTML = '<p class="text-xs text-stone-400 italic py-2">Aucun paragraphe. Cliquez sur « + Ajouter un paragraphe ».</p>';
        return;
    }
    state.introParagraphs.forEach((pHtml, idx) => {
        const div = document.createElement('div');
        div.className = 'flex items-start gap-2 bg-stone-50 p-2.5 rounded-xl border border-stone-200';
        div.innerHTML = `
            <span class="text-xs font-bold text-stone-400 mt-2 px-1">${idx + 1}.</span>
            <textarea rows="2" placeholder="Saisissez ici le texte du paragraphe (HTML autorisé)" oninput="state.introParagraphs[${idx}] = this.value" class="flex-1 px-3 py-1.5 rounded-lg border border-stone-300 text-sm focus:ring-2 focus:ring-amber-500 outline-none">${escapeHtml(pHtml)}</textarea>
            <button type="button" onclick="removeIntroParagraph(${idx})" title="Supprimer ce paragraphe" class="p-2 text-stone-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
            </button>
        `;
        container.appendChild(div);
    });
}

function addIntroParagraph(isAzemaSource) {
    if (isAzemaSource) {
        state.introParagraphs.push("Source : <i>'Les jouets Solido 1957-1991'</i> B. AZEMA");
    } else {
        state.introParagraphs.push("");
    }
    renderIntroParagraphs();
}

function removeIntroParagraph(idx) {
    state.introParagraphs.splice(idx, 1);
    renderIntroParagraphs();
}

// --- Rendu Tableau (avec sélecteur de position et copier/coller) ---
// Colonnes « longues » (zone de texte) : conditionnement, véhicule, remarques ou contenu multi-lignes
function isLongCol(ci) {
    const role = colRole(state.tableCols[ci].label);
    if (role === 'cond' || role === 'vehicule' || role === 'remarques') return true;
    return state.tableRows.some(r => r.cells[ci] && (r.cells[ci].t.length > 40 || r.cells[ci].t.indexOf('\n') >= 0));
}
function renderColsVisibilityUI() {
    const total = state.tableCols.length;
    const visibleCols = state.tableCols.filter(c => !c.hidden);
    const hiddenCols = state.tableCols.map((c, ci) => ({ c, ci })).filter(x => !!x.c.hidden);
    const countEl = document.getElementById('cols-visible-count');
    if (countEl) countEl.textContent = `${visibleCols.length}/${total}`;

    const checklist = document.getElementById('table-cols-checklist');
    if (checklist) {
        checklist.innerHTML = state.tableCols.map((c, ci) => {
            const checked = !c.hidden;
            return `<label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer select-none transition ${checked ? 'bg-white border-stone-300 text-stone-800 font-medium hover:bg-stone-100' : 'bg-stone-100 border-stone-200 text-stone-400 hover:bg-stone-200'}">
                <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleTableColumnHidden(${ci})" class="accent-amber-600 rounded">
                <span>${escapeHtml(c.label || ('Colonne ' + (ci + 1)))}</span>
            </label>`;
        }).join('');
    }

    const strip = document.getElementById('table-hidden-cols-strip');
    if (strip) {
        if (hiddenCols.length === 0) {
            strip.classList.add('hidden');
            strip.innerHTML = '';
        } else {
            strip.classList.remove('hidden');
            strip.innerHTML = `<span class="font-semibold text-amber-900 mr-0.5 whitespace-nowrap">Colonnes masquées (${hiddenCols.length}) :</span>` +
                hiddenCols.map(x => `<button type="button" onclick="toggleTableColumnHidden(${x.ci}, false)" title="Cliquer pour réafficher cette colonne" class="px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-medium transition whitespace-nowrap">+ ${escapeHtml(x.c.label || ('Colonne ' + (x.ci + 1)))}</button>`).join('') +
                `<button type="button" onclick="showAllTableColumns()" class="ml-0.5 px-2 py-0.5 rounded-md bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold transition whitespace-nowrap">Tout afficher</button>`;
        }
    }
}
function toggleColsVisibilityPanel(forceState) {
    const panel = document.getElementById('table-cols-panel');
    if (!panel) return;
    if (typeof forceState === 'boolean') panel.classList.toggle('hidden', !forceState);
    else panel.classList.toggle('hidden');
    renderColsVisibilityUI();
}
function toggleTableColumnHidden(ci, forceHidden) {
    const col = state.tableCols[ci];
    if (!col) return;
    const nextHidden = (typeof forceHidden === 'boolean') ? forceHidden : !col.hidden;
    if (nextHidden) {
        const visibleCount = state.tableCols.filter(c => !c.hidden).length;
        if (visibleCount <= 1) {
            showToast('Au moins une colonne doit rester visible dans le tableau.');
            renderColsVisibilityUI();
            return;
        }
    }
    col.hidden = nextHidden;
    renderTableEditor();
    histCheck('');
}
function hideEmptyTableColumns() {
    const visibleRemaining = () => state.tableCols.filter(c => !c.hidden).length;
    let hiddenNow = 0;
    state.tableCols.forEach((col, ci) => {
        if (col.hidden) return;
        if (colRole(col.label) === 'refId') return;
        const allEmpty = state.tableRows.every((r, rIdx) => !plainCell(cellOf(rIdx, ci).t));
        if (allEmpty && visibleRemaining() > 1) {
            col.hidden = true;
            hiddenNow++;
        }
    });
    renderTableEditor();
    histCheck('');
    if (hiddenNow > 0) showToast(`${hiddenNow} colonne(s) vide(s) masquée(s).`);
    else showToast('Aucune colonne vide à masquer.');
}
function showAllTableColumns() {
    let shown = 0;
    state.tableCols.forEach(col => {
        if (col.hidden) { col.hidden = false; shown++; }
    });
    renderTableEditor();
    histCheck('');
    if (shown > 0) showToast(`${shown} colonne(s) réaffichée(s).`);
}

function renderTableHead() {
    const head = document.getElementById('table-editor-head');
    const visibleCols = state.tableCols.map((c, ci) => ({ c, ci })).filter(x => !x.c.hidden);
    const nVis = visibleCols.length;
    document.getElementById('table-editor').style.minWidth = Math.max(500, nVis * 135 + 110) + 'px';
    const actionsTh = `<th class="p-2 text-center w-28 sticky left-0 z-10 bg-stone-100 align-top">
            Actions
            ${state.tableCols.length === 0 ? `<button type="button" onclick="insertTableColumn(0)" class="block mx-auto mt-1 px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-semibold" title="Ajouter la première colonne">＋ colonne</button>` : ''}
        </th>`;
    head.innerHTML = `<tr class="bg-stone-100 text-stone-700 border-b border-stone-300">` + actionsTh + visibleCols.map((item, visPos) => {
        const c = item.c, ci = item.ci;
        return `<th data-col-idx="${ci}" class="p-1.5 text-left align-top" style="min-width:${isLongCol(ci) ? 210 : 140}px" ondragover="tableColDragOver(event, ${ci})" ondragleave="tableColDragLeave(event)" ondrop="tableColDrop(event, ${ci})">
            <div class="flex items-center gap-1">
                <span draggable="true" ondragstart="tableColDragStart(event, ${ci})" ondragend="colDragFrom = -1" class="cursor-grab select-none text-stone-400 hover:text-stone-700 text-sm leading-none px-0.5" title="Glisser pour déplacer la colonne">⠿</span>
                <input type="text" value="${escapeAttr(c.label)}" oninput="state.tableCols[${ci}].label = this.value" onchange="renderTableEditor()" title="Titre de la colonne" class="w-full px-1.5 py-1 rounded border border-stone-300 bg-white font-semibold text-[11px] uppercase">
                <button type="button" onclick="toggleTableColumnHidden(${ci}, true)" class="p-1 rounded text-stone-400 hover:bg-stone-200 hover:text-stone-700 shrink-0" title="Masquer cette colonne (sans supprimer ses données)">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"></path></svg>
                </button>
                <button type="button" onclick="deleteTableColumn(${ci})" class="p-1 rounded text-red-500 hover:bg-red-50 shrink-0" title="Supprimer cette colonne">✕</button>
            </div>
            <div class="flex items-center justify-between gap-1 mt-1">
                <button type="button" onclick="moveTableColumnByVisible(${ci}, -1)" ${visPos === 0 ? 'disabled' : ''} class="px-1.5 py-0.5 rounded bg-stone-200 hover:bg-stone-300 text-stone-700 text-[10px] font-bold disabled:opacity-30 disabled:cursor-default" title="Déplacer la colonne vers la gauche">◀</button>
                <button type="button" onclick="insertTableColumn(${ci})" class="px-2 py-0.5 rounded bg-sky-200 hover:bg-sky-300 text-sky-900 text-xs font-bold leading-tight" title="Insérer une nouvelle colonne avant celle-ci (à gauche)">←</button>
                <button type="button" onclick="insertTableColumn(${ci + 1})" class="px-2 py-0.5 rounded bg-sky-200 hover:bg-sky-300 text-sky-900 text-xs font-bold leading-tight" title="Insérer une nouvelle colonne après celle-ci (à droite)">→</button>
                <button type="button" onclick="moveTableColumnByVisible(${ci}, 1)" ${visPos === nVis - 1 ? 'disabled' : ''} class="px-1.5 py-0.5 rounded bg-stone-200 hover:bg-stone-300 text-stone-700 text-[10px] font-bold disabled:opacity-30 disabled:cursor-default" title="Déplacer la colonne vers la droite">▶</button>
            </div>
            ${state.tableLinkCol === ci ? '<div class="text-[10px] text-amber-700 mt-0.5">🔗 liens vers les chapitres</div>' : ''}
        </th>`;
    }).join('') + `</tr>`;
    renderColsVisibilityUI();
}

let oldCellVal = '';
let cellEditSnapshot = null;

function beginTableCellEdit(rowIdx, colIdx, val) {
    oldCellVal = val;
    cellEditSnapshot = {
        rowIdx,
        colIdx,
        value: val,
        refId: tableCell(rowIdx, 'refId') || computeRowRefId(rowIdx)
    };
}

function updateMergedCells(rowIdx, colIdx, newValue) {
    state.tableRows[rowIdx].cells[colIdx].t = newValue;

    const trs = Array.from(document.querySelectorAll('#table-editor-body tr')).filter(
        tr => !tr.classList.contains('insert-row-separator') && !tr.classList.contains('row-clipboard-banner')
    );

    let k = rowIdx + 1;
    while (k < state.tableRows.length && state.tableRows[k].cells[colIdx] && state.tableRows[k].cells[colIdx].m) {
        state.tableRows[k].cells[colIdx].t = newValue;
        if (trs[k]) {
            const td = trs[k].querySelector(`td[data-col-idx="${colIdx}"]`);
            const inputEl = td ? td.querySelector('input, textarea') : null;
            if (inputEl) inputEl.value = newValue;
        }
        k++;
    }
}
function handleTableCellInput(rowIdx, colIdx, newValue) {
    const prevVal = oldCellVal;
    updateMergedCells(rowIdx, colIdx, newValue);
    const role = colRole(state.tableCols[colIdx]?.label || '');
    if (rowIdx === 0 && (role === 'fabricant' || role === 'vehicule')) {
        autoMergeFirstRowColumn(colIdx, { forceOverwrite: true, oldMasterVal: prevVal, syncDomOnly: true });
    }
    recalcAllRefIds(true);
    syncTableToSections(rowIdx, colIdx, prevVal);
    oldCellVal = newValue;
}
function handleTableCellChange(rowIdx, colIdx) {
    const role = colRole(state.tableCols[colIdx]?.label || '');
    const cell = state.tableRows[rowIdx]?.cells?.[colIdx];
    if (cell) delete cell._manualUnmerge;
    const snap = (cellEditSnapshot && cellEditSnapshot.rowIdx === rowIdx && cellEditSnapshot.colIdx === colIdx)
        ? cellEditSnapshot
        : null;
    cellEditSnapshot = null;

    let changed = false;
    if (role === 'fabricant' || role === 'vehicule') {
        if (rowIdx === 0) {
            changed = autoMergeFirstRowColumn(colIdx, { forceOverwrite: true, syncDomOnly: true });
        } else {
            changed = autoMergeFirstRowColumn(colIdx, { syncDomOnly: true });
        }
    } else if (role === 'serie') {
        changed = autoMergeSerieColumn({ syncDomOnly: true });
    }
    if (changed) {
        recalcAllRefIds(true);
    }

    if (role === 'rang' || role === 'sousRang' || role === 'id' || role === 'ref' || role === 'refId') {
        const row = state.tableRows[rowIdx];
        if (!row) return;
        const cand = getRowKeySegments(row, rowIdx);
        const conflict = findRowIntegrityConflict(row, rowIdx);
        const prevRowRef = rowIdx > 0 ? getRowKeySegments(state.tableRows[rowIdx - 1], rowIdx - 1).refId : '';
        const nextRowRef = rowIdx + 1 < state.tableRows.length ? getRowKeySegments(state.tableRows[rowIdx + 1], rowIdx + 1).refId : '';
        const outOfOrder = !!cand.refId && (
            (prevRowRef && compareRefIdsAlpha(cand.refId, prevRowRef) < 0) ||
            (nextRowRef && compareRefIdsAlpha(cand.refId, nextRowRef) > 0)
        );

        if (conflict) {
            const targetSameRang = cand.rang || conflict.duplicateRang || 'A';
            const sousRangOpt = suggestNextAvailableSousRangForSameRang(
                cand.fab, cand.serie, cand.ref, cand.id, targetSameRang, rowIdx, cand.sousRang || '01'
            );
            const nextRangInitialSousRang = roleIdx('sousRang') >= 0 ? '01' : '';
            const nextRangOpt = suggestNextAvailableRangForGroup(
                cand.ref, cand.id, nextRangInitialSousRang, rowIdx, targetSameRang, cand.fab, cand.serie
            );
            let msg = '';
            if (conflict.conflictType === 'sousRangRequired') {
                msg = `Incohérence logique : un sous-rang existe déjà pour le rang <strong>${escapeHtml(targetSameRang)}</strong> ` +
                    `(<strong>${escapeHtml(conflict.duplicateRefId)}</strong>). Vous ne pouvez pas laisser une ligne sans sous-rang pour ce même ID et ce même rang.<br><br>` +
                    `Choisissez comment résoudre cette incohérence :`;
            } else if (conflict.conflictType === 'unsubrankedExists') {
                msg = `Incohérence logique : la ligne <strong>${escapeHtml(conflict.duplicateRefId)}</strong> existe déjà sans sous-rang pour le rang <strong>${escapeHtml(targetSameRang)}</strong>. ` +
                    `Pour utiliser un sous-rang, la ligne existante doit aussi recevoir un sous-rang (ex. : 01).<br><br>` +
                    `Choisissez comment résoudre cette incohérence :`;
            } else {
                msg = `Problème d'intégrité des données : le rang <strong>${escapeHtml(targetSameRang)}</strong> ` +
                    `(<strong>${escapeHtml(conflict.duplicateRefId)}</strong>) existe déjà dans le tableau (ligne ${conflict.duplicateIdx + 1}).<br><br>` +
                    `Choisissez comment résoudre ce conflit tout en conservant l'ordre chronologique et les sections :`;
            }
            return askRowIntegrityChoice({
                title: 'Problème d\'intégrité des données',
                message: msg,
                sousRangOption: sousRangOpt,
                nextRangOption: nextRangOpt,
                contextInfo: cand,
                excludeRowIdx: rowIdx,
                customExample: nextRangOpt?.suggestedRefId || sousRangOpt?.suggestedRefId || cand.refId
            }).then(function(choice) {
                if (choice && choice.confirmed) {
                    const oldRefBefore = snap ? snap.refId : cand.refId;
                    let pendingPromos = null;
                    if (choice.mode === 'custom' && choice.parsed) {
                        pendingPromos = choice.parsed.promoteRows;
                        applyParsedCustomRefIdToRow(row, choice.parsed);
                    } else if (choice.suggestion) {
                        pendingPromos = choice.suggestion.promoteRows;
                        applySuggestedRangToRow(row, choice.suggestion, true);
                    }
                    recalcAllRefIds(true);
                    applyUnsubrankedPromotions(pendingPromos);
                    clearRowMerges(state.tableRows[0]);
                    applyAutoTableMerges();
                    recalcAllRefIds(true);
                    sortTableRowsByRefId(true);
                    syncTitleVehicleFromFirstRow();
                    const finalIdx = state.tableRows.indexOf(row);
                    if (finalIdx >= 0) syncRowIntoChronoSections(finalIdx, oldRefBefore);
                    renderTableEditor();
                    renderChronoSections();
                    refreshInsertPositionUI();
                    histCheck('');
                    const finalRef = finalIdx >= 0 ? tableCell(finalIdx, 'refId') : '';
                    showToast(`Réf. ID ${finalRef} appliqué et synchronisé dans le tableau et la section.`);
                    return true;
                }
                if (snap && state.tableRows[rowIdx]) {
                    updateMergedCells(rowIdx, colIdx, snap.value);
                    clearRowMerges(state.tableRows[0]);
                    applyAutoTableMerges();
                    recalcAllRefIds(true);
                    syncTableToSections(rowIdx, colIdx, cand.refId || '');
                    renderTableEditor();
                }
                showToast('Modification annulée : intégrité des données préservée.');
                return false;
            });
        } else if (role === 'rang' && outOfOrder && rowIdx === 0 && cand.rang) {
            const firstOtherRef = nextRowRef || prevRowRef;
            const sousRangOpt = suggestNextAvailableSousRangForSameRang(
                cand.fab, cand.serie, cand.ref, cand.id, cand.rang, rowIdx, cand.sousRang || '01'
            );
            const nextRangOpt = suggestNextAvailableRangForGroup(
                cand.ref, cand.id, cand.sousRang || '01', rowIdx, cand.rang, cand.fab, cand.serie
            );
            const msg = `La modification vers le rang <strong>${escapeHtml(cand.rang)}</strong> (<strong>${escapeHtml(cand.refId)}</strong>) ` +
                `place ce rang avant <strong>${escapeHtml(firstOtherRef)}</strong> et rompt l'ordre chronologique.<br><br>` +
                `Choisissez l'action à appliquer :`;
            return askRowIntegrityChoice({
                title: 'Ordre chronologique',
                message: msg,
                chronologicalExistingOption: {
                    suggestedRang: cand.rang,
                    suggestedSousRang: cand.sousRang,
                    suggestedRefId: cand.refId
                },
                sousRangOption: sousRangOpt,
                nextRangOption: nextRangOpt,
                contextInfo: cand,
                excludeRowIdx: rowIdx,
                customExample: cand.refId
            }).then(function(choice) {
                if (choice && choice.confirmed) {
                    const oldRefBefore = snap ? snap.refId : cand.refId;
                    if (choice.mode === 'custom' && choice.parsed) {
                        applyParsedCustomRefIdToRow(row, choice.parsed);
                    } else if (choice.mode !== 'keepOrder' && choice.suggestion) {
                        applySuggestedRangToRow(row, choice.suggestion, true);
                    }
                    clearRowMerges(state.tableRows[0]);
                    applyAutoTableMerges();
                    recalcAllRefIds(true);
                    sortTableRowsByRefId(true);
                    syncTitleVehicleFromFirstRow();
                    const finalIdx = state.tableRows.indexOf(row);
                    if (finalIdx >= 0) syncRowIntoChronoSections(finalIdx, oldRefBefore);
                    renderTableEditor();
                    renderChronoSections();
                    refreshInsertPositionUI();
                    histCheck('');
                    showToast('Tableau et sections mis à jour par ordre chronologique.');
                    return true;
                }
                if (snap && state.tableRows[rowIdx]) {
                    updateMergedCells(rowIdx, colIdx, snap.value);
                    clearRowMerges(state.tableRows[0]);
                    applyAutoTableMerges();
                    recalcAllRefIds(true);
                    syncTableToSections(rowIdx, colIdx, cand.refId || '');
                    renderTableEditor();
                }
                showToast('Modification annulée.');
                return false;
            });
        }
    }
}

function syncTitleVehicleFromFirstRow(oldVehVal) {
    if (!state.tableRows.length) return;
    const ciVeh = roleIdx('vehicule');
    if (ciVeh < 0) return;
    const firstVeh = tableCell(0, 'vehicule');
    const oldVeh = plainCell(oldVehVal || '');
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const updateStr = (str) => {
        if (!str) return str;
        if (/\[NOM DU V[ÉE]HICULE\]/i.test(str)) {
            return firstVeh ? str.replace(/\[NOM DU V[ÉE]HICULE\]/gi, firstVeh) : str;
        }
        if (oldVeh && oldVeh !== firstVeh) {
            const reEnd = new RegExp('(\\s)' + esc(oldVeh) + '\\s*$');
            if (reEnd.test(str)) {
                return str.replace(reEnd, '$1' + (firstVeh || '[NOM DU VÉHICULE]'));
            }
        }
        return str;
    };
    if (state.docTitle) {
        const nextDoc = updateStr(state.docTitle);
        if (nextDoc !== state.docTitle) {
            state.docTitle = nextDoc;
            const elDoc = document.getElementById('inp-doc-title');
            if (elDoc) elDoc.value = state.docTitle;
        }
    }
    if (state.h1) {
        const nextH1 = updateStr(state.h1);
        if (nextH1 !== state.h1) {
            state.h1 = nextH1;
            const elH1 = document.getElementById('inp-h1');
            if (elH1) elH1.value = state.h1;
        }
    }
}

function syncTableToSections(rowIdx, colIdx, oldValue) {
    const ciRefId = roleIdx('refId');
    const ciRef = roleIdx('ref');
    const ciId = roleIdx('id');
    const ciFab = roleIdx('fabricant');
    const ciSerie = roleIdx('serie');
    const ciRang = roleIdx('rang');
    const ciSousRang = roleIdx('sousRang');
    const ciVeh = roleIdx('vehicule');

    const lignesImpactees = [rowIdx];
    let k = rowIdx + 1;
    while (k < state.tableRows.length && state.tableRows[k].cells[colIdx] && state.tableRows[k].cells[colIdx].m) {
        lignesImpactees.push(k);
        k++;
    }

    if (colIdx === ciVeh && lignesImpactees.includes(0)) {
        syncTitleVehicleFromFirstRow(oldValue);
    }

    if (ciRefId < 0 && ciRef < 0 && ciId < 0) return;

    const coliCouleur = state.tableCols.findIndex(c => colRole(c.label) === 'couleur' || /^couleurs?$/i.test((c.label || '').trim()));
    const coliCond = state.tableCols.findIndex(c => /(conditionnement|bo[îi]te|emballage|baot|etui|[ée]tui)/i.test((c.label || '').trim()));
    
    let coliDateCond = -1;
    let coliDateProd = -1;
    state.tableCols.forEach((c, idx) => {
        const lbl = (c.label || '').trim();
        if (/date.*(cond|bo[îi]te|emballage)/i.test(lbl)) coliDateCond = idx;
        else if (/date|prod|p[ée]riode|ann[ée]e/i.test(lbl) && coliDateProd < 0) coliDateProd = idx;
    });

    let modifie = false;
    const secsToReconcile = new Set();

    lignesImpactees.forEach(rIdx => {
        const refIdVal = (ciRefId >= 0) ? plainCell(cellOf(rIdx, ciRefId).t) : '';
        const lastRefId = plainCell(state.tableRows[rIdx]?._lastRefId || '');
        const effectiveRefId = refIdVal || lastRefId || (colIdx === ciRefId ? plainCell(oldValue || '') : '');
        const secRefFromRow = buildSectionRefGroupFromRow(rIdx);
        let oldSecRefFromRow = '';
        if (colIdx === ciRef) {
            const oR = plainCell(oldValue || ''), cI = tableCell(rIdx, 'id');
            if (oR || cI) oldSecRefFromRow = ((oR && cI) ? `${oR}-${cI}` : (oR || cI)) + '(x)';
        } else if (colIdx === ciId) {
            const cR = tableCell(rIdx, 'ref'), oI = plainCell(oldValue || '');
            if (cR || oI) oldSecRefFromRow = ((cR && oI) ? `${cR}-${oI}` : (cR || oI)) + '(x)';
        }
        const isSingleDefault = state.tableRows.length === 1 && state.chronoSections.length === 1;
        if (!effectiveRefId && !secRefFromRow && !oldSecRefFromRow && !isSingleDefault) return;

        const isIdIncomplete = (colIdx === ciId && hasAutoRefIdFormula() && !/^\d{2}$/.test(tableCell(rIdx, 'id')));

        const mergedValAt = (ci) => {
            if (ci < 0) return '';
            let i = rIdx;
            while (i > 0 && cellOf(i, ci).m) i--;
            return plainCell(cellOf(i, ci).t);
        };

        const nouvelleCouleur = (coliCouleur >= 0) ? (tableCell(rIdx, 'couleur') || mergedValAt(coliCouleur)) : '';
        const nouveauCond = (coliCond >= 0) ? (tableCell(rIdx, 'cond') || mergedValAt(coliCond)) : '';
        const nouvelleDateCond = (coliDateCond >= 0) ? (tableCell(rIdx, 'dateCond') || mergedValAt(coliDateCond)) : '';
        const nouvelleDateProd = (coliDateProd >= 0) ? (tableCell(rIdx, 'date') || mergedValAt(coliDateProd)) : '';

        const matchesVariantTitle = (vTitle) => {
            const t = plainCell(vTitle || '');
            if (!t) return false;
            if (effectiveRefId && (t === 'Réf. ID : ' + effectiveRefId || t === effectiveRefId)) return true;
            if (colIdx === ciRefId && oldValue) {
                const oldT = plainCell(oldValue);
                if (t === 'Réf. ID : ' + oldT || t === oldT) return true;
            }
            return false;
        };

        const isRefKeyCol = (colIdx === ciRef || colIdx === ciId || colIdx === ciRefId || colIdx === ciFab || colIdx === ciSerie || colIdx === ciRang || colIdx === ciSousRang);
        const rowObj = state.tableRows[rIdx];
        const targetGroupKey = secRefFromRow ? secRefFromRow.replace(/\(x\)$/i, '').trim().toLowerCase() : '';

        state.chronoSections.forEach(sec => {
            let sectionTouched = false;
            let matchedInThisSec = false;
            const curSecRef = inferSectionRefGroup(sec).toLowerCase();
            const secMatchesByBanner = (secRefFromRow && curSecRef === secRefFromRow.toLowerCase()) ||
                (oldSecRefFromRow && curSecRef === oldSecRefFromRow.toLowerCase());

            (sec.blocks || []).forEach(blk => {
                const contientVariante = (blk.variants || []).some(v => {
                    const linked = variantLinkedRow.get(v);
                    if (linked === rowObj) return true;
                    if (linked && state.tableRows.indexOf(linked) >= 0) return false;
                    return matchesVariantTitle(v.title);
                }) || secMatchesByBanner || (isSingleDefault && (sec.blocks || []).length === 1);

                if (contientVariante) {
                    sectionTouched = true;
                    if (colIdx === coliCond && blk.blockName !== nouveauCond) {
                        blk.blockName = nouveauCond;
                        modifie = true;
                    }
                    if (colIdx === coliDateCond && blk.blockDates !== nouvelleDateCond) {
                        blk.blockDates = nouvelleDateCond;
                        modifie = true;
                    }
                    if (colIdx === coliDateProd) {
                        const formattedProd = formatProdDate(nouvelleDateProd);
                        if (blk.blockGroupDate !== formattedProd) {
                            blk.blockGroupDate = formattedProd;
                            modifie = true;
                        }
                    }
                }

                (blk.variants || []).forEach(v => {
                    const ancienRefId = plainCell(oldValue || '');
                    const titreActuel = plainCell(v.title || '');
                    const linked = variantLinkedRow.get(v);
                    const ownedByOtherRow = linked && linked !== rowObj && state.tableRows.indexOf(linked) >= 0;
                    const isMatchedVar = (linked === rowObj) || (!ownedByOtherRow && matchesVariantTitle(v.title));

                    if (isMatchedVar) matchedInThisSec = true;

                    if (rIdx === rowIdx && colIdx === ciRefId && ancienRefId && titreActuel === 'Réf. ID : ' + ancienRefId && refIdVal) {
                        v.title = 'Réf. ID : ' + refIdVal;
                        variantLinkedRow.set(v, rowObj);
                        propagateRefIdChange(ancienRefId, refIdVal, rIdx);
                        modifie = true;
                    } else if (isRefKeyCol && isMatchedVar && refIdVal && !isIdIncomplete) {
                        const curVRef = extractVariantRefId(v.title) || titreActuel;
                        if (refKey(curVRef) !== refKey(refIdVal)) {
                            const oldForProp = curVRef || lastRefId || '';
                            v.title = 'Réf. ID : ' + refIdVal;
                            variantLinkedRow.set(v, rowObj);
                            if (oldForProp) propagateRefIdChange(oldForProp, refIdVal, rIdx);
                            modifie = true;
                        } else {
                            variantLinkedRow.set(v, rowObj);
                        }
                    } else if (isRecapCol(colIdx) && (isMatchedVar || (isSingleDefault && blk.variants.length === 1))) {
                        const nextSub = buildVariantRecapFromRow(rIdx);
                        if (v.subtitle !== nextSub) {
                            v.subtitle = nextSub;
                            const parsed = parseRecapSubtitleToColMap(nextSub);
                            if (parsed.matched) variantRecapCols.set(v, new Set(parsed.map.keys()));
                            else variantRecapCols.delete(v);
                            modifie = true;
                        }
                    }
                });
            });

            const allSameGroupInSec = !!targetGroupKey && !sec.flat && (sec.blocks || []).every(b =>
                (b.variants || []).every(v => {
                    const m = getVariantGroupMeta(sec, b, v);
                    return !m || m.groupKey.toLowerCase() === targetGroupKey;
                })
            );

            if (sectionTouched && isRefKeyCol && !isIdIncomplete) {
                if (allSameGroupInSec) {
                    (sec.blocks || []).forEach(blk => {
                        const newGroupRef = buildBlockGroupRefFromRow(rIdx);
                        if (newGroupRef && blk.blockGroupRef !== newGroupRef) {
                            blk.blockGroupRef = newGroupRef;
                            modifie = true;
                        }
                    });
                    if (secRefFromRow && sec.refGroup !== secRefFromRow) {
                        sec.refGroup = secRefFromRow;
                        modifie = true;
                    }
                    const nextChap = sectionSlugFromRefGroup(secRefFromRow);
                    if (nextChap && sec.id !== nextChap) {
                        sec.id = nextChap;
                        modifie = true;
                    }
                    if (sortSectionVariantsAlphabetically(sec)) modifie = true;
                    secsToReconcile.add(sec);
                } else if (matchedInThisSec && !sec.flat) {
                    secsToReconcile.add(sec);
                }
            }
            if (sectionTouched && colIdx === coliDateProd) {
                const nextProd = formatProdDate(nouvelleDateProd);
                if (sec.prodDate !== nextProd) {
                    sec.prodDate = nextProd;
                    modifie = true;
                }
            }

            if (sectionTouched && colIdx === ciRef && allSameGroupInSec) {
                const oldRefVal = plainCell(oldValue || '');
                const newRefVal = tableCell(rIdx, 'ref');
                if (oldRefVal && newRefVal && sec.title) {
                    const esc = oldRefVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                    const updatedTitle = sec.title.replace(new RegExp('^(\\s*R[ée]f\\.?\\s*)' + esc + '(?=\\s*:|\\s*$)', 'i'), '$1' + newRefVal);
                    if (updatedTitle !== sec.title) {
                        sec.title = updatedTitle;
                        modifie = true;
                    }
                    if (state.docTitle) {
                        const updatedDoc = state.docTitle.replace(new RegExp('(R[ée]f\\.?\\s*)' + esc + '(?=$|[^A-Za-z0-9-])', 'i'), '$1' + newRefVal);
                        if (updatedDoc !== state.docTitle) {
                            state.docTitle = updatedDoc;
                            const elDoc = document.getElementById('inp-doc-title');
                            if (elDoc) elDoc.value = state.docTitle;
                        }
                    }
                    if (state.h1) {
                        const updatedH1 = state.h1.replace(new RegExp('(R[ée]f\\.?\\s*)' + esc + '(?=$|[^A-Za-z0-9-])', 'i'), '$1' + newRefVal);
                        if (updatedH1 !== state.h1) {
                            state.h1 = updatedH1;
                            const elH1 = document.getElementById('inp-h1');
                            if (elH1) elH1.value = state.h1;
                        }
                    }
                }
            }
        });
    });

    if (secsToReconcile.size > 0) {
        Array.from(secsToReconcile).forEach(s => {
            const idx = state.chronoSections.indexOf(s);
            if (idx >= 0) {
                const res = reconcileSectionById(idx);
                if (res && res.changed) modifie = true;
            }
        });
    }
    if ((modifie || secsToReconcile.size > 0) && sortChronoSectionsLogically()) {
        modifie = true;
    }

    if (modifie) {
        renderChronoSections();
    }
}

function renderTableEditor() {
    renderTableHead();
    const NC = state.tableCols.filter(c => !c.hidden).length + 1;
    const idCi = roleIdx('refId');
    const tbody = document.getElementById('table-editor-body');
    tbody.innerHTML = '';

    if (state.tableRows.length === 0 && !rowClipboard) {
        tbody.innerHTML = `<tr><td colspan="${NC}" class="p-6 text-center text-xs text-stone-400 italic">Aucune ligne dans le tableau. Cliquez sur « ▶ Insérer » ci-dessus pour ajouter la première ligne.</td></tr>`;
        refreshInsertPositionUI();
        return;
    }

    // Bandeau presse-papiers
    if (rowClipboard) {
        const trClipboard = document.createElement('tr');
        trClipboard.className = 'row-clipboard-banner';
        const clipId = rowClipboard.cells && rowClipboard.cells[idCi >= 0 ? idCi : 0] ? plainCell(rowClipboard.cells[idCi >= 0 ? idCi : 0].t) : '';
        trClipboard.innerHTML = `
            <td colspan="${NC}" class="p-2 bg-amber-100 border-b border-amber-300">
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                    <span class="flex items-center gap-2">
                        <span class="font-bold">📋 Ligne copiée :</span>
                        <code class="bg-white/60 px-1.5 py-0.5 rounded text-[11px] font-mono">${escapeHtml(clipId || '(sans réf.)')}</code>
                        <span class="text-amber-700">— Choisissez la position avec ◀ ▼ puis cliquez sur « ▶ Coller ici ».</span>
                    </span>
                    <button type="button" onclick="cancelPaste()" class="text-amber-700 hover:bg-amber-200 px-2 py-1 rounded font-medium">Annuler</button>
                </div>
            </td>
        `;
        tbody.appendChild(trClipboard);
    }

    const longCols = state.tableCols.map((c, ci) => isLongCol(ci));
    const sepHTML = (idx, label, labelEnd) => `
        <td colspan="${NC}" class="p-0">
            <div class="flex items-center justify-center gap-2 py-0.5 text-[10px] text-stone-400">
                <button type="button" onclick="insertAtAndAdvance(${idx})" class="hover:text-amber-700 hover:bg-amber-50 px-2 rounded transition" title="Insérer une ligne ici">${label}</button>
                ${rowClipboard ? `
                <span class="text-amber-400">|</span>
                <button type="button" onclick="pasteAtExact(${idx})" class="text-amber-700 bg-amber-50 hover:bg-amber-100 px-2 rounded transition font-semibold" title="Coller la ligne copiée ici">${labelEnd}</button>` : ''}
            </div>
        </td>`;

    state.tableRows.forEach((row, idx) => {
        if (idx > 0) {
            const trInsert = document.createElement('tr');
            trInsert.className = 'insert-row-separator';
            trInsert.innerHTML = sepHTML(idx, '＋ insérer une ligne ici', '📋 coller ici');
            tbody.appendChild(trInsert);
        }

        const tr = document.createElement('tr');
        tr.className = 'table-row-normal hover:bg-amber-50/40 transition';

        const cellsHTML = state.tableCols.map((col, ci) => {
            if (col.hidden) return '';
            const cell = row.cells[ci] || { t: '', m: false };
            const merged = !!cell.m;
            const role = colRole(col.label);
            const isAutoRefId = (role === 'refId' && hasAutoRefIdFormula());
            const cls = `w-full px-2 py-1 rounded border ${merged ? 'bg-stone-100 text-stone-400 border-stone-200' : (isAutoRefId ? 'bg-amber-50/80 text-stone-800 border-amber-300 font-mono font-semibold' : (role === 'refId' ? 'border-stone-300 font-mono font-semibold' : 'border-stone-300 bg-yellow-50/60'))}`;
            const path = `state.tableRows[${idx}].cells[${ci}].t`;
            const field = longCols[ci]
                ? `<textarea rows="2" placeholder="${escapeAttr(col.label)}" ${merged ? 'disabled' : ''} ${isAutoRefId ? 'readonly title="Calculé automatiquement à partir de Réf., ID, Rang et Sous rang"' : ''} onfocus="beginTableCellEdit(${idx}, ${ci}, this.value)" oninput="handleTableCellInput(${idx}, ${ci}, this.value)" onchange="handleTableCellChange(${idx}, ${ci})" class="${cls}">${escapeHtml(cell.t)}</textarea>`
                : `<input type="text" placeholder="${escapeAttr(col.label)}" value="${escapeAttr(cell.t)}" ${merged ? 'disabled' : ''} ${isAutoRefId ? 'readonly title="Calculé automatiquement à partir de Réf., ID, Rang et Sous rang"' : ''} onfocus="beginTableCellEdit(${idx}, ${ci}, this.value)" oninput="handleTableCellInput(${idx}, ${ci}, this.value)" onchange="handleTableCellChange(${idx}, ${ci})" class="${cls}">`;
            const toggle = idx === 0 ? '' : `
                <button type="button" onclick="toggleRowMerge(${idx}, ${ci})" title="${merged ? 'Fusionné avec la ligne du dessus (cliquer pour séparer)' : 'Cliquer pour fusionner avec la ligne du dessus'}" class="mt-0.5 w-full text-[10px] px-1 py-0.5 rounded ${merged ? 'bg-amber-200 text-amber-900 font-semibold' : 'text-stone-400 hover:bg-stone-100'}">
                    ${merged ? '↑ Fusionné' : 'Séparé'}
                </button>`;
            return `<td data-col-idx="${ci}" class="p-1.5 align-top">${field}${toggle}</td>`;
        }).join('');

        tr.innerHTML = `
            <td class="p-1.5 align-top text-center sticky left-0 z-10 bg-white">
                <div class="flex items-center justify-center gap-1">
                    <button type="button" onclick="copyTableRow(${idx})" class="p-1 rounded bg-sky-50 text-sky-700 hover:bg-sky-100" title="Copier cette ligne (puis coller à la position voulue)">📋</button>
                    <button type="button" onclick="moveTableRow(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} class="p-1 rounded bg-stone-100 hover:bg-stone-200 disabled:opacity-30" title="Monter">↑</button>
                    <button type="button" onclick="moveTableRow(${idx}, 1)" ${idx === state.tableRows.length - 1 ? 'disabled' : ''} class="p-1 rounded bg-stone-100 hover:bg-stone-200 disabled:opacity-30" title="Descendre">↓</button>
                    <button type="button" onclick="deleteTableRow(${idx})" class="p-1 rounded bg-red-50 text-red-600 hover:bg-red-100" title="Supprimer la ligne">✕</button>
                </div>
            </td>
        ` + cellsHTML;
        tbody.appendChild(tr);
    });

    const trInsertBottom = document.createElement('tr');
    trInsertBottom.className = 'insert-row-separator';
    trInsertBottom.innerHTML = sepHTML(state.tableRows.length, '＋ ajouter une ligne à la fin', '📋 coller à la fin');
    tbody.appendChild(trInsertBottom);

    refreshInsertPositionUI();
}

// --- Colonnes du tableau : ajout / suppression ---
// Insère une colonne vide à la position `at` (0 = avant la 1re colonne, nombre de colonnes = à la fin)
function insertTableColumn(at) {
    at = Math.max(0, Math.min(at, state.tableCols.length));
    state.tableCols.splice(at, 0, { label: 'Nouvelle colonne', th: '', td: ' class="center"' });
    state.tableRows.forEach(r => r.cells.splice(at, 0, { t: '', m: false }));
    if (state.tableLinkCol >= at) state.tableLinkCol++;   // la colonne des liens glisse d'un cran vers la droite
    renderTableEditor();
    histCheck('');
    setTimeout(() => {
        const th = document.querySelector(`#table-editor-head th[data-col-idx="${at}"]`);
        const inp = th ? th.querySelector('input') : null;
        if (inp) { inp.scrollIntoView({ block: 'nearest', inline: 'center' }); inp.focus(); inp.select(); }
    }, 30);
}
function addTableColumn() { insertTableColumn(state.tableCols.length); }

// Déplace la colonne `from` pour qu'elle se retrouve à la position `to` (cellules, fusions, liens et largeurs suivent)
function moveTableColumn(from, to) {
    const n = state.tableCols.length;
    if (from === to || from < 0 || to < 0 || from >= n || to >= n) return;
    const order = state.tableCols.map((c, i) => i);
    order.splice(from, 1);
    order.splice(to, 0, from);                      // order[k] = ancien indice de la colonne désormais en position k
    state.tableCols = order.map(i => state.tableCols[i]);
    state.tableRows.forEach(r => { r.cells = order.map(i => r.cells[i] || { t: '', m: false }); });
    if (state.tableLinkCol >= 0) state.tableLinkCol = order.indexOf(state.tableLinkCol);
    // Largeurs de colonnes (<colgroup>) : on réordonne aussi les <col>
    if (state.tableColgroupHTML) {
        const tpl = document.createElement('template');
        tpl.innerHTML = state.tableColgroupHTML;
        const cg = tpl.content.firstElementChild;
        if (cg && cg.children.length === n) {
            const kids = Array.from(cg.children);
            order.forEach(i => cg.appendChild(kids[i]));
            state.tableColgroupHTML = cg.outerHTML;
        }
    }
    renderTableEditor();
    histCheck('');
}
function moveTableColumnBy(ci, dir) { moveTableColumn(ci, ci + dir); }
function moveTableColumnByVisible(ci, dir) {
    let target = ci + dir;
    while (target >= 0 && target < state.tableCols.length && state.tableCols[target].hidden) {
        target += dir;
    }
    if (target >= 0 && target < state.tableCols.length) moveTableColumn(ci, target);
}

// Glisser-déposer d'une colonne par sa poignée ⠿
let colDragFrom = -1;
function tableColDragStart(e, ci) {
    colDragFrom = ci;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(ci));
}
function tableColDragOver(e, ci) {
    if (colDragFrom < 0) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    e.currentTarget.classList.add('bg-amber-200');
}
function tableColDragLeave(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove('bg-amber-200');
}
function tableColDrop(e, ci) {
    e.preventDefault();
    e.currentTarget.classList.remove('bg-amber-200');
    const from = colDragFrom;
    colDragFrom = -1;
    if (from >= 0 && from !== ci) moveTableColumn(from, ci);
}

function deleteTableColumn(ci) {
    const col = state.tableCols[ci];
    if (!col) return;
    askConfirm('Supprimer la colonne', 'Supprimer la colonne <strong>' + escapeHtml(col.label || ('n°' + (ci + 1))) + '</strong> et son contenu dans toutes les lignes ?<br><span class="text-xs text-stone-500">Annulable avec Ctrl+Z.</span>', 'Supprimer').then(function(ok) {
        if (!ok) return;
        state.tableCols.splice(ci, 1);
        state.tableRows.forEach(r => r.cells.splice(ci, 1));
        if (state.tableLinkCol === ci) state.tableLinkCol = -1;
        else if (state.tableLinkCol > ci) state.tableLinkCol--;
        renderTableEditor();
        histCheck('');
    });
}

let isDraggingInsertPos = false;
let activeInsertPointerId = null;
let lastInsertDragClientY = null;
let insertDragScrollRaf = null;
let tableInsertResizeObserver = null;

function updateInsertIndicatorGeometry() {
    const indicator = document.getElementById('table-insert-indicator');
    const wrap = document.getElementById('table-scroll-wrap');
    const tbody = document.getElementById('table-editor-body');
    if (!indicator || !wrap || !tbody) return;

    const normalRows = tbody.querySelectorAll('tr.table-row-normal');
    const n = state.tableRows.length;
    if (n === 0 || normalRows.length === 0) {
        indicator.classList.add('hidden');
        return;
    }

    const wrapRect = wrap.getBoundingClientRect();
    if (wrapRect.width === 0 && wrapRect.height === 0) return;

    let topPx = 0;
    if (insertPosition < normalRows.length) {
        const rowRect = normalRows[insertPosition].getBoundingClientRect();
        topPx = rowRect.top - wrapRect.top;
    } else {
        const lastRect = normalRows[normalRows.length - 1].getBoundingClientRect();
        topPx = lastRect.bottom - wrapRect.top - 3;
    }

    indicator.style.top = Math.round(topPx) + 'px';
    indicator.classList.remove('hidden');
}

function computeInsertPositionFromClientY(clientY) {
    const tbody = document.getElementById('table-editor-body');
    if (!tbody) return insertPosition;
    const normalRows = Array.from(tbody.querySelectorAll('tr.table-row-normal'));
    const n = normalRows.length;
    if (n === 0) return 0;

    for (let i = 0; i < n; i++) {
        const rect = normalRows[i].getBoundingClientRect();
        const midY = (rect.top + rect.bottom) / 2;
        if (clientY < midY) return i;
    }
    return n;
}

function applyInsertDragPositionFromY(clientY) {
    const nextPos = computeInsertPositionFromClientY(clientY);
    if (nextPos !== insertPosition) {
        insertPosition = nextPos;
        refreshInsertPositionUI();
    }
}

function stopInsertDragAutoScroll() {
    if (insertDragScrollRaf !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(insertDragScrollRaf);
    }
    insertDragScrollRaf = null;
}

function stepInsertDragAutoScroll() {
    if (!isDraggingInsertPos || lastInsertDragClientY === null) {
        insertDragScrollRaf = null;
        return;
    }
    const scroller = document.getElementById('editor-scroll-area');
    if (scroller) {
        const rect = scroller.getBoundingClientRect();
        const edge = 56;
        let delta = 0;
        if (lastInsertDragClientY < rect.top + edge) {
            delta = -Math.max(4, Math.round((rect.top + edge - lastInsertDragClientY) * 0.25));
        } else if (lastInsertDragClientY > rect.bottom - edge) {
            delta = Math.max(4, Math.round((lastInsertDragClientY - (rect.bottom - edge)) * 0.25));
        }
        if (delta !== 0) {
            scroller.scrollTop += delta;
            applyInsertDragPositionFromY(lastInsertDragClientY);
        }
    }
    if (typeof requestAnimationFrame === 'function') {
        insertDragScrollRaf = requestAnimationFrame(stepInsertDragAutoScroll);
    }
}

function initInsertPositionDrag() {
    const ring = document.getElementById('table-insert-ring');
    const indicator = document.getElementById('table-insert-indicator');
    if (!ring || ring.dataset.dragInit === '1') return;
    ring.dataset.dragInit = '1';

    const finishDrag = function() {
        if (!isDraggingInsertPos) return;
        isDraggingInsertPos = false;
        activeInsertPointerId = null;
        lastInsertDragClientY = null;
        stopInsertDragAutoScroll();
        if (indicator) indicator.classList.remove('is-dragging');
        document.body.classList.remove('insert-pos-dragging');
        updateInsertIndicatorGeometry();
    };

    ring.addEventListener('pointerdown', function(e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (state.tableRows.length === 0) return;
        e.preventDefault();
        e.stopPropagation();

        isDraggingInsertPos = true;
        activeInsertPointerId = e.pointerId;
        lastInsertDragClientY = e.clientY;
        if (indicator) indicator.classList.add('is-dragging');
        document.body.classList.add('insert-pos-dragging');
        try {
            if (typeof ring.setPointerCapture === 'function') ring.setPointerCapture(e.pointerId);
        } catch (_) {}
        applyInsertDragPositionFromY(e.clientY);
        if (insertDragScrollRaf === null && typeof requestAnimationFrame === 'function') {
            insertDragScrollRaf = requestAnimationFrame(stepInsertDragAutoScroll);
        }
    });

    ring.addEventListener('keydown', function(e) {
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            moveInsertPosition(-1);
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            moveInsertPosition(1);
        } else if (e.key === 'Home') {
            e.preventDefault();
            insertPosition = 0;
            refreshInsertPositionUI();
        } else if (e.key === 'End') {
            e.preventDefault();
            insertPosition = state.tableRows.length;
            refreshInsertPositionUI();
        }
    });

    window.addEventListener('pointermove', function(e) {
        if (!isDraggingInsertPos) return;
        if (activeInsertPointerId !== null && e.pointerId !== undefined && e.pointerId !== activeInsertPointerId) return;
        lastInsertDragClientY = e.clientY;
        applyInsertDragPositionFromY(e.clientY);
    });

    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    window.addEventListener('blur', finishDrag);
    window.addEventListener('resize', updateInsertIndicatorGeometry);

    const tableEl = document.getElementById('table-editor');
    if (tableEl && typeof ResizeObserver !== 'undefined' && !tableInsertResizeObserver) {
        tableInsertResizeObserver = new ResizeObserver(function() {
            updateInsertIndicatorGeometry();
        });
        tableInsertResizeObserver.observe(tableEl);
    }
}

function refreshInsertPositionUI() {
    const n = state.tableRows.length;
    if (insertPosition > n) insertPosition = n;
    if (insertPosition < 0) insertPosition = 0;

    const display = document.getElementById('insert-position-display');
    const total = document.getElementById('insert-position-total');
    if (display) display.textContent = insertPosition;
    if (total) total.textContent = n;

    // Mise à jour du libellé du bouton principal
    const actionLabel = document.getElementById('insert-action-label');
    if (actionLabel) actionLabel.textContent = rowClipboard ? 'Coller ici' : 'Insérer';

    const normalRows = document.querySelectorAll('#table-editor-body tr.table-row-normal');
    normalRows.forEach((tr, i) => {
        tr.classList.toggle('insert-target-below', i === insertPosition && insertPosition < n);
        tr.classList.toggle('insert-target-after', n > 0 && i === n - 1 && insertPosition === n);
    });

    const leftBtn = document.querySelector('.insert-pos-btn-left');
    const rightBtn = document.querySelector('.insert-pos-btn-right');
    if (leftBtn) leftBtn.disabled = (insertPosition === 0);
    if (rightBtn) rightBtn.disabled = (insertPosition === n);

    updateInsertIndicatorGeometry();
    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(updateInsertIndicatorGeometry);
    }
}

function moveInsertPosition(dir) {
    const n = state.tableRows.length;
    const next = insertPosition + dir;
    if (next < 0 || next > n) return;
    insertPosition = next;
    refreshInsertPositionUI();
}

function buildRefIdFromSegments(fab, serie, ref, id, rang, sousRang) {
    const fab3 = String(fab || '').trim().toUpperCase().slice(0, 3);
    const serie8 = String(serie || '').trim().toUpperCase().slice(0, 8);
    const refU = String(ref || '').trim().toUpperCase();
    const idU = String(id || '').trim();
    const rangU = String(rang || '').trim().toUpperCase();
    const sousRangU = String(sousRang || '').trim();

    if (!fab3 && !serie8 && !refU && !idU && !rangU && !sousRangU) return '';
    const idOK = !idU || /^\d{2}$/.test(idU);
    const sousRangOK = !sousRangU || /^\d{2}$/.test(sousRangU);
    if (!idOK || !sousRangOK) return '';

    const head = [fab3, serie8, refU].filter(Boolean);
    let bloc = '';
    if (idU || rangU) bloc = idU + rangU;
    if (sousRangU) bloc += '-' + sousRangU;
    return [...head, bloc].filter(Boolean).join('-');
}

function getRowKeySegments(row, rowIdxIfInTable) {
    const readRole = (role) => {
        const ci = roleIdx(role);
        if (ci < 0) return '';
        if (typeof rowIdxIfInTable === 'number' && rowIdxIfInTable >= 0 && state.tableRows[rowIdxIfInTable] === row) {
            return tableCell(rowIdxIfInTable, role);
        }
        const c = row && row.cells ? row.cells[ci] : null;
        let val = c ? plainCell(c.t) : '';
        if (!val && c && c.m && state.tableRows.length > 0) {
            val = tableCell(0, role);
        }
        return val;
    };

    const fab = readRole('fabricant');
    const serie = readRole('serie');
    const ref = readRole('ref');
    const id = readRole('id');
    const rang = readRole('rang').toUpperCase();
    const sousRang = readRole('sousRang');
    const storedRefId = readRole('refId');
    const computed = hasAutoRefIdFormula()
        ? buildRefIdFromSegments(fab, serie, ref, id, rang, sousRang)
        : '';

    return {
        fab,
        serie,
        ref,
        id,
        rang,
        sousRang,
        storedRefId,
        refId: computed || storedRefId
    };
}

function findGroupSubrangState(refVal, idVal, targetRang, excludeRowIdx) {
    const refNorm = String(refVal || '').trim().toUpperCase();
    const idNorm = String(idVal || '').trim();
    const rangUpper = String(targetRang || '').trim().toUpperCase();
    const unsubrankedRows = [];
    const subrankedRows = [];
    const usedSousRangs = new Set();
    const usedRefKeys = new Set();

    for (let i = 0; i < state.tableRows.length; i++) {
        if (i === excludeRowIdx) continue;
        const ex = getRowKeySegments(state.tableRows[i], i);
        if (ex.refId) usedRefKeys.add(refKey(ex.refId));
        const sameGroup = (!refNorm || ex.ref.toUpperCase() === refNorm) && (!idNorm || ex.id === idNorm);
        if (sameGroup && ex.rang === rangUpper) {
            const entry = {
                rowIdx: i,
                refId: ex.refId || buildRefIdFromSegments(ex.fab, ex.serie, ex.ref, ex.id, ex.rang, ex.sousRang),
                fab: ex.fab,
                serie: ex.serie,
                ref: ex.ref,
                id: ex.id,
                rang: ex.rang,
                sousRang: ex.sousRang
            };
            if (ex.sousRang) {
                usedSousRangs.add(ex.sousRang);
                subrankedRows.push(entry);
            } else {
                unsubrankedRows.push(entry);
            }
        }
    }

    const excludeRowObj = (typeof excludeRowIdx === 'number' && excludeRowIdx >= 0) ? state.tableRows[excludeRowIdx] : null;
    (state.chronoSections || []).forEach(sec => {
        if (sec && sec.flat) return;
        (sec.blocks || []).forEach(b => {
            (b.variants || []).forEach(v => {
                if (excludeRowObj && variantLinkedRow.get(v) === excludeRowObj) return;
                const r = extractVariantRefId(v.title) || plainCell(v.title);
                if (!r) return;
                usedRefKeys.add(refKey(r));
                const m = r.toUpperCase().match(/^(.*?)-(\d{2})([A-Z]+)(?:-(\d{2}))?$/);
                if (m) {
                    const headRef = m[1].split('-').pop() || '';
                    if ((!refNorm || headRef === refNorm) && (!idNorm || m[2] === idNorm) && m[3] === rangUpper && m[4]) {
                        usedSousRangs.add(m[4]);
                        subrankedRows.push({ rowIdx: -1, refId: r, sousRang: m[4] });
                    }
                }
            });
        });
    });

    return { unsubrankedRows, subrankedRows, usedSousRangs, usedRefKeys };
}

function computeUnsubrankedPromotions(unsubrankedRows, usedSousRangs, usedRefKeys, fabVal, serieVal, refVal, idVal, rangUpper) {
    if (!unsubrankedRows || unsubrankedRows.length === 0) return [];
    const promos = [];
    const takenSr = new Set(usedSousRangs || []);
    const takenKeys = new Set(usedRefKeys || []);
    const baseFab = fabVal !== undefined ? fabVal : (state.tableRows.length ? tableCell(0, 'fabricant') : '');
    const baseSerie = serieVal !== undefined ? serieVal : (state.tableRows.length ? tableCell(0, 'serie') : '');

    for (const rowInfo of unsubrankedRows) {
        let chosenSr = '';
        let chosenRefId = '';
        for (let n = 1; n <= 99; n++) {
            const sr = String(n).padStart(2, '0');
            const candRefId = buildRefIdFromSegments(rowInfo.fab || baseFab, rowInfo.serie || baseSerie, rowInfo.ref || refVal, rowInfo.id || idVal, rangUpper, sr);
            const k = candRefId ? refKey(candRefId) : '';
            if (!takenSr.has(sr) && (!k || !takenKeys.has(k))) {
                chosenSr = sr;
                chosenRefId = candRefId;
                takenSr.add(sr);
                if (k) takenKeys.add(k);
                break;
            }
        }
        if (chosenSr) {
            promos.push({
                rowIdx: rowInfo.rowIdx,
                rowObj: state.tableRows[rowInfo.rowIdx],
                fromRefId: rowInfo.refId,
                toSousRang: chosenSr,
                toRefId: chosenRefId
            });
        }
    }
    return promos;
}

function applyUnsubrankedPromotions(promoteRows) {
    if (!Array.isArray(promoteRows) || promoteRows.length === 0) return false;
    const ciSousRang = roleIdx('sousRang');
    const ciRefId = roleIdx('refId');
    let changed = false;

    for (const p of promoteRows) {
        const row = (p.rowObj && state.tableRows.includes(p.rowObj))
            ? p.rowObj
            : (typeof p.rowIdx === 'number' && p.rowIdx >= 0 ? state.tableRows[p.rowIdx] : null);
        if (!row) continue;
        const rIdx = state.tableRows.indexOf(row);
        const oldRef = plainCell(p.fromRefId || (rIdx >= 0 ? tableCell(rIdx, 'refId') : ''));

        if (ciSousRang >= 0) {
            if (!row.cells[ciSousRang]) row.cells[ciSousRang] = { t: '', m: false };
            row.cells[ciSousRang].t = p.toSousRang;
            row.cells[ciSousRang].m = false;
        }
        const newRef = (rIdx >= 0 && hasAutoRefIdFormula()) ? computeRowRefId(rIdx) : (p.toRefId || '');
        if (ciRefId >= 0 && newRef) {
            if (!row.cells[ciRefId]) row.cells[ciRefId] = { t: '', m: false };
            row.cells[ciRefId].t = newRef;
            row.cells[ciRefId].m = false;
        }
        if (newRef) row._lastRefId = newRef;
        if (oldRef && newRef && oldRef !== newRef && rIdx >= 0) {
            propagateRefIdChange(oldRef, newRef, rIdx);
        }
        changed = true;
    }
    if (changed) {
        recalcAllRefIds(true);
    }
    return changed;
}

function findRowIntegrityConflict(candidateRow, excludeRowIdx) {
    const cand = getRowKeySegments(candidateRow, excludeRowIdx);
    const candRefKey = cand.refId ? refKey(cand.refId) : '';
    if (!candRefKey && !cand.rang) return null;
    const hasSousRangCol = roleIdx('sousRang') >= 0;

    for (let i = 0; i < state.tableRows.length; i++) {
        if (i === excludeRowIdx) continue;
        const ex = getRowKeySegments(state.tableRows[i], i);
        const exRefKey = ex.refId ? refKey(ex.refId) : '';
        if (candRefKey && exRefKey && candRefKey === exRefKey) {
            return {
                conflictType: 'duplicate',
                duplicateIdx: i,
                duplicateRefId: ex.refId,
                duplicateRang: ex.rang || cand.rang
            };
        }
        if (
            cand.rang &&
            ex.rang &&
            cand.ref.toUpperCase() === ex.ref.toUpperCase() &&
            cand.id === ex.id &&
            cand.rang === ex.rang &&
            cand.sousRang === ex.sousRang
        ) {
            return {
                conflictType: 'duplicate',
                duplicateIdx: i,
                duplicateRefId: ex.refId || buildRefIdFromSegments(ex.fab, ex.serie, ex.ref, ex.id, ex.rang, ex.sousRang),
                duplicateRang: ex.rang
            };
        }
    }

    if (hasSousRangCol && cand.rang) {
        for (let i = 0; i < state.tableRows.length; i++) {
            if (i === excludeRowIdx) continue;
            const ex = getRowKeySegments(state.tableRows[i], i);
            if (
                ex.rang &&
                cand.ref.toUpperCase() === ex.ref.toUpperCase() &&
                cand.id === ex.id &&
                cand.rang === ex.rang
            ) {
                if (!cand.sousRang && ex.sousRang) {
                    return {
                        conflictType: 'sousRangRequired',
                        duplicateIdx: i,
                        duplicateRefId: ex.refId || buildRefIdFromSegments(ex.fab, ex.serie, ex.ref, ex.id, ex.rang, ex.sousRang),
                        duplicateRang: ex.rang
                    };
                }
                if (cand.sousRang && !ex.sousRang) {
                    return {
                        conflictType: 'unsubrankedExists',
                        duplicateIdx: i,
                        duplicateRefId: ex.refId || buildRefIdFromSegments(ex.fab, ex.serie, ex.ref, ex.id, ex.rang, ex.sousRang),
                        duplicateRang: ex.rang
                    };
                }
            }
        }
    }

    return null;
}

function compareAlphaRang(a, b) {
    const ra = String(a || '').toUpperCase().trim();
    const rb = String(b || '').toUpperCase().trim();
    if (ra.length !== rb.length) return ra.length - rb.length;
    return ra.localeCompare(rb);
}

function suggestNextAvailableSousRangForSameRang(fabVal, serieVal, refVal, idVal, targetRang, excludeRowIdx, seedSousRang) {
    const rangUpper = String(targetRang || '').trim().toUpperCase();
    if (!rangUpper || !/^[A-Z]+$/.test(rangUpper)) return null;
    if (roleIdx('sousRang') < 0) return null;

    const baseFab = fabVal !== undefined ? fabVal : (state.tableRows.length ? tableCell(0, 'fabricant') : '');
    const baseSerie = serieVal !== undefined ? serieVal : (state.tableRows.length ? tableCell(0, 'serie') : '');

    const groupState = findGroupSubrangState(refVal, idVal, rangUpper, excludeRowIdx);
    const usedSousRangs = new Set(groupState.usedSousRangs);
    const usedRefKeys = new Set(groupState.usedRefKeys);

    const promoteRows = computeUnsubrankedPromotions(
        groupState.unsubrankedRows,
        usedSousRangs,
        usedRefKeys,
        baseFab,
        baseSerie,
        refVal,
        idVal,
        rangUpper
    );
    promoteRows.forEach(p => {
        usedSousRangs.add(p.toSousRang);
        if (p.toRefId) usedRefKeys.add(refKey(p.toRefId));
    });

    const seedNum = /^\d{2}$/.test(String(seedSousRang || ''))
        ? parseInt(seedSousRang, 10)
        : (promoteRows.length ? parseInt(promoteRows[promoteRows.length - 1].toSousRang, 10) : 0);

    const tryOrder = [];
    for (let n = seedNum + 1; n <= 99; n++) tryOrder.push(n);
    for (let n = 1; n <= seedNum; n++) tryOrder.push(n);

    for (const n of tryOrder) {
        const sr = String(n).padStart(2, '0');
        const candRefId = buildRefIdFromSegments(baseFab, baseSerie, refVal, idVal, rangUpper, sr);
        const k = candRefId ? refKey(candRefId) : '';
        if (!usedSousRangs.has(sr) && (!k || !usedRefKeys.has(k))) {
            return {
                suggestedRang: rangUpper,
                suggestedSousRang: sr,
                suggestedRefId: candRefId,
                promoteRows
            };
        }
    }
    return null;
}

function suggestNextAvailableRangForGroup(refVal, idVal, sousRangVal, excludeRowIdx, seedRang, fabVal, serieVal) {
    const refNorm = String(refVal || '').trim().toUpperCase();
    const idNorm = String(idVal || '').trim();
    const targetSousRang = String(sousRangVal || '').trim() || (roleIdx('sousRang') >= 0 ? '01' : '');

    const usedRefKeys = new Set();
    const usedRangsInGroup = new Set();
    let highestRang = '';

    for (let i = 0; i < state.tableRows.length; i++) {
        if (i === excludeRowIdx) continue;
        const ex = getRowKeySegments(state.tableRows[i], i);
        if (ex.refId) usedRefKeys.add(refKey(ex.refId));
        const sameGroup = (!refNorm || ex.ref.toUpperCase() === refNorm) && (!idNorm || ex.id === idNorm);
        if (sameGroup && ex.rang) {
            usedRangsInGroup.add(ex.rang);
            if (!highestRang || compareAlphaRang(ex.rang, highestRang) > 0) {
                highestRang = ex.rang;
            }
        }
    }

    (state.chronoSections || []).forEach(sec => {
        (sec.blocks || []).forEach(b => {
            (b.variants || []).forEach(v => {
                const r = extractVariantRefId(v.title) || plainCell(v.title);
                if (r) usedRefKeys.add(refKey(r));
            });
        });
    });

    const baseFab = fabVal !== undefined ? fabVal : (state.tableRows.length ? tableCell(0, 'fabricant') : '');
    const baseSerie = serieVal !== undefined ? serieVal : (state.tableRows.length ? tableCell(0, 'serie') : '');
    const seedUpper = seedRang ? String(seedRang).toUpperCase().trim() : '';
    let candRang = seedUpper
        ? incrementAlphaRang(seedUpper)
        : (highestRang ? incrementAlphaRang(highestRang) : 'A');
    if (!highestRang && !seedUpper && !usedRangsInGroup.has('A')) candRang = 'A';

    for (let step = 0; step < 200; step++) {
        const candRefId = buildRefIdFromSegments(baseFab, baseSerie, refVal, idVal, candRang, targetSousRang);
        const k = candRefId ? refKey(candRefId) : '';
        if (!usedRangsInGroup.has(candRang) && (!k || !usedRefKeys.has(k))) {
            return {
                suggestedRang: candRang,
                suggestedSousRang: targetSousRang,
                suggestedRefId: candRefId
            };
        }
        candRang = incrementAlphaRang(candRang);
    }

    return {
        suggestedRang: candRang,
        suggestedSousRang: targetSousRang,
        suggestedRefId: buildRefIdFromSegments(baseFab, baseSerie, refVal, idVal, candRang, targetSousRang)
    };
}

function parseAndValidateCustomRefId(rawInput, contextInfo, excludeRowIdx) {
    const raw = String(rawInput || '').trim();
    if (!raw) {
        return { ok: false, reason: 'Veuillez saisir un Réf. ID.' };
    }
    if (/\s/.test(raw)) {
        return { ok: false, reason: 'Format invalide : le Réf. ID ne doit pas contenir d\'espaces.' };
    }
    if (/[\[\]]/.test(raw)) {
        return { ok: false, reason: 'Format invalide : remplacez les crochets [ ] par des valeurs réelles.' };
    }
    const upper = raw.toUpperCase();
    if (/--/.test(upper) || /^-|-$/.test(upper)) {
        return { ok: false, reason: 'Format invalide : tiret mal placé ou double tiret "--" interdit.' };
    }

    const m = upper.match(/^([^-]+(?:-[^-]+)*)-(\d{2})([A-Z]+)(?:-(\d{2}))?$/);
    if (!m) {
        if (/^[^-]+(?:-[^-]+)*-\d([A-Z]+)(?:-\d{2})?$/.test(upper)) {
            return { ok: false, reason: 'Format invalide : l\'ID doit comporter exactement 2 chiffres (ex. : 01, 02).' };
        }
        if (/^[^-]+(?:-[^-]+)*-\d{2}(?:-\d{2})?$/.test(upper)) {
            return { ok: false, reason: 'Format invalide : le Rang en lettres majuscules est obligatoire après l\'ID (ex. : 01A-01).' };
        }
        if (/-\d{2}[A-Z]+-(?:\d|\d{3,}|[^0-9]+)$/.test(upper)) {
            return { ok: false, reason: 'Format invalide : le Sous-rang doit comporter exactement 2 chiffres (ex. : 01, 02).' };
        }
        return {
            ok: false,
            reason: 'Format invalide. Attendu : [FAB-][SÉRIE-]Réf.-ID(2 chiffres)Rang(lettres)[-SousRang(2 chiffres)], ex. : 100-02A-01'
        };
    }

    const headParts = m[1].split('-');
    if (headParts.length > 3) {
        return { ok: false, reason: 'Format invalide : trop de segments avant l\'ID (maximum : FAB-SÉRIE-Réf.).' };
    }

    const segId = m[2];
    const segRang = m[3];
    const segSousRang = m[4] || '';
    const ctxFab = String(contextInfo?.fab || '').trim();
    const ctxSerie = String(contextInfo?.serie || '').trim();
    const hasFab = roleIdx('fabricant') >= 0;
    const hasSerie = roleIdx('serie') >= 0;

    let segFab = ctxFab;
    let segSerie = ctxSerie;
    let segRef = '';
    let fabUnmerge = false;
    let serieUnmerge = false;

    if (headParts.length === 1) {
        segRef = headParts[0];
    } else if (headParts.length === 2) {
        const p0 = headParts[0];
        segRef = headParts[1];
        if (ctxFab && !ctxSerie) {
            if (!/^[A-Z0-9]{3}$/.test(p0)) {
                return { ok: false, reason: 'Format invalide : le code Fabricant doit comporter exactement 3 caractères alphanumériques.' };
            }
            if (p0 === ctxFab.slice(0, 3).toUpperCase()) {
                segFab = ctxFab;
            } else {
                segFab = p0;
                fabUnmerge = true;
            }
        } else if (ctxSerie && !ctxFab) {
            if (!/^[A-ZÀ-ÖØ-Þ0-9_]{1,8}$/.test(p0)) {
                return { ok: false, reason: 'Format invalide : le code Série doit comporter 1 à 8 caractères alphanumériques.' };
            }
            if (p0 === ctxSerie.slice(0, 8).toUpperCase()) {
                segSerie = ctxSerie;
            } else {
                segSerie = p0;
                serieUnmerge = true;
            }
        } else if (hasFab && /^[A-Z0-9]{3}$/.test(p0)) {
            segFab = (ctxFab && p0 === ctxFab.slice(0, 3).toUpperCase()) ? ctxFab : p0;
            fabUnmerge = !!(ctxFab && segFab !== ctxFab);
        } else if (hasSerie && /^[A-ZÀ-ÖØ-Þ0-9_]{1,8}$/.test(p0)) {
            segSerie = (ctxSerie && p0 === ctxSerie.slice(0, 8).toUpperCase()) ? ctxSerie : p0;
            serieUnmerge = !!(ctxSerie && segSerie !== ctxSerie);
        } else {
            return { ok: false, reason: 'Format invalide : préfixe Fabricant (3 car.) ou Série (max 8 car.) incorrect.' };
        }
    } else {
        const p0 = headParts[0];
        const p1 = headParts[1];
        segRef = headParts[2];
        if (!/^[A-Z0-9]{3}$/.test(p0)) {
            return { ok: false, reason: 'Format invalide : le code Fabricant doit comporter exactement 3 caractères alphanumériques.' };
        }
        if (!/^[A-ZÀ-ÖØ-Þ0-9_]{1,8}$/.test(p1)) {
            return { ok: false, reason: 'Format invalide : le code Série doit comporter 1 à 8 caractères alphanumériques.' };
        }
        segFab = (ctxFab && p0 === ctxFab.slice(0, 3).toUpperCase()) ? ctxFab : p0;
        segSerie = (ctxSerie && p1 === ctxSerie.slice(0, 8).toUpperCase()) ? ctxSerie : p1;
        fabUnmerge = !!(ctxFab && segFab !== ctxFab);
        serieUnmerge = !!(ctxSerie && segSerie !== ctxSerie);
    }

    if (!segRef || !/^[A-Z0-9_/]+$/.test(segRef)) {
        return { ok: false, reason: 'Format invalide : la Réf. doit contenir uniquement des lettres, chiffres, "_" ou "/".' };
    }

    const canonicalRefId = buildRefIdFromSegments(segFab, segSerie, segRef, segId, segRang, segSousRang);
    if (!canonicalRefId) {
        return { ok: false, reason: 'Format invalide pour la construction du Réf. ID.' };
    }

    const ck = refKey(canonicalRefId);
    for (let i = 0; i < state.tableRows.length; i++) {
        if (i === excludeRowIdx) continue;
        const ex = getRowKeySegments(state.tableRows[i], i);
        if (ex.refId && refKey(ex.refId) === ck) {
            return { ok: false, reason: `Intégrité : le Réf. ID « ${canonicalRefId} » existe déjà dans le tableau (ligne ${i + 1}).` };
        }
    }

    const excludeRowObj = (typeof excludeRowIdx === 'number' && excludeRowIdx >= 0) ? state.tableRows[excludeRowIdx] : null;
    for (const sec of (state.chronoSections || [])) {
        if (sec.flat) continue;
        for (const blk of (sec.blocks || [])) {
            for (const v of (blk.variants || [])) {
                if (excludeRowObj && variantLinkedRow.get(v) === excludeRowObj) continue;
                const vRef = extractVariantRefId(v.title) || plainCell(v.title);
                if (vRef && refKey(vRef) === ck) {
                    return { ok: false, reason: `Intégrité : le Réf. ID « ${canonicalRefId} » existe déjà dans la section ${inferSectionRefGroup(sec) || sec.title || ''}.` };
                }
            }
        }
    }

    let promoteRows = [];
    if (roleIdx('sousRang') >= 0) {
        const groupState = findGroupSubrangState(segRef, segId, segRang, excludeRowIdx);
        if (!segSousRang && groupState.subrankedRows.length > 0) {
            const exRef = groupState.subrankedRows[0].refId;
            const suggestEx = suggestNextAvailableSousRangForSameRang(segFab, segSerie, segRef, segId, segRang, excludeRowIdx, '01');
            return {
                ok: false,
                reason: `Incohérence logique : le rang ${segRang} (ID ${segId}) possède déjà le sous-rang ${exRef}. Un sous-rang est donc obligatoire` +
                    (suggestEx?.suggestedRefId ? ` (ex. : ${suggestEx.suggestedRefId})` : '') + '.'
            };
        }
        if (segSousRang && groupState.unsubrankedRows.length > 0) {
            const promos = computeUnsubrankedPromotions(
                groupState.unsubrankedRows,
                groupState.usedSousRangs,
                groupState.usedRefKeys,
                segFab,
                segSerie,
                segRef,
                segId,
                segRang
            );
            const collided = promos.find(p => p.toSousRang === segSousRang);
            if (collided) {
                const nextFree = suggestNextAvailableSousRangForSameRang(segFab, segSerie, segRef, segId, segRang, excludeRowIdx, segSousRang);
                return {
                    ok: false,
                    reason: `Incohérence logique : « ${collided.fromRefId} » existe déjà sans sous-rang (il correspond au sous-rang ${collided.toSousRang}). ` +
                        `Saisissez un autre sous-rang` + (nextFree?.suggestedRefId ? ` (ex. : ${nextFree.suggestedRefId})` : '') +
                        ` pour passer automatiquement ${collided.fromRefId} en ${collided.toRefId}.`
                };
            }
            promoteRows = promos;
        }
    }

    const groupKey = (segRef && segId) ? `${segRef}-${segId}` : (segRef || segId);
    const refGroup = `${groupKey}(x)`;
    const existingSecIdx = findSectionIndexByGroupKey(groupKey, -1);

    return {
        ok: true,
        parsed: {
            fab: segFab,
            serie: segSerie,
            ref: segRef,
            id: segId,
            rang: segRang,
            sousRang: segSousRang,
            fabUnmerge,
            serieUnmerge,
            canonicalRefId,
            groupKey,
            refGroup,
            existingSecIdx,
            sectionExists: existingSecIdx >= 0,
            promoteRows
        }
    };
}

function askRowIntegrityChoice(opts) {
    if (confirmResolver) {
        const r0 = confirmResolver;
        confirmResolver = null;
        r0(confirmCustomValidator ? { confirmed: false } : false);
    }
    resetConfirmCustomArea();

    const titleEl = document.getElementById('modal-confirm-title');
    const msgEl = document.getElementById('modal-confirm-msg');
    const customEl = document.getElementById('modal-confirm-custom');
    const cancelBtn = document.getElementById('modal-confirm-cancel');
    const okBtn = document.getElementById('modal-confirm-ok');
    const cardEl = document.getElementById('modal-confirm-card');

    if (cardEl) {
        cardEl.classList.remove('max-w-md');
        cardEl.classList.add('max-w-lg');
    }
    if (titleEl) titleEl.textContent = opts.title || 'Intégrité et ordre chronologique';
    if (msgEl) msgEl.innerHTML = opts.message || '';
    if (cancelBtn) cancelBtn.classList.remove('hidden');

    const getSectionStatusBadge = (refStr, segRef, segId) => {
        const gk = (segRef && segId) ? `${segRef}-${segId}` : '';
        if (!gk) return '';
        const secExists = findSectionIndexByGroupKey(gk, -1) >= 0;
        return secExists
            ? `<span class="text-[11px] text-emerald-700 font-medium">Section ${escapeHtml(gk)}(x) existante</span>`
            : `<span class="text-[11px] text-amber-700 font-medium">Nouvelle section ${escapeHtml(gk)}(x) créée auto</span>`;
    };

    const ctxRef = opts.contextInfo?.ref || '';
    const ctxId = opts.contextInfo?.id || '';
    const optionsList = [];

    if (opts.chronologicalExistingOption && opts.chronologicalExistingOption.suggestedRefId) {
        optionsList.push({
            mode: 'keepOrder',
            label: `Conserver ${opts.chronologicalExistingOption.suggestedRefId} et l'insérer dans l'ordre chronologique`,
            sub: getSectionStatusBadge(opts.chronologicalExistingOption.suggestedRefId, ctxRef, ctxId),
            btnText: `Insérer ${opts.chronologicalExistingOption.suggestedRefId}`,
            payload: { suggestion: opts.chronologicalExistingOption }
        });
    }
    if (opts.sousRangOption && opts.sousRangOption.suggestedRefId) {
        const promos = opts.sousRangOption.promoteRows || [];
        const promoNote = promos.length
            ? ` (passe ${promos.map(p => `${p.fromRefId} → ${p.toRefId}`).join(', ')})`
            : '';
        optionsList.push({
            mode: 'sousRang',
            label: `Créer le sous-rang ${opts.sousRangOption.suggestedSousRang} pour le même rang ${opts.sousRangOption.suggestedRang}${promoNote}`,
            sub: `<code class="font-mono font-semibold text-stone-800 bg-stone-100 px-1.5 py-0.5 rounded">${escapeHtml(opts.sousRangOption.suggestedRefId)}</code> · ` + getSectionStatusBadge(opts.sousRangOption.suggestedRefId, ctxRef, ctxId),
            btnText: `Créer ${opts.sousRangOption.suggestedRefId}`,
            payload: { suggestion: opts.sousRangOption }
        });
    }
    if (opts.nextRangOption && opts.nextRangOption.suggestedRefId) {
        optionsList.push({
            mode: 'nextRang',
            label: `Créer le rang suivant ${opts.nextRangOption.suggestedRang}`,
            sub: `<code class="font-mono font-semibold text-stone-800 bg-stone-100 px-1.5 py-0.5 rounded">${escapeHtml(opts.nextRangOption.suggestedRefId)}</code> · ` + getSectionStatusBadge(opts.nextRangOption.suggestedRefId, ctxRef, ctxId),
            btnText: `Créer ${opts.nextRangOption.suggestedRefId}`,
            payload: { suggestion: opts.nextRangOption }
        });
    }

    const defaultMode = optionsList.length ? optionsList[0].mode : 'custom';
    const examplePlaceholder = opts.customExample || opts.nextRangOption?.suggestedRefId || opts.sousRangOption?.suggestedRefId || '100-02A-01';

    let html = '';
    optionsList.forEach(opt => {
        const checked = opt.mode === defaultMode ? 'checked' : '';
        html += `
            <label class="flex items-start gap-2.5 p-3 rounded-xl border border-stone-200 hover:border-amber-400 hover:bg-amber-50/40 cursor-pointer transition">
                <input type="radio" name="modal-row-choice" value="${opt.mode}" ${checked} class="mt-0.5 accent-amber-600">
                <div class="flex-1 text-xs space-y-1">
                    <div class="font-semibold text-stone-800">${escapeHtml(opt.label)}</div>
                    <div class="text-stone-600">${opt.sub}</div>
                </div>
            </label>
        `;
    });

    html += `
        <div class="p-3 rounded-xl border border-stone-200 hover:border-amber-400 transition space-y-2" id="modal-custom-choice-box">
            <label class="flex items-start gap-2.5 cursor-pointer">
                <input type="radio" name="modal-row-choice" value="custom" ${defaultMode === 'custom' ? 'checked' : ''} class="mt-0.5 accent-amber-600">
                <div class="flex-1 text-xs">
                    <div class="font-semibold text-stone-800">Créer le Réf. ID de mon choix</div>
                    <div class="text-stone-500">Format vérifié puis inséré au bon endroit dans le tableau et sa section (créée si absente).</div>
                </div>
            </label>
            <div class="pl-6 space-y-1.5">
                <input id="modal-custom-refid" type="text" value="" placeholder="Ex : ${escapeAttr(examplePlaceholder)}" class="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white font-mono text-xs uppercase focus:ring-2 focus:ring-amber-400 focus:border-amber-500 outline-none">
                <div id="modal-custom-refid-feedback" class="text-[11px] text-stone-500 leading-snug">
                    Format attendu : [FAB-][SÉRIE-]Réf.-ID(2 chiffres)Rang(lettres)[-SousRang(2 chiffres)]
                </div>
            </div>
        </div>
    `;

    if (customEl) {
        customEl.innerHTML = html;
        customEl.classList.remove('hidden');
    }

    const getSelectedMode = () => {
        const radios = document.querySelectorAll('input[name="modal-row-choice"]');
        for (const r of radios) {
            if (r.checked) return r.value;
        }
        return defaultMode;
    };

    const selectMode = (mode) => {
        const radios = document.querySelectorAll('input[name="modal-row-choice"]');
        for (const r of radios) {
            r.checked = (r.value === mode);
        }
    };

    const customInput = document.getElementById('modal-custom-refid');
    const feedbackEl = document.getElementById('modal-custom-refid-feedback');

    const refreshCustomFeedbackAndOkBtn = () => {
        const mode = getSelectedMode();
        if (mode !== 'custom') {
            const found = optionsList.find(o => o.mode === mode);
            if (okBtn) {
                okBtn.disabled = false;
                okBtn.textContent = (found && found.btnText) ? found.btnText : 'Valider';
            }
            return null;
        }
        const rawVal = customInput ? customInput.value : '';
        const check = parseAndValidateCustomRefId(rawVal, opts.contextInfo, opts.excludeRowIdx);
        if (feedbackEl) {
            if (!rawVal.trim()) {
                feedbackEl.className = 'text-[11px] text-stone-500 leading-snug';
                feedbackEl.textContent = 'Format attendu : [FAB-][SÉRIE-]Réf.-ID(2 chiffres)Rang(lettres)[-SousRang(2 chiffres)]';
            } else if (!check.ok) {
                feedbackEl.className = 'text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1 leading-snug font-medium';
                feedbackEl.textContent = check.reason;
            } else {
                const p = check.parsed;
                const secNote = p.sectionExists
                    ? `Section ${p.refGroup} existante`
                    : `Nouvelle section ${p.refGroup} créée automatiquement`;
                const promoLine = (p.promoteRows && p.promoteRows.length)
                    ? `<br><span class="text-amber-800 font-medium">Cohérence : ${p.promoteRows.map(pr => `${escapeHtml(pr.fromRefId)} → ${escapeHtml(pr.toRefId)}`).join(', ')}</span>`
                    : '';
                feedbackEl.className = 'text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2 py-1 leading-snug';
                feedbackEl.innerHTML = `<strong>Format valide ✓</strong> · Réf. ID : <code>${escapeHtml(p.canonicalRefId)}</code><br>${escapeHtml(secNote)}${promoLine}`;
            }
        }
        if (okBtn) {
            okBtn.textContent = check.ok ? `Créer ${check.parsed.canonicalRefId}` : 'Valider le Réf. ID';
        }
        return check;
    };

    if (customEl) {
        customEl.querySelectorAll('input[name="modal-row-choice"]').forEach(radio => {
            radio.addEventListener('change', refreshCustomFeedbackAndOkBtn);
        });
    }
    if (customInput) {
        customInput.addEventListener('focus', () => {
            selectMode('custom');
            refreshCustomFeedbackAndOkBtn();
        });
        customInput.addEventListener('input', () => {
            selectMode('custom');
            refreshCustomFeedbackAndOkBtn();
        });
        customInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                resolveConfirm(true);
            }
        });
    }

    refreshCustomFeedbackAndOkBtn();
    if (defaultMode === 'custom' && customInput) {
        setTimeout(() => customInput.focus(), 30);
    }

    confirmCustomValidator = () => {
        const mode = getSelectedMode();
        if (mode === 'custom') {
            const check = parseAndValidateCustomRefId(customInput ? customInput.value : '', opts.contextInfo, opts.excludeRowIdx);
            if (!check.ok) {
                if (feedbackEl) {
                    feedbackEl.className = 'text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2 py-1 leading-snug font-medium';
                    feedbackEl.textContent = check.reason;
                }
                if (customInput) customInput.focus();
                return { valid: false };
            }
            return {
                valid: true,
                value: { confirmed: true, mode: 'custom', parsed: check.parsed }
            };
        }
        const found = optionsList.find(o => o.mode === mode);
        return {
            valid: true,
            value: {
                confirmed: true,
                mode,
                suggestion: found ? found.payload.suggestion : null
            }
        };
    };

    document.getElementById('modal-confirm').classList.remove('hidden');
    return new Promise(function(resolve) { confirmResolver = resolve; });
}

function findChronologicalInsertIndexForRefId(refIdStr) {
    let insertAt = state.tableRows.length;
    const cleanRef = plainCell(refIdStr || '');
    if (!cleanRef) return insertAt;
    for (let i = 0; i < state.tableRows.length; i++) {
        const rowRef = getRowKeySegments(state.tableRows[i], i).refId;
        if (rowRef && compareRefIdsAlpha(rowRef, cleanRef) > 0) {
            insertAt = i;
            break;
        }
    }
    return insertAt;
}

function applySuggestedRangToRow(row, suggestion, forceSousRang) {
    if (!row || !suggestion) return;
    const ciRang = roleIdx('rang');
    const ciSousRang = roleIdx('sousRang');
    const ciRefId = roleIdx('refId');
    if (ciRang >= 0 && suggestion.suggestedRang) {
        if (!row.cells[ciRang]) row.cells[ciRang] = { t: '', m: false };
        row.cells[ciRang].t = suggestion.suggestedRang;
        row.cells[ciRang].m = false;
    }
    if (ciSousRang >= 0 && suggestion.suggestedSousRang !== undefined) {
        if (!row.cells[ciSousRang]) row.cells[ciSousRang] = { t: '', m: false };
        if (forceSousRang || !plainCell(row.cells[ciSousRang].t)) {
            row.cells[ciSousRang].t = suggestion.suggestedSousRang;
        }
        row.cells[ciSousRang].m = false;
    }
    if (ciRefId >= 0 && suggestion.suggestedRefId) {
        if (!row.cells[ciRefId]) row.cells[ciRefId] = { t: '', m: false };
        row.cells[ciRefId].t = suggestion.suggestedRefId;
        row.cells[ciRefId].m = false;
        row._lastRefId = suggestion.suggestedRefId;
    }
}

function applyParsedCustomRefIdToRow(row, parsed) {
    if (!row || !parsed) return;
    const setSeg = (role, val, unmergeFlag) => {
        const ci = roleIdx(role);
        if (ci < 0) return;
        if (!row.cells[ci]) row.cells[ci] = { t: '', m: false };
        row.cells[ci].t = val || '';
        row.cells[ci].m = false;
        if (unmergeFlag) row.cells[ci]._manualUnmerge = true;
        else delete row.cells[ci]._manualUnmerge;
    };
    if (parsed.fab || parsed.fabUnmerge) setSeg('fabricant', parsed.fab, parsed.fabUnmerge);
    if (parsed.serie || parsed.serieUnmerge) setSeg('serie', parsed.serie, parsed.serieUnmerge);
    setSeg('ref', parsed.ref, false);
    setSeg('id', parsed.id, false);
    setSeg('rang', parsed.rang, false);
    setSeg('sousRang', parsed.sousRang, false);
    setSeg('refId', parsed.canonicalRefId, false);
    row._lastRefId = parsed.canonicalRefId;
}

function syncRowIntoChronoSections(rowIdx, oldRefIdToMove) {
    const rowObj = state.tableRows[rowIdx];
    if (!rowObj) return { secIdx: -1, createdSection: false };
    const seg = getRowKeySegments(rowObj, rowIdx);
    const refIdVal = seg.refId;
    if (!refIdVal) return { secIdx: -1, createdSection: false };

    const refGroupVal = buildSectionRefGroupFromRow(rowIdx) ||
        ((seg.ref && seg.id) ? `${seg.ref}-${seg.id}(x)` : (seg.id ? `${seg.id}(x)` : ''));
    const groupKey = refGroupVal.replace(/\(x\)$/i, '').trim();
    if (!groupKey) return { secIdx: -1, createdSection: false };

    const rawCond = tableCell(rowIdx, 'cond');
    const condVal = (rawCond && !isPlaceholderCellVal(rawCond) && !/\[Type de bo[îi]te\]|\[Code Bo[îi]te\]/i.test(rawCond)) ? rawCond : '';
    const rawDateCond = tableCell(rowIdx, 'dateCond');
    const dateCondVal = (rawDateCond && !isPlaceholderCellVal(rawDateCond)) ? rawDateCond : '';
    const rawDateProd = tableCell(rowIdx, 'date');
    const formattedProdDate = (rawDateProd && !isPlaceholderCellVal(rawDateProd)) ? formatProdDate(rawDateProd) : '';
    const groupRefVal = buildBlockGroupRefFromRow(rowIdx) || ('Réf. ID : ' + refGroupVal);

    const recapSubtitle = buildVariantRecapFromRow(rowIdx);
    const rawCouleur = tableCell(rowIdx, 'couleur');
    const subVal = recapSubtitle || (rawCouleur && !isPlaceholderCellVal(rawCouleur) && !/\[Couleur/i.test(rawCouleur) ? rawCouleur : '');

    let movedVar = null;
    const rkNew = refKey(refIdVal);
    const rkOld = oldRefIdToMove ? refKey(oldRefIdToMove) : '';

    for (const s of (state.chronoSections || [])) {
        if (s.flat) continue;
        for (const b of (s.blocks || [])) {
            const idx = (b.variants || []).findIndex(v => {
                if (variantLinkedRow.get(v) === rowObj) return true;
                const vRef = extractVariantRefId(v.title) || plainCell(v.title);
                if (!vRef) return false;
                const vk = refKey(vRef);
                return vk === rkNew || (rkOld && vk === rkOld);
            });
            if (idx >= 0) {
                const sGrp = inferSectionRefGroup(s).replace(/\(x\)$/i, '').trim().toLowerCase();
                if (sGrp === groupKey.toLowerCase()) {
                    const existingVar = b.variants[idx];
                    existingVar.title = 'Réf. ID : ' + refIdVal;
                    if (subVal || recapSubtitle) {
                        existingVar.subtitle = subVal;
                        const parsed = parseRecapSubtitleToColMap(subVal);
                        if (parsed.matched) variantRecapCols.set(existingVar, new Set(parsed.map.keys()));
                    }
                    variantLinkedRow.set(existingVar, rowObj);
                    sortSectionVariantsAlphabetically(s);
                    sortChronoSectionsLogically();
                    return { secIdx: state.chronoSections.indexOf(s), createdSection: false };
                }
                movedVar = b.variants.splice(idx, 1)[0];
                break;
            }
        }
        if (movedVar) break;
    }

    const variantObj = movedVar || {
        title: 'Réf. ID : ' + refIdVal,
        subtitle: subVal,
        galleries: [{ legend: '', paras: [], photos: [] }]
    };
    variantObj.title = 'Réf. ID : ' + refIdVal;
    if (subVal) {
        variantObj.subtitle = subVal;
        const parsed = parseRecapSubtitleToColMap(subVal);
        if (parsed.matched) variantRecapCols.set(variantObj, new Set(parsed.map.keys()));
    }
    variantLinkedRow.set(variantObj, rowObj);

    const targetSecIdx = findSectionIndexByGroupKey(groupKey, -1);
    if (targetSecIdx >= 0) {
        const sec = state.chronoSections[targetSecIdx];
        if (!sec.blocks || sec.blocks.length === 0) {
            sec.blocks = [{
                blockName: condVal || '',
                blockDates: dateCondVal || '',
                blockId: '',
                blockGroupRef: groupRefVal,
                blockGroupDate: formattedProdDate || '',
                variants: []
            }];
        }
        let targetBlk = null;
        if (condVal) {
            targetBlk = sec.blocks.find(b => plainCell(b.blockName) === condVal);
            if (!targetBlk) {
                const phBlk = sec.blocks.find(b => !b.blockName || /\[Code Bo[îi]te\]|\[Type de bo[îi]te\]/i.test(b.blockName));
                if (phBlk) {
                    phBlk.blockName = condVal;
                    if (dateCondVal) phBlk.blockDates = dateCondVal;
                    targetBlk = phBlk;
                } else {
                    targetBlk = {
                        blockName: condVal,
                        blockDates: dateCondVal || '',
                        blockId: '',
                        blockGroupRef: groupRefVal,
                        blockGroupDate: formattedProdDate || '',
                        variants: []
                    };
                    sec.blocks.push(targetBlk);
                }
            }
        } else {
            targetBlk = sec.blocks[0];
        }
        targetBlk.variants.push(variantObj);
        sortSectionVariantsAlphabetically(sec);
        const sortedIdx = targetBlk.variants.indexOf(variantObj);
        if (sortedIdx >= 0) variantInsertPos.set(targetBlk, sortedIdx + 1);
        sortChronoSectionsLogically();
        return { secIdx: state.chronoSections.indexOf(sec), createdSection: false };
    }

    const flatStyle = (state.chronoSections || []).some(s => s && s.flat);
    const secTitle = seg.ref
        ? `Réf. ${seg.ref} : ${condVal || seg.id || groupKey}`
        : (refGroupVal || groupKey);
    const newSec = {
        id: chapSlug(groupKey),
        refGroup: refGroupVal,
        prodDate: formattedProdDate || '',
        title: secTitle,
        dateBadge: dateCondVal || '',
        flat: flatStyle,
        noCard: false,
        blocks: [{
            blockName: condVal || '',
            blockDates: dateCondVal || '',
            blockId: '',
            blockGroupRef: groupRefVal,
            blockGroupDate: formattedProdDate || '',
            variants: [variantObj]
        }]
    };
    variantInsertPos.set(newSec.blocks[0], 1);
    state.chronoSections.push(newSec);
    sortChronoSectionsLogically();
    return { secIdx: state.chronoSections.indexOf(newSec), createdSection: true };
}

function insertRowObjectAtLogicalIndex(rowObj, targetAt, syncToSections) {
    const at = Math.max(0, Math.min(targetAt, state.tableRows.length));
    if (at === 0) {
        clearRowMerges(rowObj);
    }
    state.tableRows.splice(at, 0, rowObj);
    if (at + 1 < state.tableRows.length) {
        clearRowMerges(state.tableRows[at + 1]);
    }
    clearRowMerges(state.tableRows[0]);
    applyAutoTableMerges();
    recalcAllRefIds(true);
    sortTableRowsByRefId(true);
    syncTitleVehicleFromFirstRow();
    const finalIdx = state.tableRows.indexOf(rowObj);
    let secRes = { secIdx: -1, createdSection: false };
    if (syncToSections !== false && finalIdx >= 0) {
        secRes = syncRowIntoChronoSections(finalIdx);
    }
    insertPosition = Math.min((finalIdx >= 0 ? finalIdx : at) + 1, state.tableRows.length);
    renderTableEditor();
    if (syncToSections !== false) renderChronoSections();
    refreshInsertPositionUI();
    histCheck('');
    return { finalIdx: finalIdx >= 0 ? finalIdx : at, createdSection: secRes.createdSection, secIdx: secRes.secIdx };
}

function confirmInsertAtPosition() {
    return insertTableRowAt(insertPosition);
}

function insertAtAndAdvance(idx) {
    return insertTableRowAt(idx);
}

function addTableRow() {
    return insertTableRowAt(state.tableRows.length);
}

function clearRowMerges(row) { if (row && row.cells) row.cells.forEach(c => { c.m = false; }); }

function findNearestRowContextIdx(at) {
    const n = state.tableRows.length;
    if (n === 0) return -1;
    const preferred = at === 0 ? 0 : Math.min(at - 1, n - 1);
    const hasKeyInfo = (idx) => {
        const seg = getRowKeySegments(state.tableRows[idx], idx);
        return !!(seg.ref || seg.id || seg.rang || seg.refId);
    };
    if (hasKeyInfo(preferred)) return preferred;
    for (let i = preferred - 1; i >= 0; i--) {
        if (hasKeyInfo(i)) return i;
    }
    for (let i = preferred + 1; i < n; i++) {
        if (hasKeyInfo(i)) return i;
    }
    return preferred;
}

function insertTableRowAt(index, opts) {
    opts = opts || {};
    const at = Math.max(0, Math.min(index, state.tableRows.length));

    if (!opts.skipGuard) {
        if (state.tableRows.length > 0) {
            const anchorIdx = findNearestRowContextIdx(at);
            const anchorInfo = getRowKeySegments(state.tableRows[anchorIdx], anchorIdx);
            const row0Info = getRowKeySegments(state.tableRows[0], 0);
            const baseFab = anchorInfo.fab || row0Info.fab || '';
            const baseSerie = anchorInfo.serie || row0Info.serie || '';
            const baseRef = anchorInfo.ref || row0Info.ref || '';
            const baseId = anchorInfo.id || row0Info.id || '';
            const baseRang = anchorInfo.rang || 'A';
            const baseSousRang = anchorInfo.sousRang || '01';
            const nextRangInitialSousRang = roleIdx('sousRang') >= 0 ? '01' : '';

            const sousRangOpt = suggestNextAvailableSousRangForSameRang(
                baseFab, baseSerie, baseRef, baseId, baseRang, -1, baseSousRang
            );
            const nextRangOpt = suggestNextAvailableRangForGroup(
                baseRef, baseId, nextRangInitialSousRang, -1, baseRang, baseFab, baseSerie
            );

            const isUpstream = (at === 0);
            const anchorRefDisplay = anchorInfo.refId || ('ligne ' + (anchorIdx + 1));
            const title = isUpstream ? 'Insertion en amont impossible' : 'Créer et insérer une ligne';
            const msg = isUpstream
                ? `Mathématiquement, il ne peut pas exister de ligne en amont de <strong>${escapeHtml(row0Info.refId || 'la première ligne')}</strong>` +
                  (row0Info.rang ? ` (rang <strong>${escapeHtml(row0Info.rang)}</strong>)` : '') + `.<br><br>` +
                  `Choisissez comment créer la nouvelle ligne au bon endroit dans le tableau et la section :`
                : `Insertion à la position ${at} (après <strong>${escapeHtml(anchorRefDisplay)}</strong>` +
                  (anchorInfo.rang ? `, rang <strong>${escapeHtml(anchorInfo.rang)}</strong>` : '') + `).<br><br>` +
                  `Choisissez un sous-rang inexistant pour le même rang, le rang suivant inexistant, ou un Réf. ID de votre choix :`;

            return askRowIntegrityChoice({
                title,
                message: msg,
                sousRangOption: sousRangOpt,
                nextRangOption: nextRangOpt,
                contextInfo: {
                    fab: baseFab,
                    serie: baseSerie,
                    ref: baseRef,
                    id: baseId,
                    rang: baseRang,
                    sousRang: baseSousRang
                },
                excludeRowIdx: -1,
                customExample: nextRangOpt?.suggestedRefId || sousRangOpt?.suggestedRefId || ''
            }).then(function(choice) {
                if (!choice || !choice.confirmed) {
                    showToast('Insertion annulée.');
                    return false;
                }
                const anchorVeh = tableCell(anchorIdx, 'vehicule') || tableCell(0, 'vehicule');
                const newRow = {
                    cells: state.tableCols.map((col) => {
                        const role = colRole(col.label);
                        let val = '';
                        if (role === 'fabricant') val = baseFab;
                        else if (role === 'serie') val = baseSerie;
                        else if (role === 'ref') val = baseRef;
                        else if (role === 'id') val = baseId;
                        else if (role === 'vehicule') val = anchorVeh;
                        return { t: val, m: false };
                    }),
                    trAttr: '',
                    _lastRefId: ''
                };
                if (choice.mode === 'custom' && choice.parsed) {
                    applyUnsubrankedPromotions(choice.parsed.promoteRows);
                    applyParsedCustomRefIdToRow(newRow, choice.parsed);
                } else if (choice.suggestion) {
                    applyUnsubrankedPromotions(choice.suggestion.promoteRows);
                    applySuggestedRangToRow(newRow, choice.suggestion, true);
                }
                const targetRefId = getRowKeySegments(newRow).refId;
                const targetAt = findChronologicalInsertIndexForRefId(targetRefId);
                const res = insertRowObjectAtLogicalIndex(newRow, targetAt, true);
                const secNote = res.createdSection ? ' et nouvelle section créée' : ' et ajoutée à la section';
                showToast(`Ligne ${targetRefId} créée dans l'ordre chronologique${secNote}.`);
                return true;
            });
        }

        // Tableau vide : permettre de créer la première ligne via un Réf. ID vérifié et créer la section associée
        const emptyCtx = { fab: '', serie: '', ref: '', id: '', rang: '', sousRang: '' };
        return askRowIntegrityChoice({
            title: 'Créer la première ligne',
            message: 'Saisissez le Réf. ID de votre choix pour cette nouvelle ligne. Son format sera vérifié avant insertion dans le tableau et création de sa section :',
            sousRangOption: null,
            nextRangOption: null,
            contextInfo: emptyCtx,
            excludeRowIdx: -1,
            customExample: 'SOL-100-100-01A-01'
        }).then(function(choice) {
            if (!choice || !choice.confirmed || !choice.parsed) {
                showToast('Insertion annulée.');
                return false;
            }
            const newRow = {
                cells: state.tableCols.map(() => ({ t: '', m: false })),
                trAttr: '',
                _lastRefId: ''
            };
            applyParsedCustomRefIdToRow(newRow, choice.parsed);
            const targetRefId = getRowKeySegments(newRow).refId;
            const res = insertRowObjectAtLogicalIndex(newRow, 0, true);
            const secNote = res.createdSection ? ' et nouvelle section créée' : ' et ajoutée à la section';
            showToast(`Ligne ${targetRefId} créée${secNote}.`);
            return true;
        });
    }

    const newRow = { cells: state.tableCols.map(() => ({ t: '', m: false })), trAttr: '' };

    state.tableRows.splice(at, 0, newRow);

    if (at + 1 < state.tableRows.length) {
        clearRowMerges(state.tableRows[at + 1]);
    }

    clearRowMerges(state.tableRows[0]);
    applyAutoTableMerges();

    insertPosition = Math.min(at + 1, state.tableRows.length);

    recalcAllRefIds(true);
    renderTableEditor();
    refreshInsertPositionUI();

    setTimeout(() => {
        const idCi = Math.max(0, roleIdx('refId'));
        let currentNormal = 0;
        const allTrs = document.querySelectorAll('#table-editor-body tr');
        for (const tr of allTrs) {
            if (tr.classList.contains('insert-row-separator') || tr.classList.contains('row-clipboard-banner')) continue;
            if (currentNormal === at) {
                const inp = tr.querySelector(`td:nth-child(${idCi + 2}) input, td:nth-child(${idCi + 2}) textarea`);
                if (inp) inp.focus();
                break;
            }
            currentNormal++;
        }
    }, 30);
    return Promise.resolve(true);
}

function copyTableRow(idx) {
    const src = state.tableRows[idx];
    if (!src) return;
    const clone = JSON.parse(JSON.stringify(src));
    state.tableCols.forEach((col, ci) => {
        if (clone.cells[ci] && clone.cells[ci].m) {
            let p = idx;
            while (p > 0 && state.tableRows[p]?.cells[ci]?.m) p--;
            clone.cells[ci].t = state.tableRows[p]?.cells[ci]?.t || clone.cells[ci].t || '';
            clone.cells[ci].m = false;
        }
    });
    rowClipboard = clone;
    renderTableEditor();
    showToast('Ligne copiée. Choisissez la position puis cliquez sur « ▶ Coller ici ».');
}

function cancelPaste() {
    rowClipboard = null;
    renderTableEditor();
}

function pasteTableRowAtPosition() {
    if (!rowClipboard) return Promise.resolve(false);

    const at = Math.max(0, Math.min(insertPosition, state.tableRows.length));
    const copy = JSON.parse(JSON.stringify(rowClipboard));
    clearRowMerges(copy);

    if (state.tableRows.length > 0) {
        const cand = getRowKeySegments(copy);
        const conflict = findRowIntegrityConflict(copy, -1);
        const isUpstreamBeforeFirst = (at === 0);
        const row0Info = getRowKeySegments(state.tableRows[0], 0);
        const prevRef = at > 0 ? getRowKeySegments(state.tableRows[at - 1], at - 1).refId : '';
        const nextRef = at < state.tableRows.length ? getRowKeySegments(state.tableRows[at], at).refId : '';
        const isOutOfOrder = !!cand.refId && (
            (prevRef && compareRefIdsAlpha(cand.refId, prevRef) < 0) ||
            (nextRef && compareRefIdsAlpha(cand.refId, nextRef) > 0)
        );

        if (conflict || isUpstreamBeforeFirst || isOutOfOrder) {
            const baseRef = cand.ref || row0Info.ref;
            const baseId = cand.id || row0Info.id;
            const baseFab = cand.fab || row0Info.fab;
            const baseSerie = cand.serie || row0Info.serie;
            const baseRang = cand.rang || row0Info.rang || 'A';
            const baseSousRang = cand.sousRang || row0Info.sousRang || '01';

            const nextRangInitialSousRang = roleIdx('sousRang') >= 0 ? '01' : '';
            const sousRangOpt = suggestNextAvailableSousRangForSameRang(
                baseFab, baseSerie, baseRef, baseId, baseRang, -1, baseSousRang
            );
            const nextRangOpt = suggestNextAvailableRangForGroup(
                baseRef, baseId, nextRangInitialSousRang, -1, baseRang, baseFab, baseSerie
            );

            const keepOrderOpt = (!conflict && cand.refId)
                ? { suggestedRang: cand.rang, suggestedSousRang: cand.sousRang, suggestedRefId: cand.refId }
                : null;

            let title = 'Problème d\'intégrité des données';
            let msg = '';

            if (isUpstreamBeforeFirst && conflict) {
                title = 'Intégrité et ordre chronologique';
                msg = `Impossible d'insérer cette ligne avant la première ligne (<strong>${escapeHtml(row0Info.refId || 'ligne 1')}</strong>` +
                    (row0Info.rang ? `, rang <strong>${escapeHtml(row0Info.rang)}</strong>` : '') + `).<br>` +
                    `De plus, problème d'intégrité : le rang <strong>${escapeHtml(cand.rang || conflict.duplicateRang || '?')}</strong> ` +
                    `(<strong>${escapeHtml(conflict.duplicateRefId)}</strong>) existe déjà dans le tableau.<br><br>` +
                    `Choisissez le sous-rang, le rang suivant ou un Réf. ID personnalisé :`;
            } else if (conflict && conflict.conflictType === 'sousRangRequired') {
                title = 'Incohérence logique (sous-rang obligatoire)';
                msg = `Une ligne avec sous-rang (<strong>${escapeHtml(conflict.duplicateRefId)}</strong>) existe déjà pour le rang <strong>${escapeHtml(cand.rang || conflict.duplicateRang || '?')}</strong>. ` +
                    `Une ligne sans sous-rang ne peut pas coexister avec un sous-rang.<br><br>` +
                    `Choisissez le sous-rang, le rang suivant ou un Réf. ID personnalisé :`;
            } else if (conflict && conflict.conflictType === 'unsubrankedExists') {
                title = 'Incohérence logique (ligne sans sous-rang existante)';
                msg = `La ligne <strong>${escapeHtml(conflict.duplicateRefId)}</strong> existe déjà sans sous-rang pour le rang <strong>${escapeHtml(cand.rang || conflict.duplicateRang || '?')}</strong>.<br><br>` +
                    `Choisissez de passer la ligne existante en sous-rang 01 et créer le suivant, de passer au rang suivant ou de saisir un Réf. ID personnalisé :`;
            } else if (conflict) {
                title = 'Problème d\'intégrité des données';
                msg = `Le rang <strong>${escapeHtml(cand.rang || conflict.duplicateRang || '?')}</strong> ` +
                    `(<strong>${escapeHtml(conflict.duplicateRefId)}</strong>) existe déjà dans le tableau.<br><br>` +
                    `Choisissez le sous-rang, le rang suivant ou un Réf. ID personnalisé :`;
            } else if (isUpstreamBeforeFirst) {
                title = 'Insertion en amont impossible';
                msg = `Mathématiquement, il ne peut pas exister de ligne en amont de <strong>${escapeHtml(row0Info.refId || 'la première ligne')}</strong>` +
                    (row0Info.rang ? ` (rang <strong>${escapeHtml(row0Info.rang)}</strong>)` : '') + `.<br><br>` +
                    `Choisissez comment insérer cette ligne dans l'ordre chronologique :`;
            } else {
                title = 'Ordre chronologique';
                msg = `La ligne <strong>${escapeHtml(cand.refId)}</strong> (rang <strong>${escapeHtml(cand.rang)}</strong>) à la position ${at} ne respecte pas l'ordre chronologique.<br><br>` +
                    `Choisissez comment l'insérer au bon endroit :`;
            }

            return askRowIntegrityChoice({
                title,
                message: msg,
                chronologicalExistingOption: keepOrderOpt,
                sousRangOption: sousRangOpt,
                nextRangOption: nextRangOpt,
                contextInfo: { fab: baseFab, serie: baseSerie, ref: baseRef, id: baseId, rang: baseRang, sousRang: baseSousRang },
                excludeRowIdx: -1,
                customExample: nextRangOpt?.suggestedRefId || sousRangOpt?.suggestedRefId || cand.refId
            }).then(function(choice) {
                if (!choice || !choice.confirmed) {
                    showToast('Collage annulé pour préserver l\'intégrité des données.');
                    return false;
                }
                if (choice.mode === 'custom' && choice.parsed) {
                    applyUnsubrankedPromotions(choice.parsed.promoteRows);
                    applyParsedCustomRefIdToRow(copy, choice.parsed);
                } else if (choice.mode !== 'keepOrder' && choice.suggestion) {
                    applyUnsubrankedPromotions(choice.suggestion.promoteRows);
                    applySuggestedRangToRow(copy, choice.suggestion, true);
                }
                const targetRefId = getRowKeySegments(copy).refId;
                const targetAt = findChronologicalInsertIndexForRefId(targetRefId);
                const res = insertRowObjectAtLogicalIndex(copy, targetAt, true);
                const secNote = res.createdSection ? ' et nouvelle section créée' : ' et ajoutée à la section';
                showToast(`Ligne ${targetRefId} collée dans l'ordre chronologique${secNote}.`);
                return true;
            });
        }
    }

    const targetRef = getRowKeySegments(copy).refId;
    const res = insertRowObjectAtLogicalIndex(copy, at, true);
    const secNote = res.createdSection ? ' (nouvelle section créée)' : '';
    showToast(`Ligne ${targetRef || ''} collée à la position ${res.finalIdx}${secNote}.`);
    return Promise.resolve(true);
}

function pasteAtExact(idx) {
    if (!rowClipboard) return Promise.resolve(false);
    insertPosition = idx;
    return pasteTableRowAtPosition();
}

function toggleRowMerge(idx, ci) {
    const cell = state.tableRows[idx].cells[ci];
    if (!cell) return;
    const oldValue = cell.t;
    cell.m = !cell.m;
    if (cell.m) delete cell._manualUnmerge;
    else cell._manualUnmerge = true;

    // Trouver le début de la chaîne fusionnée (la cellule maître au-dessus)
    let masterIdx = idx;
    while (masterIdx > 0 && state.tableRows[masterIdx].cells[ci] && state.tableRows[masterIdx].cells[ci].m) {
        masterIdx--;
    }

    // Si on vient de fusionner, propager le texte de la cellule maître vers le bas
    if (cell.m) {
        updateMergedCells(masterIdx, ci, state.tableRows[masterIdx].cells[ci].t);
    }

    recalcAllRefIds(true);
    renderTableEditor();
    syncTableToSections(masterIdx, ci, oldValue);
}

function moveTableRow(idx, dir) {
    const target = idx + dir;
    if (target < 0 || target >= state.tableRows.length) return;
    const movingRef = getRowKeySegments(state.tableRows[idx], idx).refId;
    const targetRef = getRowKeySegments(state.tableRows[target], target).refId;
    if (dir < 0 && target === 0 && movingRef && targetRef && compareRefIdsAlpha(movingRef, targetRef) > 0) {
        const msg = `La ligne <strong>${escapeHtml(movingRef)}</strong> ne peut pas être placée avant <strong>${escapeHtml(targetRef)}</strong> dans l'ordre chronologique.`;
        showAlertPopup('Ordre chronologique', msg, 'Compris');
        return;
    }
    const temp = state.tableRows[idx];
    state.tableRows[idx] = state.tableRows[target];
    state.tableRows[target] = temp;
    clearRowMerges(state.tableRows[0]);
    applyAutoTableMerges();
    recalcAllRefIds(true);
    syncTitleVehicleFromFirstRow();
    renderTableEditor();
}

function deleteTableRow(idx) {
    state.tableRows.splice(idx, 1);
    if (state.tableRows.length > 0) {
        clearRowMerges(state.tableRows[0]);
        applyAutoTableMerges();
    }
    if (insertPosition > state.tableRows.length) insertPosition = state.tableRows.length;
    recalcAllRefIds(true);
    syncTitleVehicleFromFirstRow();
    renderTableEditor();
}

function sortTableRowsByRefId(silent) {
    if (state.tableRows.length <= 1) {
        if (!silent) showToast('Le tableau ne contient pas assez de lignes à trier.');
        return false;
    }
    const ciRefId = roleIdx('refId');
    if (ciRefId < 0) {
        if (!silent) showToast('Colonne « Réf. ID » introuvable dans le tableau.');
        return false;
    }

    const nRows = state.tableRows.length;
    const nCols = state.tableCols.length;
    const resolved = Array.from({ length: nRows }, () => Array(nCols).fill(''));
    const groupRoot = Array.from({ length: nRows }, () => Array(nCols).fill(0));
    const wasMerged = Array.from({ length: nRows }, () => Array(nCols).fill(false));

    for (let r = 0; r < nRows; r++) {
        for (let ci = 0; ci < nCols; ci++) {
            const cell = cellOf(r, ci);
            wasMerged[r][ci] = !!cell.m;
            let p = r;
            while (p > 0 && cellOf(p, ci).m) p--;
            groupRoot[r][ci] = p;
            resolved[r][ci] = cellOf(p, ci).t || '';
        }
    }

    const items = state.tableRows.map((row, idx) => ({
        row,
        idx,
        ref: plainCell(resolved[idx][ciRefId]) || (hasAutoRefIdFormula() ? computeRowRefId(idx) : '')
    }));

    items.sort((a, b) => {
        if (!a.ref && !b.ref) return a.idx - b.idx;
        if (!a.ref) return 1;
        if (!b.ref) return -1;
        const cmp = compareRefIdsAlpha(a.ref, b.ref);
        return cmp !== 0 ? cmp : (a.idx - b.idx);
    });

    const orderChanged = items.some((it, newIdx) => it.idx !== newIdx);
    if (!orderChanged) {
        const mergeChanged = applyAutoTableMerges();
        if (mergeChanged) renderTableEditor();
        if (!silent) showToast('Le tableau est déjà trié par ordre croissant de Réf. ID.');
        return mergeChanged;
    }

    state.tableRows = items.map(it => it.row);
    state.tableRows.forEach((row, newIdx) => {
        const origIdx = items[newIdx].idx;
        for (let ci = 0; ci < nCols; ci++) {
            const c = row.cells[ci];
            if (!c) continue;
            c.t = resolved[origIdx][ci];
            if (newIdx === 0) {
                c.m = false;
            } else {
                const prevOrigIdx = items[newIdx - 1].idx;
                c.m = wasMerged[origIdx][ci] && groupRoot[prevOrigIdx][ci] === groupRoot[origIdx][ci];
            }
        }
    });

    applyAutoTableMerges();
    syncTitleVehicleFromFirstRow();
    renderTableEditor();
    if (!silent) showToast('Lignes du tableau triées par ordre croissant de Réf. ID.');
    return true;
}

// --- Rendu Sections Chronologiques & Galeries Photos ---
function renderChronoSections() {
    const container = document.getElementById('chrono-sections-list');
    const sidebarLinks = document.getElementById('sidebar-chrono-links');
    container.innerHTML = '';
    sidebarLinks.innerHTML = '';

    if (state.chronoSections.length === 0) {
        container.innerHTML = '<div class="bg-white rounded-2xl border border-stone-200 p-6 text-center text-xs text-stone-400 italic">Aucune section chronologique. Cliquez sur « + Nouvelle Section ».</div>';
        return;
    }

    state.chronoSections.forEach((sec, secIdx) => {
        const flat = !!sec.flat;
        const link = document.createElement('button');
        link.id = `sidebar-sec-link-${secIdx}`;
        link.className = 'w-full text-left px-2 py-1.5 rounded-lg text-stone-600 hover:bg-amber-100/70 hover:text-amber-900 truncate block transition';
        link.textContent = inferSectionRefGroup(sec) || sec.title || `Section ${secIdx + 1}`;
        link.onclick = () => scrollToSection(`chrono-card-${secIdx}`);
        sidebarLinks.appendChild(link);

        const secCard = document.createElement('div');
        secCard.id = `chrono-card-${secIdx}`;
        secCard.className = 'bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden';

        let blocksHTML = '';
        sec.blocks.forEach((blk, blkIdx) => {
            let variantsHTML = '';
            const insPos = getVariantInsertPos(blk);
            const varSepHTML = (pos) => {
                const isTarget = (insPos === pos && blk.variants.length > 0);
                return `<div class="flex items-center justify-center py-0.5">
                    <button type="button" onclick="addVariant(${secIdx},${blkIdx},${pos})" class="text-[11px] px-2.5 py-0.5 rounded-md border border-dashed transition ${isTarget ? 'text-emerald-800 bg-emerald-50 border-emerald-300 font-semibold' : 'text-stone-400 hover:text-emerald-800 hover:bg-emerald-50 border-transparent hover:border-emerald-300'}" title="Insérer une nouvelle Réf. ID (variante) à la position ${pos}">＋ insérer une Réf. ID (variante) ici</button>
                </div>`;
            };
            if (!flat && blk.variants.length > 0) variantsHTML += varSepHTML(0);
            blk.variants.forEach((v, varIdx) => {
                let galleriesHTML = '';
                                        v.galleries.forEach((gal, galIdx) => {
                    let photosHTML = '';
                    gal.photos.forEach((ph, phIdx) => {
                        const hasImg = ph.src && ph.src.trim() !== '';
                        photosHTML += `
                            <div class="group relative bg-stone-50 border ${hasImg ? 'border-stone-200' : 'border-dashed border-amber-400 bg-amber-50/40'} rounded-xl p-2 flex flex-col gap-1.5 w-44 shrink-0">
                                <div class="relative w-full h-24 rounded-lg overflow-hidden bg-stone-200 flex items-center justify-center">
                                    ${hasImg 
                                        ? `<img src="${escapeAttr(ph.src)}" class="w-full h-full object-cover" onerror="this.src='https://placehold.co/160x120/e7e5e4/78716c?text=Image+introuvable'">` 
                                        : `<span class="text-[11px] text-amber-700 font-medium text-center px-2">Emplacement photo vide</span>`
                                    }
                                    <div class="absolute top-1 right-1 flex gap-1 opacity-90">
                                        ${phIdx > 0 ? `<button type="button" onclick="movePhoto(${secIdx},${blkIdx},${varIdx},${galIdx},${phIdx},-1)" class="w-6 h-6 rounded-md bg-stone-900/75 text-white text-xs hover:bg-stone-900" title="Déplacer à gauche">‹</button>` : ''}
                                        ${phIdx < gal.photos.length - 1 ? `<button type="button" onclick="movePhoto(${secIdx},${blkIdx},${varIdx},${galIdx},${phIdx},1)" class="w-6 h-6 rounded-md bg-stone-900/75 text-white text-xs hover:bg-stone-900" title="Déplacer à droite">›</button>` : ''}
                                        <button type="button" onclick="deletePhoto(${secIdx},${blkIdx},${varIdx},${galIdx},${phIdx})" class="w-6 h-6 rounded-md bg-red-600/90 text-white text-xs hover:bg-red-700" title="Supprimer cette photo">✕</button>
                                    </div>
                                    <span class="absolute bottom-1 left-1 bg-black/60 text-white text-[10px] px-1.5 rounded">${phIdx + 1}</span>
                                </div>
                                <input type="text" placeholder="URL image (https://...)" value="${escapeAttr(ph.src)}" oninput="state.chronoSections[${secIdx}].blocks[${blkIdx}].variants[${varIdx}].galleries[${galIdx}].photos[${phIdx}].src = this.value" onchange="renderChronoSections()" class="w-full text-[11px] font-mono px-2 py-1 rounded border border-stone-300 bg-white focus:ring-1 focus:ring-amber-500 outline-none" title="Lien direct de l'image">
                                <input type="text" placeholder="Légende diaporama" value="${escapeAttr(ph.caption)}" oninput="state.chronoSections[${secIdx}].blocks[${blkIdx}].variants[${varIdx}].galleries[${galIdx}].photos[${phIdx}].caption = this.value" class="w-full text-[11px] px-2 py-1 rounded border border-stone-200 bg-stone-100 text-stone-700 focus:bg-white outline-none" title="Légende affichée dans le diaporama">
                            </div>
                        `;
                    });

                    if (!gal.paras) gal.paras = [];
                    const gpath = `state.chronoSections[${secIdx}].blocks[${blkIdx}].variants[${varIdx}].galleries[${galIdx}]`;
                    const isLastGal = galIdx === v.galleries.length - 1;
                    const parasHTML = flatParasEditor(gpath, gal.paras, 'paras', secIdx, blkIdx, varIdx, galIdx, '+ Paragraphe');
                    const parasAfterHTML = (flat && isLastGal) ? flatParasEditor(gpath, gal.parasAfter || [], 'parasAfter', secIdx, blkIdx, varIdx, galIdx, '+ Paragraphe après les photos') : '';
                    galleriesHTML += `
                        <div class="mt-3 pt-3 border-t border-stone-100">
                            ${parasHTML}
                            <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
                                <div class="flex items-center gap-2 flex-1 min-w-[200px]">
                                    ${flat ? `<span class="text-xs font-semibold text-stone-500">Photos (${gal.photos.length}) :</span>` : `<span class="text-xs font-semibold text-stone-500">${galIdx === 0 ? 'Galerie' : 'Sous-galerie'} (${gal.photos.length} photos) :</span>
                                    <input type="text" placeholder="Sous-titre galerie optionnel (ex: Détail du socle)" value="${escapeAttr(gal.legend)}" oninput="state.chronoSections[${secIdx}].blocks[${blkIdx}].variants[${varIdx}].galleries[${galIdx}].legend = this.value" class="text-xs italic max-w-xs px-2.5 py-1 rounded-lg border border-stone-200 bg-stone-50 flex-1">`}
                                </div>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    <button type="button" onclick="applyAutoCaptions(${secIdx},${blkIdx},${varIdx},${galIdx})" title="Remplace les légendes des photos de cette ${galIdx > 0 ? 'sous-galerie' : 'galerie'} par : Réf. - Réf. ID - Véhicule" class="text-xs bg-white hover:bg-amber-50 text-amber-800 border border-amber-600 font-medium px-3 py-1.5 rounded-lg transition flex items-center gap-1">
                                        <span>🏷️ Nommage des légendes photos</span>
                                    </button>
                                    <button type="button" onclick="openPhotoModal(${secIdx},${blkIdx},${varIdx},${galIdx})" class="text-xs bg-amber-600 hover:bg-amber-500 text-white font-medium px-3 py-1.5 rounded-lg shadow-xs transition flex items-center gap-1">
                                        <span>+ Ajouter des photos (URL)</span>
                                    </button>
                                    ${galIdx > 0 ? `<button type="button" onclick="deleteGallery(${secIdx},${blkIdx},${varIdx},${galIdx})" class="text-xs text-red-600 hover:bg-red-50 px-2 py-1.5 rounded-lg">Suppr. sous-galerie</button>` : ''}
                                </div>
                            </div>
                            <div class="flex flex-wrap gap-3 pb-2">
                                ${photosHTML || '<p class="text-xs text-stone-400 italic py-2">Aucune photo dans cette galerie. Cliquez sur "+ Ajouter des photos".</p>'}
                            </div>
                            ${parasAfterHTML}
                        </div>
                    `;
                });


                variantsHTML += flat ? galleriesHTML : `
                    <div class="bg-stone-50/70 rounded-xl p-4 border border-stone-200 space-y-2">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="flex flex-wrap items-center gap-2 flex-1">
                                <input id="var-title-${secIdx}-${blkIdx}-${varIdx}" type="text" value="${escapeAttr(v.title)}" placeholder="Ex: Réf. ID : 46-01A" data-fh-path="state.chronoSections[${secIdx}].blocks[${blkIdx}].variants[${varIdx}].title" onfocus="beginVariantTitleEdit(${secIdx},${blkIdx},${varIdx})" oninput="updateVariantTitleReciprocal(${secIdx},${blkIdx},${varIdx},this.value)" onchange="commitVariantTitleChange(${secIdx},${blkIdx},${varIdx})" class="px-3 py-1.5 rounded-lg border border-stone-300 font-bold text-sm text-stone-900 bg-white w-64">
                            </div>
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="moveVariant(${secIdx},${blkIdx},${varIdx},-1)" ${varIdx === 0 ? 'disabled' : ''} class="px-2 py-1.5 rounded-lg bg-stone-200 hover:bg-stone-300 disabled:opacity-30 text-xs font-bold" title="Monter cette variante">↑</button>
                                <button type="button" onclick="moveVariant(${secIdx},${blkIdx},${varIdx},1)" ${varIdx === blk.variants.length - 1 ? 'disabled' : ''} class="px-2 py-1.5 rounded-lg bg-stone-200 hover:bg-stone-300 disabled:opacity-30 text-xs font-bold" title="Descendre cette variante">↓</button>
                                <button type="button" onclick="addSubGallery(${secIdx},${blkIdx},${varIdx})" class="text-xs bg-stone-200 hover:bg-stone-300 text-stone-700 px-2.5 py-1.5 rounded-lg font-medium" title="Ajouter une galerie secondaire (ex: Détail du socle)">+ Sous-galerie</button>
                                <button type="button" onclick="deleteVariant(${secIdx},${blkIdx},${varIdx})" class="text-xs bg-red-50 hover:bg-red-100 text-red-600 px-2.5 py-1.5 rounded-lg font-medium">Supprimer</button>
                            </div>
                        </div>
                        <div class="flex flex-wrap items-center gap-2 bg-[#fef9c3] border border-[#e5d88b] rounded-lg px-2.5 py-1.5">
                            <input id="var-sub-${secIdx}-${blkIdx}-${varIdx}" type="text" value="${escapeAttr(stripOuterParens(v.subtitle))}" placeholder="Ex: couleur : bleu - châssis : noir - phares : diamant" data-fh-path="state.chronoSections[${secIdx}].blocks[${blkIdx}].variants[${varIdx}].subtitle" oninput="updateVariantSubtitleReciprocal(${secIdx},${blkIdx},${varIdx},this.value,false)" onchange="updateVariantSubtitleReciprocal(${secIdx},${blkIdx},${varIdx},this.value,true)" class="px-2.5 py-1 rounded-md border border-[#e5d88b] text-sm text-stone-800 bg-[#fefce8] flex-1 min-w-[240px]">
                            <button type="button" onclick="refreshVariantRecap(${secIdx},${blkIdx},${varIdx})" title="Remplir ce champ avec le récapitulatif des cellules renseignées du tableau" class="px-2 py-1 rounded-md bg-white/80 hover:bg-amber-100 border border-[#e5d88b] text-stone-700 hover:text-amber-900 text-xs font-medium shrink-0">↻ Récap</button>
                        </div>
                        ${galleriesHTML}
                    </div>
                    ${varSepHTML(varIdx + 1)}
                `;
            });

            blocksHTML += flat ? `
            <div class="rounded-xl border border-stone-200 bg-white p-3 mb-3">
                <div class="flex flex-wrap items-center gap-2 mb-2">
                    <input type="text" placeholder="En-tête en gras (ex: BOÎTE AGE D'OR TYPE I)" value="${escapeAttr(blk.blockName)}" data-fh-path="state.chronoSections[${secIdx}].blocks[${blkIdx}].blockName" oninput="updateBlockNameReciprocal(${secIdx},${blkIdx},this.value)" title="Texte en gras de l'en-tête" class="text-sm font-semibold px-2.5 py-1 rounded-lg border border-stone-300 flex-1 min-w-[12rem]">
                    <input type="text" placeholder="Pastille ID (ex: ID : BAOT-I(x))" value="${escapeAttr(blk.blockId || '')}" oninput="state.chronoSections[${secIdx}].blocks[${blkIdx}].blockId = this.value" title="Pastille « box-id » : utilisée pour l'aperçu photo au survol des Réf. ID" class="text-xs font-mono px-2.5 py-1 rounded-lg border border-stone-300 w-48">
                    <input type="text" placeholder="Dates" value="${escapeAttr(blk.blockDates || '')}" data-fh-path="state.chronoSections[${secIdx}].blocks[${blkIdx}].blockDates" oninput="updateBlockDatesReciprocal(${secIdx},${blkIdx},this.value)" title="Pastille de dates" class="text-xs px-2.5 py-1 rounded-lg border border-stone-300 w-44">
                    ${sec.blocks.length > 1 ? `<button type="button" onclick="deleteBlock(${secIdx},${blkIdx})" class="text-xs text-red-600 hover:bg-red-50 px-2 py-1.5 rounded-lg">Suppr. bloc</button>` : ''}
                </div>
                ${variantsHTML}
            </div>` : `
                <div class="border border-amber-200/80 rounded-2xl p-4 bg-[#fffdfa] space-y-4">
                    <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dashed border-stone-200">
                        <div class="flex flex-wrap items-center gap-2">
                            <span class="text-xs font-bold text-amber-800 bg-amber-100 px-2 py-1 rounded-md">Type boîte</span>
                            <input type="text" value="${escapeAttr(blk.blockName)}" placeholder="Ex: BAOT-IVa" data-fh-path="state.chronoSections[${secIdx}].blocks[${blkIdx}].blockName" oninput="updateBlockNameReciprocal(${secIdx},${blkIdx},this.value)" class="px-2.5 py-1 rounded-lg border border-stone-300 font-bold text-sm w-60">
                            <input type="text" value="${escapeAttr(blk.blockDates)}" placeholder="Ex: 06-1976 / 08-1978" data-fh-path="state.chronoSections[${secIdx}].blocks[${blkIdx}].blockDates" oninput="updateBlockDatesReciprocal(${secIdx},${blkIdx},this.value)" title="Dates de conditionnement (synchronisé avec DATE COND)" class="px-2.5 py-1 rounded-lg border border-stone-300 text-xs w-48">
                        </div>
                        <div class="flex flex-wrap items-center gap-2">
                            <div class="inline-flex items-center gap-1 bg-stone-100 border border-stone-200 rounded-lg px-1.5 py-1 text-xs text-stone-700" title="Position d'insertion pour '+ Ajouter une Réf. ID (variante)' (0 = tout en haut)">
                                <button type="button" onclick="moveVariantInsertPos(${secIdx},${blkIdx},-1)" ${insPos <= 0 ? 'disabled' : ''} class="px-1.5 py-0.5 rounded bg-white border border-stone-300 hover:bg-stone-200 disabled:opacity-30 font-bold text-[10px]" title="Monter la position d'insertion">▲</button>
                                <span class="px-1 whitespace-nowrap">Pos. <strong class="text-emerald-700">${insPos}</strong><span class="text-stone-400">/${blk.variants.length}</span></span>
                                <button type="button" onclick="moveVariantInsertPos(${secIdx},${blkIdx},1)" ${insPos >= blk.variants.length ? 'disabled' : ''} class="px-1.5 py-0.5 rounded bg-white border border-stone-300 hover:bg-stone-200 disabled:opacity-30 font-bold text-[10px]" title="Descendre la position d'insertion">▼</button>
                            </div>
                            <button type="button" onclick="addVariant(${secIdx},${blkIdx})" class="text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold px-3 py-1.5 rounded-lg shadow-xs transition">
                                + Ajouter une Réf. ID (variante)
                            </button>
                            ${sec.blocks.length > 1 ? `<button type="button" onclick="deleteBlock(${secIdx},${blkIdx})" class="text-xs text-red-600 hover:bg-red-50 px-2 py-1.5 rounded-lg">Suppr. bloc</button>` : ''}
                        </div>
                    </div>
                    <div class="space-y-1.5">
                        ${variantsHTML}
                    </div>
                </div>
            `;
        });

        const distinctMetas = flat ? [] : getDistinctGroupMetasInSection(sec);
        secCard.innerHTML = `
            <div class="bg-stone-800 text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div class="flex flex-wrap items-center gap-2.5 flex-1">
                    <span class="bg-amber-600 text-white text-xs font-bold px-2.5 py-1 rounded-lg">SECTION ${secIdx + 1}</span>
                    <input id="sec-refgrp-${secIdx}" type="text" value="${escapeAttr(inferSectionRefGroup(sec))}" placeholder="Ex: 100-01(x)" title="Identifiant de section au format Réf.-ID(x)" data-fh-path="state.chronoSections[${secIdx}].refGroup" oninput="updateSectionRefGroup(${secIdx}, this.value)" onchange="commitSectionRefGroupChange(${secIdx})" class="bg-stone-700 text-amber-300 border border-stone-600 rounded-lg px-2.5 py-1 text-xs font-mono font-semibold w-40 focus:ring-2 focus:ring-amber-400 outline-none">
                    <input id="sec-proddate-${secIdx}" type="text" value="${escapeAttr(inferSectionProdDate(sec))}" placeholder="Ex: (12-1976 / 08-1978)" title="Dates de production (synchronisé avec DATE PROD)" data-fh-path="state.chronoSections[${secIdx}].prodDate" oninput="updateSectionProdDate(${secIdx}, this.value)" class="bg-stone-700 text-amber-200 border border-stone-600 rounded-lg px-2.5 py-1 text-xs w-48 focus:ring-2 focus:ring-amber-400 outline-none">
                    ${sec._src !== undefined && srcNonFaithful.has(sec._src) ? '<span class="text-[11px] text-amber-300 font-semibold" title="La structure de ce chapitre dans le fichier d\'origine est particulière : elle reste intacte tant que vous ne le modifiez pas, mais sera normalisée dès que vous le modifiez.">⚠ structure particulière</span>' : ''}
                </div>
                <div class="flex flex-wrap items-center gap-1.5">
                    ${distinctMetas.length > 1 ? `<button type="button" onclick="separateSectionByIds(${secIdx})" title="Plusieurs ID détectés dans ce conteneur (${escapeAttr(distinctMetas.map(g => g.refGroup).join(', '))}). Cliquez pour créer un conteneur distinct par ID." class="text-xs bg-amber-500 hover:bg-amber-400 text-stone-950 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1">⚠ Séparer par ID (${distinctMetas.length})</button>` : ''}
                    ${!flat ? `<button type="button" onclick="sortSectionByRefId(${secIdx})" title="Trier les variantes de cette section par ordre croissant de Réf. ID" class="text-xs bg-stone-700 hover:bg-stone-600 text-amber-200 border border-stone-600 px-3 py-1.5 rounded-lg font-medium flex items-center gap-1"><span>⇅</span> Trier Réf. ID</button>` : ''}
                    <button type="button" onclick="addVariantBlock(${secIdx})" class="text-xs bg-stone-700 hover:bg-stone-600 text-amber-200 border border-stone-600 px-3 py-1.5 rounded-lg font-medium">${flat ? '+ Bloc' : '+ Sous-boîte'}</button>
                    <button type="button" onclick="moveChronoSection(${secIdx}, -1)" ${secIdx === 0 ? 'disabled' : ''} class="p-1.5 rounded-lg bg-stone-700 hover:bg-stone-600 disabled:opacity-30" title="Monter la section">↑</button>
                    <button type="button" onclick="moveChronoSection(${secIdx}, 1)" ${secIdx === state.chronoSections.length - 1 ? 'disabled' : ''} class="p-1.5 rounded-lg bg-stone-700 hover:bg-stone-600 disabled:opacity-30" title="Descendre la section">↓</button>
                    <button type="button" onclick="deleteChronoSection(${secIdx})" class="p-1.5 rounded-lg bg-red-900/70 hover:bg-red-700 text-red-200 ml-1" title="Supprimer cette section">✕</button>
                </div>
            </div>
            <div class="p-5 space-y-5">
                ${blocksHTML}
            </div>
        `;
        container.appendChild(secCard);
    });
}

function addChronoSection() {
    state.chronoSections.push({
        title: '',
        dateBadge: '',
        blocks: [{
            blockName: '',
            blockDates: '',
            blockGroupRef: '',
            blockGroupDate: '',
            variants: [{
                title: '',
                subtitle: '',
                hadVariantRecap: true,
                galleries: [{ legend: '', photos: [] }]
            }]
        }]
    });
    renderChronoSections();
    showToast('Nouvelle section chronologique ajoutée.');
}

function moveChronoSection(idx, dir) {
    const target = idx + dir;
    if (target < 0 || target >= state.chronoSections.length) return;
    const tmp = state.chronoSections[idx];
    state.chronoSections[idx] = state.chronoSections[target];
    state.chronoSections[target] = tmp;
    renderChronoSections();
}

function deleteChronoSection(idx) {
    state.chronoSections.splice(idx, 1);
    renderChronoSections();
}

// Éditeur de paragraphes d'un bloc simple (texte HTML libre) ; `key` = 'paras' (avant les photos) ou 'parasAfter' (après)
function flatParasEditor(gp, list, key, si, bi, vi, gi, addLabel) {
    return `<div class="${key === 'paras' ? 'mb-2' : 'mt-2'} space-y-1.5">` + list.map((pp, k) => `
        <div class="flex items-start gap-2">
            <span class="text-[10px] font-semibold text-stone-400 mt-2 w-5 shrink-0">${key === 'paras' ? '¶' : '↓¶'}${k + 1}</span>
            <textarea rows="${Math.min(8, Math.max(2, Math.ceil(pp.t.length / 120)))}" placeholder="Paragraphe (HTML autorisé : &lt;strong&gt;…)" oninput="${gp}.${key}[${k}].t = this.value" class="flex-1 text-sm px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white">${escapeHtml(pp.t)}</textarea>
            <button type="button" onclick="deleteFlatPara(${si},${bi},${vi},${gi},${k},'${key}')" class="text-red-500 hover:bg-red-50 rounded p-1 mt-1" title="Supprimer ce paragraphe">✕</button>
        </div>`).join('') + `
        <button type="button" onclick="addFlatPara(${si},${bi},${vi},${gi},'${key}')" class="text-xs bg-stone-100 hover:bg-stone-200 text-stone-700 px-2.5 py-1 rounded-lg">${addLabel}</button>
    </div>`;
}
function addFlatPara(si, bi, vi, gi, key) {
    key = key || 'paras';
    const g = state.chronoSections[si].blocks[bi].variants[vi].galleries[gi];
    if (!g[key]) g[key] = [];
    g[key].push({ t: '', a: '' });
    renderChronoSections();
}
function deleteFlatPara(si, bi, vi, gi, k, key) {
    state.chronoSections[si].blocks[bi].variants[vi].galleries[gi][key || 'paras'].splice(k, 1);
    renderChronoSections();
}
function addVariantBlock(secIdx) {
    const sec = state.chronoSections[secIdx];
    const secRefGrp = inferSectionRefGroup(sec);
    const inheritedGroupRef = secRefGrp ? (/^R[ée]f\.?\s*ID\s*:/i.test(secRefGrp) ? secRefGrp : ('Réf. ID : ' + secRefGrp)) : '';
    const inheritedProdDate = inferSectionProdDate(sec);
    if (sec.flat) {
        sec.blocks.push({ blockName: '', blockDates: '', blockId: '', blockGroupRef: inheritedGroupRef, blockGroupDate: inheritedProdDate,
            variants: [{ title: '', subtitle: '', hadVariantRecap: false, galleries: [{ legend: '', paras: [], photos: [] }] }] });
        renderChronoSections();
        return;
    }
    sec.blocks.push({
        blockName: '',
        blockDates: '',
        blockGroupRef: inheritedGroupRef,
        blockGroupDate: inheritedProdDate,
        variants: [{
            title: '',
            subtitle: '',
            hadVariantRecap: true,
            galleries: [{ legend: '', photos: [] }]
        }]
    });
    renderChronoSections();
}

function deleteBlock(secIdx, blkIdx) {
    state.chronoSections[secIdx].blocks.splice(blkIdx, 1);
    renderChronoSections();
}

function incrementAlphaRang(code) {
    const chars = String(code || 'A').toUpperCase().split('');
    let i = chars.length - 1;
    while (i >= 0) {
        if (chars[i] < 'Z') {
            chars[i] = String.fromCharCode(chars[i].charCodeAt(0) + 1);
            return chars.join('');
        }
        chars[i] = 'A';
        i--;
    }
    return 'A' + chars.join('');
}

const variantInsertPos = new WeakMap();

function getVariantInsertPos(blk) {
    if (!blk || !blk.variants) return 0;
    const len = blk.variants.length;
    if (!variantInsertPos.has(blk)) return len;
    return Math.max(0, Math.min(variantInsertPos.get(blk), len));
}

function moveVariantInsertPos(secIdx, blkIdx, dir) {
    const blk = state.chronoSections[secIdx]?.blocks[blkIdx];
    if (!blk) return;
    const cur = getVariantInsertPos(blk);
    const next = Math.max(0, Math.min(cur + dir, blk.variants.length));
    variantInsertPos.set(blk, next);
    renderChronoSections();
}

function moveVariant(secIdx, blkIdx, varIdx, dir) {
    const blk = state.chronoSections[secIdx]?.blocks[blkIdx];
    if (!blk || !blk.variants) return;
    const target = varIdx + dir;
    if (target < 0 || target >= blk.variants.length) return;
    const tmp = blk.variants[varIdx];
    blk.variants[varIdx] = blk.variants[target];
    blk.variants[target] = tmp;
    renderChronoSections();
}

function nextVariantTitleForBlock(sec, blk, insertAt) {
    const usedKeys = new Set();
    (sec.blocks || []).forEach(b => (b.variants || []).forEach(v => {
        const r = extractVariantRefId(v.title) || plainCell(v.title);
        if (r) usedKeys.add(refKey(r));
    }));

    let baseRef = '';
    const pos = (typeof insertAt === 'number') ? insertAt : (blk.variants ? blk.variants.length : 0);
    if (blk.variants && pos > 0) {
        for (let i = Math.min(pos - 1, blk.variants.length - 1); i >= 0; i--) {
            const r = extractVariantRefId(blk.variants[i].title) || plainCell(blk.variants[i].title);
            if (r) { baseRef = r; break; }
        }
    }
    if (!baseRef) {
        const searchLists = [blk.variants || []];
        (sec.blocks || []).forEach(b => { if (b !== blk) searchLists.push(b.variants || []); });
        for (const list of searchLists) {
            for (let i = list.length - 1; i >= 0; i--) {
                const r = extractVariantRefId(list[i].title) || plainCell(list[i].title);
                if (r) { baseRef = r; break; }
            }
            if (baseRef) break;
        }
    }

    if (baseRef) {
        const mRang = baseRef.match(/^(.*-\d{2})([A-Z]+)(-\d{2})?$/i);
        if (mRang) {
            const prefix = mRang[1];
            let rang = mRang[2].toUpperCase();
            const suffix = mRang[3] ? '-01' : '';
            for (let step = 0; step < 100; step++) {
                rang = incrementAlphaRang(rang);
                const cand = prefix + rang + suffix;
                if (!usedKeys.has(refKey(cand))) return 'Réf. ID : ' + cand;
            }
        }
        const mLetters = baseRef.match(/^(.*\d)([A-Z]{1,3})$/i);
        if (mLetters) {
            const prefix = mLetters[1];
            let rang = mLetters[2].toUpperCase();
            for (let step = 0; step < 100; step++) {
                rang = incrementAlphaRang(rang);
                const cand = prefix + rang;
                if (!usedKeys.has(refKey(cand))) return 'Réf. ID : ' + cand;
            }
        }
        const mNum = baseRef.match(/^(.*?)(\d+)$/);
        if (mNum) {
            const prefix = mNum[1];
            const width = mNum[2].length;
            let num = parseInt(mNum[2], 10);
            for (let step = 0; step < 100; step++) {
                num++;
                const cand = prefix + String(num).padStart(width, '0');
                if (!usedKeys.has(refKey(cand))) return 'Réf. ID : ' + cand;
            }
        }
    }

    const secGrp = inferSectionRefGroup(sec).replace(/\(x\)$/i, '').trim();
    if (secGrp) {
        let rang = 'A';
        for (let step = 0; step < 100; step++) {
            const cand = secGrp + rang + '-01';
            if (!usedKeys.has(refKey(cand))) return 'Réf. ID : ' + cand;
            rang = incrementAlphaRang(rang);
        }
    }
    return '';
}

function insertLogicalTableRowForVariant(sec, blk, refIdStr) {
    const cleanRefId = plainCell(refIdStr || '');
    if (!cleanRefId || !state.tableCols.length) return -1;

    const ciRefId = roleIdx('refId');
    if (ciRefId >= 0) {
        const kNew = refKey(cleanRefId);
        const alreadyExists = state.tableRows.some((r, i) => refKey(plainCell(cellOf(i, ciRefId).t)) === kNew);
        if (alreadyExists) return -1;
    }

    const secRows = findMatchingTableRowsForSection(sec);
    const tplIdx = secRows.length > 0 ? secRows[0] : (state.tableRows.length > 0 ? 0 : -1);

    let segFab = tplIdx >= 0 ? tableCell(tplIdx, 'fabricant') : '';
    let segSerie = tplIdx >= 0 ? tableCell(tplIdx, 'serie') : '';
    let segRef = '';
    let segId = '';
    let segRang = '';
    let segSousRang = '';

    const mFull = cleanRefId.match(/^(.*?)-(\d{2})([A-Z]+)(?:-(\d{2}))?$/i);
    if (mFull) {
        const head = mFull[1];
        segId = mFull[2];
        segRang = mFull[3].toUpperCase();
        segSousRang = mFull[4] || '';
        const parts = head.split('-').filter(Boolean);
        const hasFab = roleIdx('fabricant') >= 0;
        const hasSerie = roleIdx('serie') >= 0;
        if (parts.length >= 3 && hasFab && hasSerie) {
            segFab = (segFab && segFab.slice(0, 3).toUpperCase() === parts[0].toUpperCase()) ? segFab : parts[0];
            segSerie = (segSerie && segSerie.slice(0, 8).toUpperCase() === parts[1].toUpperCase()) ? segSerie : parts[1];
            segRef = parts.slice(2).join('-');
        } else if (parts.length === 2 && hasFab && (!hasSerie || (segFab && !segSerie) || (segFab && segFab.slice(0, 3).toUpperCase() === parts[0].toUpperCase()))) {
            segFab = (segFab && segFab.slice(0, 3).toUpperCase() === parts[0].toUpperCase()) ? segFab : parts[0];
            segRef = parts[1];
        } else if (parts.length === 2 && hasSerie && (!hasFab || (segSerie && !segFab) || (segSerie && segSerie.slice(0, 8).toUpperCase() === parts[0].toUpperCase()))) {
            segSerie = (segSerie && segSerie.slice(0, 8).toUpperCase() === parts[0].toUpperCase()) ? segSerie : parts[0];
            segRef = parts[1];
        } else {
            segRef = head;
        }
    } else {
        const mShort = cleanRefId.match(/^(.*\d)([A-Z]{1,3})$/i);
        const secGrp = inferSectionRefGroup(sec).replace(/\(x\)$/i, '').trim();
        if (secGrp && secGrp.includes('-')) {
            const sp = secGrp.split('-');
            segId = sp.pop();
            segRef = sp.join('-');
        }
        if (mShort) segRang = mShort[2].toUpperCase();
    }

    const rawProd = inferSectionProdDate(sec).replace(/^\((.*)\)$/, '$1').trim();
    const ciCond = roleIdx('cond');
    let rawTplCond = '';
    if (tplIdx >= 0 && ciCond >= 0) {
        let cRow = tplIdx;
        while (cRow > 0 && cellOf(cRow, ciCond).m) cRow--;
        rawTplCond = cellOf(cRow, ciCond).t || '';
    }
    const blkCondPlain = plainCell(blk.blockName || '');
    const condVal = (blkCondPlain && blkCondPlain !== plainCell(rawTplCond))
        ? blkCondPlain
        : (rawTplCond || blkCondPlain);

    const dateCondVal = plainCell(blk.blockDates || '') || (tplIdx >= 0 ? tableCell(tplIdx, 'dateCond') : '');
    const vehVal = tplIdx >= 0 ? tableCell(tplIdx, 'vehicule') : '';
    const dateProdVal = rawProd || (tplIdx >= 0 ? tableCell(tplIdx, 'date') : '');

    const getCellAttrForNewRow = (ci) => {
        let a = '';
        if (tplIdx >= 0) {
            let r = tplIdx;
            while (r > 0 && cellOf(r, ci).m) r--;
            const cAttr = state.tableRows[r]?.cells[ci]?.a;
            if (cAttr) a = cAttr;
        }
        if (!a && state.tableCols[ci]?.td) a = state.tableCols[ci].td;
        if (!a) a = ' class="center"';
        if (/class="([^"]*)"/i.test(a)) {
            a = a.replace(/class="([^"]*)"/i, (m, cls) => /\bcenter\b/i.test(cls) ? m : `class="${cls.trim()} center"`);
        } else {
            a += ' class="center"';
        }
        return a;
    };

    const newRow = {
        cells: state.tableCols.map((col, ci) => {
            const role = colRole(col.label);
            let val = '';
            if (role === 'fabricant') val = segFab;
            else if (role === 'serie') val = segSerie;
            else if (role === 'ref') val = segRef || (tplIdx >= 0 ? tableCell(tplIdx, 'ref') : '');
            else if (role === 'id') val = segId || (tplIdx >= 0 ? tableCell(tplIdx, 'id') : '');
            else if (role === 'rang') val = segRang;
            else if (role === 'sousRang') val = segSousRang;
            else if (role === 'refId') val = cleanRefId;
            else if (role === 'cond') val = condVal;
            else if (role === 'dateCond') val = dateCondVal;
            else if (role === 'vehicule') val = vehVal;
            else if (role === 'date') val = dateProdVal;
            return { t: val, m: false, a: getCellAttrForNewRow(ci) };
        }),
        trAttr: '',
        _lastRefId: cleanRefId
    };

    let insertAt = state.tableRows.length;
    if (ciRefId >= 0) {
        for (let i = 0; i < state.tableRows.length; i++) {
            const rowRef = plainCell(cellOf(i, ciRefId).t);
            if (rowRef && compareRefIdsAlpha(rowRef, cleanRefId) > 0) {
                insertAt = i;
                break;
            }
        }
    }

    if (insertAt < state.tableRows.length) {
        const nextRow = state.tableRows[insertAt];
        state.tableCols.forEach((col, ci) => {
            if (nextRow.cells[ci] && nextRow.cells[ci].m) {
                let p = insertAt - 1;
                while (p > 0 && state.tableRows[p].cells[ci] && state.tableRows[p].cells[ci].m) p--;
                if (p >= 0 && state.tableRows[p].cells[ci]) {
                    nextRow.cells[ci].t = state.tableRows[p].cells[ci].t;
                }
                nextRow.cells[ci].m = false;
            }
        });
    }

    state.tableRows.splice(insertAt, 0, newRow);
    clearRowMerges(state.tableRows[0]);
    applyAutoTableMerges();
    recalcAllRefIds(true);
    return insertAt;
}

function computeBetweenVariantCandidate(sec, blk, pos) {
    const prevVar = blk.variants[pos - 1];
    const nextVar = blk.variants[pos];
    const prevRef = prevVar ? (extractVariantRefId(prevVar.title) || plainCell(prevVar.title)) : '';
    const nextRef = nextVar ? (extractVariantRefId(nextVar.title) || plainCell(nextVar.title)) : '';
    if (!prevRef) return { ok: true, title: nextVariantTitleForBlock(sec, blk, pos) };

    let m = prevRef.match(/^(.*-\d{2})([A-Z]+)(?:-(\d{2}))?$/i);
    if (!m) m = prevRef.match(/^(.*?\d)([A-Z]+)(?:-(\d{2}))?$/i);
    if (!m) return { ok: true, title: nextVariantTitleForBlock(sec, blk, pos) };

    const prefix = m[1];
    const rang = m[2].toUpperCase();
    const curSousRang = m[3];
    let candRef = '';

    let promotePrevRef = null;
    if (curSousRang) {
        const nextNum = parseInt(curSousRang, 10) + 1;
        if (nextNum > 99) {
            return {
                ok: false,
                reason: `Impossible d'insérer une variante entre <strong>${escapeHtml(prevRef)}</strong> et <strong>${escapeHtml(nextRef || '...')}</strong> : le sous-rang maximum (<strong>99</strong>) est déjà atteint.`
            };
        }
        candRef = prefix + rang + '-' + String(nextNum).padStart(2, '0');
    } else {
        // La variante du dessus n'a pas de sous-rang : on la passe en -01 et on crée -02 pour éviter d'avoir à la fois B et B-01
        const promotedRef = prefix + rang + '-01';
        promotePrevRef = { prevVar, fromRef: prevRef, toRef: promotedRef };
        candRef = prefix + rang + '-02';
    }

    const candKey = refKey(candRef);
    const existsBelow = blk.variants.slice(pos).some(v => {
        const r = extractVariantRefId(v.title) || plainCell(v.title);
        return r && refKey(r) === candKey;
    });
    if (existsBelow) {
        return {
            ok: false,
            reason: `Impossible d'insérer une variante entre <strong>${escapeHtml(prevRef)}</strong> et <strong>${escapeHtml(nextRef || '...')}</strong> : la référence <strong>${escapeHtml(candRef)}</strong> existe déjà en dessous.`
        };
    }

    const existsInSec = (sec.blocks || []).some(b => (b.variants || []).some(v => {
        const r = extractVariantRefId(v.title) || plainCell(v.title);
        return r && refKey(r) === candKey;
    }));
    const ciRefId = roleIdx('refId');
    const existsInTable = ciRefId >= 0 && state.tableRows.some((r, i) => refKey(plainCell(cellOf(i, ciRefId).t)) === candKey);
    if (existsInSec || existsInTable) {
        return {
            ok: false,
            reason: `Impossible d'insérer la variante <strong>${escapeHtml(candRef)}</strong> : cette référence existe déjà dans la fiche.`
        };
    }

    return { ok: true, title: 'Réf. ID : ' + candRef, promotePrevRef };
}

function addVariant(secIdx, blkIdx, atIdx) {
    const sec = state.chronoSections[secIdx];
    const blk = sec.blocks[blkIdx];
    const pos = (typeof atIdx === 'number')
        ? Math.max(0, Math.min(atIdx, blk.variants.length))
        : getVariantInsertPos(blk);

    if (pos === 0 && blk.variants.length > 0) {
        const firstVar = blk.variants[0];
        const firstRef = extractVariantRefId(firstVar.title) || plainCell(firstVar.title) || 'la première variante';
        const afterTitle = nextVariantTitleForBlock(sec, blk, blk.variants.length);
        const afterRef = extractVariantRefId(afterTitle) || plainCell(afterTitle);
        const msg = `Mathématiquement, il ne peut pas exister de variante en amont de <strong>${escapeHtml(firstRef)}</strong>.<br><br>` +
            `Voulez-vous plutôt créer la variante${afterRef ? ' <strong>' + escapeHtml(afterRef) + '</strong>' : ''} <strong>après</strong> pour conserver une suite logique et chronologique ?`;
        askConfirm('Insertion en amont impossible', msg, 'Créer après').then(function(ok) {
            if (ok) addVariant(secIdx, blkIdx, blk.variants.length);
        });
        return;
    }

    let nextTitle = '';
    let promotePrevRef = null;
    if (pos > 0 && pos < blk.variants.length) {
        const check = computeBetweenVariantCandidate(sec, blk, pos);
        if (!check.ok) {
            showAlertPopup('Insertion impossible', check.reason, 'Compris');
            return;
        }
        nextTitle = check.title;
        promotePrevRef = check.promotePrevRef || null;
    } else {
        nextTitle = nextVariantTitleForBlock(sec, blk, pos);
    }

    if (promotePrevRef && promotePrevRef.prevVar) {
        const ciSousRang = roleIdx('sousRang');
        const ciRefId = roleIdx('refId');
        const oldK = refKey(promotePrevRef.fromRef);
        const linkedRow = variantLinkedRow.get(promotePrevRef.prevVar);
        for (let i = 0; i < state.tableRows.length; i++) {
            const ex = getRowKeySegments(state.tableRows[i], i);
            if (state.tableRows[i] === linkedRow || (ex.refId && refKey(ex.refId) === oldK)) {
                if (ciSousRang >= 0) {
                    if (!state.tableRows[i].cells[ciSousRang]) state.tableRows[i].cells[ciSousRang] = { t: '', m: false };
                    state.tableRows[i].cells[ciSousRang].t = '01';
                    state.tableRows[i].cells[ciSousRang].m = false;
                }
                if (hasAutoRefIdFormula()) {
                    recalcAllRefIds(true);
                } else if (ciRefId >= 0) {
                    if (!state.tableRows[i].cells[ciRefId]) state.tableRows[i].cells[ciRefId] = { t: '', m: false };
                    state.tableRows[i].cells[ciRefId].t = promotePrevRef.toRef;
                    state.tableRows[i].cells[ciRefId].m = false;
                    state.tableRows[i]._lastRefId = promotePrevRef.toRef;
                }
                break;
            }
        }
        promotePrevRef.prevVar.title = 'Réf. ID : ' + promotePrevRef.toRef;
    }

    const newVar = {
        title: nextTitle,
        subtitle: '',
        hadVariantRecap: true,
        galleries: [{ legend: '', photos: [] }]
    };
    blk.variants.splice(pos, 0, newVar);
    sortSectionVariantsAlphabetically(sec);
    const sortedIdx = blk.variants.indexOf(newVar);
    variantInsertPos.set(blk, (sortedIdx >= 0 ? sortedIdx : pos) + 1);

    const newVarRef = extractVariantRefId(nextTitle) || plainCell(nextTitle);
    if (newVarRef) {
        const insertedRowIdx = insertLogicalTableRowForVariant(sec, blk, newVarRef);
        if (insertedRowIdx >= 0 && state.tableRows[insertedRowIdx]) {
            variantLinkedRow.set(newVar, state.tableRows[insertedRowIdx]);
        }
        renderTableEditor();
    }

    renderChronoSections();
}

function deleteVariant(secIdx, blkIdx, varIdx) {
    const blk = state.chronoSections[secIdx].blocks[blkIdx];
    blk.variants.splice(varIdx, 1);
    if (variantInsertPos.has(blk)) {
        variantInsertPos.set(blk, Math.min(variantInsertPos.get(blk), blk.variants.length));
    }
    renderChronoSections();
}

function addSubGallery(secIdx, blkIdx, varIdx) {
    state.chronoSections[secIdx].blocks[blkIdx].variants[varIdx].galleries.push({
        legend: '',
        photos: []
    });
    renderChronoSections();
}

function deleteGallery(secIdx, blkIdx, varIdx, galIdx) {
    state.chronoSections[secIdx].blocks[blkIdx].variants[varIdx].galleries.splice(galIdx, 1);
    renderChronoSections();
}

function movePhoto(secIdx, blkIdx, varIdx, galIdx, phIdx, dir) {
    const photos = state.chronoSections[secIdx].blocks[blkIdx].variants[varIdx].galleries[galIdx].photos;
    const target = phIdx + dir;
    if (target < 0 || target >= photos.length) return;
    const tmp = photos[phIdx];
    photos[phIdx] = photos[target];
    photos[target] = tmp;
    renderChronoSections();
}

function deletePhoto(secIdx, blkIdx, varIdx, galIdx, phIdx) {
    state.chronoSections[secIdx].blocks[blkIdx].variants[varIdx].galleries[galIdx].photos.splice(phIdx, 1);
    renderChronoSections();
}

function openPhotoModal(secIdx, blkIdx, varIdx, galIdx) {
    activePhotoTarget = { secIdx, blkIdx, varIdx, galIdx };
    document.getElementById('modal-photo-caption').value = '';
    document.getElementById('modal-photo-urls').value = '';
    document.getElementById('modal-add-photos').classList.remove('hidden');
    document.getElementById('modal-photo-urls').focus();
}

function closePhotoModal() {
    document.getElementById('modal-add-photos').classList.add('hidden');
}

function confirmAddPhotos() {
    const { secIdx, blkIdx, varIdx, galIdx } = activePhotoTarget;
    const caption = document.getElementById('modal-photo-caption').value.trim();
    const rawUrls = document.getElementById('modal-photo-urls').value;
    const urls = rawUrls.split(/\r?\n/).map(u => u.trim()).filter(u => u.length > 0);

    if (urls.length === 0) {
        closePhotoModal();
        return;
    }

    const targetPhotos = state.chronoSections[secIdx].blocks[blkIdx].variants[varIdx].galleries[galIdx].photos;
    if (targetPhotos.every(p => !p.src || p.src.trim() === '')) {
        targetPhotos.length = 0;
    }

    urls.forEach(url => {
        targetPhotos.push({
            src: url,
            alt: caption || 'Photo Solido',
            caption: caption
        });
    });

    closePhotoModal();
    renderChronoSections();
    showToast(`${urls.length} photo(s) ajoutée(s) à la galerie !`);
}

// =========================================================================
