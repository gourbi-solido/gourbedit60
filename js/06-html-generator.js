// 3. GÉNÉRATEUR HTML FINAL
// =========================================================================
function getDefaultAssets() {
    const defaultHTML = getTemplateHtmlSync('solidoBase');
    const parser = new DOMParser();
    const doc = parser.parseFromString(defaultHTML, 'text/html');
    const styleEl = doc.querySelector('head style');
    const scripts = doc.querySelectorAll('body script');
    return {
        style: styleEl ? styleEl.outerHTML : '',
        script: scripts.length > 0 ? scripts[scripts.length - 1].outerHTML : ''
    };
}

function getModeleViergeAssets() {
    const rawHTML = getTemplateHtmlSync('modeleVierge');
    if (!rawHTML) return getDefaultAssets();
    const doc = new DOMParser().parseFromString(rawHTML, 'text/html');
    const styleEl = doc.querySelector('head style');
    const scripts = doc.querySelectorAll('body script');
    return {
        style: styleEl ? styleEl.outerHTML : '',
        script: scripts.length > 0 ? scripts[scripts.length - 1].outerHTML : ''
    };
}

const VARIANT_RECAP_CSS = `.variant-recap { display: block; background: #fef9c3; border: 1px solid #e5d88b; border-radius: 8px; padding: 0.45rem 0.75rem; margin: 0.35rem 0 0.5rem; font-size: 0.92rem; color: #3d2b1c; line-height: 1.45; }`;

