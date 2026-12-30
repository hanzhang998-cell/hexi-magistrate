# 《河西守令》(Hexi Magistrate) 任务交接文档 (HANDOFF)

> **当前交接入口**　先读 [CONTINUE.md](CONTINUE.md)。新方向以 [E2 淡墨街巷](docs/河西守令/README.md) 和 [39 项玩法总纲](docs/河西守令/河西守令-玩法总纲.md) 为准。下方第 0 至 6 节的写实移轴目标、开发优先级和发布命令仅供维护旧版时参考。换机无需部署。

## 东渠春水 · 独立试玩

- [试玩说明和代码](public/demo/) 位于 `public/demo/index.html`，可直接双击。运行仓库服务后使用 `/demo/index.html`。随附 Three.js r160 和许可，不依赖下方旧原型的模块导入。
- [长期治理总纲](docs/河西守令/河西守令-玩法总纲.md) 记录 39 项设计。重点见第 39 项的渐进开放规则。首个试玩只呈报一件水案，完工才出现分水令，暂未实现整年仕途。
- 发布前执行 `node public/demo/test.cjs`。更新文件时，同步刷新 [离线包](docs/demo/hexi-demo.zip)。[E2 美术基准](docs/河西守令/E2-淡墨街巷.png) 也用于无 WebGL 时的静态降级。

以下为原十二日版本的交接记录。

> **更新时间**：2026-12-30 | **当前版本**：**`v1.0` 线上首发版（微距城门视觉标杆 + 十二日筑城治政双沙盘串联版）**
> **线上正式试玩地址**：https://hexi-magistrate-d2vughtija-de.a.run.app （主入口：阳关驿微距立体沙盘 `/`；可玩治城入口：`/game.html`）
> **云端运行环境**：Google Cloud Run 服务 `hexi-magistrate`（区域 `asia-east1`，Starter Tier 项目 `eternal-precept-14flp`）
> **代码仓库**：https://github.com/hanzhang998-cell/hexi-magistrate （公开仓库，分支 `main`）

---

## 0. Codex 冷启动与本地运行指南

本项目采用**零打包器（No-Bundler）原生 ES Modules** 架构，服务端仅依赖 Node.js 22 内置模块，前端仅依赖 `three@^0.170.0`（通过 HTML `<script type="importmap">` 从 `/vendor/three/` 直接加载 `node_modules/three/`）。

1. **安装依赖并启动本地服务**：
   ```bash
   npm install
   npm start
   # 默认监听 http://127.0.0.1:8080（当存在环境变量 K_SERVICE 时自动切换为 0.0.0.0:$PORT）
   ```
2. **两个页面入口**：
   - `http://127.0.0.1:8080/`（`public/index.html`）：**阳关驿 1:1 微距写实立体沙盘（视觉标杆）**
   - `http://127.0.0.1:8080/game.html`（`public/game.html`）：**十二日自由筑城与边塞百官治理可玩沙盘**
3. **全量 JS 语法静态校验**：
   ```bash
   for f in server.js public/benchmark/*.js public/js/*.js; do node --check "$f" || exit 1; done
   ```
4. **仓库内置美术对标基准图与玩法总案（必看）**：
   - `GAMEPLAY.md`：**完整核心玩法、四大资粮公式、12 类营造物、5 大政令、12 日天象排期、12 宗公堂案卷与钦差考成算法总表**。
   - `docs/reference_target.png`：**用户指定的原始目标画面质感参考图**（所有美术与光影优化的唯一最高准则）。
   - `docs/yangguan_macro_benchmark.png`：当前 `/` 微距标杆场景的实机渲染输出截图（已获用户认可通过）。
   - `docs/BENCHMARK_SPEC.md` & `docs/ARCHITECTURE.md`：微距标杆场景空间坐标规范与可玩沙盘系统架构文档。

---

## 1. 项目定位、审美铁律与当前双沙盘差距诊断

