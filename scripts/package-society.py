"""打包 PC 世情版内嵌网页与示例，验证压缩包内容。"""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib
import subprocess

root = Path(__file__).resolve().parents[1]
src = root / 'docs' / 'simulation'
out = root / 'dist'
html = out / '河西守令.html'
subprocess.run(['node', 'scripts/package-county.mjs', '--reign'], cwd=root, check=True)
old = sorted((src / '世情存档').glob('*.json'))
town = sorted((src / '城镇存档').glob('*.json'))
if len(old) != 4 or len(town) != 2:
    raise SystemExit('请先运行 npm run samples:society 和 npm run samples:town')
samples = old + town
files = {html.name: html, '试玩指南.md': src / '试玩指南.md'}
files.update({f.relative_to(src).as_posix(): f for f in samples})
archive = src / 'hexi-simulation.zip'
with ZipFile(archive, 'w') as z:
    for name, f in files.items():
        entry = ZipInfo(name)
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        z.writestr(entry, f.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
with ZipFile(archive) as z:
    if z.testzip() or any(z.read(name) != f.read_bytes() for name, f in files.items()):
        raise SystemExit('离线包校验失败')
for f in (html, archive):
    print(f.name, f.stat().st_size, hashlib.sha256(f.read_bytes()).hexdigest())
