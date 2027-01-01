"""One-time copy of the existing public static app into this repository."""
import concurrent.futures
import io
import json
import pathlib
import re
import shutil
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
assert len(phrases) >= 127, 'Unexpected library version'
files = ['index.html', 'app.js', 'theme.css', 'pwa.js', 'sw.js', 'manifest.webmanifest',
         'assets/asuka-banner-v2.png', 'assets/eva-badges-2026.png',
         'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png']
files += [f'audio/{i}.m4a' for i in range(len(phrases))]
if not (target / 'index.html').exists():
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(download, files))
assert 'asuka-banner-v' in (target / 'index.html').read_text()
# Do not carry the former host's injected browser challenge into GitHub Pages.
html_path = target / 'index.html'
html = html_path.read_text()
html = re.sub(r'<script\b[^>]*>.*?</script>',
              lambda match: '' if '__CF$cv$params' in match.group(0) or '/cdn-cgi/challenge-platform/' in match.group(0) else match.group(0),
              html, flags=re.DOTALL | re.IGNORECASE)
replacement = pathlib.Path('overrides/asuka-banner-v3.png')
if replacement.is_file():
    shutil.copyfile(replacement, target / 'assets/asuka-banner-v3.png')
    html = html.replace('asuka-banner-v2.png', 'asuka-banner-v3.png')
    (target / 'assets/asuka-banner-v2.png').unlink(missing_ok=True)
html_path.write_text(html)
worker = target / 'sw.js'
worker_text = worker.read_text().replace('asuka-banner-v2.png', 'asuka-banner-v3.png')
worker_text = re.sub(r"const CACHE = '[^']+';", "const CACHE = 'canto-iphone-v4-hands-fixed';", worker_text, count=1)
worker.write_text(worker_text)
# Reviewed source overrides are applied after restoring the previous complete app.
for source in pathlib.Path('overrides/web').rglob('*'):
    if source.is_file():
        destination = target / source.relative_to('overrides/web')
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, destination)
# New audio is shipped as a text-safe bundle; existing numeric IDs stay stable.
bundle = pathlib.Path('overrides/kitchen-audio.json')
if bundle.is_file():
    import base64, hashlib
    for name, item in json.loads(bundle.read_text()).items():
        if not re.fullmatch(r'audio/[0-9]+\.m4a', name):
            raise ValueError('Unsafe audio member')
        body = base64.b64decode(item['base64'], validate=True)
        if hashlib.sha256(body).hexdigest() != item['sha256'] or len(body) < 1500:
            raise ValueError('Invalid audio bundle')
        (target / name).parent.mkdir(parents=True, exist_ok=True)
        (target / name).write_bytes(body)
phrases = json.loads((target / 'phrases.json').read_text())
for index in range(len(phrases)):
    assert (target / f'audio/{index}.m4a').stat().st_size > 1500
(target / '.nojekyll').touch()
with zipfile.ZipFile(target / 'source.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
    for file in target.rglob('*'):
        if file.is_file() and file.name != 'source.zip':
            archive.write(file, file.relative_to(target))
print(f'Migrated {len(phrases)} phrases and {len(files) + 1} static files.')
