"""Upload only the two explicitly named secrets via stdin, without printing values."""
import json
import os
import pathlib
import shlex
import subprocess
import sys

root = pathlib.Path(__file__).resolve().parents[1]
source = root / '.dev.vars'
values = {}
key_file = root / '填写DeepSeek密钥.txt'
lines = source.read_text().splitlines()
if key_file.exists():
    lines += key_file.read_text().splitlines()
for line in lines:
    stripped = line.strip()
    if not stripped or stripped.startswith('#'):
        continue
    name, separator, value = stripped.partition('=')
    if not separator or name.strip() not in {'DEEPSEEK_API_KEY', 'CANTO_ACCESS_TOKEN'}:
        continue
    parsed = shlex.split(value, comments=True)
    if len(parsed) > 1:
        sys.exit('Secret format invalid; use one quoted value. Values were not displayed.')
    values[name.strip()] = parsed[0] if parsed else ''
if not values.get('DEEPSEEK_API_KEY'):
    sys.exit('DeepSeek key is still empty. Nothing was uploaded.')
if len(values.get('CANTO_ACCESS_TOKEN', '')) < 24:
    sys.exit('Connection token must contain at least 24 characters. Nothing was uploaded.')
command = [os.environ['WRANGLER_BIN']] if os.environ.get('WRANGLER_BIN') else ['npx', '--yes', 'wrangler@4.158.0']
# WRANGLER_JS allows the already-installed official CLI, without a shell or secret in argv.
if os.environ.get('WRANGLER_JS'):
    command = ['node', os.environ['WRANGLER_JS']]
env = {**os.environ, 'WRANGLER_LOG': 'error'}
result = subprocess.run(command + ['secret', 'bulk'], input=json.dumps(values), text=True, cwd=root, env=env, capture_output=True)
if result.returncode:
    # Do not echo CLI output on secret upload failure. It may contain sensitive diagnostics.
    sys.exit('Cloudflare secret upload failed. Values were not displayed; check account permissions.')
print('Both secrets were uploaded to canto-shift-api. Values were not displayed.')
