# 河西守令 · 换电脑接手指南

开发目标是 Steam 离线单机。当前可用 PC 浏览器单文件和桌面候选包，尚未上架。

## 当前接续点 · PC 淡墨街巷 1.4.0-dev.1

统一在 `dev/simulation` 维护。[双平台交付记录](docs/ink/交付.md)包含构建、校验和下载入口。地图分支已合入到 `f0d10ce`，保留城镇家谱和分业共学。[A1–A5 计划与进度](docs/ink/进度.md) · [测试与改动](docs/ink/验收.md) · [试玩指南](docs/ink/试玩指南.md)。

- `npm start` 后访问 `/county/?play`。点「全县新图」可重现山麓标准 1731。用 `/county/` 打开自由营造。旧版地图以存档自己的配置恢复。
- 运行 `npm test`、`npm run test:ink:pc` 和 `node tests/town-map-compat.cjs --ink`。后两项分别依赖 Chromium 与本地模拟引擎。新图有 `ink: true`，没有该字段的 V3 县图保留 M6 地籍。测试时也要验证新旧同号切换和存档回放。
- `npm run samples:ink` 复建十二对开局与图册，`python3 scripts/package-pc.py` 复建浏览器包，`python3 scripts/package-society.py` 复建世情包。桌面版运行包来源与哈希见 `scripts/package-desktop.py`。旧版包大小与摘要仅适用于对应历史提交。

## 前版记录 · PC 分业共学版 1.3.0-dev.3

开发分支 `dev/simulation`，游戏代码与试玩包 `6c5b4d9`，起点 `d340261`。先看[分业共学验收与接口](docs/simulation/分业共学.md)、[试玩指南](docs/simulation/试玩指南.md)、[城镇家族](docs/simulation/城镇接续.md)和[世情簿](docs/simulation/执行计划.md)。标题页新增「世情试局 → 马家分业 / 同窗共读」。

