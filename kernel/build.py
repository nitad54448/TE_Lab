"""Compile kernel/kernel.rs to WebAssembly and write it to assets/kernel.js, the script that the page loads.
Needed only after an edit of kernel.rs: python kernel/build.py
Requires Rust with the WebAssembly target: rustup target add wasm32-unknown-unknown
The variable RUSTC names another compiler than the one on the PATH.
"""
from pathlib import Path
import base64
import hashlib
import os
import subprocess
import tempfile
folder = Path(__file__).resolve().parent
rustc = os.environ.get('RUSTC', 'rustc')
source = (folder / 'kernel.rs').read_text(encoding='utf-8')  # line ends read as \n on every system

with tempfile.TemporaryDirectory() as work:
    module = Path(work) / 'kernel.wasm'
    # The compiler stores the name of the source as given here: with the bare name the module is the same in every folder.
    subprocess.run([rustc, '--edition', '2021', '--crate-type', 'cdylib', '--target', 'wasm32-unknown-unknown',
                    '-C', 'opt-level=3', '-C', 'panic=abort', '-C', 'lto=fat', '-C', 'strip=symbols',
                    '-C', 'target-feature=+simd128,+bulk-memory', '-o', str(module), 'kernel.rs'], cwd=folder, check=True)
    code = module.read_bytes()
version = subprocess.run([rustc, '--version'], check=True, capture_output=True, text=True).stdout.split()[1]
# The hash lets the regression suite tell whether the module still belongs to the source.
digest = hashlib.sha256(source.encode('utf-8')).hexdigest()
# newline='\n': the same LF bytes on every system (text mode on Windows would write CRLF).
with open(folder.parent / 'assets' / 'kernel.js', 'w', encoding='utf-8', newline='\n') as handle:
    handle.write(f'// Generated from kernel/kernel.rs by kernel/build.py (Rust {version}); do not edit directly.\n'
                 + f"globalThis.TE_KERNEL = {{source: '{digest}', module: '{base64.b64encode(code).decode('ascii')}'}};\n")
print(f'Built assets/kernel.js: {len(code)} bytes of WebAssembly.')
