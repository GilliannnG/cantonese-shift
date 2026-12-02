"""One-time copy of the existing public static app into this repository."""
import concurrent.futures
import json
import pathlib
import urllib.request

origin = 'https://canto-shift-yiang-1202.g1713715863.chatgpt.site/'
target = pathlib.Path('web')
target.mkdir(exist_ok=True)

def download(path):
    destination = target / path
    destination.parent.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(origin + path, headers={'User-Agent': 'CantoneseAssistantMigration/1.0'})
    with urllib.request.urlopen(request, timeout=90) as response:
        body = response.read()
    if path.endswith('.m4a') and (len(body) < 1500 or body.lstrip().startswith(b'<!')):
        raise RuntimeError('Invalid audio: ' + path)
    destination.write_bytes(body)

download('phrases.json')
phrases = json.loads((target / 'phrases.json').read_text())
assert len(phrases) == 127, 'Unexpected library version'
files = ['index.html', 'app.js', 'theme.css', 'pwa.js', 'sw.js', 'manifest.webmanifest',
         'assets/asuka-banner-v2.png', 'assets/eva-badges-2026.png',
         'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png']
files += [f'audio/{i}.m4a' for i in range(len(phrases))]
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
    list(pool.map(download, files))
assert 'asuka-banner-v2.png' in (target / 'index.html').read_text()
(target / '.nojekyll').touch()
print(f'Migrated {len(phrases)} phrases and {len(files) + 1} static files.')
