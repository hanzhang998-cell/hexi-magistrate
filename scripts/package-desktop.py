"""从官方 Electron 运行包和本仓库离线 HTML 组装 PC 候选目录。"""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import argparse, shutil, hashlib, subprocess
root = Path(__file__).resolve().parents[1]
version = '45.8.3'
expected = {
    'linux':'274b637d90afc70e027efac2423161769b4ccc953c3af248d0287af6e6fe5d4c',
    'win32':'ecd177071a451c969516cc945187ea1c9dcd5c95804c852081e8d36a994c7600'
}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('platform', choices=expected)
parser.add_argument('runtime', type=Path, help='存放官方 electron-v45.8.3-平台-x64.zip 的目录')
parser.add_argument('--archive', type=Path)
args = parser.parse_args()
platform=args.platform
runtime = args.runtime / f'electron-v{version}-{platform}-x64.zip'
with runtime.open('rb') as f:
    sig = hashlib.file_digest(f,'sha256').hexdigest()
if sig!=expected[platform]:
    raise SystemExit('运行包校验失败，请核对 Electron 官方 SHASUMS256.txt')
subprocess.run(['node','scripts/package-county.mjs','--reign'],cwd=root,check=True)
dest=root / 'dist' / f'hexi-{platform}-x64'
dest.mkdir(exist_ok=True)
binary='electron.exe' if platform=='win32' else 'electron'
name=binary.replace('electron','HexiMagistrate')
files=[]
executable=set()
with ZipFile(runtime) as z:
    for meta in z.infolist():
        if meta.is_dir() or meta.filename=='resources/default_app.asar':
            continue
        to=dest/(name if meta.filename==binary else meta.filename)
        to.parent.mkdir(parents=True,exist_ok=True)
        with z.open(meta) as source, to.open('wb') as target:
            shutil.copyfileobj(source,target)
        if meta.external_attr >> 16 & 0o111 or meta.filename==binary:
            executable.add(to)
        to.chmod(0o755 if to in executable else 0o644)
        files.append(to)
app=dest/'resources'/'app'
app.mkdir(parents=True,exist_ok=True)
for source,target in [('dist/河西守令.html',app/'index.html'),('desktop/README.md',dest/'离线说明.md'),
                      ('public/demo/LICENSE',dest/'LICENSE-Three.txt')]+[('desktop/'+f,app/f) for f in ['package.json','main.cjs','preload.cjs','files.cjs']]:
    shutil.copyfile(root/source,target)
    files.append(target)
print(dest/name, len(files),'files',flush=True)
if args.archive:
    args.archive.parent.mkdir(parents=True,exist_ok=True)
    digest=hashlib.sha256()
    # 固定条目时戳、模式与顺序。另核对解压内容，跨平台无需假定 zlib 输出完全一致。
    with ZipFile(args.archive,'w',compression=ZIP_DEFLATED) as z:
        for f in sorted(files,key=lambda x:x.relative_to(dest).as_posix()):
            name='HexiMagistrate/'+f.relative_to(dest).as_posix()
            item=ZipInfo(name)
            item.create_system=3
            item.external_attr=(0o100755 if f in executable else 0o100644)<<16
            with f.open('rb') as source:
                digest.update(name.encode('utf-8')+b'\0'+hashlib.file_digest(source,'sha256').digest())
            item.compress_type=ZIP_DEFLATED
            with f.open('rb') as source,z.open(item,'w') as target:
                shutil.copyfileobj(source,target)
    print('Unpacked SHA256',digest.hexdigest(),flush=True)
    with ZipFile(args.archive) as z:
        assert z.testzip() is None
        assert z.read('HexiMagistrate/resources/app/index.html')==(root/'dist/河西守令.html').read_bytes()
    print(args.archive,args.archive.stat().st_size,'bytes')
