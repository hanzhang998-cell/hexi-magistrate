# 河西守令 · 换电脑接手指南

本次交接基于游戏代码 [0ed1da9](https://github.com/hanzhang998-cell/hexi-magistrate/commit/0ed1da911c3038b70d86c90e6b9dfd214407d1a8)。这次整理仅涉及文档。开发目标是 Steam 离线单机，目前可运行的是浏览器原型。

## 第一次在家打开

安装 Git、Node.js 24（最低 22.12）和桌面 Chrome 或 Edge。GitHub 公开仓库可直接克隆，提交修改时再登录自己的 GitHub 账号。已有克隆则进入该目录，先用 `git status` 确认没有待保存的修改，再用 `git pull --ff-only` 更新 main。

```sh
git clone https://github.com/hanzhang998-cell/hexi-magistrate.git
cd hexi-magistrate
git status -sb
node -v
node public/demo/test.cjs
npm install --no-package-lock --ignore-scripts
npm start
```

测试应显示六条路线通过。服务器启动后保持终端打开，按 Ctrl+C 停止。PowerShell 拦截 npm.ps1 时改用 npm.cmd。若 8080 被占用，在 PowerShell 用 `$env:PORT='8090'` 再启动并相应改地址。

| 先看哪里 | 用途 | 代码位置 |
|---|---|---|
| [东渠春水](http://localhost:8080/demo/) | 当前淡墨 3D 治理试玩 | [public/demo](public/demo/) |
| [旧筑城原型](http://localhost:8080/game.html) | 自由筑城、十二日玩法，供复用评估 | [public/js](public/js/) 与 [原型数值](GAMEPLAY.md) |
| [旧城门场景](http://localhost:8080/) | 写实移轴对照 | [public/benchmark](public/benchmark/) |

只看东渠可直接打开 `public/demo/index.html`，无需联网安装。也可解压 [离线包](docs/demo/hexi-demo.zip)。压缩包只含试玩，继续开发请用完整仓库。保留中文文件名与 UTF-8。旧场景依赖仓库根目录安装的 Three.js 0.170.0，东渠自带 r160 和 LICENSE，暂时不要互换。

## 先验收，再写代码

1. 开局应为正月初一，府库 1280 两、官粮 860 石、民心 68。仅一件待批政务。拖动、右键转向、滚轮缩放，切换东渠，确认水轮和行人活动。只有静态背景时检查 WebGL 与浏览器硬件加速。
2. 首日立即拨银雇工，盖印后快进完工，当日签发上下游轮灌，再快进结案。应为 118 户获水、1091 两、838 石、民心 83。重开改为委托县丞和磨坊优先，应为 82 户、1316 两、769 石、民心 60。若让日期自行推进，税收和赈济会不同。
3. 新开终端进入仓库，执行 `git switch -c dev/dongqu-next`。先读[开发计划](docs/河西守令/开发计划.md)，再按模块改。提交前运行测试，查看 `git diff --check` 和 `git status --short`，只暂存计划内文件。换电脑前提交并执行 `git push -u origin HEAD`。另一台机器用 `git fetch origin` 后切到同名分支并快进更新。未提交的工作和浏览器本地数据不会随仓库同步。

## 版本边界

原 Cloud Run 仍是旧版。东渠独立发布过 Sites 私有试玩，访问需要站点所有者身份。拉取仓库即可本地开发，没有云端凭据也能运行。GitHub 上的 /demo/ 路由属于本地服务器代码，不能据此认定原站已更新。不要把登录凭据、云配置、node_modules、缓存或临时测试文件提交到公开仓库。

## 可复制给新电脑上的 Codex

> 继续《河西守令》。先读 CONTINUE.md、docs/河西守令/README.md、开发计划.md 和同目录玩法总纲。核实当前分支和工作区，运行 node public/demo/test.cjs，区分现有试玩与长期目标。以 E2 淡墨街巷为视觉基准，保留两个旧入口。先说明本次计划与验收点。未经我另行要求，不部署、不改线上服务。