### 1.1 题材与核心玩法
以中国古代西北丝路咽喉（河西走廊 / 阳关）为背景的**古风移轴微缩立体沙盘筑城 + 守令治政模拟游戏**：
- **双开局筑城**：支持「白纸开疆 · 奉旨筑城」（从大漠绿洲与车辙古道起步，自由画路砌墙、架设跨渠木桥、立飞檐关门楼、布设坊市屯田）与「阳关旧制 · 样板关城」（直接接掌建制初成的雄关重镇）。
- **五大真实古代边城治理两难博弈**：
  1. **关防榷税**：严查路引抑走私稳治安，但会导致丝路驼队在关门外排起长龙、折损繁荣与商税；宽放通关则暗藏细作与违禁夹带。
  2. **水脉与常平粮政**：绿洲雪水与坎儿井供水有限，需在屯田灌溉与坊市丁口间权衡；粮荒或焚风沙暴引发米价飞涨时需开常平仓平粜。
  3. **宵禁与夜市火险**：严行宵禁可保夜间治安无虞，开放灯火夜市能大幅提振商贸税收，但风干物燥极易引发坊市走水失火。
  4. **流民招抚与徭役军赋**：关外流民叩关，开城招抚能补充营造/屯田役夫丁口，但骤增存粮与水脉消耗；严征徭役加速工程却伤民心。
  5. **县衙公堂朱批与十二日考成**：随机触发粟特商队滞关行贿、豪强私截水脉、军粮霉变等 10 桩公案，第 12 日迎来吏部钦差综合四维治绩（民心、治安、吏治、繁荣）评定上上考至下下考（支持留任无尽治城）。

### 1.2 用户审美核心诉求（关键背景）
- 第一版初稿曾采用常规程序化纹理 + 低多边形网格建筑，被用户明确否决（**“你这个画面质感不是我要的”**）。
- 经与用户对齐确认，目标画面绝非卡通 Low-Poly，而是严格对标 `docs/reference_target.png` 的**摄影级实体微缩景观模型质感（Photorealistic Tilt-Shift Miniature Diorama）**，具备六大视觉支柱：
  1. **长焦微距窄视场构图**：`18°–22°` 窄 `FOV` 斜 45° 俯视 + 沿古道对角线聚焦的移轴浅景深虚化（前景屋顶与远景城墙外荒漠柔化，中景城门/茶肆/水渠木桥锐利如刀）。
  2. **深邃接触暗部与冷暖光比**：低角度暖阳斜射 + 屏幕空间接触环境光遮蔽（SSAO）压实瓦垄缝、斗拱檐下、墙根、石板缝暗部 + 地面暖黄沙漫反射补光 + 冷青天光阴影（彻底杜绝 WebGL 常见的“发灰、发平、塑料浮空感”）。
  3. **真实高清无缝 PBR 材质**：`public/textures/` 下 7 套共 21 张无缝贴图（`_normal.jpg` 法线 + `_rough.jpg` 粗糙度）：夯土版筑层理、风化青灰陶瓦、粗粝砂岩石板、风积细沙、老榆木/胡桃木、斑驳白灰抹面、落灰靛蓝粗麻布。
  4. **几何级立体瓦垄与剥落夯土**：屋顶必须有真实凸起的立体筒瓦垄与檐口圆瓦当（`InstancedMesh`），夯土城墙必须有收分斜度、扶壁墩与立体凸出的有机残余泥灰剥落层，而非贴一张纸盒平面图。
  5. **埋沙错落古石板路与青石窄水渠木桥**：路面不是整齐划一的棋盘砖块，而是大小不一、高低微倾、边缘半埋在风积浮沙堆中的倒角青石板；街侧配砌石窄水渠与九板错落榆木小桥。
  6. **分叉细叶胡杨与市井烟火杂物**：多级树枝分叉 + 数千片暖黄/橙红细碎秋叶团簇，搭配靛蓝布棚、陶瓮群、独轮木车、茶桌条凳、酒旗幌子、麻袋木箱、拴马桩等高密度微缩叙事道具。

