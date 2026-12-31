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

(root / 'docs/ink/河西守令.html').write_bytes((root / 'dist/河西守令.html').read_bytes())
for source in ('dist/河西守令.html', 'dist/河西守令-县城与郊野.html',
               'docs/map/丝路山麓-营造图.json',
               'docs/city/西郊新城-营造图.json', 'public/county/新坊与南郊-营造图.json'):
    add(source)
for source, dest in [('docs/map/县域存档', '县域存档'), ('docs/domains/六曹存档', '六曹存档'),
                     ('docs/civic/民生存档', '民生存档'), ('docs/households/街坊存档', '街坊存档'),
                     ('docs/frontier/城防存档', '城防存档'), ('docs/city/示例存档', '城建存档'),
                     ('docs/reign/示例存档', '示例存档'),
                     ('docs/simulation/世情存档', '世情存档'), ('docs/simulation/城镇存档', '城镇存档'),
                     ('docs/ink/任职试局', '淡墨街巷/任职试局'), ('docs/ink/自由营造', '淡墨街巷/自由营造')]:
    for file in sorted((root / source).glob('*.json')):
        add(file, dest + '/' + file.name)
map_saves = sorted((root / 'docs/map/县域存档').glob('*.json'))
assert len(map_saves) >= 6
for folder, count in [('世情存档',4), ('城镇存档',4), ('淡墨街巷/任职试局',12), ('淡墨街巷/自由营造',12)]:
    assert sum(name.startswith(folder + '/') for name in entries) == count, folder
assert sum('/' in name for name in entries) == 22 + len(map_saves) + 8 + 24
add('docs/ink/十二街形.svg', '淡墨街巷/十二街形.svg')
for file in sorted((root / 'docs/ink/实景').glob('*.png')):
    add(file, '淡墨街巷/实景/' + file.name)
for doc in ('进度','验收','试玩指南'):
    add('docs/ink/' + doc + '.md', '先读我.md' if doc == '试玩指南' else '淡墨街巷/' + doc + '.md')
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
        if target.endswith(('hexi-domains.zip', 'hexi-pc.zip', '河西守令.html')):
            return '[河西守令.html](河西守令.html)'
        dest = names.get((path.parent / target).resolve())
        if dest and path.parent.name == 'ink' and path.stem != '试玩指南':
            dest = dest.removeprefix('淡墨街巷/') if dest.startswith('淡墨街巷/') else '../' + dest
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

# 轻量版只带任职单文件，便于直接下载。游戏和完整包共用同一份构建。
quick = root / 'docs/ink/Hexi-Play.zip'
single = root / 'docs/ink/河西守令.html'
item = ZipInfo(single.name)
item.create_system = 3
item.external_attr = 0o100644 << 16
with ZipFile(quick, 'w') as z:
    z.writestr(item, single.read_bytes(), ZIP_DEFLATED, compresslevel=9)
with ZipFile(quick) as z:
    assert z.namelist() == [single.name] and z.read(single.name) == (root / 'dist' / single.name).read_bytes()
print(quick.name, quick.stat().st_size, sha256(quick.read_bytes()).hexdigest())
