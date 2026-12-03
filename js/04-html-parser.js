// 1. PARSEUR HTML -> OBJET ÉTAT (STATE)
// =========================================================================
function parseHTMLToState(htmlString) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlString, 'text/html');

    const styleEls = Array.from(doc.querySelectorAll('head style')).filter(el => el.id !== 'gourbedit-largeur');
    originalStyleHTML = styleEls.map(el => el.outerHTML).join('\n    ');
    const scripts = doc.querySelectorAll('body script');
    originalScriptHTML = scripts.length > 0 ? scripts[scripts.length - 1].outerHTML : '';

    state.docTitle = doc.title || '';
    const h1El = doc.querySelector('.container h1');
    state.h1 = h1El ? h1El.innerHTML.trim() : '';
    const subEl = doc.querySelector('.subhead');
    state.subhead = subEl ? subEl.innerHTML.trim() : '';

    state.introParagraphs = Array.from(doc.querySelectorAll('.intro-text p')).map(p => p.innerHTML.trim());

    state.tableRows = [];
    state.tableCols = [];
    state.tableLinkCol = -1;
    const trs = Array.from(doc.querySelectorAll('.custom-table tbody tr'));
    const headCells = Array.from(doc.querySelectorAll('.custom-table thead th'));
    const colgroupEl = doc.querySelector('.custom-table colgroup');
    const stripHiddenAttr = (s) => String(s || '')
        .replace(/\sdata-col-hidden="[^"]*"/gi, '')
        .replace(/\sstyle="([^"]*)"/gi, (m, st) => {
            const cleaned = st.split(';').map(x => x.trim()).filter(x => x && !/^display\s*:\s*none$/i.test(x)).join('; ');
            return cleaned ? ` style="${cleaned}"` : '';
        });
    if (colgroupEl) {
        Array.from(colgroupEl.children).forEach(colEl => {
            if (/display\s*:\s*none/i.test(colEl.getAttribute('style') || '')) {
                const st = colEl.getAttribute('style').split(';').map(x => x.trim()).filter(x => x && !/^display\s*:\s*none$/i.test(x)).join('; ');
                if (st) colEl.setAttribute('style', st);
                else colEl.removeAttribute('style');
            }
        });
    }
    state.tableColgroupHTML = colgroupEl ? colgroupEl.outerHTML.trim() : '';
    // Attributs d'un élément (classes, styles...) hors rowspan, pour les restituer à l'identique
    const attrsOf = (el) => Array.from(el.attributes)
        .filter(a => a.name.toLowerCase() !== 'rowspan')
        .map(a => ` ${a.name}="${escapeAttr(a.value)}"`).join('');

    // Nombre de colonnes : celui de l'en-tête (sinon de la 1re ligne)
    let NCOLS = headCells.length;
    if (NCOLS === 0 && trs.length) NCOLS = trs[0].querySelectorAll('td').length;
    if (NCOLS === 0) { state.tableCols = defaultTableCols(); NCOLS = state.tableCols.length; }
    else {
        for (let ci = 0; ci < NCOLS; ci++) {
            const th = headCells[ci];
            const isHidden = th ? (th.getAttribute('data-col-hidden') === '1' || /(?:^|;)\s*display\s*:\s*none\b/i.test(th.getAttribute('style') || '')) : false;
            state.tableCols.push({
                label: th ? th.textContent.replace(/\s+/g, ' ').trim() : 'Colonne ' + (ci + 1),
                th: th ? stripHiddenAttr(attrsOf(th)) : '',
                td: '',
                hidden: isHidden
            });
        }
    }

                const spansActive = new Array(NCOLS).fill(null);
    const linkCount = new Array(NCOLS).fill(0);
    trs.forEach(tr => {
        const tds = Array.from(tr.querySelectorAll('td'));
        let tdCursor = 0;
        const cells = [];
        let col = 0;

        while (col < NCOLS) {
            if (spansActive[col] && spansActive[col].remaining > 0) {
                cells.push({ t: spansActive[col].t, m: true });
                spansActive[col].remaining--;
                col++;
                continue;
            }
            const td = tds[tdCursor++];
            if (!td) {
                cells.push({ t: '', m: false });
                col++;
                continue;
            }

            let t = td.innerHTML.replace(/\r?\n\s*/g, ' ').replace(/<br\s*\/?>/gi, '\n').trim();
            const cell = { t, m: false, a: stripHiddenAttr(attrsOf(td)) };
            const only = td.children.length === 1 && td.children[0].tagName === 'A' ? td.children[0] : null;
            const href = only ? (only.getAttribute('href') || '') : '';
            if (only && /^#chap-/.test(href) && only.textContent.trim() === td.textContent.trim() && !only.querySelector('*')) {
                cell.t = only.innerHTML.replace(/\s+/g, ' ').trim();
                if (href !== '#' + chapSlug(cell.t)) cell.h = href;
                linkCount[col]++;
            }

            const rSpan = parseInt(td.getAttribute('rowspan') || '1', 10);
            const cSpan = parseInt(td.getAttribute('colspan') || '1', 10);

            if (rSpan > 1) {
                spansActive[col] = { remaining: rSpan - 1, t: cell.t };
            }
            cells.push(cell);
            col++;

            // Si la cellule s'étend sur plusieurs colonnes (colspan > 1), remplir les colonnes suivantes
            for (let c = 1; c < cSpan && col < NCOLS; c++) {
                if (rSpan > 1) {
                    spansActive[col] = { remaining: rSpan - 1, t: '' };
                }
                cells.push({ t: '', m: false, a: cell.a });
                col++;
            }
        }
        state.tableRows.push({ cells, trAttr: attrsOf(tr) });
    });

    // Colonne dont la majorité des cellules sont des liens vers les chapitres
    const idCol0 = state.tableCols.findIndex(c => colRole(c.label) === 'refId');
    const linkCol = linkCount.reduce((best, c, ci) => (c > (linkCount[best] || 0) ? ci : best), idCol0 >= 0 ? idCol0 : 0);
    if (state.tableRows.length && linkCount[linkCol] >= Math.ceil(state.tableRows.length / 2)) state.tableLinkCol = linkCol;

    state.chronoSections = [];
    lastParseConverted = false;
    const chronoEls = Array.from(doc.querySelectorAll('.chrono-section'));
    const attrsStr = (el) => Array.from(el.attributes).map(a => ` ${a.name}="${escapeAttr(a.value)}"`).join('');
    const cleanHtml = (el) => el.innerHTML.replace(/\r?\n\s*/g, ' ').trim();
    // Bloc « simple » : un en-tête (gras, pastille ID, dates) puis texte et photos, sans variantes imbriquées
    const isFlatVB = (vb) => {
        const st = Array.from(vb.children).filter(e => e.tagName === 'STRONG');
        return st.length <= 1 && !vb.querySelector(':scope > .variant-date') && vb.querySelectorAll(':scope > .desc').length >= 1;
    };
    chronoEls.forEach((chronoEl, secK) => {
        const secId = chronoEl.getAttribute('id') || '';
        const attrsExcept = (el, names) => Array.from(el.attributes).filter(a => !names.includes(a.name)).map(a => ` ${a.name}="${escapeAttr(a.value)}"`).join('');
        const secAttr = attrsExcept(chronoEl, ['id', 'class']);
        const h2 = chronoEl.querySelector('h2');
        let secTitle = '';
        let secDate = '';
        let dbEmpty = false;
        if (h2) {
            const badge = h2.querySelector('.date-badge');
            secDate = badge ? badge.textContent.trim() : '';
            dbEmpty = !!badge && secDate === '';
            const h2Clone = h2.cloneNode(true);
            if (h2Clone.querySelector('.date-badge')) h2Clone.querySelector('.date-badge').remove();
            secTitle = h2Clone.textContent.trim();
        }

        const blocks = [];
        const nextEl = chronoEl.nextElementSibling;
        const hasCard = !!(nextEl && nextEl.classList.contains('box-card'));
        let hasLegacySectionMarkup = false;
        if (hasCard) {
            if (nextEl.querySelector('.box-header, .box-title, .variant')) {
                hasLegacySectionMarkup = true;
            }
            nextEl.querySelectorAll('.variant-block').forEach(vb => {
                const strongs = Array.from(vb.children).filter(el => el.tagName === 'STRONG');
                const boxDatesEl = vb.querySelector('.box-dates');
                const varDateEl = vb.querySelector('.variant-date');
                const boxIdEl = vb.querySelector(':scope > .box-id');
                const blockName = strongs[0] ? strongs[0].textContent.trim() : '';
                const blockDates = boxDatesEl ? boxDatesEl.textContent.trim() : '';
                const blockId = boxIdEl ? boxIdEl.textContent.trim() : '';
                const blockGroupRef = strongs[1] ? strongs[1].textContent.trim() : '';
                const blockGroupDate = varDateEl ? varDateEl.textContent.trim() : '';
                const flatVB = isFlatVB(vb);
                const vbAttr = attrsExcept(vb, ['class']);
                const bdEmpty = !!boxDatesEl && blockDates === '';
                if (Array.from(vb.children).some(el => el.tagName === 'P')) hasLegacySectionMarkup = true;

                const variants = [];
                const descs = Array.from(vb.querySelectorAll(':scope > .desc'));

                descs.forEach(descEl => {
                    let prev = descEl.previousSibling;
                    let descText = '';
                    let varIdTitle = '';
                    let hasRecapDiv = false;

                    while (prev && !(prev.nodeType === 1 && prev.classList.contains('desc')) && !(prev.nodeType === 1 && prev.classList.contains('variant-date'))) {
                        if (prev.nodeType === 3) {
                            descText = prev.textContent + descText;
                        } else if (prev.nodeType === 1 && prev.classList.contains('variant-recap')) {
                            hasRecapDiv = true;
                            const rt = prev.textContent.trim();
                            descText = rt + (descText.trim() ? ' ' + descText.trim() : '');
                        } else if (prev.nodeType === 1 && prev.tagName === 'STRONG') {
                            // Les 2 premiers <strong> du bloc sont l'en-tête du bloc, pas un titre de variante
                            if (prev !== strongs[0] && prev !== strongs[1]) varIdTitle = prev.textContent.trim();
                            break;
                        }
                        prev = prev.previousSibling;
                    }

                    const galleries = [];
                    const photoContainers = Array.from(descEl.querySelectorAll('.photos'));
                    photoContainers.forEach(pCont => {
                        let legend = '';
                        let pPrev = pCont.previousElementSibling;
                        if (!flatVB && pPrev && pPrev.classList.contains('legend')) {
                            legend = pPrev.textContent.trim();
                        }
                        const photos = Array.from(pCont.querySelectorAll('.photo-item')).map(item => {
                            const img = item.querySelector('img');
                            return {
                                src: img ? (img.getAttribute('src') || '') : '',
                                alt: img ? (img.getAttribute('alt') || '') : '',
                                caption: item.dataset.caption || ''
                            };
                        });
                        galleries.push({ legend, photos });
                    });

                    if (flatVB) {
                        // Bloc simple : chaque paragraphe est conservé tel quel (HTML et attributs compris)
                        const kids = Array.from(descEl.children);
                        const firstPh = kids.findIndex(e => e.classList.contains('photos'));
                        const lastPh = kids.map(e => e.classList.contains('photos')).lastIndexOf(true);
                        const toPara = (el) => ({ t: cleanHtml(el), a: attrsStr(el) });
                        const before = kids.filter((e, i) => e.tagName === 'P' && (firstPh < 0 || i < firstPh)).map(toPara);
                        const after = firstPh < 0 ? [] : kids.filter((e, i) => e.tagName === 'P' && i > lastPh).map(toPara);
                        if (galleries.length === 0) galleries.push({ legend: '', photos: [], nph: true });   // pas de <div class="photos"> dans l'original
                        galleries.forEach((g, gi) => { g.paras = gi === 0 ? before : []; });
                        galleries[galleries.length - 1].parasAfter = after;
                        variants.push({ title: '', subtitle: '', hadVariantRecap: false, descAttr: attrsExcept(descEl, ['class']), galleries });
                        return;
                    }

                    // Paragraphes libres d'un bloc à variantes : repris comme légende de galerie (texte seul)
                    const legendParts = [];
                    Array.from(descEl.children).filter(el => el.tagName === 'P' && !el.classList.contains('legend')).forEach(pEl => {
                        const txt = pEl.textContent.replace(/\s+/g, ' ').trim();
                        if (txt) legendParts.push(txt);
                    });
                    if (legendParts.length) {
                        const lg = legendParts.join(' ');
                        if (!/^\[.*\]$/.test(lg)) hasLegacySectionMarkup = true;
                        if (galleries.length === 0) galleries.push({ legend: lg, photos: [] });
                        else galleries[0].legend = galleries[0].legend ? galleries[0].legend + ' ' + lg : lg;
                    }

                    variants.push({ title: varIdTitle, subtitle: descText.trim(), hadVariantRecap: hasRecapDiv, descAttr: attrsExcept(descEl, ['class']), galleries });
                });

                blocks.push({ blockName, blockDates, blockId, blockGroupRef, blockGroupDate, vbAttr, bdEmpty, variants, _flat: flatVB });
            });
        }

        state.chronoSections.push({
            title: secTitle,
            dateBadge: secDate,
            id: secId,
            flat: blocks.length > 0 && blocks.every(bk => bk._flat),
            noCard: !hasCard,
            secAttr, dbEmpty,
            cardAttr: hasCard ? attrsExcept(nextEl, ['class']) : '',
            blocks: blocks.map(bk => ({ blockName: bk.blockName, blockDates: bk.blockDates, blockId: bk.blockId, blockGroupRef: bk.blockGroupRef, blockGroupDate: bk.blockGroupDate, vbAttr: bk.vbAttr, bdEmpty: bk.bdEmpty, variants: bk.variants })),
            _hasLegacyMarkup: hasLegacySectionMarkup,
            _src: secK   // rang dans le fichier d'origine : sert à restituer tel quel un chapitre non modifié
        });
    });

    const footnote = doc.querySelector('.footnote');
    lastParseNoFootnote = !footnote;
    if (footnote) {
        const link = footnote.querySelector('a');
        if (link) {
            state.footerForumName = link.textContent.trim();
            state.footerForumUrl = link.getAttribute('href') || '';
        }
        const ps = footnote.querySelectorAll('p');
        const pAttrs = (el) => Array.from(el.attributes).map(a => ` ${a.name}="${escapeAttr(a.value)}"`).join('');
        state.footnoteP1Attr = null; state.footnoteP2Attr = null;
        if (ps.length > 0) { state.footnoteP1 = ps[0].innerHTML.trim(); state.footnoteP1Attr = pAttrs(ps[0]); }
        if (ps.length > 1) {
            state.footnoteP2Attr = pAttrs(ps[ps.length - 1]);
            state.footerDate = ps[ps.length - 1].textContent.trim();
        }
    }
}

// =========================================================================