function buildFinalHTML() {
    const assets = getDefaultAssets();
    let styleHTML = originalStyleHTML || assets.style;
    if (styleHTML && !/\.variant-recap\b/.test(styleHTML)) {
        styleHTML = styleHTML.replace(/<\/style>/i, `        ${VARIANT_RECAP_CSS}\n    </style>`);
    }
    const scriptHTML = originalScriptHTML || assets.script;

    const introHTML = state.introParagraphs
        .map(p => `            <p>${p}</p>`)
        .join('\n');

    const rows = state.tableRows;
    const n = rows.length;
    const cols = state.tableCols;
    // Fusions (rowspan) calculées pour chaque colonne
    const spans = cols.map((c, ci) => {
        const arr = new Array(n).fill(1);
        for (let i = n - 1; i >= 0; i--) {
            if (i > 0 && rows[i].cells[ci] && rows[i].cells[ci].m) { arr[i - 1] += arr[i]; arr[i] = 0; }
        }
        return arr;
    });

    const formatCellText = (txt) => (txt || '').replace(/\r?\n/g, '<br>');
    const rspan = (k) => k > 1 ? ` rowspan="${k}"` : '';
    const chapterIds = new Set(state.chronoSections.map(sec => sec.id).filter(Boolean));
    const variantToChapId = new Map();
    state.chronoSections.forEach(sec => {
        if (!sec.id) return;
        (sec.blocks || []).forEach(blk => {
            (blk.variants || []).forEach(v => {
                const vRef = extractVariantRefId(v.title);
                if (vRef && !variantToChapId.has(refKey(vRef))) variantToChapId.set(refKey(vRef), sec.id);
            });
        });
    });

    const addHiddenAttr = (attrStr, hidden) => {
        if (!hidden) return attrStr || '';
        let a = String(attrStr || '').replace(/\sdata-col-hidden="[^"]*"/gi, '');
        if (/\sstyle="([^"]*)"/i.test(a)) {
            a = a.replace(/\sstyle="([^"]*)"/i, (m, st) => {
                const cleaned = st.split(';').map(x => x.trim()).filter(x => x && !/^display\s*:\s*none$/i.test(x));
                cleaned.push('display:none');
                return ` style="${cleaned.join('; ')}"`;
            });
        } else {
            a += ' style="display:none;"';
        }
        return a + ' data-col-hidden="1"';
    };

    let tableBodyHTML = '';
    rows.forEach((r, i) => {
        tableBodyHTML += `                    <tr${r.trAttr || ''}>\n`;
        cols.forEach((col, ci) => {
            if (spans[ci][i] <= 0) return;
            const cell = r.cells[ci] || { t: '', m: false };
            const rawAttr = (cell.a !== undefined && cell.a !== null) ? cell.a : (col.td || '');
            const attr = addHiddenAttr(rawAttr, !!col.hidden);
            let content = formatCellText(cell.t);
            // Colonne des Réf. ID : lien vers le chapitre correspondant (#chap-…) quand il existe
            if (ci === state.tableLinkCol && cell.t && cell.t.trim()) {
                let href = cell.h || ('#' + chapSlug(cell.t));
                if (!chapterIds.has(href.replace(/^#/, ''))) {
                    const mappedChap = variantToChapId.get(refKey(cell.t));
                    if (mappedChap) href = '#' + mappedChap;
                }
                if (chapterIds.has(href.replace(/^#/, ''))) content = `<a href="${escapeAttr(href)}">${formatCellText(cell.t)}</a>`;
            }
            tableBodyHTML += `                        <td${attr}${rspan(spans[ci][i])}>${content}</td>\n`;
        });
        tableBodyHTML += `                    </tr>\n`;
    });

    const theadHTML = `<thead>
            <tr>
${cols.map(c => `                        <th${addHiddenAttr(c.th || '', !!c.hidden)}>${escapeHtml(c.label)}</th>`).join('\n')}
            </tr>
        </thead>`;
    const colgroupOK = state.tableColgroupHTML && (state.tableColgroupHTML.match(/<col\b/g) || []).length === cols.length;
    let colgroupHTML = '';
    if (colgroupOK) {
        if (cols.some(c => c.hidden)) {
            const tpl = document.createElement('template');
            tpl.innerHTML = state.tableColgroupHTML;
            const cg = tpl.content.firstElementChild;
            if (cg) {
                Array.from(cg.children).forEach((colEl, ci) => {
                    if (cols[ci] && cols[ci].hidden) colEl.style.display = 'none';
                    else colEl.style.display = '';
                });
                colgroupHTML = '\n                ' + cg.outerHTML;
            }
        } else {
            colgroupHTML = '\n                ' + state.tableColgroupHTML;
        }
    }

    let chronoHTML = '';
    const photosOf = (gal) => {
        let h = `                    <div class="photos">\n`;
        gal.photos.forEach(ph => {
            h += `                        <span class="photo-item" data-caption="${escapeAttr(ph.caption)}"><img src="${escapeAttr(ph.src)}" alt="${escapeAttr(ph.alt || 'Photo')}"></span>\n`;
        });
        return h + `                    </div>\n`;
    };
    state.chronoSections.forEach(sec => {
        chronoHTML += `        <!-- ========== ${sec.title || 'Section'} ========== -->\n`;
        chronoHTML += `        <div class="chrono-section"${sec.id ? ` id="${escapeAttr(sec.id)}"` : ''}${sec.secAttr || ''}>\n`;
        chronoHTML += `            <h2>${escapeHtml(sec.title)}${(sec.dateBadge && sec.dateBadge.trim()) || sec.dbEmpty ? ` <span class="date-badge">${escapeHtml(sec.dateBadge || '')}</span>` : ''}</h2>\n`;
        chronoHTML += `        </div>\n`;
        if (sec.noCard && sec.blocks.length === 0) { chronoHTML += `\n`; return; }
        chronoHTML += `        <div class="box-card"${sec.cardAttr || ''}>\n`;

        sec.blocks.forEach(blk => {
            chronoHTML += `            <div class="variant-block"${blk.vbAttr || ''}>\n`;
            if (sec.flat) {
                // Bloc simple : en-tête (gras, pastille ID, dates) puis paragraphes (tels quels) et photos
                const headBits = [];
                if (blk.blockName && blk.blockName.trim()) headBits.push(`<strong style="font-size: 1.1rem; color: #4e3826;">${escapeHtml(blk.blockName)}</strong>`);
                if (blk.blockId && blk.blockId.trim()) headBits.push(`<span class="box-id">${escapeHtml(blk.blockId)}</span>`);
                if ((blk.blockDates && blk.blockDates.trim()) || blk.bdEmpty) headBits.push(`<span class="box-dates">${escapeHtml(blk.blockDates || '')}</span>`);
                if (headBits.length) chronoHTML += `                ${headBits.join(' ')}\n`;
                blk.variants.forEach(v => {
                    chronoHTML += `                <div class="desc"${v.descAttr || ''}>\n`;
                    v.galleries.forEach((gal, gIdx) => {
                        if (gIdx === 0) (gal.paras || []).forEach(pp => { chronoHTML += `                    <p${pp.a || ''}>${pp.t}</p>\n`; });
                        if (!(gal.nph && gal.photos.length === 0)) chronoHTML += photosOf(gal);
                        if (gIdx === v.galleries.length - 1) (gal.parasAfter || []).forEach(pp => { chronoHTML += `                    <p${pp.a || ''}>${pp.t}</p>\n`; });
                    });
                    chronoHTML += `                </div>\n`;
                });
                chronoHTML += `            </div>\n`;
                return;
            }
            chronoHTML += `                <strong style="font-size: 1.1rem; color: #4e3826;">${escapeHtml(blk.blockName)}</strong> ${(blk.blockDates && blk.blockDates.trim()) || blk.bdEmpty ? `<span class="box-dates">${escapeHtml(blk.blockDates || '')}</span>` : ''} <strong style="font-size: 1.1rem; color: #4e3826;">${escapeHtml(blk.blockGroupRef)}</strong> <span class="variant-date">${escapeHtml(blk.blockGroupDate)}</span>\n`;

            blk.variants.forEach((v, vIdx) => {
                const brPrefix = vIdx === 0 ? '<br><br>' : '<br>';
                const recapClean = stripOuterParens(v.subtitle);
                chronoHTML += `                ${brPrefix}<strong>${escapeHtml(v.title)}</strong>\n`;
                if (recapClean) {
                    chronoHTML += `                <div class="variant-recap">${escapeHtml(recapClean)}</div>\n`;
                }
                chronoHTML += `                <div class="desc"${v.descAttr || ''}>\n`;
                v.galleries.forEach(gal => {
                    (gal.paras || []).forEach(pp => {
                        chronoHTML += `                    <p${pp.a || ''}>${pp.t}</p>\n`;
                    });
                    if (gal.legend && gal.legend.trim() !== '') {
                        chronoHTML += `                    <p class="legend">${escapeHtml(gal.legend)}</p>\n`;
                    }
                    chronoHTML += photosOf(gal);
                });
                chronoHTML += `                </div>\n`;
            });

            chronoHTML += `            </div>\n`;
        });

        chronoHTML += `        </div>\n\n`;
    });

    const forumLink = state.footerForumUrl
        ? `<a href="${escapeAttr(state.footerForumUrl)}" target="_blank" rel="noopener noreferrer"><em>${escapeHtml(state.footerForumName || 'Forum Solido')}</em></a>`
        : `<em>${escapeHtml(state.footerForumName || 'Forum Solido')}</em>`;

    let footnoteP1HTML = `<p>Document généré à partir de recherches et de documentations. Les dates sont données à titre indicatif et peuvent être approximatives. Pour toute suggestion ou information complémentaire, se référer au forum ${forumLink}.</p>`;
    if (state.footnoteP1) {
        const tmp = document.createElement('div');
        tmp.innerHTML = state.footnoteP1;
        const link = tmp.querySelector('a');
        if (link) {
            if (state.footerForumUrl) link.setAttribute('href', state.footerForumUrl);
            const target = link.querySelector('em') || link;
            if (state.footerForumName) target.textContent = state.footerForumName;
        }
        footnoteP1HTML = `<p${state.footnoteP1Attr || ''}>${tmp.innerHTML}</p>`;
    }

    return `<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(state.docTitle || 'Fiche Solido')}</title>
    ${styleHTML}
</head>
<body>
    <div class="container">
<h1>${state.h1}</h1>
<div class="subhead">${state.subhead}</div>

${state.introParagraphs.length ? `        <div class="intro-text">
${introHTML}
</div>

` : ''}        <!-- ========== TABLEAU DES VARIANTES ========== -->
<div class="table-container">
    <table class="custom-table">${colgroupHTML}
        ${theadHTML}
        <tbody>
${tableBodyHTML}                </tbody>
    </table>
</div>
<!-- ========== FIN DU TABLEAU ========== -->

${chronoHTML}        <div class="footnote">
    ${footnoteP1HTML}
${state.footerDate && state.footerDate.trim() ? `            <p${state.footnoteP2Attr !== null ? state.footnoteP2Attr : ' style="text-align:right; font-size:0.8rem;"'}>${escapeHtml(state.footerDate)}</p>
` : ''}        </div>
    </div>

    <!-- ====== DIAPORAMA ====== -->
    <div class="lightbox" id="lightbox">
<button class="close-btn" id="lightbox-close" aria-label="Fermer">✕</button>
<div class="lightbox-stage">
    <div class="lightbox-img-wrap">
        <button class="nav-btn prev" id="lightbox-prev" aria-label="Précédent">‹</button>
        <img class="main-img" src="" alt="Photo agrandie" id="lightbox-img">
        <button class="nav-btn next" id="lightbox-next" aria-label="Suivant">›</button>
    </div>
    <div class="counter" id="lightbox-counter">1 / 1</div>
    <div class="caption" id="lightbox-caption"></div>
</div>
    </div>

    ${scriptHTML}
</body>
</html>`;
}

// =========================================================================