- 新任由 `public/reign/ui.js` 的 `setWorld` 依次发出 `society` 的 `open`、`town:found`、`town:family`。旧任、备份、试局由 `enterWorld` 按原命令恢复。保留旧版 `town:open` 的单工契和单学籍语义，已有城镇册可追加 `town:family`。切勿在 `Reign.campaign` 自动升级。
- 工号和学号都是各自账册的键。跨册互查传 `{house,mid}`，或先读 `TownFamily.profile(s,house)`。额外成员的点分键保留字符串。检查原有两份城镇试局和四份世情试局的校验值，不要用新版状态覆盖历史基准。
- 复验命令见[分业共学](docs/simulation/分业共学.md)。重建试局用 `npm run samples:town`，离线包用 `python3 scripts/package-society.py`。远端验收见[GitHub Actions](https://github.com/hanzhang998-cell/hexi-magistrate/actions/runs/52898090689)。
- 此版与 a2453f0 的 M5 在临时目录试合并。后续合并重点看行人卡片和点击学堂、工坊时的选中目标，详见[地图交接](docs/simulation/分业共学.md#地图交接)。

## 前版记录 · 全县域地图与城建升级（分支 `dev/map-overhaul`）

从 `main` / `PC 1.2.0-rc.1`（`5d503f5`）切出独立分支 `dev/map-overhaul`，`main` 未改动，12 个核心模拟文件（`economy`/`households`/`borough`/`career`/`affairs`/`education`/`industry`/`justice`/`regions`/`border`/`domains`/`water`）保持零内部修改。先读[地图城建升级验收](docs/河西守令/地图城建升级验收.md)、[地图城建接口交接](docs/河西守令/地图城建接口交接.md)和[画面性能](docs/河西守令/画面性能.md)。

| 阶段 | 提交 | 状态 |
|---|---|---|
| M1 全县域程序化地图 | `fe3cf5e` | 已验收（六地貌、三尺寸、四模式预览、`hexi-reign-3`） |
| M2 城市自由规划 | `5c0d3d0` | 已验收（无墙绘墙、双环围合、三级城垣、六坊划区/`劝农区` 护田） |
| M3 城市自然生长 | `383d78f` | 已验收（六阶城貌、动态地价、民间扩张、延巷升层与关厢） |
| M4 美术精细化 | `728683a` | 已验收（16×16 分块、LOD 0/1/2、视锥裁剪、变体建筑、四季天气与夜灯） |
| M5 专题图层与交互 | `a2453f0` | 已验收（十层 `V` 抽屉默认零墨迹、五类实景实体直点治理卷签） |
| M6 整合验收收口 | `f0d10ce` | 已验收（`docs/pc/hexi-pc.zip` 56 文件 / 12,737,357 B / SHA-256 `876bcf96ffcbaa5d6ce1621a7a2ee10088e8dca05dfa0b532a232169d85fafde`） |

1. **常用命令**：
   - `npm test`：既有全量回归（含 `county-map`/`city-plan`/`urban-growth`/`county-art`/`map-layers`）。
   - `npm run test:map`：M1–M6 专项单元、五份集成与 `tests/map-overhaul-sim.cjs`。
   - `npm run samples:map`：重新生成 `docs/map/县域存档/*.json` 与 `docs/map/丝路山麓-营造图.json`。
   - `node tests/map-overhaul-browser.cjs` 及 `--webgl`：双端浏览器回归并生成 `docs/map/实机截图/*.png`。
   - `node tests/pc-performance.cjs` 及 `--webgl`：闲置停绘、短按响应、图层缓存与串图复测。
   - `python3 scripts/package-pc.py`：构建单文件与 `docs/pc/hexi-pc.zip`（含县域存档与验收文档）。
2. **接下来要做的事**：
   - M1–M6 全部验收与总验回填已完成，`docs/pc/hexi-pc.zip` 已按本提交重建校验（56 个文件，12,737,357 B，`876bcf96ffcbaa5d6ce1621a7a2ee10088e8dca05dfa0b532a232169d85fafde`）；`dist/河西守令.html` 为 2,156,111 B（`c1a45d02895bddea91c1cf2deefbf7372c4035d78910309d26a984ed78024f69`）。
   - 复核 `docs/map/实机截图/*.png` 与 `hexi-pc.zip` 后，可由维护者决定是否发起合并 `main` 的拉取请求。
   - 正式发行前仍需完成 RC1 遗留事项：独立新玩家试玩观察、物理显卡/系统缩放复测、Windows 双击离线包检查、商用授权与签名。

## 基线记录 · PC 1.2.0-rc.1（`main` / `5d503f5`）

从 `d5f4560` 接续，源分支 `dev/hexi-pc`，交付基准为 GitHub 的 `main` 和预发布标签 `v1.2.0-rc.1`。本轮仅 PC。先读[测试与改动](docs/河西守令/PC发行验收.md)、[首年](docs/河西守令/首年体验.md)、[性能](docs/河西守令/画面性能.md)和[桌面实测](docs/河西守令/桌面复测.md)。

1. 解压[试玩包](docs/pc/hexi-pc.zip)，或运行 `npm start` 进入 `/county/?play`。新档左上点「首年指引」。读旧档前先从原版本导出备份。桌面档与浏览器档分别保存。
2. 余银方略只依赖任职政令。未启用时不增设历史收支。请保留 `tests/surplus.cjs` 的停拨、停职和重演检查。修改图层缓存后用 `tests/pc-performance.cjs` 验证闲置与短按。
3. 先 `npm test` 再跑多年、百年、难度矩阵和两种画面。使用 Python 3.11+ 执行 `python3 scripts/package-pc.py` 重建浏览器包，桌面端见[发行检查](desktop/发行检查.md)。每次发版只上传经原生流程验收的对应提交，禁止混用历史产物。
4. 下一次发行前请招募未看过攻略的新玩家、用实际显卡和系统缩放复测，再核定商用权属、签名与商店安排。GitHub 测试版无联网更新、商店或支付。

## 前版记录 · PC 全程版

本轮从 `a971ef8` 接续，分支 `dev/hexi-domains`。先读[全程验收](docs/河西守令/全程验收.md)、[执行计划](docs/河西守令/全项目执行计划.md)、[发行检查](desktop/发行检查.md)。下文各旧版记录保留原时点的入口和下一步。只验收 PC。

1. 试玩用[离线包](docs/domains/hexi-domains.zip)，开发用 `npm start` 和 [任职模式](http://127.0.0.1:8080/county/?play)。点「六曹试局 → 河谷点兵」按 G。H 查户，L 查契，F 办开荒城防。详见[试玩指南](public/reign/README.md)。
2. `Reign.campaign` 为正式新任职入口，承接 `Reign.govern` 的立籍立契，再加 `domains/open:normal` 或其他难度。保留旧入口与 `Reign.start` 重演。旧任职由玩家按 G 自行启用，不回算。六曹试局使用独立存档组。
3. `public/reign/domains.js` 按顺序挂接城乡、水土、产业、司法、州郡、边防。推进和记账只经任职引擎，月底报告保留 24 期。阵中必须限制经营和推进，读档回到待令。地图、UI、设色与音效不写入账本。升级前请保留各代样档作对照。
4. 运行 `npm test`、`npm run test:years` 和 `npm run test:century`。更改规则后重演 `npm run samples:domains` 并核对差异，再运行 `npm run package:reign` 和 `npm run package:county`。在打包单文件上执行 `tests/domains-browser.cjs` 的平面与 --webgl 两轮。桌面组装需官方 Electron 45.8.3 原包，详见发行检查。
5. 后续先做 14 的独立玩家首年测试、后期盈余与多路线难度对照、素材授权复核。15 需原生 Windows 和全新系统离线验证，覆盖中文路径、实机显卡、更新、卸载保档和损坏恢复。未经授权不签名、上传或发布。

## PC 地契与民生记录

从 `df620b1` 接续，在 `dev/hexi-deeds` 完成 8D 的七类地权、征地补偿、就业和教育。先读[本轮验收](docs/河西守令/地契民生验收.md)、[执行计划](docs/河西守令/全项目执行计划.md)和[试玩指南](public/reign/README.md)。按当前用户要求只做 PC。下一步从家庭与村落的细化开始，同时保留 120 户田籍的独立账目。

1. 用 `npm start`，进 [任职模式](http://127.0.0.1:8080/county/?play)，点「民生试局 → 西坊议地」，按 L。从第 70 户的田契追查补款，或按 H 从住户转到雇契与学籍。
2. `Reign.govern` 是新任职入口。旧档仍从 `Reign.start` 依次执行政令。`living/register` 与 `civic/open` 各有生效日期。城建、街坊、民生试局和正式任职各有自己的存档。重新生成示例前先保留旧档做逐字比对。
3. 地权与领款在 `public/reign/tenure.js`。官建先查整批占地和余额再过户，民建避让已确权地。就业、教育和主线接口分别在 `employment.js`、`education.js` 和 `civic.js`。地块、岗位和学籍复用同一份地籍和户号。地籍和寻路缓存只在当前任职内有效，回看须重放。
4. 月中变动后同步名册，月末依次处理经济与安置、招工、上课与补贴、家庭收入和结租、民建、年考。先跑 `npm test`，再跑 `npm run test:civic` 和 `npm run test:borough`。浏览器脚本与试局复现命令见试玩指南。

## PC 住户与街坊记录

分支 `dev/hexi-households` 从 `2f557b1` 接续。按[试玩指南](public/reign/README.md)打开任职模式，选「街坊试局 → 街坊渐盛」并按 H。先读[住户街坊验收](docs/河西守令/住户街坊验收.md)和[全项目计划](docs/河西守令/全项目执行计划.md)。继续只做 PC。

1. 新任职进入 `Reign.inaugurate`。旧档仍从 `Reign.start` 按日期重放，只有遇到立籍政令才加入住户、民资与宅院。新改动须保留两种入口、立籍前的历史和三套自动档。
2. 户口以县级经济为准。任何增减都要同步 `public/reign/borough.js`，县内迁居不改总户数。住房和租金在 `households.js`，民间择地和资金在 `private-works.js`，地籍由两套渲染共用。不要把民资、官员私银和县库混用。
3. 改规则前跑 `npm test` 和 `npm run test:borough`，核对三份试局。需要更新试局才运行 `npm run samples:borough` 并检查变动。两种 PC 渲染都要跑 `tests/borough-browser.cjs`，命令见试玩指南。
4. 下一段 8D 先让地权在建房前后连续可查，把收购补偿落实到具体权利人，再细化商铺雇工和教育。保留待建地、城防线、已住户和旧契约回放。

## PC 开荒筑城记录

分支 `dev/hexi-frontier` 从 `90f56ae` 接续。先读[本轮验收](docs/河西守令/开荒城防验收.md)、[全项目计划](docs/河西守令/全项目执行计划.md)与[试玩指南](public/reign/README.md)。只推进 PC 键鼠。用 `npm start` 进入 [任职模式](http://127.0.0.1:8080/county/?play)，点「荒村起家 · 勘图」，河湾 1731 号落脚，按 F。

地图从 `public/county/frontier-map.js` 生成，立体、平面和地籍共用地物。城防规则与界面在 `public/reign/frontier.js` 和 `frontier-ui.js`。开荒档 v2 依据地貌、图号、已过天数与政令重演。旧档 v1 保留完整旧城，含旧版「新城初立」「百废待兴」。如要变动生成顺序或计价，先处理存档版本和旧地物编号。先跑 `npm test` 再跑 `node tests/frontier-map.cjs --all` 与 PC 浏览器回归。用 `node scripts/frontier-examples.cjs` 重演示例，核查差异。后续接住户与宅院，考虑林荫容量变化与无墙聚落的迁入。

## 城市建设版记录

`dev/hexi-city-works` 从 `6d8eb18` 接续。先读[进度](docs/河西守令/开发进度.md)、[本轮验收](docs/河西守令/城市建设验收.md)和[全项目执行计划](docs/河西守令/全项目执行计划.md)。阶段 8A–8B 已实现，下一段 8C 做民宅住户、空置与迁移。使用当前交付的源码包，旧版 main 缺少本地提交。

运行 `npm test`、`node tests/reign-balance.cjs`，再 `npm start`。从 [任职模式](http://127.0.0.1:8080/county/?play) 点「城建试局 → 县令扩城」。检查 `public/reign/city.js`、`public/county/catalogue.js` 和 `tests/reign-city.cjs`。先回放 `docs/reign/示例存档` 和 `docs/city/示例存档` 再改数值。城建三档、内置试局和西郊图册由 `node scripts/city-examples.cjs` 同步生成，禁止用改写旧档掩盖兼容性回归。玩法与打包命令见[试玩指南](public/reign/README.md)。

## 整局初版记录

本地分支 `dev/hexi-reign` 从 `9507200` 接续。先看[全项目执行计划](docs/河西守令/全项目执行计划.md)、[进度](docs/河西守令/开发进度.md)和[整局初版验收](docs/河西守令/整局初版验收.md)。后续从阶段 8 开始。检查有无 `public/reign/reign.js` 和 `tests/reign-history.cjs`。只克隆旧版 main 可能缺少这部分，使用随交付的完整源码包即可继续。

在根目录运行 `npm test` 和 `node tests/reign-balance.cjs`，再 `npm start`，进入 [任职模式](http://127.0.0.1:8080/county/?play)。试玩用 [操作指南](public/reign/README.md)。打包用 `npm run package:reign`。注意任职档通过操作序列复演，后续更改日结或计价前先核对 `docs/reign/示例存档`。保留独立地图、水案和旧入口。

## 原地图阶段记录

县城郊野分支 `dev/hexi-county-map` 基于支渠选线版 `102deb1`。先看[县域地图进度与验证记录](docs/河西守令/县城郊野开发.md)，确认当前分支已含 `public/county/index.html` 和 `public/demo/勘线.js`。只存在本机的提交不会随 GitHub 克隆同步。若当前克隆没有县域地图，使用这次交付的源码包，或从已同步的对应分支继续。

## 第一次在家打开

安装 Git、Node.js 24（最低 22.12）和桌面 Chrome 或 Edge。GitHub 公开仓库可直接克隆，提交修改时再登录自己的 GitHub 账号。已有克隆则进入该目录，先用 `git status` 确认没有待保存的修改，再用 `git pull --ff-only` 更新 main。

```sh
git clone https://github.com/hanzhang998-cell/hexi-magistrate.git
cd hexi-magistrate
git status -sb
node -v
npm test
npm install --no-package-lock --ignore-scripts
npm start
```

支渠版应显示十二条路线和地图检查通过。若只有旧版六条路线，先确认分支和提交。服务器启动后保持终端打开，按 Ctrl+C 停止。PowerShell 拦截 npm.ps1 时改用 npm.cmd。若 8080 被占用，在 PowerShell 用 `$env:PORT='8090'` 再启动并相应改地址。

| 先看哪里 | 用途 | 代码位置 |
|---|---|---|
| [县城与郊野](http://127.0.0.1:8080/county/) | 当前 E2 地图与营造试玩 | [public/county](public/county/) |
| [东渠春水](http://localhost:8080/demo/) | 当前淡墨 3D 治理试玩 | [public/demo](public/demo/) |
| [旧筑城原型](http://localhost:8080/game.html) | 自由筑城、十二日玩法，供复用评估 | [public/js](public/js/) 与 [原型数值](GAMEPLAY.md) |
| [旧城门场景](http://localhost:8080/) | 写实移轴对照 | [public/benchmark](public/benchmark/) |

只看东渠可直接打开 `public/demo/index.html`，无需联网安装。也可解压 [离线包](docs/demo/hexi-demo.zip)。压缩包只含试玩，继续开发请用完整仓库。保留中文文件名与 UTF-8。旧场景依赖仓库根目录安装的 Three.js 0.170.0，东渠自带 r160 和 LICENSE，暂时不要互换。

## 先验收，再写代码

县域建筑精修版在底部有「建筑近赏」。用左右键巡看八处，确认屋瓦、门楼、村宅和水磨，按 Esc 回原机位。旧地块与旧图册仍可用。新增几何时，城内与郊野的共享屋面及自建模型按顶点传入 `course`，瓦面第二坐标为正，夯墙为负，其他顶点清零。渲染脚本的随机序列会影响地物位置，美术调整请单独生成装饰变化并复核地籍。

先启动县城与郊野。点「前往空地」到城东新坊，建一间民居。刷新后回该处查看。点木桥，前往河滩，横拖架桥后撤销。测试存档时使用独立浏览器配置，避免覆盖玩家工程。四套自动测试和可选浏览器回归见[操作与测试说明](public/county/README.md)。本地打包用 `npm run package:county`。

以下为独立的东渠水案回归。

1. 开局应为正月初一，府库 1280 两、官粮 860 石、民心 68。仅一件待批政务。拖动、右键转向、滚轮缩放，切换东渠，确认水轮和行人活动。只有静态背景时检查 WebGL 与浏览器硬件加速。
2. 首日拨银雇工，选原线修复，盖印后快进完工，当日签发上下游轮灌，再快进结案。应为 118 户获水、1091 两、838 石、民心 83。重开改为委托县丞、原线修复和磨坊优先，应为 82 户、1316 两、769 石、民心 60。若让日期自行推进，税收和赈济会不同。
3. 重开选雇工，点桥头田切到沿路绕行，核对 276 两、24 石、11 日。取消应不扣费。重新盖印，完工时点田牌，应为桥头 18 户、柳湾 10 户获水。当天轮灌后结案应为 120 户、1052 两、829 石、民心 82。
4. 先读[开发计划](docs/河西守令/开发计划.md)，从已验收的最新提交新建开发分支。提交前运行 `npm test`，查看 `git diff --check` 和 `git status --short`，只暂存计划内文件。换机前先保存提交。获准发布分支后可用 `git push -u origin HEAD` 同步，另一台机器用 `git fetch origin` 后切到同名分支并快进更新。

## 版本边界

原 Cloud Run 仍是旧版。东渠独立发布过 Sites 私有试玩，访问需要站点所有者身份。拉取仓库即可本地开发，没有云端凭据也能运行。GitHub 上的 /demo/ 路由属于本地服务器代码，不能据此认定原站已更新。不要把登录凭据、云配置、node_modules、缓存或临时测试文件提交到公开仓库。

## 可复制给新电脑上的 Codex

> 继续《河西守令》。先读 CONTINUE.md、docs/河西守令/README.md、开发计划.md、开发进度.md 和同目录玩法总纲。核实当前分支和工作区，运行 npm test，区分现有试玩与长期目标。以 E2 淡墨街巷为视觉基准，保留两个旧入口。先说明本次计划与验收点。未经我另行要求，不部署、不改线上服务。