### 1.3 当前最大优化空间（为什么需要 Codex 接手深化）
- **`/`（微距标杆场景）** 已经 1:1 实现了上述六大视觉支柱，质感已获用户认可。
- **`/game.html`（可玩筑城与治政沙盘）** 虽然功能闭环完整且已在 `public/js/models.js` 中绑定了同源 `/textures/*.jpg` PBR 贴图，但**其渲染后处理管线（缺 SSAO）、相机焦段（偏广角远景）、建筑单体几何精度（屋面仍为平面贴图而非 3D 筒瓦、城墙缺立体剥落层与拐角自动融合）、棋盘格道路/水渠边缘生硬感、低面数树冠**，与 `/` 微距标杆之间仍存在明显代差！
- **Codex 接手的首要目标**：将 `/` 微距标杆验证成功的**摄影级几何技法与光影后处理管线**下沉融合进 `/game.html` 可玩沙盘，同时打磨筑城交互手感、沙盘动态叙事与代码模块化结构。

---

## 2. 仓库目录与模块职责全景（共 23,659 行 JS/HTML/CSS）

| 路径 | 行数 | 职责说明 |
| :--- | ---: | :--- |
| `server.js` | 96 | Node 22 原生 ESM 静态服务器：提供 `/healthz` & `/api/health` 健康检查，映射 `/vendor/three/*` -> `node_modules/three/*`，托管 `public/`。 |
| `public/index.html` | 201 | **微距标杆主入口（`/`）**：96% 无遮挡视口、左上角印章角标、右下角光影/机位/移轴/暗部检视拨盘及跳转 `/game.html` 入口。 |
| `public/benchmark/stage.js` | 822 | 微距标杆渲染舞台：`19°` 长焦相机、`OrbitControls` + `WASD/QE`、三档光影预设、`RGBADepthPacking` 深度通道 + 单层循环 `MacroSsaoShader` + 对角线 `TiltShiftMacroShader` + `gl.readPixels` 四级黑屏自愈回退。 |
| `public/benchmark/materials.js` | 637 | 微距标杆 PBR 材质库与 **`build3DTiledRoof`**（支持硬山 `gable` 与歇山 `hip_gable` 反宇曲面屋顶 + `InstancedMesh` 立体筒瓦垄/瓦当/屋脊通用生成器）。 |
| `public/benchmark/fortress.js` | 2,002 | 阳关驿城门防线精模：连续收分夯土城墙、马面扶壁、3D 挤出有机剥落泥灰块、21 楔石拱券门洞、「陽關驛」匾额、步步锦槅扇窗、双层重昂斗拱歇山城楼、两侧城垣敌台与内城院落。 |
| `public/benchmark/street.js` | 2,985 | 丝路古街与水渠精模：`160×160` 起伏沙地路基、423 块半埋浮沙倒角青石板（`InstancedMesh`）、青石窄渠与九板榆木桥、平顶土坯房、双层木构茶肆、下垂靛蓝布棚、白墙木骨青瓦民居、市井杂物簇与 4 株分叉细叶胡杨（2,250 片秋叶）。 |
| `public/benchmark/app.js` | 201 | 微距标杆装配入口、110m 外围无缝大漠沙坪过渡、UI 按钮绑定与硬件/软件 WebGL 自适应帧循环。 |
| `public/game.html` | 377 | **可玩治城沙盘入口（`/game.html`）**：顶部官署总账栏、右侧可收起「衙署政令司」卷轴抽屉、左下政事邸报、底部「将作营造司」工具坞、开卷立关诏书屏、公堂朱批断案弹窗、第 12 日钦差考成榜弹窗。 |
| `public/styles.css` | 1,852 | 东方官署宣纸、紫檀漆木、泥金边框与朱砂官印 UI 样式体系（中心视口 `pointer-events: none` 全透传）。 |
| `public/js/contracts.js` | 359 | **跨模块冻结契约**：`GRID_SIZE = 28`、`TILE_SIZE = 2.0`、14 种营造物元数据 `BUILDINGS`、5 大政令 `POLICIES`、昼夜四时相 `TIME_PHASES`、天气 `WEATHERS` 与色彩常量。 |
| `public/js/renderer.js` | 1,026 | 可玩沙盘渲染器：相机巡视控制、昼夜四时相（晴昼/鎏金夕照/万家灯火/塞上星夜）与沙暴天气平滑插值、移轴后处理 `ShaderPass`、风沙粒子与屏幕坐标投影。 |
| `public/js/textures.js` | 1,065 | Canvas 2D 程序化辅助贴图生成器（匾额书法「安西雄關」「河西縣衙」、朱红战旗、波斯驼毯、水面波纹及离线兜底贴图）。 |
| `public/js/models.js` | 3,904 | 可玩沙盘全部 3D 模型工厂：胡桃木博物馆沙盘底座 `createDioramaPlinth`、14 类建筑程序化网格组装、骆驼商队/官兵/百姓/流民小人铰接模型、摇曳灯笼与炊烟火苗特效（已接入 `/textures/*.jpg` PBR 贴图）。 |
| `public/js/world.js` | 2,321 | `28×28` 沙盘世界管理：绿洲河道曲率生成、样板阳关城预设布局、射线拾取、单点放置与左键连续拖拽画路/砌墙/开渠、合法性校验（含在既有夯土墙上直接升级建造关门楼）、水脉灌溉连通度与谯楼视野覆盖计算。 |
| `public/js/simulation.js` | 2,253 | 边城经济与社会仿真引擎：日结算与时辰推进、五大政令数值耦合、商驼寻路入关查验与排队拥堵状态机、坊市走水火情蔓延、流民叩关与丁口分配、12 日钦差考成评分。 |
| `public/js/events-data.js` | 963 | 10 桩古代边塞公堂断案事件库、邸报叙事文案模板与钦差考成评语集。 |
| `public/js/ui.js` | 1,299 | DOM HUD 增量刷新、营造卡片分类切换与悬浮图鉴、建筑点选检视牌、公堂盖印动效弹窗与考成榜渲染。 |
| `public/js/audio.js` | 647 | 纯 Web Audio API 程序化东方声景合成器（五声古琴泛音、驼铃、版筑夯土闷响、落印声、惊堂木、大漠风声）。 |
| `public/js/main.js` | 649 | 可玩沙盘总控装配与主循环协调器（串联 `renderer` + `models` + `world` + `simulation` + `ui` + `audio`）。 |
| `public/textures/*.jpg` | 21 张 | 7 组无缝写实 PBR 贴图集（`rammed_earth`、`slate_tiles`、`sandstone`、`desert_sand`、`walnut_timber`、`lime_plaster`、`indigo_cloth` 及其 `_normal.jpg`、`_rough.jpg`，共 3.3 MB）。 |

