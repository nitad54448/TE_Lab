"""Rebuild assets/defaults.js, the copy of assets/defaults.json that the page loads.
Browsers do not let a page opened from disk read JSON files, so the constants travel as a script.
Run after every edit of defaults.json: python assets/build_defaults.py
"""
from pathlib import Path
import json
folder = Path(__file__).resolve().parent


def reject(name):
    raise ValueError(f'defaults.json: {name} is not a JSON number')


text = (folder / 'defaults.json').read_text(encoding='utf-8')
defaults = json.loads(text, parse_constant=reject)
# newline='\n': the same LF bytes on every system (text mode on Windows would write CRLF).
with open(folder / 'defaults.js', 'w', encoding='utf-8', newline='\n') as handle:
    handle.write('// Generated from assets/defaults.json by build_defaults.py; do not edit directly.\n'
                 + 'globalThis.TE_DEFAULTS = ' + json.dumps(defaults, ensure_ascii=True, indent=2) + ';\n')
print('Built assets/defaults.js.')
