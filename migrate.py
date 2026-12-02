"""One-time copy of the existing public static app into this repository."""
import concurrent.futures
import io
import json
import pathlib
import re
import urllib.request
import zipfile

origin = 'https://canto-shift-yiang-1202.g1713715863.chatgpt.site/'
target = pathlib.Path('web')
target.mkdir(exist_ok=True)

# Later deployments use the complete backup on the new Pages host.
# The first deployment falls back to the already-public original app.
backup = 'https://gilliannng.github.io/cantonese-shift/source.zip'
try:
    with urllib.request.urlopen(backup, timeout=30) as response:
        archive = zipfile.ZipFile(io.BytesIO(response.read()))
    for name in archive.namelist():
        destination = (target / name).resolve()
        if not destination.is_relative_to(target.resolve()):
            raise ValueError('Unsafe archive member')
    archive.extractall(target)
except (OSError, ValueError, zipfile.BadZipFile):
    pass

def download(path):
    destination = target / path
    destination.parent.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(origin + path, headers={'User-Agent': 'CantoneseAssistantMigration/1.0'})
    with urllib.request.urlopen(request, timeout=90) as response:
        body = response.read()
    if path.endswith('.m4a') and (len(body) < 1500 or body.lstrip().startswith(b'<!')):
        raise RuntimeError('Invalid audio: ' + path)
    destination.write_bytes(body)

if not (target / 'index.html').exists():
    download('phrases.json')
phrases = json.loads((target / 'phrases.json').read_text())
assert len(phrases) == 127, 'Unexpected library version'
files = ['index.html', 'app.js', 'theme.css', 'pwa.js', 'sw.js', 'manifest.webmanifest',
         'assets/asuka-banner-v2.png', 'assets/eva-badges-2026.png',
         'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png']
files += [f'audio/{i}.m4a' for i in range(len(phrases))]
if not (target / 'index.html').exists():
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(download, files))
assert 'asuka-banner-v2.png' in (target / 'index.html').read_text()
# Do not carry the former host's injected browser challenge into GitHub Pages.
html_path = target / 'index.html'
html = html_path.read_text()
html = re.sub(r'<script\b[^>]*>.*?</script>',
              lambda match: '' if '__CF$cv$params' in match.group(0) or '/cdn-cgi/challenge-platform/' in match.group(0) else match.group(0),
              html, flags=re.DOTALL | re.IGNORECASE)
html_path.write_text(html)
worker = target / 'sw.js'
worker.write_text(worker.read_text().replace("const CACHE = 'canto-iphone-v2-library127-banner';",
                                           "const CACHE = 'canto-iphone-v3-githubpages';"))
(target / '.nojekyll').touch()
with zipfile.ZipFile(target / 'source.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
    for file in target.rglob('*'):
        if file.is_file() and file.name != 'source.zip':
            archive.write(file, file.relative_to(target))
print(f'Migrated {len(phrases)} phrases and {len(files) + 1} static files.')