---

## 3. 必须严守的工程与设计红线（Guardrails）

1. **玩家可见界面“零技术栈词汇”铁律**：
   - 在 `public/index.html`、`public/game.html`、`public/styles.css` 及所有 JS 渲染到页面的文字、按钮、`title` 悬浮提示、状态横幅中，**严禁**出现 `Three.js`、`WebGL`、`Shader`、`PBR`、`GTAO`、`SSAO`、`AO`、`Canvas`、`DOM`、`FPS`、`Cloud Run`、`GPU` 等现代计算机技术词汇。
   - 一律采用契合唐宋边塞官署与营造法式的古风表达（如“移轴虚化/微缩景深”、“深邃暗部”、“晴昼斜阳”、“更漏快慢”）。
2. **跨硬件与无头软件渲染（SwiftShader）兼容性红线**：
   - **禁止大面积 CSS `backdrop-filter: blur(...)`**：在软件 WebGL 或集显浏览器中，全屏/半屏毛玻璃与高分辨率 WebGL 画布叠加会引发严重的合成器卡顿甚至无头测试超时。请保持半透明深漆木纯色/渐变背景。
   - **禁止裸用 Three.js 官方 `GTAOPass`**：`GTAOPass` 依赖的 `HalfFloatType` 与 `DstColorFactor` 乘法混合在无头 `SwiftShader` 下会输出全 `0` 并把整幅画面乘成纯黑 `#000000`，且单帧耗时高达 15 秒以上。
   - **GLSL ES 1.00 循环规范**：自定义后处理 Shader 中避免嵌套 `for` 循环（部分 WebGL 驱动的 GLSL ES 1.00 编译器会校验失败），应采用 `public/benchmark/stage.js` 中已验证通过的**单层固定次数平面循环（Flat Loop）** + `RGBADepthPacking` 深度采样方案，并保留 `DefaultLoadingManager.onLoad` 之后的 `gl.readPixels` 亮度自检回退机制。
