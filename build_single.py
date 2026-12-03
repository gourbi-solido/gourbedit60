#!/usr/bin/env python3
"""Assemble index.html, css/editor.css, templates/*.html et js/*.js en un fichier HTML autonome."""
import base64, glob, os, re

ROOT = os.path.dirname(os.path.abspath(__file__))

with open(os.path.join(ROOT, 'index.html'), 'r', encoding='utf-8') as f:
    html = f.read()

with open(os.path.join(ROOT, 'css', 'editor.css'), 'r', encoding='utf-8') as f:
    css = f.read()

with open(os.path.join(ROOT, 'assets', 'watermark.webp'), 'rb') as f:
    wm_b64 = base64.b64encode(f.read()).decode('ascii')

with open(os.path.join(ROOT, 'templates', 'solido-base.html'), 'r', encoding='utf-8') as f:
    tpl_solido = re.sub(r'</script>', r'<\\/script>', f.read(), flags=re.IGNORECASE)

with open(os.path.join(ROOT, 'templates', 'modele-vierge.html'), 'r', encoding='utf-8') as f:
    tpl_vierge = re.sub(r'</script>', r'<\\/script>', f.read(), flags=re.IGNORECASE)

js_chunks = []
for js_path in sorted(glob.glob(os.path.join(ROOT, 'js', '*.js'))):
    with open(js_path, 'r', encoding='utf-8') as f:
        js_chunks.append(f'// === {os.path.basename(js_path)} ===\n' + f.read())

html = html.replace('<link rel="stylesheet" href="css/editor.css">', f'<style>\n{css}\n    </style>')
html = html.replace("url('assets/watermark.webp')", f"url('data:image/webp;base64,{wm_b64}')")

embedded_templates = (
    f'<script id="default-solido-html" type="text/plain">{tpl_solido}</script>\n'
    f'<script id="modele-etude-vierge-html" type="text/plain">{tpl_vierge}</script>'
)
bundled_js = embedded_templates + '\n<script>\n' + '\n'.join(js_chunks) + '\n</script>'
html = re.sub(r'(?:\s*<script src="js/[^"]+"></script>)+', '\n' + bundled_js, html)

out_file = os.path.join(ROOT, 'gourbedit_V060_portable.html')
with open(out_file, 'w', encoding='utf-8') as f:
    f.write(html)
print(f'Fichier autonome généré : {out_file} ({os.path.getsize(out_file):,} octets)')
