"""组装 PC 浏览器试玩包，内含两种玩法、图册、示例存档、操作说明与验收记录。"""
from hashlib import sha256
from pathlib import Path
import re
import subprocess
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
output = root / 'docs/pc/hexi-pc.zip'
entries = {}


def add(source, name=None):
    path = root / source
    key = name or path.name
    if key in entries:
        raise ValueError(key)
    entries[key] = path


for args in (['--reign'], []):
    subprocess.run(['node', 'scripts/package-county.mjs', *args], cwd=root, check=True)
subprocess.run(['node', 'tests/pc-assets.cjs', '--dist'], cwd=root, check=True)

for source in ('dist/河西守令.html', 'dist/河西守令-县城与郊野.html',
               'docs/map/丝路山麓-营造图.json',
               'docs/city/西郊新城-营造图.json', 'public/county/新坊与南郊-营造图.json'):
    add(source)
for source, dest in [('docs/map/县域存档', '县域存档'), ('docs/domains/六曹存档', '六曹存档'),
                     ('docs/civic/民生存档', '民生存档'), ('docs/households/街坊存档', '街坊存档'),
                     ('docs/frontier/城防存档', '城防存档'), ('docs/city/示例存档', '城建存档'),
                     ('docs/reign/示例存档', '示例存档')]:
    for file in sorted((root / source).glob('*.json')):
        add(file, dest + '/' + file.name)
map_saves = sorted((root / 'docs/map/县域存档').glob('*.json'))
assert len(map_saves) >= 6
assert sum('/' in name for name in entries) == 22 + len(map_saves)
for name in ('首年指引', '岁暮长街', '余银支用'):
    add('docs/pc/' + name + '.png', '实机截图/' + name + '.png')
for file in sorted((root / 'docs/map/实机截图').glob('*.png')):
    add(file, '实机截图/' + file.name)
add('public/reign/README.md', '试玩指南.md')
add('desktop/README.md', '离线说明.md')
add('desktop/发行检查.md')
for name in ('全项目执行计划', 'PC发行验收', '首年体验', '画面性能', '桌面复测',
             '全程验收', '村落水土验收', '产业司法验收', '区域军政验收',
             '地图城建升级验收', '地图城建接口交接'):
    add('docs/河西守令/' + name + '.md')
names = {path.resolve(): name for name, path in entries.items()}


def contents(path):
    if path.suffix != '.md':
        return path.read_bytes()

    def link(match):
        label, target = match.groups()
        if target.startswith(('https://', 'http://', '#')):
            return match.group()
        if target.endswith(('hexi-domains.zip', 'hexi-pc.zip')):
            return '[河西守令.html](河西守令.html)'
        dest = names.get((path.parent / target).resolve())
        return f'[{label}]({dest})' if dest else label
    return re.sub(r'\[([^\]]+)\]\(([^)]+)\)', link, path.read_text(encoding='utf-8')).encode('utf-8')


with ZipFile(output, 'w') as archive:
    for name in sorted(entries):
        item = ZipInfo(name)
        item.create_system = 3
        item.external_attr = 0o100644 << 16
        archive.writestr(item, contents(entries[name]), ZIP_DEFLATED, compresslevel=9)
with ZipFile(output) as archive:
    assert archive.testzip() is None and sorted(entries) == archive.namelist()
    for name, source in entries.items():
        assert archive.read(name) == contents(source), name
print(output.name, len(entries), 'files', sha256(output.read_bytes()).hexdigest())