3. **无构建/轻依赖部署兼容**：
   - 线上采用 Cloud Run `--source . --no-build --base-image=nodejs22` 直接运行 `npm start`（`node server.js`）。
   - 若保持当前原生 ESM + `importmap` 架构，新增前端模块只需放入 `public/` 并确保 `node --check` 通过即可；若引入打包构建步骤，务必保证构建产物提交或预构建就绪，且运行时不依赖任何 `devDependencies`。
4. **模块契约稳定**：
   - 调整可玩沙盘时，请以 `public/js/contracts.js` 为单一事实来源（SSOT）；若扩展 `BUILDINGS` 或 `POLICIES` 字段，需同步检查 `world.js`、`simulation.js` 与 `ui.js` 的消费逻辑。

---

## 4. 已踩过的坑与现成解法（供 Codex 直接参考）

1. **在已画好的夯土城墙上无法直接立关门楼**：
   - *原因*：玩家直觉是先拉一道连续夯土城墙（`wall`），再在城墙正中豁口放飞檐关门楼（`gate`），原先占格校验把既有 `wall` 判作冲突。
   - *已修方案*：`public/js/world.js` 的 `canPlace()` 与 `placeInternal()` 已支持 `gate` 自动吸收并替换其占地格内的既有 `wall` 与 `road`（跨渠木桥 `bridge` 同理可建在天然河道或人工水渠之上）。重构建筑拼接时请保留此人性化规则！
2. **博物馆底座实心顶板遮挡下凹绿洲水渠**：
   - *原因*：绿洲河床下挖至 `y < 0`，若沙盘底座是一个顶面在 `y = -0.02` 的实心 `BoxGeometry`，会直接穿模盖住河水。
   - *已修方案*：`public/js/models.js` 的 `createDioramaPlinth()` 已改为**四周地质剖面裙边（Skirt）+ 深层底板（`y = -0.68` 以下）**的中空天井结构，严禁改回实心顶面盒子。
3. **异步贴图未加载完成时 `readPixels` 误判黑屏**：
   - *原因*：`THREE.TextureLoader` 异步加载 `.jpg` 期间，前几帧材质贴图未就绪会导致采样亮度偏低，若过早执行 `checkFramebufferNonBlack()` 会误触发降级跳出 `EffectComposer`。
   - *已修方案*：如 `public/benchmark/stage.js` 所示，必须等 `THREE.DefaultLoadingManager.onLoad` 触发（`texturesLoaded = true`）再渲染一帧后执行 `readPixels` 诊断。

---

## 5. 推荐 Codex 接手优化的优先级清单（Roadmap）

### `[P0]` 将 `/` 微距标杆的摄影级几何与光影管线下沉至 `/game.html`（核心质变）
1. **升级可玩沙盘光影与 SSAO 后处理（`public/js/renderer.js`）**：
   - 将 `public/benchmark/stage.js` 中经过实机验证的 `RGBADepthPacking` 深度渲染目标、`MacroSsaoShader`（屏幕空间接触暗部）与斜向 `TiltShiftMacroShader` 移植合入 `public/js/renderer.js`；
   - 补齐暖沙漫反射补光（`sandBounceLight`）与冷青天光半球光比，将默认俯视镜头 `FOV` 从广角收窄至 `20°–24°` 长焦微距透视，消除沙盘的“塑料玩具感”。
2. **升级 14 类建筑单体为立体筒瓦与剥落夯土精模（`public/js/models.js`）**：
   - 提取复用 `public/benchmark/materials.js` 的 **`build3DTiledRoof`**，为飞檐关门楼（`gate`）、河西县衙（`yamen`）、常平粮仓（`granary`）、胡汉商肆（`market`）、车马驿馆（`posthouse`）、戍边谯楼（`watchtower`）、闾阎民坊（`house`）换上真正的 `InstancedMesh` 立体青灰筒瓦垄、檐口瓦当、反宇飞檐与重昂斗拱；
   - 为夯土高墙（`wall`）与关门台基引入 `fortress.js` 的收分斜度、马面扶壁与立体有机泥灰剥落层。
