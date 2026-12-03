// Chargeur des modèles HTML externes (templates/solido-base.html et templates/modele-vierge.html)
window.__TEMPLATES_CACHE__ = {
    solidoBase: null,
    modeleVierge: null
};

window.__templatesReady = (async function preloadHtmlTemplates() {
    try {
        const [rSolido, rVierge] = await Promise.all([
            fetch('templates/solido-base.html', { cache: 'no-cache' }),
            fetch('templates/modele-vierge.html', { cache: 'no-cache' })
        ]);
        if (rSolido.ok) window.__TEMPLATES_CACHE__.solidoBase = await rSolido.text();
        if (rVierge.ok) window.__TEMPLATES_CACHE__.modeleVierge = await rVierge.text();
    } catch (err) {
        console.warn('Chargement des modèles externes indisponible (mode fichier local ?) :', err);
    }
})();

function getTemplateHtmlSync(key) {
    if (window.__TEMPLATES_CACHE__ && window.__TEMPLATES_CACHE__[key]) {
        return window.__TEMPLATES_CACHE__[key];
    }
    const fallbackId = key === 'solidoBase' ? 'default-solido-html' : 'modele-etude-vierge-html';
    const el = document.getElementById(fallbackId);
    return el ? el.textContent.replace(/<\\\/script>/gi, '</' + 'script>') : '';
}
