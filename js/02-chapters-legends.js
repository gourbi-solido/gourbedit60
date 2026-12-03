// --- Chapitres automatiques : une section par Réf.-ID(x), variantes triées par ordre alphabétique ---
function secRefKey(sec) {
    if (sec.id) return sec.id.replace(/^chap-/, '').toLowerCase().replace(/\s+/g, '-');
    const m = (sec.title || '').match(/^R[ée]f\.?\s*(?:ID\s*:\s*)?([^\s:]+)/i);
    return m ? m[1].toLowerCase() : '';
}
function extractVariantRefId(title) {
    const t = plainCell(title || '');
    const m = t.match(/^R[ée]f\.?\s*ID\s*:\s*(.+)$/i);
    return m ? m[1].trim() : '';
}
function buildSectionRefGroupFromRow(rowIdx) {
    if (rowIdx === undefined || rowIdx < 0) return '';
    const refVal = tableCell(rowIdx, 'ref');
    const idVal = tableCell(rowIdx, 'id');
    if (!refVal && !idVal) return '';
    const code = (refVal && idVal) ? `${refVal}-${idVal}` : (refVal || idVal);
    return `${code}(x)`;
}
function sectionSlugFromRefGroup(refGroup) {
    const clean = plainCell(refGroup || '').replace(/\(x\)$/i, '').trim();
    return clean ? chapSlug(clean) : '';
}
const variantLinkedRow = new WeakMap();
function findTableColIndexByPatterns(role, rx) {
    const byRole = role ? roleIdx(role) : -1;
    if (byRole >= 0) return byRole;
    return rx ? state.tableCols.findIndex(c => rx.test((c.label || '').trim())) : -1;
}
function setTableColumnForRows(rowIndices, colIdx, newVal) {
    if (colIdx < 0 || !rowIndices || !rowIndices.length) return false;
    const targetSet = new Set(rowIndices.filter(i => i >= 0 && i < state.tableRows.length));
    if (!targetSet.size) return false;
    const processedGroups = new Set();
    let changed = false;
    const sorted = Array.from(targetSet).sort((a, b) => a - b);
    for (const rIdx of sorted) {
        const cell = state.tableRows[rIdx]?.cells[colIdx];
        if (!cell) continue;
        let start = rIdx;
        while (start > 0 && state.tableRows[start]?.cells[colIdx]?.m) start--;
        if (processedGroups.has(start)) continue;
        processedGroups.add(start);
        let end = start;
        while (end + 1 < state.tableRows.length && state.tableRows[end + 1]?.cells[colIdx]?.m) end++;
        let allInTarget = true;
        for (let k = start; k <= end; k++) {
            if (!targetSet.has(k)) { allInTarget = false; break; }
        }
        if (allInTarget) {
            for (let k = start; k <= end; k++) {
                const c = state.tableRows[k].cells[colIdx];
                if (c && c.t !== newVal) { c.t = newVal; changed = true; }
            }
        } else {
            const oldMasterVal = state.tableRows[start].cells[colIdx].t;
            for (let k = start; k <= end; k++) {
                const c = state.tableRows[k].cells[colIdx];
                if (!c) continue;
                const wantTarget = targetSet.has(k);
                const expectedVal = wantTarget ? newVal : oldMasterVal;
                const prevMerged = k > start && ((wantTarget && targetSet.has(k - 1)) || (!wantTarget && !targetSet.has(k - 1)));
                const nextM = (k === 0) ? false : prevMerged;
                if (c.m !== nextM) { c.m = nextM; changed = true; }
                if (c.t !== expectedVal) { c.t = expectedVal; changed = true; }
            }
        }
    }
    return changed;
}
function findMatchingTableRowsForBlock(sec, blk) {
    if (!sec || !blk || !state.tableRows.length) return [];
    const ciRefId = roleIdx('refId');
    const matched = new Set();
    (blk.variants || []).forEach(v => {
        const linked = variantLinkedRow.get(v);
        if (linked) {
            const idx = state.tableRows.indexOf(linked);
            if (idx >= 0) { matched.add(idx); return; }
        }
        const ref = extractVariantRefId(v.title) || plainCell(v.title);
        if (ref && ciRefId >= 0) {
            const rk = refKey(ref);
            state.tableRows.forEach((r, i) => {
                if (refKey(plainCell(cellOf(i, ciRefId).t)) === rk) matched.add(i);
            });
        }
    });
    if (matched.size > 0) return Array.from(matched).sort((a, b) => a - b);
    if ((sec.blocks || []).length <= 1) return findMatchingTableRowsForSection(sec);
    return [];
}
function findMatchingTableRowsForVariant(sec, blk, v, prevTitle) {
    if (!v || !state.tableRows.length) return [];
    const ciRefId = roleIdx('refId');
    const titleToMatch = (prevTitle !== undefined) ? prevTitle : v.title;
    const prevRef = extractVariantRefId(titleToMatch) || plainCell(titleToMatch);
    const linked = variantLinkedRow.get(v);
    if (linked) {
        const lIdx = state.tableRows.indexOf(linked);
        if (lIdx >= 0) return [lIdx];
    }
    if (prevRef && ciRefId >= 0) {
        const rk = refKey(prevRef);
        const matches = [];
        state.tableRows.forEach((r, i) => {
            const cur = refKey(plainCell(cellOf(i, ciRefId).t));
            const prev = refKey(r._lastRefId || '');
            if ((cur && cur === rk) || (prev && prev === rk)) matches.push(i);
        });
        if (matches.length > 0) {
            variantLinkedRow.set(v, state.tableRows[matches[0]]);
            return matches;
        }
    }
    if (state.tableRows.length === 1 && state.chronoSections.length === 1 && (!blk || (blk.variants || []).length === 1)) {
        variantLinkedRow.set(v, state.tableRows[0]);
        return [0];
    }
    return [];
}
function parseRefIdSegments(refIdStr, rowIdx) {
    const clean = plainCell(refIdStr || '');
    if (!clean) return null;
    const mFull = clean.match(/^(.*?)-(\d{2})([A-Z]+)(?:-(\d{2}))?$/i);
    const mPartial = !mFull ? clean.match(/^(.*?)-(\d{2})([A-Z]+)-(\d*)$/i) : null;
    const m = mFull || mPartial;
    if (!m) return null;
    const head = m[1];
    const segId = m[2];
    const segRang = m[3].toUpperCase();
    const segSousRang = m[4] || '';
    const hasFab = roleIdx('fabricant') >= 0;
    const hasSerie = roleIdx('serie') >= 0;
    const curFab = (rowIdx !== undefined && rowIdx >= 0) ? tableCell(rowIdx, 'fabricant') : '';
    const curSerie = (rowIdx !== undefined && rowIdx >= 0) ? tableCell(rowIdx, 'serie') : '';
    let segFab = curFab;
    let segSerie = curSerie;
    let segRef = head;
    const parts = head.split('-').filter(Boolean);
    if (parts.length >= 3 && hasFab && hasSerie) {
        segFab = parts[0];
        segSerie = parts[1];
        segRef = parts.slice(2).join('-');
    } else if (parts.length === 2) {
        if (hasFab && (!hasSerie || (curFab && !curSerie))) {
            segFab = parts[0];
            segRef = parts[1];
        } else if (hasSerie && (!hasFab || (curSerie && !curFab))) {
            segSerie = parts[0];
            segRef = parts[1];
        } else {
            segRef = head;
        }
    } else if (parts.length === 1) {
        segFab = '';
        segSerie = '';
        segRef = parts[0];
    }
    return {
        fabricant: segFab,
        serie: segSerie,
        ref: segRef,
        id: segId,
        rang: segRang,
        sousRang: segSousRang,
        isPartial: !!mPartial
    };
}
function extractGroupMetaFromRefId(refIdStr, rowIdx) {
    const clean = extractVariantRefId(refIdStr) || plainCell(refIdStr || '');
    if (rowIdx !== undefined && rowIdx >= 0 && state.tableRows[rowIdx]) {
        const rRef = tableCell(rowIdx, 'ref');
        const rId = tableCell(rowIdx, 'id');
        const ciRefId = roleIdx('refId');
        const rRefId = ciRefId >= 0 ? plainCell(cellOf(rowIdx, ciRefId).t) : '';
        if ((rRef || rId) && (!clean || (rRefId && refKey(clean) === refKey(rRefId)))) {
            if (rId && (!hasAutoRefIdFormula() || /^\d{2}$/.test(rId))) {
                const code = (rRef && rId) ? `${rRef}-${rId}` : (rRef || rId);
                return { ref: rRef, id: rId, groupKey: code, refGroup: `${code}(x)` };
            }
        }
    }
    if (!clean) return null;
    const parsed = parseRefIdSegments(clean, rowIdx);
    if (parsed && parsed.id) {
        const code = parsed.ref ? `${parsed.ref}-${parsed.id}` : parsed.id;
        return { ref: parsed.ref, id: parsed.id, groupKey: code, refGroup: `${code}(x)` };
    }
    const mIdOnly = clean.match(/^(.*?)-(\d{2})$/);
    if (mIdOnly) {
        const head = mIdOnly[1];
        const segId = mIdOnly[2];
        const hasFab = roleIdx('fabricant') >= 0;
        const hasSerie = roleIdx('serie') >= 0;
        const curFab = (rowIdx !== undefined && rowIdx >= 0) ? tableCell(rowIdx, 'fabricant') : '';
        const curSerie = (rowIdx !== undefined && rowIdx >= 0) ? tableCell(rowIdx, 'serie') : '';
        const parts = head.split('-').filter(Boolean);
        let segRef = head;
        if (parts.length >= 3 && hasFab && hasSerie) {
            segRef = parts.slice(2).join('-');
        } else if (parts.length === 2) {
            if ((hasFab && (!hasSerie || (curFab && !curSerie))) || (hasSerie && (!hasFab || (curSerie && !curFab)))) {
                segRef = parts[1];
            }
        } else if (parts.length === 1) {
            segRef = parts[0];
        }
        const code = segRef ? `${segRef}-${segId}` : segId;
        return { ref: segRef, id: segId, groupKey: code, refGroup: `${code}(x)` };
    }
    return null;
}
function getVariantGroupMeta(sec, blk, v) {
    if (!v) return null;
    let rIdx = -1;
    const linked = variantLinkedRow.get(v);
    if (linked) rIdx = state.tableRows.indexOf(linked);
    const vRef = extractVariantRefId(v.title) || plainCell(v.title);
    if (rIdx < 0 && vRef) rIdx = findRowByRefId(vRef);
    return extractGroupMetaFromRefId(vRef, rIdx >= 0 ? rIdx : undefined);
}
function getDistinctGroupMetasInSection(sec) {
    if (!sec || sec.flat || !sec.blocks) return [];
    const seen = new Map();
    sec.blocks.forEach(blk => {
        (blk.variants || []).forEach(v => {
            const meta = getVariantGroupMeta(sec, blk, v);
            if (!meta || !meta.groupKey) return;
            const lk = meta.groupKey.toLowerCase();
            if (!seen.has(lk)) seen.set(lk, meta);
        });
    });
    return Array.from(seen.values());
}
function findSectionIndexByGroupKey(groupKey, excludeSecIdx) {
    if (!groupKey) return -1;
    const lk = groupKey.toLowerCase();
    const targetChap = chapSlug(groupKey).toLowerCase();
    return state.chronoSections.findIndex((s, idx) => {
        if (idx === excludeSecIdx || !s || s.flat) return false;
        const sGrp = inferSectionRefGroup(s).replace(/\(x\)$/i, '').trim().toLowerCase();
        if (sGrp && sGrp === lk) return true;
        if (s.id && s.id.toLowerCase() === targetChap) return true;
        return false;
    });
}
function buildSectionTitleForSplit(meta, condVal, srcTitle, oldRefVal) {
    const refPart = (meta && meta.ref) ? meta.ref : '';
    const cleanCond = plainCell(condVal || '');
    const condLabel = (cleanCond && !/\[Type de bo[îi]te\]/i.test(cleanCond)) ? cleanCond : '';
    if (srcTitle) {
        let t = srcTitle;
        if (oldRefVal && refPart && oldRefVal !== refPart) {
            const esc = oldRefVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            t = t.replace(new RegExp('(R[ée]f\\.?\\s*)' + esc + '(?=\\s*:|\\s*$)', 'i'), '$1' + refPart);
        }
        if (condLabel && /\[Code Bo[îi]te\]/i.test(t)) {
            t = t.replace(/\[Code Bo[îi]te\]/gi, condLabel);
        }
        return t;
    }
    return refPart ? `Réf. ${refPart} : ${condLabel || (meta && (meta.id || meta.groupKey)) || ''}` : ((meta && meta.refGroup) || '');
}
function reconcileSectionById(secIdx) {
    const sec = state.chronoSections[secIdx];
    if (!sec || sec.flat || !sec.blocks) return { changed: false, movedCount: 0, createdSecRefs: [] };

    const distinctMetas = getDistinctGroupMetasInSection(sec);
    if (distinctMetas.length === 0) return { changed: false, movedCount: 0, createdSecRefs: [] };

    if (distinctMetas.length === 1) {
        const soleMeta = distinctMetas[0];
        const existingIdx = findSectionIndexByGroupKey(soleMeta.groupKey, secIdx);
        if (existingIdx >= 0) {
            const targetSec = state.chronoSections[existingIdx];
            if (!targetSec.blocks) targetSec.blocks = [];
            let movedCount = 0;
            sec.blocks.forEach(srcBlk => {
                if (!srcBlk.variants || !srcBlk.variants.length) return;
                const condPlain = plainCell(srcBlk.blockName || '');
                let targetBlk = targetSec.blocks.find(b => plainCell(b.blockName || '') === condPlain) || targetSec.blocks[0];
                if (!targetBlk) {
                    targetBlk = {
                        blockName: srcBlk.blockName || '',
                        blockDates: srcBlk.blockDates || '',
                        blockId: srcBlk.blockId || '',
                        blockGroupRef: 'Réf. ID : ' + soleMeta.refGroup,
                        blockGroupDate: srcBlk.blockGroupDate || inferSectionProdDate(targetSec),
                        variants: []
                    };
                    targetSec.blocks.push(targetBlk);
                }
                srcBlk.variants.forEach(v => {
                    targetBlk.variants.push(v);
                    movedCount++;
                });
            });
            state.chronoSections.splice(secIdx, 1);
            sortSectionVariantsAlphabetically(targetSec);
            return { changed: true, movedCount, createdSecRefs: [] };
        }
        let bannerUpdated = false;
        if (sec.refGroup !== soleMeta.refGroup) { sec.refGroup = soleMeta.refGroup; bannerUpdated = true; }
        const nextSlug = chapSlug(soleMeta.groupKey);
        if (nextSlug && sec.id !== nextSlug) { sec.id = nextSlug; bannerUpdated = true; }
        const nextBlkRef = 'Réf. ID : ' + soleMeta.refGroup;
        sec.blocks.forEach(b => {
            if (b.blockGroupRef !== nextBlkRef) { b.blockGroupRef = nextBlkRef; bannerUpdated = true; }
        });
        if (sortChronoSectionsLogically()) bannerUpdated = true;
        return { changed: bannerUpdated, movedCount: 0, createdSecRefs: [] };
    }

    // Plusieurs ID différents dans la même section : conserver un ID principal ici et déplacer les autres vers des conteneurs distincts
    const curBannerKey = inferSectionRefGroup(sec).replace(/\(x\)$/i, '').trim().toLowerCase();
    const unownedMetas = distinctMetas.filter(m => findSectionIndexByGroupKey(m.groupKey, secIdx) < 0);
    const stayMeta = unownedMetas.find(m => m.groupKey.toLowerCase() === curBannerKey)
        || unownedMetas[0]
        || distinctMetas.find(m => m.groupKey.toLowerCase() === curBannerKey)
        || distinctMetas[0];
    const stayKey = stayMeta.groupKey.toLowerCase();

    sec.refGroup = stayMeta.refGroup;
    sec.id = chapSlug(stayMeta.groupKey);
    const stayBlkRef = 'Réf. ID : ' + stayMeta.refGroup;

    const touchedSecs = new Set([sec]);
    const createdSecRefs = [];
    let movedCount = 0;

    const splitBatches = [];
    sec.blocks.forEach(blk => {
        const stayVars = [];
        const moveItems = [];
        (blk.variants || []).forEach(v => {
            const meta = getVariantGroupMeta(sec, blk, v);
            if (meta && meta.groupKey.toLowerCase() !== stayKey) {
                moveItems.push({ v, meta });
            } else {
                stayVars.push(v);
            }
        });
        if (moveItems.length > 0) {
            blk.variants = stayVars;
            splitBatches.push({ srcBlk: blk, moveItems });
        }
        if (blk.variants && blk.variants.length > 0) {
            blk.blockGroupRef = stayBlkRef;
        }
    });

    splitBatches.forEach(({ srcBlk, moveItems }) => {
        moveItems.forEach(({ v, meta }) => {
            let rIdx = -1;
            const linked = variantLinkedRow.get(v);
            if (linked) rIdx = state.tableRows.indexOf(linked);
            const vRef = extractVariantRefId(v.title) || plainCell(v.title);
            if (rIdx < 0 && vRef) rIdx = findRowByRefId(vRef);

            let rowCond = (rIdx >= 0) ? tableCell(rIdx, 'cond') : '';
            let rowDateCond = (rIdx >= 0) ? tableCell(rIdx, 'dateCond') : '';
            let rowDateProd = (rIdx >= 0) ? tableCell(rIdx, 'date') : '';

            const srcCond = plainCell(srcBlk.blockName || '');
            const finalCond = (rowCond && (!/\[Type de bo[îi]te\]/i.test(rowCond) || !srcCond)) ? rowCond : (srcBlk.blockName || rowCond);
            const finalDateCond = (rowDateCond && (!/\[Date d[ée]but\]/i.test(rowDateCond) || !plainCell(srcBlk.blockDates))) ? rowDateCond : (srcBlk.blockDates || rowDateCond);
            const finalProdDate = rowDateProd ? formatProdDate(rowDateProd) : (srcBlk.blockGroupDate || inferSectionProdDate(sec));

            const targetIdx = findSectionIndexByGroupKey(meta.groupKey, -1);
            if (targetIdx >= 0) {
                const targetSec = state.chronoSections[targetIdx];
                if (!targetSec.blocks) targetSec.blocks = [];
                let targetBlk = targetSec.blocks.find(b => plainCell(b.blockName || '') === plainCell(finalCond)) || targetSec.blocks[0];
                if (!targetBlk) {
                    targetBlk = {
                        blockName: finalCond,
                        blockDates: finalDateCond,
                        blockId: '',
                        blockGroupRef: 'Réf. ID : ' + meta.refGroup,
                        blockGroupDate: finalProdDate,
                        variants: []
                    };
                    targetSec.blocks.push(targetBlk);
                }
                targetBlk.variants.push(v);
                touchedSecs.add(targetSec);
            } else {
                const newSec = {
                    id: chapSlug(meta.groupKey),
                    refGroup: meta.refGroup,
                    prodDate: finalProdDate,
                    title: buildSectionTitleForSplit(meta, finalCond, sec.title, stayMeta.ref),
                    dateBadge: finalDateCond,
                    flat: !!sec.flat,
                    noCard: false,
                    blocks: [{
                        blockName: finalCond,
                        blockDates: finalDateCond,
                        blockId: '',
                        blockGroupRef: 'Réf. ID : ' + meta.refGroup,
                        blockGroupDate: finalProdDate,
                        variants: [v]
                    }]
                };
                const curOriginIdx = state.chronoSections.indexOf(sec);
                let insertIdx = curOriginIdx + 1;
                while (insertIdx < state.chronoSections.length) {
                    const cand = state.chronoSections[insertIdx];
                    if (!cand || cand.flat) break;
                    const candGrp = inferSectionRefGroup(cand).replace(/\(x\)$/i, '').trim();
                    if (!candGrp) break;
                    if (compareRefIdsAlpha(candGrp, meta.groupKey) < 0) insertIdx++;
                    else break;
                }
                state.chronoSections.splice(insertIdx, 0, newSec);
                touchedSecs.add(newSec);
                createdSecRefs.push(meta.refGroup);
            }
            movedCount++;
        });
    });

    sec.blocks = sec.blocks.filter(b => b.variants && b.variants.length > 0);
    if (sec.blocks.length === 0) {
        const curOriginIdx = state.chronoSections.indexOf(sec);
        if (curOriginIdx >= 0 && state.chronoSections.length > 1) {
            state.chronoSections.splice(curOriginIdx, 1);
            touchedSecs.delete(sec);
        }
    }

    touchedSecs.forEach(s => {
        sortSectionVariantsAlphabetically(s);
        (s.blocks || []).forEach(b => {
            if (b.variants) variantInsertPos.set(b, b.variants.length);
        });
    });
    const secOrderChanged = sortChronoSectionsLogically();

    return { changed: movedCount > 0 || secOrderChanged, movedCount, createdSecRefs };
}
const variantTitleBeforeEdit = new WeakMap();
function beginVariantTitleEdit(secIdx, blkIdx, varIdx) {
    const v = state.chronoSections[secIdx]?.blocks?.[blkIdx]?.variants?.[varIdx];
    if (v && !variantTitleBeforeEdit.has(v)) {
        variantTitleBeforeEdit.set(v, v.title);
    }
}
function inspectSectionSplitPlan(secIdx) {
    const sec = state.chronoSections[secIdx];
    if (!sec || sec.flat || !sec.blocks) {
        return { needsSplit: false, newSectionMetas: [], existingTargetMetas: [], stayMeta: null, distinctMetas: [] };
    }
    const distinctMetas = getDistinctGroupMetasInSection(sec);
    if (distinctMetas.length === 0) {
        return { needsSplit: false, newSectionMetas: [], existingTargetMetas: [], stayMeta: null, distinctMetas };
    }
    if (distinctMetas.length === 1) {
        const soleMeta = distinctMetas[0];
        const existingIdx = findSectionIndexByGroupKey(soleMeta.groupKey, secIdx);
        return {
            needsSplit: existingIdx >= 0,
            isWholeMerge: existingIdx >= 0,
            newSectionMetas: [],
            existingTargetMetas: existingIdx >= 0 ? [soleMeta] : [],
            stayMeta: soleMeta,
            distinctMetas
        };
    }
    const curBannerKey = inferSectionRefGroup(sec).replace(/\(x\)$/i, '').trim().toLowerCase();
    const unownedMetas = distinctMetas.filter(m => findSectionIndexByGroupKey(m.groupKey, secIdx) < 0);
    const stayMeta = unownedMetas.find(m => m.groupKey.toLowerCase() === curBannerKey)
        || unownedMetas[0]
        || distinctMetas.find(m => m.groupKey.toLowerCase() === curBannerKey)
        || distinctMetas[0];
    const stayKey = stayMeta.groupKey.toLowerCase();
    const moveMetas = distinctMetas.filter(m => m.groupKey.toLowerCase() !== stayKey);
    const newSectionMetas = moveMetas.filter(m => findSectionIndexByGroupKey(m.groupKey, -1) < 0);
    const existingTargetMetas = moveMetas.filter(m => findSectionIndexByGroupKey(m.groupKey, -1) >= 0);
    return { needsSplit: true, newSectionMetas, existingTargetMetas, stayMeta, distinctMetas };
}
function confirmAndReconcileSectionById(secIdx) {
    const plan = inspectSectionSplitPlan(secIdx);
    if (plan.newSectionMetas.length > 0) {
        const refsHtml = plan.newSectionMetas.map(m => `<strong>${escapeHtml(m.refGroup)}</strong>`).join(', ');
        const plural = plan.newSectionMetas.length > 1;
        const msg = `Des ID différents ont été détectés dans cette section (nouvel ID : ${refsHtml}).<br><br>` +
            `Pour distinguer chaque ID et conserver un affichage logique et chronologique, voulez-vous valider la création ${plural ? 'des nouvelles sections' : 'de la nouvelle section'} ${refsHtml} ?`;
        const okLabel = plural ? 'Créer les sections' : 'Créer la section';
        return askConfirm('Création d\'une nouvelle section', msg, okLabel).then(function(ok) {
            if (!ok) return { confirmed: false, res: null, plan };
            const res = reconcileSectionById(secIdx);
            return { confirmed: true, res, plan };
        });
    }
    const res = reconcileSectionById(secIdx);
    return Promise.resolve({ confirmed: true, res, plan });
}
function separateSectionByIds(secIdx) {
    return confirmAndReconcileSectionById(secIdx).then(function({ confirmed, res }) {
        if (!confirmed) {
            showToast('Création de nouvelle section annulée.');
            return;
        }
        sortChronoSectionsLogically();
        sortTableRowsByRefId(true);
        renderChronoSections();
        histCheck('');
        if (res && res.movedCount > 0) {
            const detail = res.createdSecRefs.length ? ' : ' + res.createdSecRefs.join(', ') : '';
            showToast(`${res.movedCount} variante(s) déplacée(s) dans une nouvelle section par ID${detail}.`);
        } else {
            showToast('Chaque ID dispose déjà de son propre conteneur.');
        }
    });
}
function commitVariantTitleChange(secIdx, blkIdx, varIdx) {
    const sec = state.chronoSections[secIdx];
    const blk = sec?.blocks?.[blkIdx];
    const v = blk?.variants?.[varIdx];
    const prevTitle = v ? variantTitleBeforeEdit.get(v) : undefined;
    return confirmAndReconcileSectionById(secIdx).then(function({ confirmed, res }) {
        if (!confirmed) {
            if (v) variantTitleBeforeEdit.delete(v);
            if (v && prevTitle !== undefined) {
                updateVariantTitleReciprocal(secIdx, blkIdx, varIdx, prevTitle);
            }
            if (state.chronoSections[secIdx]) sortSectionVariantsAlphabetically(state.chronoSections[secIdx]);
            sortChronoSectionsLogically();
            sortTableRowsByRefId(true);
            renderChronoSections();
            showToast('Création de nouvelle section annulée : variante restaurée.');
            return;
        }
        if (v) variantTitleBeforeEdit.delete(v);
        if (!res || !res.changed) {
            if (state.chronoSections[secIdx]) sortSectionVariantsAlphabetically(state.chronoSections[secIdx]);
        }
        sortChronoSectionsLogically();
        sortTableRowsByRefId(true);
        renderChronoSections();
        histCheck('');
        if (res && res.movedCount > 0) {
            const detail = res.createdSecRefs.length ? ' (' + res.createdSecRefs.join(', ') + ')' : '';
            showToast(res.createdSecRefs.length
                ? `Nouvelle section créée et classée chronologiquement${detail}.`
                : 'Variante déplacée vers la section correspondant à son ID.');
        }
    });
}
function commitSectionRefGroupChange(secIdx) {
    return confirmAndReconcileSectionById(secIdx).then(function({ confirmed, res }) {
        if (!confirmed) {
            sortChronoSectionsLogically();
            sortTableRowsByRefId(true);
            renderChronoSections();
            showToast('Création de nouvelle section annulée.');
            return;
        }
        if (state.chronoSections[secIdx]) sortSectionVariantsAlphabetically(state.chronoSections[secIdx]);
        sortChronoSectionsLogically();
        sortTableRowsByRefId(true);
        renderChronoSections();
        histCheck('');
        if (res && res.createdSecRefs && res.createdSecRefs.length > 0) {
            showToast(`Nouvelle section créée (${res.createdSecRefs.join(', ')}) et classée chronologiquement.`);
        }
    });
}
function updateSidebarSectionLink(secIdx) {
    const btn = document.getElementById(`sidebar-sec-link-${secIdx}`);
    const sec = state.chronoSections[secIdx];
    if (btn && sec) {
        btn.textContent = inferSectionRefGroup(sec) || sec.title || `Section ${secIdx + 1}`;
    }
}
function findMatchingTableRowsForSection(sec) {
    if (!sec || !state.tableRows.length) return [];
    const ciRefId = roleIdx('refId');
    const matched = new Set();
    const unlinkedVarKeys = new Set();
    (sec.blocks || []).forEach(b => (b.variants || []).forEach(v => {
        const linked = variantLinkedRow.get(v);
        if (linked) {
            const idx = state.tableRows.indexOf(linked);
            if (idx >= 0) { matched.add(idx); return; }
        }
        const ref = extractVariantRefId(v.title);
        if (ref) unlinkedVarKeys.add(refKey(ref));
    }));
    if (ciRefId >= 0 && unlinkedVarKeys.size > 0) {
        state.tableRows.forEach((r, i) => {
            const k = refKey(plainCell(cellOf(i, ciRefId).t));
            if (k && unlinkedVarKeys.has(k)) matched.add(i);
        });
    }
    if (matched.size > 0) return Array.from(matched).sort((a, b) => a - b);
    let rawGrp = '';
    if (sec.refGroup) rawGrp = sec.refGroup;
    else {
        const b0 = sec.blocks && sec.blocks[0];
        const m = b0 && b0.blockGroupRef ? plainCell(b0.blockGroupRef).match(/^R[ée]f\.?\s*ID\s*:\s*(.+)$/i) : null;
        if (m) rawGrp = m[1].trim();
        else if (sec.id) rawGrp = sec.id.replace(/^chap-/i, '');
    }
    const cleanGrp = plainCell(rawGrp).replace(/\(x\)$/i, '').toLowerCase();
    if (cleanGrp) {
        const byGrp = [];
        state.tableRows.forEach((r, i) => {
            const rowGrp = buildSectionRefGroupFromRow(i).replace(/\(x\)$/i, '').toLowerCase();
            if (rowGrp && rowGrp === cleanGrp) byGrp.push(i);
        });
        if (byGrp.length > 0) return byGrp;
    }
    if (state.tableRows.length === 1 && state.chronoSections.length === 1) return [0];
    return [];
}
function inferSectionRefGroup(sec) {
    if (!sec) return '';
    if (sec.refGroup !== undefined) return sec.refGroup;
    const b0 = sec.blocks && sec.blocks[0];
    if (b0 && b0.blockGroupRef) {
        const m = plainCell(b0.blockGroupRef).match(/^R[ée]f\.?\s*ID\s*:\s*(.+)$/i);
        if (m) return m[1].trim();
    }
    const rows = findMatchingTableRowsForSection(sec);
    if (rows.length > 0) {
        const grp = buildSectionRefGroupFromRow(rows[0]);
        if (grp) return grp;
    }
    if (sec.id) return sec.id.replace(/^chap-/i, '');
    return '';
}
function updateSectionRefGroup(secIdx, val) {
    const sec = state.chronoSections[secIdx];
    if (!sec) return;
    const matchedRows = findMatchingTableRowsForSection(sec);
    const ciRef = roleIdx('ref');
    const ciId = roleIdx('id');
    const ciRefId = roleIdx('refId');
    const oldRefVal = (matchedRows.length > 0 && ciRef >= 0) ? tableCell(matchedRows[0], 'ref') : '';

    sec.refGroup = val;
    sec.id = sectionSlugFromRefGroup(val);
    const trimmed = (val || '').trim();
    const nextGroupRef = trimmed ? (/^R[ée]f\.?\s*ID\s*:/i.test(trimmed) ? trimmed : ('Réf. ID : ' + trimmed)) : '';
    (sec.blocks || []).forEach(b => { b.blockGroupRef = nextGroupRef; });
    updateSidebarSectionLink(secIdx);

    if (matchedRows.length > 0) {
        const clean = plainCell(val).replace(/\(x\)$/i, '').trim();
        let newRef = clean;
        let newId = null;
        const mHyphen = clean.match(/^(.*?)-(\d{1,2})$/);
        if (mHyphen) {
            newRef = mHyphen[1].trim();
            newId = mHyphen[2];
        }
        let tableChanged = false;
        if (ciRef >= 0 && setTableColumnForRows(matchedRows, ciRef, newRef)) tableChanged = true;
        if (newId !== null && ciId >= 0 && setTableColumnForRows(matchedRows, ciId, newId)) tableChanged = true;

        matchedRows.forEach(rIdx => {
            if (ciRefId < 0) return;
            const oldRowRefId = plainCell(cellOf(rIdx, ciRefId).t);
            const computed = hasAutoRefIdFormula() ? computeRowRefId(rIdx) : '';
            if (computed && computed !== oldRowRefId) {
                setTableColumnForRows([rIdx], ciRefId, computed);
                state.tableRows[rIdx]._lastRefId = computed;
                tableChanged = true;
                (sec.blocks || []).forEach((blk, blkIdx) => {
                    (blk.variants || []).forEach((v, varIdx) => {
                        const linked = variantLinkedRow.get(v);
                        const vRef = extractVariantRefId(v.title) || plainCell(v.title);
                        if (linked === state.tableRows[rIdx] || (oldRowRefId && refKey(vRef) === refKey(oldRowRefId))) {
                            variantLinkedRow.set(v, state.tableRows[rIdx]);
                            v.title = 'Réf. ID : ' + computed;
                            const elV = document.getElementById(`var-title-${secIdx}-${blkIdx}-${varIdx}`);
                            if (elV && elV !== document.activeElement) elV.value = v.title;
                        }
                    });
                });
            }
        });

        if (oldRefVal && newRef && oldRefVal !== newRef) {
            const esc = oldRefVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const reRefTitle = new RegExp('(R[ée]f\\.?\\s*)' + esc + '(?=$|[^A-Za-z0-9-])', 'i');
            if (state.docTitle && reRefTitle.test(state.docTitle)) {
                state.docTitle = state.docTitle.replace(reRefTitle, '$1' + newRef);
                const elDoc = document.getElementById('inp-doc-title');
                if (elDoc) elDoc.value = state.docTitle;
            }
            if (state.h1 && reRefTitle.test(state.h1)) {
                state.h1 = state.h1.replace(reRefTitle, '$1' + newRef);
                const elH1 = document.getElementById('inp-h1');
                if (elH1) elH1.value = state.h1;
            }
        }
        if (tableChanged) renderTableEditor();
    }
}
function inferSectionProdDate(sec) {
    if (!sec) return '';
    if (sec.prodDate !== undefined) return sec.prodDate;
    const bWithDate = (sec.blocks || []).find(b => b && b.blockGroupDate && b.blockGroupDate.trim());
    if (bWithDate) return bWithDate.blockGroupDate;
    const rows = findMatchingTableRowsForSection(sec);
    for (const rIdx of rows) {
        const d = tableCell(rIdx, 'date');
        if (d) return formatProdDate(d);
    }
    return '';
}
function updateSectionProdDate(secIdx, val) {
    const sec = state.chronoSections[secIdx];
    if (!sec) return;
    const matchedRows = findMatchingTableRowsForSection(sec);
    sec.prodDate = val;
    (sec.blocks || []).forEach(b => { b.blockGroupDate = val; });
    if (matchedRows.length > 0) {
        let coliDateProd = -1;
        state.tableCols.forEach((c, idx) => {
            const lbl = (c.label || '').trim();
            if (!/date.*(cond|bo[îi]te|emballage)/i.test(lbl) && /date|prod|p[ée]riode|ann[ée]e/i.test(lbl) && coliDateProd < 0) {
                coliDateProd = idx;
            }
        });
        if (coliDateProd < 0) coliDateProd = roleIdx('date');
        const rawProd = val.trim().replace(/^\((.*)\)$/, '$1').trim();
        if (coliDateProd >= 0 && setTableColumnForRows(matchedRows, coliDateProd, rawProd)) {
            renderTableEditor();
        }
    }
}
function updateBlockNameReciprocal(secIdx, blkIdx, val) {
    const sec = state.chronoSections[secIdx];
    const blk = sec && sec.blocks ? sec.blocks[blkIdx] : null;
    if (!blk) return;
    const rows = findMatchingTableRowsForBlock(sec, blk);
    blk.blockName = val;
    const coliCond = findTableColIndexByPatterns('cond', /(conditionnement|bo[îi]te|emballage|baot|etui|[ée]tui)/i);
    if (coliCond >= 0 && rows.length > 0 && setTableColumnForRows(rows, coliCond, val)) {
        renderTableEditor();
    }
}
function updateBlockDatesReciprocal(secIdx, blkIdx, val) {
    const sec = state.chronoSections[secIdx];
    const blk = sec && sec.blocks ? sec.blocks[blkIdx] : null;
    if (!blk) return;
    const rows = findMatchingTableRowsForBlock(sec, blk);
    blk.blockDates = val;
    const coliDateCond = findTableColIndexByPatterns('dateCond', /date.*(cond|bo[îi]te|emballage)/i);
    if (coliDateCond >= 0 && rows.length > 0 && setTableColumnForRows(rows, coliDateCond, val)) {
        renderTableEditor();
    }
}
function updateVariantTitleReciprocal(secIdx, blkIdx, varIdx, val) {
    const sec = state.chronoSections[secIdx];
    const blk = sec && sec.blocks ? sec.blocks[blkIdx] : null;
    const v = blk && blk.variants ? blk.variants[varIdx] : null;
    if (!v) return;
    const prevTitle = v.title;
    const rows = findMatchingTableRowsForVariant(sec, blk, v, prevTitle);
    v.title = val;
    if (!rows.length) return;

    const newRef = extractVariantRefId(val) || plainCell(val);
    const ciRefId = roleIdx('refId');
    const ciFab = roleIdx('fabricant');
    const ciSerie = roleIdx('serie');
    const ciRef = roleIdx('ref');
    const ciId = roleIdx('id');
    const ciRang = roleIdx('rang');
    const ciSousRang = roleIdx('sousRang');

    let tableChanged = false;
    rows.forEach(rIdx => {
        variantLinkedRow.set(v, state.tableRows[rIdx]);
        const oldRowRef = (ciRefId >= 0) ? plainCell(cellOf(rIdx, ciRefId).t) : '';
        if (ciRefId >= 0 && setTableColumnForRows([rIdx], ciRefId, newRef)) tableChanged = true;
        state.tableRows[rIdx]._lastRefId = newRef;
        const parsed = parseRefIdSegments(newRef, rIdx);
        if (parsed) {
            const curFabVal = ciFab >= 0 ? tableCell(rIdx, 'fabricant') : '';
            const curSerieVal = ciSerie >= 0 ? tableCell(rIdx, 'serie') : '';
            const fabToSet = (curFabVal && parsed.fabricant && curFabVal.slice(0, 3).toUpperCase() === parsed.fabricant.toUpperCase()) ? curFabVal : parsed.fabricant;
            const serieToSet = (curSerieVal && parsed.serie && curSerieVal.slice(0, 8).toUpperCase() === parsed.serie.toUpperCase()) ? curSerieVal : parsed.serie;
            if (ciFab >= 0 && setTableColumnForRows([rIdx], ciFab, fabToSet)) tableChanged = true;
            if (ciSerie >= 0 && setTableColumnForRows([rIdx], ciSerie, serieToSet)) tableChanged = true;
            if (ciRef >= 0 && setTableColumnForRows([rIdx], ciRef, parsed.ref)) tableChanged = true;
            if (ciId >= 0 && setTableColumnForRows([rIdx], ciId, parsed.id)) tableChanged = true;
            if (ciRang >= 0 && setTableColumnForRows([rIdx], ciRang, parsed.rang)) tableChanged = true;
            if (ciSousRang >= 0 && setTableColumnForRows([rIdx], ciSousRang, parsed.sousRang)) tableChanged = true;
            if (applyAutoTableMerges()) tableChanged = true;
            if (parsed.ref && parsed.id) {
                const secDistinct = getDistinctGroupMetasInSection(sec);
                const allSameGrp = secDistinct.length <= 1;
                if (allSameGrp || ((sec.blocks || []).length === 1 && (blk.variants || []).length === 1)) {
                    const nextGrp = `${parsed.ref}-${parsed.id}(x)`;
                    if (inferSectionRefGroup(sec) !== nextGrp) {
                        sec.refGroup = nextGrp;
                        sec.id = sectionSlugFromRefGroup(nextGrp);
                        (sec.blocks || []).forEach(b => { b.blockGroupRef = 'Réf. ID : ' + nextGrp; });
                        const elBanner = document.getElementById(`sec-refgrp-${secIdx}`);
                        if (elBanner && elBanner !== document.activeElement) elBanner.value = nextGrp;
                        updateSidebarSectionLink(secIdx);
                    }
                }
            }
        }
        if (oldRowRef && newRef && oldRowRef !== newRef && !parsed?.isPartial) {
            const oldRefHead = oldRowRef.split('-')[0];
            const newRefHead = parsed ? parsed.ref : newRef.split('-')[0];
            if (oldRefHead && newRefHead && oldRefHead !== newRefHead && ciFab < 0) {
                const esc = oldRefHead.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const reRefTitle = new RegExp('(R[ée]f\\.?\\s*)' + esc + '(?=$|[^A-Za-z0-9-])', 'i');
                if (state.docTitle && reRefTitle.test(state.docTitle)) {
                    state.docTitle = state.docTitle.replace(reRefTitle, '$1' + newRefHead);
                    const elDoc = document.getElementById('inp-doc-title');
                    if (elDoc) elDoc.value = state.docTitle;
                }
                if (state.h1 && reRefTitle.test(state.h1)) {
                    state.h1 = state.h1.replace(reRefTitle, '$1' + newRefHead);
                    const elH1 = document.getElementById('inp-h1');
                    if (elH1) elH1.value = state.h1;
                }
            }
        }
    });

    if (tableChanged) renderTableEditor();
}
const RECAP_EXCLUDED_ROLES = new Set([
    'fabricant', 'serie', 'ref', 'id', 'rang', 'sousRang', 'refId',
    'cond', 'dateCond', 'vehicule', 'date', 'remarques'
]);
const variantRecapCols = new WeakMap();
function isRecapCol(ci) {
    const col = state.tableCols[ci];
    if (!col || col.hidden) return false;
    const role = colRole(col.label);
    if (RECAP_EXCLUDED_ROLES.has(role)) return false;
    const lbl = (col.label || '').trim();
    if (!lbl) return false;
    if (/date.*(cond|bo[îi]te|emballage)/i.test(lbl)) return false;
    if (/^date\b/i.test(lbl)) return false;
    if (/(conditionnement|bo[îi]te|emballage|baot|[ée]tui)/i.test(lbl)) return false;
    return true;
}
function isPlaceholderCellVal(val) {
    const s = plainCell(val || '');
    return !s || /^\[[^\]]+\]$/.test(s);
}
function mergedPlainCellAt(rowIdx, colIdx) {
    if (rowIdx < 0 || colIdx < 0 || !state.tableRows[rowIdx]) return '';
    let i = rowIdx;
    while (i > 0 && cellOf(i, colIdx).m) i--;
    return plainCell(cellOf(i, colIdx).t);
}
function stripOuterParens(s) {
    let t = String(s || '').trim();
    while (t.startsWith('(') && t.endsWith(')')) {
        let depth = 0, wrapsAll = true;
        for (let i = 0; i < t.length; i++) {
            if (t[i] === '(') depth++;
            else if (t[i] === ')') depth--;
            if (depth === 0 && i < t.length - 1) { wrapsAll = false; break; }
        }
        if (!wrapsAll || depth !== 0) break;
        t = t.slice(1, -1).trim();
    }
    return t;
}
function buildVariantRecapFromRow(rowIdx) {
    if (rowIdx === undefined || rowIdx < 0 || !state.tableRows[rowIdx]) return '';
    const parts = [];
    state.tableCols.forEach((col, ci) => {
        if (!isRecapCol(ci)) return;
        const val = mergedPlainCellAt(rowIdx, ci);
        if (isPlaceholderCellVal(val)) return;
        const title = (col.label || '').trim().toLowerCase();
        if (title) parts.push(`${title} : ${val}`);
    });
    return parts.join(' - ');
}
function normalizeColKey(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}
function parseRecapSubtitleToColMap(val) {
    const inner = stripOuterParens(val);
    const map = new Map();
    if (!inner) return { matched: false, isStructured: true, raw: '', map };
    if (!inner.includes(':')) return { matched: false, isStructured: false, raw: inner, map };

    const recapCols = [];
    state.tableCols.forEach((col, ci) => {
        if (!isRecapCol(ci)) return;
        const norm = normalizeColKey(col.label);
        if (norm) recapCols.push({ ci, norm });
    });
    const findColByKey = (rawKey) => {
        const k = normalizeColKey(rawKey);
        if (!k) return -1;
        const exact = recapCols.find(x => x.norm === k);
        if (exact) return exact.ci;
        if (k === 'carrosserie') {
            const c = recapCols.find(x => x.norm === 'couleur');
            if (c) return c.ci;
        }
        return -1;
    };

    const rawSegs = inner.split(/\s+-\s+/);
    const segs = [];
    rawSegs.forEach(seg => {
        const colonPos = seg.indexOf(':');
        if (colonPos > 0 && findColByKey(seg.slice(0, colonPos)) >= 0) {
            segs.push(seg);
        } else if (segs.length > 0) {
            segs[segs.length - 1] += ' - ' + seg;
        } else {
            segs.push(seg);
        }
    });

    let anyMatched = false;
    segs.forEach(seg => {
        const colonPos = seg.indexOf(':');
        if (colonPos <= 0) return;
        const key = seg.slice(0, colonPos);
        const valPart = seg.slice(colonPos + 1).trim();
        const ci = findColByKey(key);
        if (ci >= 0) {
            anyMatched = true;
            map.set(ci, valPart);
        }
    });
    return { matched: anyMatched, isStructured: anyMatched, raw: inner, map };
}
function updateVariantSubtitleReciprocal(secIdx, blkIdx, varIdx, val, commit) {
    const sec = state.chronoSections[secIdx];
    const blk = sec && sec.blocks ? sec.blocks[blkIdx] : null;
    const v = blk && blk.variants ? blk.variants[varIdx] : null;
    if (!v) return;
    const prevSub = v.subtitle || '';
    if (!variantRecapCols.has(v)) {
        const prevParsed = parseRecapSubtitleToColMap(prevSub);
        if (prevParsed.matched) variantRecapCols.set(v, new Set(prevParsed.map.keys()));
    }
    const rows = findMatchingTableRowsForVariant(sec, blk, v, v.title);
    v.subtitle = val;
    if (!rows.length) return;

    const parsed = parseRecapSubtitleToColMap(val);
    let tableChanged = false;
    if (parsed.matched && parsed.map.size > 0) {
        parsed.map.forEach((cellVal, ci) => {
            if (setTableColumnForRows(rows, ci, cellVal)) tableChanged = true;
        });
        if (commit) {
            const prevCols = variantRecapCols.get(v);
            if (prevCols) {
                prevCols.forEach(oldCi => {
                    if (!parsed.map.has(oldCi) && isRecapCol(oldCi)) {
                        if (setTableColumnForRows(rows, oldCi, '')) tableChanged = true;
                    }
                });
            }
            variantRecapCols.set(v, new Set(parsed.map.keys()));
        }
    } else if (!parsed.isStructured) {
        const coliCouleur = findTableColIndexByPatterns('couleur', /^couleurs?$/i);
        if (coliCouleur >= 0 && !/\[Couleur/i.test(parsed.raw) && setTableColumnForRows(rows, coliCouleur, parsed.raw)) {
            tableChanged = true;
        }
    }
    if (tableChanged) renderTableEditor();
}
function refreshVariantRecap(secIdx, blkIdx, varIdx) {
    const sec = state.chronoSections[secIdx];
    const blk = sec && sec.blocks ? sec.blocks[blkIdx] : null;
    const v = blk && blk.variants ? blk.variants[varIdx] : null;
    if (!v) return;
    const rows = findMatchingTableRowsForVariant(sec, blk, v, v.title);
    if (!rows.length) {
        showToast('Aucune ligne correspondante trouvée dans le tableau.');
        return;
    }
    const recap = buildVariantRecapFromRow(rows[0]);
    if (!recap) {
        showToast('Aucune colonne descriptive renseignée pour cette ligne.');
        return;
    }
    v.subtitle = recap;
    const parsed = parseRecapSubtitleToColMap(recap);
    if (parsed.matched) variantRecapCols.set(v, new Set(parsed.map.keys()));
    renderChronoSections();
    histCheck('');
    showToast('Récapitulatif mis à jour depuis le tableau.');
}
function refreshAllVariantRecaps() {
    let updated = 0;
    state.chronoSections.forEach(sec => {
        if (sec.flat) return;
        (sec.blocks || []).forEach(blk => {
            (blk.variants || []).forEach(v => {
                const rows = findMatchingTableRowsForVariant(sec, blk, v, v.title);
                if (!rows.length) return;
                const recap = buildVariantRecapFromRow(rows[0]);
                if (recap && v.subtitle !== recap) {
                    v.subtitle = recap;
                    const parsed = parseRecapSubtitleToColMap(recap);
                    if (parsed.matched) variantRecapCols.set(v, new Set(parsed.map.keys()));
                    updated++;
                }
            });
        });
    });
    if (updated > 0) {
        renderChronoSections();
        histCheck('');
        showToast(`${updated} récapitulatif(s) de variante mis à jour.`);
    } else {
        showToast('Tous les récapitulatifs sont déjà à jour.');
    }
}
function compareRefIdsAlpha(a, b) {
    const refA = extractVariantRefId(a) || plainCell(a || '');
    const refB = extractVariantRefId(b) || plainCell(b || '');
    if (!refA && !refB) return 0;
    if (!refA) return 1;
    if (!refB) return -1;
    const phA = /\[[^\]]+\]/.test(refA);
    const phB = /\[[^\]]+\]/.test(refB);
    if (phA !== phB) return phA ? 1 : -1;
    return refA.localeCompare(refB, 'fr', { numeric: true, sensitivity: 'base' });
}
function sortSectionVariantsAlphabetically(sec) {
    if (!sec || sec.flat || !sec.blocks) return false;
    let changed = false;
    sec.blocks.forEach(blk => {
        if (blk.variants && blk.variants.length > 1) {
            const before = blk.variants.map(v => v.title).join('\0');
            blk.variants.sort((a, b) => compareRefIdsAlpha(a.title, b.title));
            const after = blk.variants.map(v => v.title).join('\0');
            if (before !== after) changed = true;
        }
    });
    if (sec.blocks.length > 1) {
        const beforeB = sec.blocks.map(b => (b.variants?.[0]?.title || b.blockName || '')).join('\0');
        sec.blocks.sort((a, b) => {
            const fa = (a.variants && a.variants[0]) ? a.variants[0].title : (a.blockName || '');
            const fb = (b.variants && b.variants[0]) ? b.variants[0].title : (b.blockName || '');
            return compareRefIdsAlpha(fa, fb);
        });
        const afterB = sec.blocks.map(b => (b.variants?.[0]?.title || b.blockName || '')).join('\0');
        if (beforeB !== afterB) changed = true;
    }
    return changed;
}
function parseChronoDateValue(str) {
    const clean = plainCell(str || '');
    if (!clean || /\[[^\]]+\]/.test(clean)) return null;
    const firstPart = clean.split('/')[0].trim();
    const mMy = firstPart.match(/(\d{1,2})\s*[-.]\s*((?:19|20)\d{2})/);
    if (mMy) {
        return parseInt(mMy[2], 10) * 100 + Math.min(12, Math.max(1, parseInt(mMy[1], 10)));
    }
    const mY = firstPart.match(/((?:19|20)\d{2})/);
    if (mY) return parseInt(mY[1], 10) * 100;
    return null;
}
function sortChronoSectionsLogically() {
    const sortableIndices = [];
    const sortableSecs = [];
    state.chronoSections.forEach((sec, idx) => {
        if (!sec) return;
        const grp = inferSectionRefGroup(sec).replace(/\(x\)$/i, '').trim();
        if (!sec.flat || grp) {
            sortableIndices.push(idx);
            sortableSecs.push({
                sec,
                idx,
                grp,
                dt: parseChronoDateValue(inferSectionProdDate(sec) || sec.dateBadge || '')
            });
        }
    });
    if (sortableSecs.length <= 1) return false;
    const sorted = sortableSecs.slice().sort((a, b) => {
        if (a.grp && b.grp) {
            const cmp = compareRefIdsAlpha(a.grp, b.grp);
            if (cmp !== 0) return cmp;
        } else if (a.grp || b.grp) {
            return a.grp ? -1 : 1;
        }
        if (a.dt !== null && b.dt !== null && a.dt !== b.dt) return a.dt - b.dt;
        return a.idx - b.idx;
    });
    let changed = false;
    sorted.forEach((item, pos) => {
        const targetSlot = sortableIndices[pos];
        if (state.chronoSections[targetSlot] !== item.sec) {
            state.chronoSections[targetSlot] = item.sec;
            changed = true;
        }
    });
    return changed;
}
function sortSectionByRefId(secIdx) {
    const sec = state.chronoSections[secIdx];
    if (!sec || sec.flat) return Promise.resolve();
    return confirmAndReconcileSectionById(secIdx).then(function({ confirmed, res }) {
        const curSec = state.chronoSections.includes(sec) ? sec : state.chronoSections[secIdx];
        const varsChanged = curSec ? sortSectionVariantsAlphabetically(curSec) : false;
        const secsChanged = sortChronoSectionsLogically();
        const changed = !!(confirmed && res && res.changed) || varsChanged || secsChanged;
        (state.chronoSections || []).forEach(s => {
            (s.blocks || []).forEach(blk => {
                if (blk.variants) variantInsertPos.set(blk, blk.variants.length);
            });
        });
        sortTableRowsByRefId(true);
        renderChronoSections();
        if (confirmed && res && res.movedCount > 0) {
            histCheck('');
            const detail = res.createdSecRefs.length ? ' (' + res.createdSecRefs.join(', ') + ')' : '';
            showToast(`${res.movedCount} variante(s) d'un autre ID séparée(s) dans une nouvelle section${detail} et affichage trié chronologiquement.`);
        } else if (changed) {
            histCheck('');
            showToast('Affichage trié par ordre logique et chronologique de Réf. ID.');
        } else {
            showToast('Les variantes et sections sont déjà triées par ordre logique et chronologique.');
        }
    });
}
function isSectionAlphaSorted(sec) {
    if (!sec || sec.flat || !sec.blocks) return true;
    for (const blk of sec.blocks) {
        if (!blk.variants || blk.variants.length <= 1) continue;
        for (let k = 1; k < blk.variants.length; k++) {
            if (compareRefIdsAlpha(blk.variants[k - 1].title, blk.variants[k].title) > 0) return false;
        }
    }
    return true;
}
function autoChapters() {
    const ci = roleIdx('refId');
    if (ci < 0) { showToast('Le tableau n\'a pas de colonne « Réf. ID » : rien à générer.'); return; }

    // 1. Détection des colonnes du tableau
    const coliCouleur = state.tableCols.findIndex(c => colRole(c.label) === 'couleur' || /^couleurs?$/i.test((c.label || '').trim()));
    const coliCond = state.tableCols.findIndex(c => /(conditionnement|bo[îi]te|emballage|baot|etui|[ée]tui)/i.test((c.label || '').trim()));

    let coliDateCond = -1;
    let coliDateProd = -1;
    state.tableCols.forEach((c, idx) => {
        const lbl = (c.label || '').trim();
        if (/date.*(cond|bo[îi]te|emballage)/i.test(lbl)) {
            coliDateCond = idx;
        } else if (/date|prod|p[ée]riode|ann[ée]e/i.test(lbl)) {
            if (coliDateProd < 0) coliDateProd = idx;
        }
    });

    // 2. Regrouper les lignes du tableau par SECTION : une section par 'Réf.'-'ID'(x)
    const sectionsMap = new Map();
    const allTableRefKeys = new Set();

    state.tableRows.forEach((r, i) => {
        const refIdVal = plainCell(cellOf(i, ci).t);
        if (!refIdVal) return;

        allTableRefKeys.add(refKey(refIdVal));

        const refVal = tableCell(i, 'ref');
        const idVal = tableCell(i, 'id');
        const rangVal = tableCell(i, 'rang');
        const sousRangVal = tableCell(i, 'sousRang');

        const refGroupVal = buildSectionRefGroupFromRow(i);
        let groupKey = '';
        if (refGroupVal) {
            groupKey = refGroupVal.replace(/\(x\)$/i, '');
        } else if (sousRangVal && refIdVal.endsWith('-' + sousRangVal)) {
            groupKey = refIdVal.slice(0, -(sousRangVal.length + 1));
        } else {
            const parts = refIdVal.split('-');
            groupKey = (parts.length > 2 && /^\d{2}$/.test(parts[parts.length - 1]))
                ? parts.slice(0, -1).join('-')
                : refIdVal;
        }
        const shortKey = idVal || (idVal + rangVal) || (groupKey.includes('-') ? groupKey.split('-').pop() : groupKey);
        const displayRefGroup = refGroupVal || (groupKey + '(x)');

        const couleurVal = tableCell(i, 'couleur') || ((coliCouleur >= 0) ? plainCell(cellOf(i, coliCouleur).t) : '');
        const condVal = tableCell(i, 'cond') || ((coliCond >= 0) ? plainCell(cellOf(i, coliCond).t) : '');
        const dateCondVal = (coliDateCond >= 0) ? (tableCell(i, 'dateCond') || plainCell(cellOf(i, coliDateCond).t)) : '';
        const dateProdVal = (coliDateProd >= 0) ? (tableCell(i, 'date') || plainCell(cellOf(i, coliDateProd).t)) : '';
        const groupRefVal = buildBlockGroupRefFromRow(i);
        const formattedProdDate = formatProdDate(dateProdVal);

        if (!sectionsMap.has(groupKey)) {
            sectionsMap.set(groupKey, {
                groupKey,
                refGroupVal: displayRefGroup,
                shortKey,
                refVal,
                idVal,
                rangVal,
                blockName: condVal,
                blockDates: dateCondVal,
                blockGroupRef: groupRefVal,
                blockGroupDate: formattedProdDate,
                variantes: []
            });
        } else {
            const secData = sectionsMap.get(groupKey);
            if (!secData.refVal && refVal) secData.refVal = refVal;
            if (!secData.blockName && condVal) secData.blockName = condVal;
            if (!secData.blockDates && dateCondVal) secData.blockDates = dateCondVal;
            if (!secData.blockGroupRef && groupRefVal) secData.blockGroupRef = groupRefVal;
            if (!secData.blockGroupDate && formattedProdDate) secData.blockGroupDate = formattedProdDate;
        }

        const recapSubtitle = buildVariantRecapFromRow(i);
        const listeVar = sectionsMap.get(groupKey).variantes;
        if (!listeVar.some(v => refKey(v.refId) === refKey(refIdVal))) {
            listeVar.push({
                refId: refIdVal,
                couleur: couleurVal,
                recapSubtitle: recapSubtitle,
                cond: condVal,
                dates: dateCondVal,
                groupRef: groupRefVal,
                groupDate: formattedProdDate
            });
        }
    });

    // Tri alphabétique des variantes dans chaque section
    sectionsMap.forEach(secData => {
        secData.variantes.sort((a, b) => compareRefIdsAlpha(a.refId, b.refId));
    });

    // Helper pour retrouver la section existante correspondant à un groupe du tableau
    const findMatchingSection = (data) => {
        const targetChapId = chapSlug(data.groupKey);
        const targetGroupLower = data.refGroupVal.toLowerCase();
        const exact = state.chronoSections.find(sec => {
            if (sec.id && sec.id.toLowerCase() === targetChapId.toLowerCase()) return true;
            const curRefGrp = inferSectionRefGroup(sec).toLowerCase();
            return !!(curRefGrp && curRefGrp === targetGroupLower);
        });
        if (exact) return exact;
        const varKeys = new Set(data.variantes.map(dv => refKey(dv.refId)));
        return state.chronoSections.find(sec => {
            if (sec.flat) return false;
            const curRefGrp = inferSectionRefGroup(sec).replace(/\(x\)$/i, '').trim().toLowerCase();
            if (curRefGrp && curRefGrp !== data.groupKey.toLowerCase()) {
                const hasForeignMeta = (sec.blocks || []).some(b => (b.variants || []).some(v => {
                    const m = getVariantGroupMeta(sec, b, v);
                    return m && m.groupKey.toLowerCase() !== data.groupKey.toLowerCase();
                }));
                if (hasForeignMeta) return false;
            }
            return (sec.blocks || []).some(blk =>
                (blk.variants || []).some(v => {
                    const vRef = extractVariantRefId(v.title);
                    if (vRef && varKeys.has(refKey(vRef))) return true;
                    return data.variantes.some(dv => v.title && v.title.includes(dv.refId));
                })
            );
        });
    };

    const buildSectionTitle = (data) => {
        const refPart = data.refVal || data.groupKey;
        const labelPart = data.blockName || data.shortKey || data.groupKey;
        return 'Réf. ' + refPart + ' : ' + labelPart;
    };

    // 3. Planifier les mises à jour sur les sections existantes + variantes manquantes
    const sectionPlans = [];
    const missingSections = [];

    sectionsMap.forEach((data, groupKey) => {
        const sec = findMatchingSection(data);
        if (!sec) {
            missingSections.push(groupKey);
            return;
        }

        let fieldsChanged = 0;
        const missingVariants = [];
        const targetChapId = chapSlug(groupKey);
        const autoTitle = buildSectionTitle(data);

        const needsIdUpdate = !sec.id || (sec.id.startsWith('chap-') && sec.id !== targetChapId);
        const needsRefGroupUpdate = inferSectionRefGroup(sec) !== data.refGroupVal;
        const needsProdDateUpdate = (coliDateProd >= 0) && (inferSectionProdDate(sec) !== data.blockGroupDate) && (!!data.blockGroupDate || /\[Date/i.test(inferSectionProdDate(sec)));
        const isPlaceholderOrAutoTitle = !sec.title ||
            /\[Code Bo[îi]te\]|\[R[ÉE]F[ÉE]RENCE\]/i.test(sec.title) ||
            /^R[ée]f\.\s+[A-Z0-9_-]+-[0-9]+[A-Z]?\s*:/i.test(sec.title);
        const needsTitleUpdate = isPlaceholderOrAutoTitle && sec.title !== autoTitle;
        const needsDateBadgeUpdate = data.blockDates && (!sec.dateBadge || sec.dateBadge === '[Date début] / [Date fin]') && sec.dateBadge !== data.blockDates;
        const needsSort = !isSectionAlphaSorted(sec);

        if (needsIdUpdate) fieldsChanged++;
        if (needsRefGroupUpdate) fieldsChanged++;
        if (needsProdDateUpdate) fieldsChanged++;
        if (needsTitleUpdate) fieldsChanged++;
        if (needsDateBadgeUpdate) fieldsChanged++;
        if (needsSort) fieldsChanged++;

        const targetBlocks = (sec.blocks || []).filter(blk =>
            (blk.variants || []).some(v => {
                const vRef = extractVariantRefId(v.title);
                return data.variantes.some(dv => (vRef && refKey(vRef) === refKey(dv.refId)) || (v.title && v.title.includes(dv.refId)));
            })
        );
        const blocksToSync = targetBlocks.length ? targetBlocks : (sec.blocks && sec.blocks.length ? [sec.blocks[0]] : []);

        blocksToSync.forEach(blk => {
            const blkFirstCond = data.variantes.find(dv => (blk.variants || []).some(v => {
                const vRef = extractVariantRefId(v.title);
                return (vRef && refKey(vRef) === refKey(dv.refId)) || (v.title && v.title.includes(dv.refId));
            }));
            const expectedCond = (blkFirstCond && blkFirstCond.cond) || data.blockName;
            const expectedDates = (blkFirstCond && blkFirstCond.dates) || data.blockDates;
            const expectedGroupRef = (blkFirstCond && blkFirstCond.groupRef) || data.blockGroupRef;
            const expectedGroupDate = (blkFirstCond && blkFirstCond.groupDate) || data.blockGroupDate;

            if (expectedCond && blk.blockName !== expectedCond) fieldsChanged++;
            if (expectedDates && blk.blockDates !== expectedDates) fieldsChanged++;
            if (expectedGroupRef && blk.blockGroupRef !== expectedGroupRef) fieldsChanged++;
            if (expectedGroupDate && blk.blockGroupDate !== expectedGroupDate) fieldsChanged++;
        });

        data.variantes.forEach(dv => {
            let foundVar = null;
            for (const blk of (sec.blocks || [])) {
                const match = (blk.variants || []).find(v => {
                    const vRef = extractVariantRefId(v.title);
                    return (vRef && refKey(vRef) === refKey(dv.refId)) || (v.title && v.title.includes(dv.refId));
                });
                if (match) { foundVar = match; break; }
            }
            if (!foundVar) {
                missingVariants.push(dv);
            } else if (dv.recapSubtitle) {
                if (foundVar.subtitle !== dv.recapSubtitle) fieldsChanged++;
            } else if (dv.couleur && !/\[Couleur/i.test(dv.couleur)) {
                const isPlaceholderSub = !foundVar.subtitle || /\[Couleur/i.test(foundVar.subtitle);
                const nextSub = dv.couleur;
                if (isPlaceholderSub && foundVar.subtitle !== nextSub) fieldsChanged++;
            }
        });

        if (fieldsChanged > 0 || missingVariants.length > 0) {
            sectionPlans.push({ sec, data, groupKey, fieldsChanged, missingVariants, blocksToSync });
        }
    });

    // 4. Identifier les sections ORPHELINES et les variantes ORPHELINES
    const matchedSections = new Set();
    sectionsMap.forEach((data) => {
        const sec = findMatchingSection(data);
        if (sec) matchedSections.add(sec);
    });

    const orphanSections = [];
    const orphanVariants = [];

    state.chronoSections.forEach(sec => {
        if (!matchedSections.has(sec)) {
            if (!sec.id || !sec.id.startsWith('chap-')) return;
            const hasContent = (sec.blocks || []).some(blk =>
                (blk.variants || []).some(v =>
                    (v.galleries && v.galleries.some(g => g.photos && g.photos.some(p => p.src && p.src.trim()))) ||
                    (v.galleries && v.galleries.some(g => g.paras && g.paras.some(p => p.t && p.t.trim())))
                )
            );
            orphanSections.push({ sec, hasContent });
            return;
        }

        if (sec.flat) return;
        (sec.blocks || []).forEach(blk => {
            (blk.variants || []).forEach(v => {
                const vRef = extractVariantRefId(v.title);
                if (!vRef) return;
                if (!allTableRefKeys.has(refKey(vRef))) {
                    const hasContent = (v.galleries || []).some(g =>
                        (g.photos && g.photos.some(p => p.src && p.src.trim())) ||
                        (g.paras && g.paras.some(p => p.t && p.t.trim()))
                    );
                    orphanVariants.push({ sec, blk, v, vRef, hasContent });
                }
            });
        });
    });

    const totalMissingVariants = sectionPlans.reduce((acc, p) => acc + p.missingVariants.length, 0);
    const totalFieldsChanged = sectionPlans.reduce((acc, p) => acc + p.fieldsChanged, 0);

    if (missingSections.length === 0 && totalMissingVariants === 0 && totalFieldsChanged === 0 && orphanSections.length === 0 && orphanVariants.length === 0) {
        showToast('Toutes les sections sont déjà à jour.');
        return;
    }

    // 5. Message de confirmation
    let msg = '';
    if (totalFieldsChanged > 0) {
        msg += '<strong>' + totalFieldsChanged + '</strong> information(s) de section mise(s) à jour avec les valeurs du tableau.<br><br>';
    }
    if (totalMissingVariants > 0) {
        const addedRefs = sectionPlans.flatMap(p => p.missingVariants.map(dv => dv.refId));
        msg += '<strong>' + totalMissingVariants + '</strong> variante(s) manquante(s) vont être ajoutées dans les sections existantes :<br><code class="text-xs">' + escapeHtml(addedRefs.join(', ')) + '</code><br><br>';
    }
    if (missingSections.length > 0) {
        msg += '<strong>' + missingSections.length + '</strong> nouvelle(s) section(s) vont être ajoutées :<br><code class="text-xs">' + escapeHtml(missingSections.map(k => sectionsMap.get(k).refGroupVal).join(', ')) + '</code><br><br>';
    }
    if (orphanVariants.length > 0) {
        msg += '⚠️ <strong>' + orphanVariants.length + '</strong> variante(s) absente(s) du tableau :<br><code class="text-xs">' + escapeHtml(orphanVariants.map(o => o.vRef).join(', ')) + '</code><br>';
        if (orphanVariants.some(o => o.hasContent)) {
            msg += '<span style="color: #b91c1c; font-weight: bold;">Attention :</span> certaines contiennent des photos ou du texte qui seront supprimés.<br>';
        }
        msg += '<br>';
    }
    if (orphanSections.length > 0) {
        msg += '⚠️ <strong>' + orphanSections.length + '</strong> section(s) présente(s) dans l\'éditeur mais absente(s) du tableau :<br><code class="text-xs">' + escapeHtml(orphanSections.map(o => o.sec.title).join(', ')) + '</code><br>';
        if (orphanSections.some(o => o.hasContent)) {
            msg += '<br><span style="color: #b91c1c; font-weight: bold;">Attention :</span> certaines de ces sections contiennent des photos ou du texte. Si vous les supprimez, ces données seront perdues.<br>';
        }
        msg += '<br>Voulez-vous supprimer ces éléments orphelins ?<br><br>';
    }

    const okLabel = (orphanSections.length > 0 || orphanVariants.length > 0 || totalFieldsChanged > 0 || totalMissingVariants > 0)
        ? 'Appliquer les modifications'
        : 'Ajouter les sections';

    askConfirm('Synchronisation des chapitres', msg, okLabel).then(function(ok) {
        if (!ok) return;
        const flatStyle = state.chronoSections.some(sec => sec.flat);

        // 6. Supprimer les variantes orphelines d'abord (avant tri)
        if (orphanVariants.length > 0) {
            const orphanSet = new Set(orphanVariants.map(o => o.v));
            state.chronoSections.forEach(sec => {
                (sec.blocks || []).forEach(blk => {
                    blk.variants = (blk.variants || []).filter(v => !orphanSet.has(v));
                });
            });
        }

        // 7. Appliquer les mises à jour et variantes manquantes aux sections existantes
        sectionPlans.forEach(({ sec, data, groupKey, missingVariants, blocksToSync }) => {
            const targetChapId = chapSlug(groupKey);
            const autoTitle = buildSectionTitle(data);

            if (!sec.id || (sec.id.startsWith('chap-') && sec.id !== targetChapId)) sec.id = targetChapId;
            sec.refGroup = data.refGroupVal;
            if (coliDateProd >= 0 && (data.blockGroupDate || /\[Date/i.test(inferSectionProdDate(sec)))) {
                sec.prodDate = data.blockGroupDate;
            }
            const isPlaceholderOrAutoTitle = !sec.title ||
                /\[Code Bo[îi]te\]|\[R[ÉE]F[ÉE]RENCE\]/i.test(sec.title) ||
                /^R[ée]f\.\s+[A-Z0-9_-]+-[0-9]+[A-Z]?\s*:/i.test(sec.title);
            if (isPlaceholderOrAutoTitle) sec.title = autoTitle;
            if (data.blockDates && (!sec.dateBadge || sec.dateBadge === '[Date début] / [Date fin]')) {
                sec.dateBadge = data.blockDates;
            }

            blocksToSync.forEach(blk => {
                const blkFirstCond = data.variantes.find(dv => (blk.variants || []).some(v => {
                    const vRef = extractVariantRefId(v.title);
                    return (vRef && refKey(vRef) === refKey(dv.refId)) || (v.title && v.title.includes(dv.refId));
                }));
                const expectedCond = (blkFirstCond && blkFirstCond.cond) || data.blockName;
                const expectedDates = (blkFirstCond && blkFirstCond.dates) || data.blockDates;
                const expectedGroupRef = (blkFirstCond && blkFirstCond.groupRef) || data.blockGroupRef;
                const expectedGroupDate = (blkFirstCond && blkFirstCond.groupDate) || data.blockGroupDate;

                if (expectedCond) blk.blockName = expectedCond;
                if (expectedDates) blk.blockDates = expectedDates;
                if (expectedGroupRef) blk.blockGroupRef = expectedGroupRef;
                if (expectedGroupDate) blk.blockGroupDate = expectedGroupDate;
            });

            // Mettre à jour les sous-titres (récapitulatif des colonnes renseignées) des variantes existantes
            data.variantes.forEach(dv => {
                const nextSub = dv.recapSubtitle || (dv.couleur && !/\[Couleur/i.test(dv.couleur) ? dv.couleur : '');
                if (!nextSub) return;
                (sec.blocks || []).forEach(blk => {
                    (blk.variants || []).forEach(v => {
                        const vRef = extractVariantRefId(v.title);
                        if ((vRef && refKey(vRef) === refKey(dv.refId)) || (v.title && v.title.includes(dv.refId))) {
                            if (dv.recapSubtitle || !v.subtitle || /\[Couleur/i.test(v.subtitle)) {
                                v.subtitle = nextSub;
                                const parsed = parseRecapSubtitleToColMap(nextSub);
                                if (parsed.matched) variantRecapCols.set(v, new Set(parsed.map.keys()));
                            }
                        }
                    });
                });
            });

            // Ajouter les variantes manquantes (ou récupérer celles piégées dans une section d'un autre ID) dans la bonne sous-boîte
            const extractMisplacedVariant = (targetSec, refIdVal) => {
                const rk = refKey(refIdVal);
                for (const otherSec of state.chronoSections) {
                    if (otherSec === targetSec || otherSec.flat) continue;
                    for (const otherBlk of (otherSec.blocks || [])) {
                        const idx = (otherBlk.variants || []).findIndex(v => {
                            const vRef = extractVariantRefId(v.title) || plainCell(v.title);
                            return vRef && refKey(vRef) === rk;
                        });
                        if (idx >= 0) {
                            return otherBlk.variants.splice(idx, 1)[0];
                        }
                    }
                }
                return null;
            };

            if (missingVariants.length > 0) {
                if (!sec.blocks || sec.blocks.length === 0) {
                    sec.blocks = [{
                        blockName: data.blockName,
                        blockDates: data.blockDates,
                        blockId: '',
                        blockGroupRef: data.blockGroupRef,
                        blockGroupDate: data.blockGroupDate,
                        variants: []
                    }];
                }
                missingVariants.forEach(dv => {
                    let targetBlk = null;
                    if (dv.cond) {
                        targetBlk = sec.blocks.find(b => plainCell(b.blockName) === dv.cond);
                        if (!targetBlk) {
                            const placeholderBlk = sec.blocks.find(b => !b.blockName || /\[Code Bo[îi]te\]/i.test(b.blockName));
                            if (placeholderBlk) {
                                placeholderBlk.blockName = dv.cond;
                                if (dv.dates) placeholderBlk.blockDates = dv.dates;
                                if (dv.groupRef) placeholderBlk.blockGroupRef = dv.groupRef;
                                if (dv.groupDate) placeholderBlk.blockGroupDate = dv.groupDate;
                                targetBlk = placeholderBlk;
                            } else {
                                targetBlk = {
                                    blockName: dv.cond,
                                    blockDates: dv.dates || data.blockDates,
                                    blockId: '',
                                    blockGroupRef: dv.groupRef || data.blockGroupRef,
                                    blockGroupDate: dv.groupDate || data.blockGroupDate,
                                    variants: []
                                };
                                sec.blocks.push(targetBlk);
                            }
                        }
                    } else {
                        targetBlk = blocksToSync[0] || sec.blocks[0];
                    }
                    const movedVar = extractMisplacedVariant(sec, dv.refId);
                    const nextSub = dv.recapSubtitle || (dv.couleur && !/\[Couleur/i.test(dv.couleur) ? dv.couleur : '');
                    if (movedVar) {
                        movedVar.title = 'Réf. ID : ' + dv.refId;
                        if (nextSub && (dv.recapSubtitle || !movedVar.subtitle || /\[Couleur/i.test(movedVar.subtitle))) {
                            movedVar.subtitle = nextSub;
                        }
                        targetBlk.variants.push(movedVar);
                    } else {
                        targetBlk.variants.push({
                            title: 'Réf. ID : ' + dv.refId,
                            subtitle: nextSub,
                            hadVariantRecap: true,
                            galleries: [{ legend: '', paras: [], photos: [] }]
                        });
                    }
                });
            }

            // Trier les Réf. ID par ordre alphabétique dans la section
            sortSectionVariantsAlphabetically(sec);
        });

        // 8. Ajouter les nouvelles sections (une par Réf.-ID(x), sous-boîtes par conditionnement, Réf. ID triées alphabétiquement)
        missingSections.forEach(groupKey => {
            const secData = sectionsMap.get(groupKey);
            const blocksMap = new Map();
            secData.variantes.forEach(v => {
                const bKey = v.cond || '__default__';
                if (!blocksMap.has(bKey)) {
                    blocksMap.set(bKey, {
                        blockName: v.cond || secData.blockName,
                        blockDates: v.dates || secData.blockDates,
                        blockId: '',
                        blockGroupRef: v.groupRef || secData.blockGroupRef || ('Réf. ID : ' + secData.refGroupVal),
                        blockGroupDate: v.groupDate || secData.blockGroupDate,
                        variants: []
                    });
                }
                let existingMisplaced = null;
                const rk = refKey(v.refId);
                for (const otherSec of state.chronoSections) {
                    if (otherSec.flat) continue;
                    for (const otherBlk of (otherSec.blocks || [])) {
                        const idx = (otherBlk.variants || []).findIndex(ov => {
                            const ovRef = extractVariantRefId(ov.title) || plainCell(ov.title);
                            return ovRef && refKey(ovRef) === rk;
                        });
                        if (idx >= 0) {
                            existingMisplaced = otherBlk.variants.splice(idx, 1)[0];
                            break;
                        }
                    }
                    if (existingMisplaced) break;
                }
                const nextSub = v.recapSubtitle || (v.couleur && !/\[Couleur/i.test(v.couleur) ? v.couleur : '');
                if (existingMisplaced) {
                    existingMisplaced.title = 'Réf. ID : ' + v.refId;
                    if (nextSub && (v.recapSubtitle || !existingMisplaced.subtitle || /\[Couleur/i.test(existingMisplaced.subtitle))) {
                        existingMisplaced.subtitle = nextSub;
                    }
                    blocksMap.get(bKey).variants.push(existingMisplaced);
                } else {
                    blocksMap.get(bKey).variants.push({
                        title: 'Réf. ID : ' + v.refId,
                        subtitle: nextSub,
                        hadVariantRecap: true,
                        galleries: [{ legend: '', paras: [], photos: [] }]
                    });
                }
            });

            const sec = {
                id: chapSlug(groupKey),
                refGroup: secData.refGroupVal,
                prodDate: secData.blockGroupDate || '',
                title: buildSectionTitle(secData),
                dateBadge: secData.blockDates || '',
                flat: flatStyle,
                noCard: false,
                blocks: Array.from(blocksMap.values())
            };
            sortSectionVariantsAlphabetically(sec);
            state.chronoSections.push(sec);
        });

        // Nettoyer les blocs devenus vides après déplacement de variantes mal placées
        state.chronoSections.forEach(s => {
            if (!s.flat && s.blocks && s.blocks.length > 1) {
                s.blocks = s.blocks.filter(b => b.variants && b.variants.length > 0);
            }
        });

        // 9. Supprimer les sections orphelines et maintenir l'ordre logique et chronologique
        if (orphanSections.length > 0) {
            const idsToRemove = new Set(orphanSections.map(o => o.sec.id));
            state.chronoSections = state.chronoSections.filter(sec => !idsToRemove.has(sec.id));
        }

        sortChronoSectionsLogically();
        sortTableRowsByRefId(true);
        state.tableLinkCol = ci;
        syncTitleVehicleFromFirstRow();
        renderTableEditor();
        renderChronoSections();
        histCheck('');

        let toastMsg = '';
        if (totalFieldsChanged > 0) toastMsg += totalFieldsChanged + ' mise(s) à jour. ';
        if (totalMissingVariants > 0) toastMsg += totalMissingVariants + ' variante(s) ajoutée(s). ';
        if (missingSections.length > 0) toastMsg += missingSections.length + ' section(s) ajoutée(s). ';
        if (orphanVariants.length > 0) toastMsg += orphanVariants.length + ' variante(s) supprimée(s). ';
        if (orphanSections.length > 0) toastMsg += orphanSections.length + ' section(s) supprimée(s).';
        showToast(toastMsg.trim());
    });
}

        // Synchronise le champ "Sous-boîte" des sections avec la colonne "CONDITIONNEMENT" du tableau
function syncSousBoiteFromTable() {
    const coliCond = state.tableCols.findIndex(c => /(conditionnement|bo[îi]te|emballage|baot|etui|[ée]tui)/i.test((c.label || '').trim()));
    const ciRefId = roleIdx('refId');
    
    if (coliCond < 0 || ciRefId < 0) return;

    // On parcourt toutes les sections
    state.chronoSections.forEach(sec => {
        sec.blocks.forEach(blk => {
            // On cherche à quelle ligne du tableau correspond cette section
            // On se base sur la première variante de la section pour retrouver la Ref. ID
            if (!blk.variants || !blk.variants.length) return;
            
            const firstVarRef = blk.variants[0].title.replace(/^Réf\. ID\s*:\s*/i, '').trim();
            
            // On cherche la ligne correspondante dans le tableau
            const rowIdx = state.tableRows.findIndex((r, i) => plainCell(cellOf(i, ciRefId).t) === firstVarRef);
            
            if (rowIdx >= 0) {
                // On lit la valeur de la colonne CONDITIONNEMENT pour cette ligne
                const newCond = plainCell(cellOf(rowIdx, coliCond).t);
                
                // Si la valeur a changé, on met à jour et on re-rend
                if (blk.blockName !== newCond) {
                    blk.blockName = newCond;
                    // On met à jour le DOM directement pour éviter un re-rendu complet du tableau
                    const inputs = document.querySelectorAll(`input[oninput*="chronoSections"][oninput*="blocks"][oninput*="blockName"]`);
                    // Plus simple : on relance le rendu des sections
                    // Mais attention à ne pas perdre le focus...
                }
            }
        });
    });
    
    // On relance le rendu des sections pour afficher la nouvelle valeur
    renderChronoSections();
}

// --- Légendes automatiques : « Réf. - Réf. ID - Véhicule » ---
// Clé de comparaison d'une Réf. ID et identifiant de chapitre associé (« VL 013 » → « chap-VL-013 »)
function refKey(t) { return plainCell(t).toLowerCase().replace(/\s+/g, '-'); }
function chapSlug(t) { return 'chap-' + plainCell(t).replace(/\s+/g, '-'); }
function plainCell(html) {
    return String(html || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}
// Colonnes par défaut d'une nouvelle fiche
function defaultTableCols() {
    return [
        { label: 'FABRICANT', th: ' class="col-fab"', td: ' class="center"' },
        { label: 'SÉRIE', th: ' class="col-serie"', td: ' class="center"' },
        { label: 'Réf.', th: ' class="col-ref"', td: ' class="bg-yellow center bold"' },
        { label: 'ID', th: '', td: ' class="center"' },
        { label: 'Rang', th: '', td: ' class="center"' },
        { label: 'Sous rang', th: '', td: ' class="center"' },
        { label: 'Réf. ID', th: ' class="col-id"', td: ' class="center"' },
        { label: 'CONDITIONNEMENT', th: ' class="col-cond"', td: ' class="bg-yellow center bold"' },
        { label: 'DATE COND', th: ' class="col-date"', td: ' class="bg-yellow center"' },
        { label: 'VÉHICULE', th: ' class="col-vehicule"', td: ' class="bg-yellow center bold"' },
        { label: 'DATE PROD', th: ' class="col-date"', td: ' class="bg-yellow center"' },
        { label: 'COULEUR', th: ' class="col-couleur"', td: ' class="bg-yellow center"' },
        { label: 'DÉCORATION', th: '', td: ' class="center"' },
        { label: 'CHÂSSIS', th: '', td: ' class="center"' },
        { label: 'COULEUR CHÂSSIS', th: '', td: ' class="center"' },
        { label: 'TYPE ROUES', th: '', td: ' class="center"' },
        { label: 'COULEUR ROUES', th: '', td: ' class="center"' },
        { label: 'PHARES', th: '', td: ' class="center"' },
        { label: 'COULEUR PHARES', th: '', td: ' class="center"' },
        { label: 'FEUX', th: '', td: ' class="center"' },
        { label: 'COULEUR FEUX', th: '', td: ' class="center"' },
        { label: 'SUSPENSIONS', th: '', td: ' class="center"' },
        { label: 'TRANSMISSION', th: '', td: ' class="center"' },
        { label: 'COULEUR TRANSMISSION', th: '', td: ' class="center"' },
        { label: 'ATTELAGE', th: '', td: ' class="center"' },
        { label: 'BÂCHE', th: '', td: ' class="center"' },
        { label: 'ÉTRAVE', th: '', td: ' class="center"' },
        { label: 'ACCESSOIRES', th: '', td: ' class="center"' },
        { label: 'REMARQUES', th: ' class="col-remarques"', td: ' class="bg-yellow"' }
    ];
}
// 1. Reconnaissance des colonnes (ajout optionnel de Fabricant / Série si présent dans le tableau)
function colRole(label) {
    const t = String(label || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (/^ref\.? ?id\b/.test(t) || /^ref\.? ?commerciale/.test(t)) return 'refId';
    if (/^fabricant$|^id ?fabricant/.test(t)) return 'fabricant';
    if (/^serie$/.test(t)) return 'serie';
    if (/^ref\.?$|^ref\.? ?catalogue/.test(t)) return 'ref';
    if (/^id$|^variante/.test(t)) return 'id';
    if (/^rang$/.test(t)) return 'rang';
    if (/^sous ?rang$/.test(t)) return 'sousRang';
    if (/^date.*(cond|boite|emballage)/.test(t)) return 'dateCond';
    if (/conditionnement|^boite/.test(t)) return 'cond';
    if (/^vehicule/.test(t)) return 'vehicule';
    if (/^couleurs?$/.test(t)) return 'couleur';
    if (/^date/.test(t)) return 'date';
    if (/^remarque/.test(t)) return 'remarques';
    return '';
}
// 2. Validation d'un segment (interdiction stricte du tiret '-' dans chaque segment)
function validateRefSegment(role, rawVal) {
    const v = String(rawVal || '').trim();
    if (!v) return { valid: true, value: '' };
    if (v.indexOf('-') !== -1) return { valid: false, value: v, reason: 'Le caractère "-" est interdit dans un segment' };
    const patterns = {
        fabricant: /^[A-Z0-9]{3}$/,
        serie: /^[A-Z0-9_]{8}$/,
        ref: /^[A-Z0-9_/]+$/,
        id: /^\d{2}$/,
        rang: /^[A-Z]+$/,
        sousRang: /^\d{2}$/
    };
    const rx = patterns[role];
    if (!rx) return { valid: true, value: v };
    return { valid: rx.test(v), value: v, reason: 'Format invalide pour ' + role };
}

// 3. Construction canonique du Réf. ID avec séparateur '-'
//    Conforme au §6 aménagé : on TRONQUE fabricant à 3 car. et série à 8 car.
//    Le sous-rang '01' est bien pris en compte (plus de règle "sauf 01").
function computeRowRefId(rowIdx) {
    const fabRaw   = String(tableCell(rowIdx, 'fabricant') || '').trim().toUpperCase();
    const serieRaw = String(tableCell(rowIdx, 'serie')     || '').trim().toUpperCase();
    const ref      = String(tableCell(rowIdx, 'ref')       || '').trim().toUpperCase();
    const id       = String(tableCell(rowIdx, 'id')        || '').trim();
    const rang     = String(tableCell(rowIdx, 'rang')      || '').trim().toUpperCase();
    const sousRang = String(tableCell(rowIdx, 'sousRang')  || '').trim();

    // Troncature : 3 premiers caractères du fabricant, 8 premiers de la série
    const fab   = fabRaw.slice(0, 3);
    const serie = serieRaw.slice(0, 8);

    // Rien à construire si tous les segments sont vides
    if (!fab && !serie && !ref && !id && !rang && !sousRang) return '';

    // Validation légère des segments numériques (ID et sous-rang sur 2 chiffres)
    // (les segments texte sont acceptés tels quels après troncature)
    const idOK       = !id       || /^\d{2}$/.test(id);
    const sousRangOK = !sousRang || /^\d{2}$/.test(sousRang);
    if (!idOK || !sousRangOK) return '';

    // En-tête : fabricant - serie - ref (séparés par '-')
    const head = [fab, serie, ref].filter(Boolean);

    // Bloc collé id+rang+sousRang : "01A" ou "01A-02"
    let bloc = '';
    if (id || rang) bloc = id + rang;
    if (sousRang)   bloc += '-' + sousRang;

    const segments = [...head, bloc].filter(Boolean);
    return segments.join('-');
}

function hasAutoRefIdFormula() {
    return roleIdx('refId') >= 0 && roleIdx('ref') >= 0 && (roleIdx('id') >= 0 || roleIdx('rang') >= 0);
}
function updateTableCellInputDOM(rowIdx, colIdx, val) {
    const trs = Array.from(document.querySelectorAll('#table-editor-body tr')).filter(
        tr => !tr.classList.contains('insert-row-separator') && !tr.classList.contains('row-clipboard-banner')
    );
    if (trs[rowIdx]) {
        const td = trs[rowIdx].querySelector(`td[data-col-idx="${colIdx}"]`);
        const inputEl = td ? td.querySelector('input, textarea') : null;
        if (inputEl) inputEl.value = val;
    }
}
function updateTableCellMergedDOM(rowIdx, colIdx, val, isMerged) {
    const trs = Array.from(document.querySelectorAll('#table-editor-body tr')).filter(
        tr => !tr.classList.contains('insert-row-separator') && !tr.classList.contains('row-clipboard-banner')
    );
    if (!trs[rowIdx]) return;
    const td = trs[rowIdx].querySelector(`td[data-col-idx="${colIdx}"]`);
    if (!td) return;
    const inputEl = td.querySelector('input, textarea');
    if (inputEl) {
        inputEl.value = val;
        inputEl.disabled = !!isMerged;
        const role = colRole(state.tableCols[colIdx]?.label || '');
        const isAutoRefId = (role === 'refId' && hasAutoRefIdFormula());
        inputEl.className = `w-full px-2 py-1 rounded border ${isMerged ? 'bg-stone-100 text-stone-400 border-stone-200' : (isAutoRefId ? 'bg-amber-50/80 text-stone-800 border-amber-300 font-mono font-semibold' : (role === 'refId' ? 'border-stone-300 font-mono font-semibold' : 'border-stone-300 bg-yellow-50/60'))}`;
    }
    const btn = td.querySelector('button');
    if (btn && rowIdx > 0) {
        btn.className = `mt-0.5 w-full text-[10px] px-1 py-0.5 rounded ${isMerged ? 'bg-amber-200 text-amber-900 font-semibold' : 'text-stone-400 hover:bg-stone-100'}`;
        btn.textContent = isMerged ? '↑ Fusionné' : 'Séparé';
        btn.title = isMerged ? 'Fusionné avec la ligne du dessus (cliquer pour séparer)' : 'Cliquer pour fusionner avec la ligne du dessus';
    }
}
function autoMergeFirstRowColumn(colIdx, opts) {
    opts = opts || {};
    if (colIdx < 0 || state.tableRows.length <= 1) return false;
    const row0 = state.tableRows[0];
    if (!row0 || !row0.cells[colIdx]) return false;
    row0.cells[colIdx].m = false;
    const masterVal = row0.cells[colIdx].t || '';
    if (isPlaceholderCellVal(masterVal)) return false;

    const masterPlain = plainCell(masterVal);
    const oldMasterPlain = opts.oldMasterVal !== undefined ? plainCell(opts.oldMasterVal) : null;
    let changed = false;

    for (let r = 1; r < state.tableRows.length; r++) {
        const row = state.tableRows[r];
        if (!row) continue;
        if (!row.cells[colIdx]) row.cells[colIdx] = { t: '', m: false };
        const c = row.cells[colIdx];
        const curPlain = plainCell(c.t);
        const canMerge = !!c.m ||
            (!!opts.forceOverwrite && !c._manualUnmerge) ||
            isPlaceholderCellVal(c.t) ||
            curPlain === masterPlain ||
            (!!oldMasterPlain && !isPlaceholderCellVal(oldMasterPlain) && curPlain === oldMasterPlain);

        if (canMerge) {
            if (c.t !== masterVal || !c.m) {
                c.t = masterVal;
                c.m = true;
                delete c._manualUnmerge;
                changed = true;
                if (opts.syncDomOnly) updateTableCellMergedDOM(r, colIdx, masterVal, true);
            }
        }
    }
    return changed;
}
function autoMergeSerieColumn(opts) {
    opts = opts || {};
    const ciSerie = roleIdx('serie');
    if (ciSerie < 0 || state.tableRows.length === 0) return false;
    const n = state.tableRows.length;
    const resolved = new Array(n);
    for (let r = 0; r < n; r++) {
        const c = state.tableRows[r]?.cells[ciSerie];
        if (!c) { resolved[r] = ''; continue; }
        if (r === 0) { c.m = false; resolved[0] = c.t || ''; }
        else resolved[r] = c.m ? resolved[r - 1] : (c.t || '');
    }
    if (n <= 1) return false;

    let changed = false;
    let prevVal = resolved[0];
    for (let r = 1; r < n; r++) {
        const row = state.tableRows[r];
        if (!row) continue;
        if (!row.cells[ciSerie]) row.cells[ciSerie] = { t: '', m: false };
        const c = row.cells[ciSerie];
        const curVal = resolved[r];
        if (opts.skipRowIdx === r) {
            prevVal = c.m ? prevVal : curVal;
            continue;
        }
        const curPlain = plainCell(curVal);
        const prevPlain = plainCell(prevVal);
        const sameNonEmpty = !isPlaceholderCellVal(curVal) && !isPlaceholderCellVal(prevVal) && curPlain === prevPlain;

        if (sameNonEmpty) {
            if (!c._manualUnmerge) {
                if (c.t !== prevVal || !c.m) {
                    c.t = prevVal;
                    c.m = true;
                    changed = true;
                    if (opts.syncDomOnly) updateTableCellMergedDOM(r, ciSerie, prevVal, true);
                }
            }
        } else {
            if (c.m || c.t !== curVal) {
                if (c.m) {
                    c.t = curVal;
                    c.m = false;
                    changed = true;
                    if (opts.syncDomOnly) updateTableCellMergedDOM(r, ciSerie, curVal, false);
                }
            }
            if (curPlain !== prevPlain) delete c._manualUnmerge;
        }
        prevVal = c.m ? prevVal : curVal;
    }
    return changed;
}
function applyAutoTableMerges(opts) {
    let changed = false;
    const ciFab = roleIdx('fabricant');
    const ciVeh = roleIdx('vehicule');
    if (ciFab >= 0 && autoMergeFirstRowColumn(ciFab, opts)) changed = true;
    if (ciVeh >= 0 && autoMergeFirstRowColumn(ciVeh, opts)) changed = true;
    if (autoMergeSerieColumn(opts)) changed = true;
    return changed;
}

function buildBlockGroupRefFromRow(rowIdx) {
    if (rowIdx === undefined || rowIdx < 0) return '';
    const refVal = tableCell(rowIdx, 'ref');
    const idVal = tableCell(rowIdx, 'id');
    if (!refVal && !idVal) return '';
    const code = (refVal && idVal) ? `${refVal}-${idVal}` : (refVal || idVal);
    return `Réf. ID : ${code}(x)`;
}

function formatProdDate(val) {
    const s = plainCell(val || '');
    if (!s) return '';
    return (s.startsWith('(') && s.endsWith(')')) ? s : `(${s})`;
}

function propagateRefIdChange(oldRefId, newRefId, rowIdx) {
    const oldId = plainCell(oldRefId || '');
    const newId = plainCell(newRefId || '');
    if (!oldId || !newId || oldId === newId) return false;

    if (rowIdx !== undefined) {
        const ciRefId = roleIdx('refId');
        const stillUsedElsewhere = ciRefId >= 0 && state.tableRows.some((r, idx) => idx !== rowIdx && plainCell(cellOf(idx, ciRefId).t).toLowerCase() === oldId.toLowerCase());
        if (stillUsedElsewhere) return false;
    }

    const oldFam = (oldId.match(/^([A-Za-z0-9/\[\]É]+-\d+)/) || [null, oldId])[1];
    const newFam = (newId.match(/^([A-Za-z0-9/\[\]É]+-\d+)/) || [null, newId])[1];
    const oldRefPart = oldId.includes('-') ? oldId.split('-')[0] : '';
    const newRefPart = (rowIdx !== undefined ? tableCell(rowIdx, 'ref') : '') || (newId.includes('-') ? newId.split('-')[0] : '');

    const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const replaceExactToken = (str, from, to) => {
        if (!str || !from || !to || from === to) return str;
        return str.replace(new RegExp(escRe(from) + '(?=$|[^A-Za-z0-9-])', 'g'), to);
    };

    let modifie = false;

    const targetMeta = (rowIdx !== undefined) ? extractGroupMetaFromRefId(newId, rowIdx) : extractGroupMetaFromRefId(newId);
    const targetGroupLower = targetMeta && targetMeta.groupKey ? targetMeta.groupKey.toLowerCase() : '';

    state.chronoSections.forEach(sec => {
        let secChanged = false;
        if (sec.id === chapSlug(oldId)) { sec.id = chapSlug(newId); secChanged = true; }
        else if (sec.id === chapSlug(oldFam)) { sec.id = chapSlug(newFam); secChanged = true; }

        const totalVarsInSec = (sec.blocks || []).reduce((acc, b) => acc + (b.variants ? b.variants.length : 0), 0);

        (sec.blocks || []).forEach(blk => {
            (blk.variants || []).forEach(v => {
                const linkedRowForVar = variantLinkedRow.get(v);
                if (rowIdx !== undefined && linkedRowForVar && linkedRowForVar !== state.tableRows[rowIdx]) {
                    return;
                }
                const vtRaw = plainCell(v.title || '');
                const isThisVar = (vtRaw === 'Réf. ID : ' + oldId || vtRaw === oldId || vtRaw === 'Réf. ID : ' + newId || vtRaw === newId ||
                    (rowIdx !== undefined && linkedRowForVar === state.tableRows[rowIdx]));
                if (v.title) {
                    const vt = replaceExactToken(v.title, oldId, newId);
                    if (vt !== v.title) {
                        v.title = vt;
                        if (rowIdx !== undefined && state.tableRows[rowIdx]) variantLinkedRow.set(v, state.tableRows[rowIdx]);
                        secChanged = true;
                    }
                }
                if (isThisVar && rowIdx !== undefined && state.tableRows[rowIdx]) {
                    variantLinkedRow.set(v, state.tableRows[rowIdx]);
                }
                if (v.subtitle) {
                    const vs = replaceExactToken(v.subtitle, oldId, newId);
                    if (vs !== v.subtitle) { v.subtitle = vs; secChanged = true; }
                }
                (v.galleries || []).forEach(gal => {
                    if (gal.legend) {
                        const gl = replaceExactToken(gal.legend, oldId, newId);
                        if (gl !== gal.legend) { gal.legend = gl; secChanged = true; }
                    }
                    (gal.photos || []).forEach(ph => {
                        if (ph.caption) {
                            let pc = replaceExactToken(ph.caption, oldId, newId);
                            if (oldRefPart && newRefPart && oldRefPart !== newRefPart && !tableCell(rowIdx, 'fabricant')) {
                                pc = pc.replace(new RegExp('^' + escRe(oldRefPart) + '(?=\\s*-)'), newRefPart);
                            }
                            if (pc !== ph.caption) { ph.caption = pc; secChanged = true; }
                        }
                        if (ph.alt) {
                            const pa = replaceExactToken(ph.alt, oldId, newId);
                            if (pa !== ph.alt) { ph.alt = pa; secChanged = true; }
                        }
                    });
                });
            });

            const hasMatchingVariant = (blk.variants || []).some(v => {
                const vt = plainCell(v.title || '');
                return vt === 'Réf. ID : ' + oldId || vt === oldId || vt === 'Réf. ID : ' + newId || vt === newId ||
                    (rowIdx !== undefined && variantLinkedRow.get(v) === state.tableRows[rowIdx]);
            });
            const allSameGroupInSec = !targetGroupLower || (sec.blocks || []).every(b => (b.variants || []).every(v => {
                const m = getVariantGroupMeta(sec, b, v);
                return !m || m.groupKey.toLowerCase() === targetGroupLower;
            }));
            if (hasMatchingVariant && rowIdx !== undefined && (allSameGroupInSec || totalVarsInSec <= 1)) {
                const groupRef = buildBlockGroupRefFromRow(rowIdx);
                if (groupRef && blk.blockGroupRef !== groupRef) {
                    blk.blockGroupRef = groupRef;
                    secChanged = true;
                }
                const secRefGrp = buildSectionRefGroupFromRow(rowIdx);
                if (secRefGrp) {
                    if (sec.refGroup !== secRefGrp) { sec.refGroup = secRefGrp; secChanged = true; }
                    const nextChap = sectionSlugFromRefGroup(secRefGrp);
                    if (nextChap && sec.id !== nextChap) { sec.id = nextChap; secChanged = true; }
                }
            } else if (blk.blockGroupRef && rowIdx === undefined) {
                let gr = replaceExactToken(blk.blockGroupRef, oldId, newId);
                if (oldFam && newFam) gr = replaceExactToken(gr, oldFam, newFam);
                if (gr !== blk.blockGroupRef) { blk.blockGroupRef = gr; secChanged = true; }
            }
        });

        if (sec.title) {
            const allSameGroupInSec = !targetGroupLower || (sec.blocks || []).every(b => (b.variants || []).every(v => {
                const m = getVariantGroupMeta(sec, b, v);
                return !m || m.groupKey.toLowerCase() === targetGroupLower;
            }));
            if (allSameGroupInSec || totalVarsInSec <= 1) {
                let t = replaceExactToken(sec.title, oldId, newId);
                if (oldRefPart && newRefPart && oldRefPart !== newRefPart && !tableCell(rowIdx, 'fabricant')) {
                    t = t.replace(new RegExp('(R[ée]f\.?\\s*)' + escRe(oldRefPart) + '(?=$|[^A-Za-z0-9-])', 'i'), '$1' + newRefPart);
                }
                if (t !== sec.title) { sec.title = t; secChanged = true; }
            }
        }

        if (secChanged) {
            sortSectionVariantsAlphabetically(sec);
            modifie = true;
        }
    });

    // Mettre à jour aussi le titre H1 / onglet si la référence globale change
    if (oldRefPart && newRefPart && oldRefPart !== newRefPart && (rowIdx === undefined || !tableCell(rowIdx, 'fabricant'))) {
        const reRefTitle = new RegExp('(R[ée]f\.?\\s*)' + escRe(oldRefPart) + '(?=$|[^A-Za-z0-9-])', 'i');
        if (state.docTitle && reRefTitle.test(state.docTitle)) {
            state.docTitle = state.docTitle.replace(reRefTitle, '$1' + newRefPart);
            const elDoc = document.getElementById('inp-doc-title');
            if (elDoc) elDoc.value = state.docTitle;
        }
        if (state.h1 && reRefTitle.test(state.h1)) {
            state.h1 = state.h1.replace(reRefTitle, '$1' + newRefPart);
            const elH1 = document.getElementById('inp-h1');
            if (elH1) elH1.value = state.h1;
        }
    }

    return modifie;
}

function recalcAllRefIds(doRender) {
    const ciRefId = roleIdx('refId');
    if (ciRefId < 0 || !hasAutoRefIdFormula()) return false;
    let anyChanged = false;
    for (let r = 0; r < state.tableRows.length; r++) {
        const cell = state.tableRows[r].cells[ciRefId];
        if (!cell) continue;
        const oldVal = cell.t || '';
        if (oldVal) state.tableRows[r]._lastRefId = oldVal;
        const newVal = cell.m ? (state.tableRows[r - 1]?.cells[ciRefId]?.t || '') : computeRowRefId(r);
        if (oldVal !== newVal) {
            cell.t = newVal;
            updateTableCellInputDOM(r, ciRefId, newVal);
            const refToReplace = oldVal || state.tableRows[r]._lastRefId || '';
            if (!cell.m && newVal && refToReplace && propagateRefIdChange(refToReplace, newVal, r)) {
                anyChanged = true;
            }
        }
        if (newVal) state.tableRows[r]._lastRefId = newVal;
    }
    if (anyChanged && doRender) {
        renderChronoSections();
    }
    return anyChanged;
}
function roleIdx(role) { return state.tableCols.findIndex(c => colRole(c.label) === role); }
function cellOf(rowIdx, ci) { const r = state.tableRows[rowIdx]; return (r && r.cells[ci]) ? r.cells[ci] : { t: '', m: false }; }
// Valeur d'une cellule du tableau pour un rôle donné (« refId », « vehicule »…), en tenant compte des fusions avec la ligne du dessus
function tableCell(rowIdx, role) {
    const ci = roleIdx(role);
    if (ci < 0) return '';
    let i = rowIdx;
    while (i > 0 && cellOf(i, ci).m) i--;
    return plainCell(cellOf(i, ci).t);
}
function findRowByRefId(id) {
    const ci = roleIdx('refId');
    if (ci < 0) return -1;
    const k = String(id || '').trim().toLowerCase();
    return state.tableRows.findIndex((r, i) => plainCell(cellOf(i, ci).t).toLowerCase() === k);
}
function computeAutoCaptions(only) {
    const rows = state.tableRows;
    const byRefId = new Map();
    const idCi = roleIdx('refId');
    rows.forEach((r, i) => { const k = idCi >= 0 ? plainCell(cellOf(i, idCi).t).toLowerCase() : ''; if (k && !byRefId.has(k)) byRefId.set(k, i); });
    const changes = [], missing = [], noVehicle = [];
    let total = 0;
    state.chronoSections.forEach((sec, si) => sec.blocks.forEach((blk, bi) => blk.variants.forEach((v, vi) => {
        const photos = [];
        v.galleries.forEach((g, gi) => g.photos.forEach((ph, pi) => {
            if (only && (only.si !== si || only.bi !== bi || only.vi !== vi || only.gi !== gi)) return;
            if (ph.src && ph.src.trim()) photos.push({ gi, pi, ph });
        }));
        if (!photos.length) return;
        total += photos.length;
        const m = (v.title || '').match(/R[ée]f\.?\s*ID\s*:?\s*(.+)$/i);
        const secRef = sec.id ? sec.id.replace(/^chap-/, '') : (((sec.title || '').match(/^R[ée]f\.?\s*([^\s:]+)/i) || [])[1] || '');
        const refId = plainCell(m ? m[1] : (v.title || secRef));
        let ref = '', veh = '';
        const idx = byRefId.get(refId.toLowerCase());
        if (idx !== undefined) { ref = tableCell(idx, 'ref'); veh = tableCell(idx, 'vehicule'); }
        // Réf. : colonne du tableau, sinon titre de la section / du bloc (« Réf. 144 : … »), sinon début de la Réf. ID (144-01A → 144)
        if (!ref) { const mr = ((sec.title || '') + ' ' + (blk.blockName || '')).match(/R[ée]f\.?\s*([^\s:]+)/i); ref = mr ? plainCell(mr[1]) : ''; }
        if (!ref && refId.indexOf('-') > 0) ref = refId.split('-')[0];
        if (!veh && ref) { const j = rows.findIndex((r, k) => tableCell(k, 'ref') === ref && tableCell(k, 'vehicule')); if (j >= 0) veh = tableCell(j, 'vehicule'); }
        if (!ref) ref = refId;
        if (!refId || !ref) { missing.push(refId || v.title || '(sans titre)'); return; }
        if (!veh) noVehicle.push(refId);
        const caption = [ref, ref !== refId ? refId : '', veh].filter(Boolean).join(' - ');
        photos.forEach(({ gi, pi, ph }) => changes.push({ si, bi, vi, gi, pi, caption, old: ph.caption || '' }));
    })));
    return { changes: changes.filter(c => c.old !== c.caption), unchanged: changes.length - changes.filter(c => c.old !== c.caption).length, missing, noVehicle, total };
}
// Sans argument : toutes les galeries ; avec (si, bi, vi, gi) : uniquement cette galerie / sous-galerie
function applyAutoCaptions(si, bi, vi, gi) {
    const scoped = si !== undefined;
    const r = computeAutoCaptions(scoped ? { si, bi, vi, gi } : null);
    const where = scoped ? (gi > 0 ? 'de cette sous-galerie' : 'de cette galerie') : 'de la fiche';
    if (r.total === 0) { showToast('Aucune photo ' + where + ' : rien à nommer.'); return; }
    if (r.changes.length === 0 && r.missing.length === 0) { showToast('Les légendes ' + where + ' sont déjà au format « Réf. - Réf. ID - Véhicule ».'); return; }
    let msg = '';
    if (r.changes.length) {
        msg += '<strong>' + r.changes.length + '</strong> légende(s) ' + where + ' seront remplacées par le format <em>Réf. - Réf. ID - Véhicule</em>.<br><br>Exemple :<br><code class="text-xs">' + escapeHtml(r.changes[0].caption) + '</code>';
    } else {
        msg += 'Aucune légende à modifier.';
    }
    if (r.noVehicle.length) msg += '<br><br>⚠️ Véhicule non renseigné dans le tableau pour : <strong>' + escapeHtml(r.noVehicle.slice(0, 6).join(', ')) + (r.noVehicle.length > 6 ? '…' : '') + '</strong> (légende sans véhicule).';
    if (r.missing.length) msg += '<br><br>⚠️ Ignoré (référence introuvable) : <strong>' + escapeHtml(r.missing.slice(0, 6).join(', ')) + (r.missing.length > 6 ? '…' : '') + '</strong>.';
    msg += '<br><br><span class="text-xs text-stone-500">Vous pourrez annuler avec le bouton ↶ Retour.</span>';
    if (r.changes.length === 0) { askConfirm('Nommage des légendes photos', msg, 'OK'); return; }
    askConfirm('Nommage des légendes photos', msg, 'Appliquer').then(function(ok) {
        if (!ok) return;
        r.changes.forEach(c => {
            state.chronoSections[c.si].blocks[c.bi].variants[c.vi].galleries[c.gi].photos[c.pi].caption = c.caption;
            fhPush(`state.chronoSections[${c.si}].blocks[${c.bi}].variants[${c.vi}].galleries[${c.gi}].photos[${c.pi}].caption`, c.old, c.caption, false);
        });
        renderChronoSections();
        histCheck('');
        showToast(r.changes.length + ' légende(s) mise(s) à jour.');
    });
}

// Libellé du bouton d'export selon le navigateur ; raccourci Ctrl+S
document.addEventListener('DOMContentLoaded', function() {
    const l = document.getElementById('export-btn-label');
    if (l && typeof window.showSaveFilePicker === 'function') l.textContent = 'Enregistrer sous…';
    // Sans accès aux dossiers (Firefox, Safari), « Enregistrer » ne ferait que télécharger : on garde seulement « Télécharger »
    const direct = document.getElementById('btn-save-direct');
    if (direct && typeof window.showOpenFilePicker !== 'function') direct.classList.add('hidden');
    initInsertPositionDrag();
});
document.addEventListener('keydown', function(e) {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveToFile();
    }
});

// Modale de confirmation au style de l'éditeur (renvoie une Promise<boolean>)
let confirmResolver = null;
let confirmCustomValidator = null;
function resetConfirmCustomArea() {
    confirmCustomValidator = null;
    const customEl = document.getElementById('modal-confirm-custom');
    if (customEl) {
        customEl.innerHTML = '';
        customEl.classList.add('hidden');
    }
    const card = document.getElementById('modal-confirm-card');
    if (card) {
        card.classList.remove('max-w-lg');
        card.classList.add('max-w-md');
    }
    const okBtn = document.getElementById('modal-confirm-ok');
    if (okBtn) okBtn.disabled = false;
}
function askConfirm(title, message, okLabel) {
    if (confirmResolver) { const r0 = confirmResolver; confirmResolver = null; r0(confirmCustomValidator ? { confirmed: false } : false); }
    resetConfirmCustomArea();
    document.getElementById('modal-confirm-title').textContent = title;
    document.getElementById('modal-confirm-msg').innerHTML = message;
    document.getElementById('modal-confirm-cancel').classList.remove('hidden');
    document.getElementById('modal-confirm-ok').textContent = okLabel || 'Continuer';
    document.getElementById('modal-confirm').classList.remove('hidden');
    return new Promise(function(resolve) { confirmResolver = resolve; });
}
function showAlertPopup(title, message, okLabel) {
    if (confirmResolver) { const r0 = confirmResolver; confirmResolver = null; r0(confirmCustomValidator ? { confirmed: false } : false); }
    resetConfirmCustomArea();
    document.getElementById('modal-confirm-title').textContent = title;
    document.getElementById('modal-confirm-msg').innerHTML = message;
    document.getElementById('modal-confirm-cancel').classList.add('hidden');
    document.getElementById('modal-confirm-ok').textContent = okLabel || 'OK';
    document.getElementById('modal-confirm').classList.remove('hidden');
    return new Promise(function(resolve) { confirmResolver = resolve; });
}
function resolveConfirm(result) {
    if (result && confirmCustomValidator) {
        const check = confirmCustomValidator();
        if (!check || !check.valid) return;
        document.getElementById('modal-confirm').classList.add('hidden');
        document.getElementById('modal-confirm-cancel').classList.remove('hidden');
        resetConfirmCustomArea();
        if (confirmResolver) { const r = confirmResolver; confirmResolver = null; r(check.value); }
        return;
    }
    const wasCustom = !!confirmCustomValidator;
    document.getElementById('modal-confirm').classList.add('hidden');
    document.getElementById('modal-confirm-cancel').classList.remove('hidden');
    resetConfirmCustomArea();
    if (confirmResolver) {
        const r = confirmResolver;
        confirmResolver = null;
        r(wasCustom ? { confirmed: false } : result);
    }
}
function toggleFileMenu(ev) {
    if (ev) ev.stopPropagation();
    const menu = document.getElementById('file-menu-dropdown');
    if (!menu) return;
    if (menu.classList.contains('hidden')) openFileMenu();
    else closeFileMenu();
}
function openFileMenu() {
    const menu = document.getElementById('file-menu-dropdown');
    const btn = document.getElementById('btn-file-menu');
    const chev = document.getElementById('file-menu-chevron');
    if (menu) menu.classList.remove('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    if (chev) chev.classList.add('rotate-180');
}
function closeFileMenu() {
    const menu = document.getElementById('file-menu-dropdown');
    const btn = document.getElementById('btn-file-menu');
    const chev = document.getElementById('file-menu-chevron');
    if (menu) menu.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    if (chev) chev.classList.remove('rotate-180');
}
document.addEventListener('click', function(e) {
    const container = document.getElementById('file-menu-container');
    const menu = document.getElementById('file-menu-dropdown');
    if (container && menu && !menu.classList.contains('hidden') && !container.contains(e.target)) {
        closeFileMenu();
    }
});
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape') {
        const menu = document.getElementById('file-menu-dropdown');
        if (menu && !menu.classList.contains('hidden')) {
            closeFileMenu();
            return;
        }
        const cw = document.getElementById('modal-conformity-warn');
        if (cw && !cw.classList.contains('hidden')) {
            resolveConformityWarn('cancel');
            return;
        }
        const stdSecModal = document.getElementById('modal-standardize-sections');
        if (stdSecModal && !stdSecModal.classList.contains('hidden')) {
            cancelStandardizeSectionsModal();
            return;
        }
        const stdModal = document.getElementById('modal-standardize');
        if (stdModal && !stdModal.classList.contains('hidden')) {
            cancelStandardizeModal();
            return;
        }
        const ghOpen = document.getElementById('modal-github-open');
        if (ghOpen && !ghOpen.classList.contains('hidden')) {
            closeGithubOpenModal();
            return;
        }
        if (confirmResolver) resolveConfirm(false);
    }
});

let srcText = null;            // texte du fichier d'origine tel qu'il a été chargé (null pour une fiche créée dans l'éditeur)
let srcBase = null;            // photo des zones de la fiche au chargement, pour savoir ce qui a été modifié
let srcNonFaithful = new Set(); // chapitres d'origine dont la structure est particulière (normalisée si on les modifie)
let lastParseNoFootnote = false; // vrai si la fiche lue n'avait pas de pied de page
let lastParseConverted = false; // vrai si la fiche lue a été mise au format standard (modèle Réf. 71)
let openConfirmed = false;      // l'utilisateur a déjà confirmé l'ouverture d'un autre fichier
let leavingConfirmed = false;   // l'utilisateur a déjà confirmé qu'il quitte la page
let historyGuarded = false;

// Clic sur « Ouvrir un .html » : popup AVANT le sélecteur de fichier
// Ouverture avec le sélecteur du navigateur quand il existe (Chrome, Edge…) : on récupère une poignée sur le fichier,
// ce qui permet ensuite de l'enregistrer dans son dossier d'origine. Sinon : sélecteur classique (Firefox, Safari).
async function pickAndLoadFile() {
    try {
        const [handle] = await window.showOpenFilePicker({
            multiple: false,
            types: [{ description: 'Fichier HTML', accept: { 'text/html': ['.html', '.htm'] } }]
        });
        const file = await handle.getFile();
        loadFile(file, handle);
    } catch (err) {
        if (err && err.name === 'AbortError') return;
        console.warn('Sélecteur de fichiers indisponible, retour au sélecteur classique', err);
        openConfirmed = true;
        document.getElementById('file-input').click();
    }
}
function openLocalHtmlFromMenu(ev) {
    closeFileMenu();
    if (typeof window.showOpenFilePicker === 'function') {
        guardOpenClick(ev);
        return;
    }
    const input = document.getElementById('file-input');
    if (!input) return;
    if (!isDirty() || openConfirmed) {
        input.click();
        return;
    }
    askConfirm(
        'Modifications non sauvegardées',
        'La fiche en cours contient des modifications non sauvegardées.<br><br>Ouvrir un autre fichier la remplacera et ces modifications seront perdues.',
        'Choisir un fichier'
    ).then(function(ok) {
        if (ok) { openConfirmed = true; input.click(); }
    });
}
function guardOpenClick(ev) {
    if (typeof window.showOpenFilePicker === 'function') {
        if (ev) ev.preventDefault();
        if (isDirty() && !openConfirmed) {
            askConfirm(
                'Modifications non sauvegardées',
                'La fiche en cours contient des modifications non sauvegardées.<br><br>Ouvrir un autre fichier la remplacera et ces modifications seront perdues.',
                'Choisir un fichier'
            ).then(function(ok) { if (ok) { openConfirmed = true; pickAndLoadFile(); } });
            return;
        }
        pickAndLoadFile();
        return;
    }
    if (openConfirmed || !isDirty()) return;
    if (ev) ev.preventDefault();
    const input = (ev && ev.target) || document.getElementById('file-input');
    askConfirm(
        'Modifications non sauvegardées',
        'La fiche en cours contient des modifications non sauvegardées.<br><br>Ouvrir un autre fichier la remplacera et ces modifications seront perdues.',
        'Choisir un fichier'
    ).then(function(ok) {
        if (ok && input) { openConfirmed = true; input.click(); }
    });
}
// Si le sélecteur de fichier est annulé, on retire l'autorisation
document.addEventListener('cancel', function() { openConfirmed = false; }, true);

// Bouton « Retour » du navigateur (ou geste de retour sur mobile)
// Une entrée d'historique « garde » est ajoutée dès la première interaction (exigence des navigateurs).
function installHistoryGuard() {
    if (historyGuarded) return;
    historyGuarded = true;
    history.pushState({ solidoGuard: true }, '');
}
['pointerdown', 'keydown'].forEach(function(t) {
    document.addEventListener(t, installHistoryGuard, { once: true });
});
window.addEventListener('popstate', function() {
    if (!historyGuarded || leavingConfirmed) return;
    if (!isDirty()) {
        leavingConfirmed = true;
        history.back();
        setTimeout(function() { leavingConfirmed = false; }, 1500);
        return;
    }
    history.pushState({ solidoGuard: true }, ''); // on reste sur la page
    askConfirm(
        'Quitter la page ?',
        'La fiche en cours contient des modifications non sauvegardées. Si vous quittez la page, elles seront perdues.',
        'Quitter sans sauvegarder'
    ).then(function(ok) {
        if (ok) {
            leavingConfirmed = true;
            history.go(-2);
            setTimeout(function() { leavingConfirmed = false; }, 1500);
        }
    });
});

// Alerte du navigateur si on quitte / recharge / ferme l'onglet avec des modifications non sauvegardées
window.addEventListener('beforeunload', function(e) {
    if (leavingConfirmed || !isDirty()) return;
    e.preventDefault();
    e.returnValue = '';
});

// Permettre de valider avec la touche Entrée dans la modale d'export
document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter' && !document.getElementById('modal-export').classList.contains('hidden')) {
        e.preventDefault();
        confirmExport();
    }
    if (e.key === 'Enter' && !document.getElementById('modal-github').classList.contains('hidden')) {
        e.preventDefault();
        confirmGithubSave();
    }
    if (e.key === 'Enter' && !document.getElementById('modal-github-open').classList.contains('hidden')) {
        const act = document.activeElement;
        if (!act || act.id !== 'modal-github-open-filter') {
            e.preventDefault();
            confirmGithubOpen();
        }
    }
});

window.onload = function() {
    resetState();
    setupDragAndDrop();
};

function resetState() {
    state = {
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
    originalStyleHTML = '';
    originalScriptHTML = '';
    currentFilename = '';
    insertPosition = 0;
    rowClipboard = null;
    document.getElementById('current-filename').textContent = 'Fichier : aucun fichier chargé';
    srcText = null; srcBase = null; srcNonFaithful = new Set();
    markSaved();
    histReset();
}

function startNewSheet() {
    if (isDirty()) {
        const parts = [];
        if (state.tableRows.length > 0) parts.push(`${state.tableRows.length} ligne(s) de tableau`);
        if (state.chronoSections.length > 0) parts.push(`${state.chronoSections.length} section(s) chronologique(s)`);
        if (state.introParagraphs.length > 0) parts.push(`${state.introParagraphs.length} paragraphe(s) d'intro`);
        const details = parts.length > 0 ? ' (' + parts.join(', ') + ')' : '';
        askConfirm(
            'Modifications non sauvegardées',
            'Créer une nouvelle fiche vierge ? Le contenu actuel' + details + ' sera perdu.',
            'Créer quand même'
        ).then(function(ok) { if (ok) doStartNewSheet(); });
        return;
    }
    doStartNewSheet();
}

function doStartNewSheet() {
    resetState();
    const tplHtml = getTemplateHtmlSync('modeleVierge');
    if (tplHtml) {
        parseHTMLToState(tplHtml);
        recalcAllRefIds();
        currentFilename = 'MODELE_ETUDE_VIERGE.html';
        document.getElementById('current-filename').textContent = 'Fichier : ' + currentFilename;
        markSaved();
        histReset();
    }
    
    // Masquer l'accueil, afficher l'éditeur
    document.getElementById('view-start').classList.add('hidden');
    document.getElementById('view-edit').classList.remove('hidden');
    document.getElementById('view-preview').classList.add('hidden');
    
    renderAllEditors();
    switchMode('edit');
    showToast('Modèle vierge chargé. Vous pouvez commencer à le remplir.');
}

// ---------------------------------------------------------------------------------------------