3. **消除棋盘网格割裂感：道路、城墙、水渠自动拼接与埋沙过渡（`public/js/world.js` & `models.js`）**：
   - **青石驰道（`road`）**：将单格死板方块升级为 `street.js` 风格的大小错落倒角青石板簇 + 路沿风积浮沙过渡带，并根据四邻连通关系（直线/拐角/丁字/十字）自动衔接；
   - **夯土城墙（`wall`）**：根据四邻 `wall` / `gate` 连通方向自动生成连续城墙体、女墙垛口与角楼墩台，消除逐格孤立墩子的割裂感；
   - **水脉与植被**：为天然绿洲河道与人工引水渠（`canal`）增加错落青石护岸条石，将跨渠木桥（`bridge`）升级为 `street.js` 的九板榆木小拱桥，并用多级分叉细叶秋色胡杨替换现有的低面数二十面体树冠。

### `[P1]` 双沙盘丝滑融合（体验一体化）
- 当 `[P0]` 完成后，可考虑将 `/` 与 `/game.html` 合一（或共享同一套高精度资产库）：开局标题诏书直接悬浮于微距城门实景机位之上，玩家点击「阳关旧制」或「白纸开疆」时，镜头伴随古琴泛音平滑拉升展开至全域治城沙盘，实现真正的“宣传片级标杆画面即是实机游玩画面”。

### `[P2]` 筑城交互手感与边塞动态叙事深化（`world.js` / `simulation.js` / `ui.js`）
1. **营造堪舆可视化辅助**：
   - 点选或准备放置坎儿井（`qanat`）/ 水渠（`canal`）时，在沙盘地面投射淡青玉色水脉润泽范围圈；放置戍边谯楼（`watchtower`）时投射泥金色治安巡防覆盖圈；
   - 连续拖拽铺路/筑墙时，在鼠标旁实时显示本笔营造格数与预计耗银浮标，支持右键或 `Esc` 在落锤前反悔取消。
2. **治理状态的 3D 沙盘实体化呈现**：
   - **流民叩关**：当关外存在待招抚流民时，在城墙外荒漠自动生成简陋流民布帐与篝火小人，招抚后可见其挑担入关；
   - **夜市 vs 宵禁**：开启夜市政令入夜后，商肆与街道两侧自动点亮暖黄灯笼串、支起胡商食摊并聚拢夜游小人；严行宵禁时街道清空，仅余提灯巡夜更夫沿驰道打更；
   - **驼队滞关可视化**：候检驼队排队时沿关外古道自然蜿蜒排成商驼长龙，严查捕获走私或门吏索贿时在城门头顶浮现简洁古风气韵提示。
3. **本地存档与第 12 日钦差考成复盘**：
   - 基于 `localStorage` 增加自动存档与「续掌旧印」按钮（序列化 `world` 建筑布局与 `simulation` 资源/政令/天数状态）；
   - 丰富公堂断案的后续连锁因果事件（如第三日放纵粟特商队行贿，第八日触发钦差暗访纠举分支）。

### `[P3]` 巨型文件模块化拆分与自动化回归测试
- 当前 `public/js/models.js`（3,904 行）、`public/benchmark/street.js`（2,985 行）、`public/js/world.js`（2,321 行）、`public/js/simulation.js`（2,253 行）单文件体量较大，建议按职责拆分为清晰的 ES 子模块（如 `public/js/models/{shared-roof,fortress,civic,props,agents}.js`），便于并行维护。
- 建议补充一套纯 Node 仿真平衡性单元测试（校验 12 日水粮收支、政令极端组合下不会出现 `NaN` 或死局）及无头浏览器渲染冒烟脚本（校验零控制台报错且画布非黑屏）。

---

## 6. 线上 Google Cloud Run 更新发布备忘

完成代码优化并通过本地验证后，在仓库根目录可直接通过以下命令覆盖更新线上服务（确保 `.gcloudignore` 保持 `node_modules/` 不被忽略）：

```bash
CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy hexi-magistrate \
  --project="eternal-precept-14flp" \
  --billing-project="eternal-precept-14flp" \
  --source . --no-build --base-image=nodejs22 --run-upload \
  --region="asia-east1" --allow-unauthenticated \
  --max=1 --no-cpu-boost \
  --labels=managed-by=antigravity --quiet
```
