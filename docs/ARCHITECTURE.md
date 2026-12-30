# 《河西守令》(Hexi Magistrate) 蜂群并行研发架构契约

> **项目根目录**：`/home/antigravity/hexi-magistrate`
> **视觉参考原图**：`/home/antigravity/upload/da127f06-3c8e-470a-8baf-13a6ad9d7979/image.png`
> **只读公共契约**：`/home/antigravity/hexi-magistrate/public/js/contracts.js`（所有模块统一从 `./contracts.js` 导入常量、色板、网格坐标工具与建筑/政令定义，**任何 Worker 不得修改 `contracts.js`**）

---

## 一、铁律与红线（全体 Worker 必守）

1. **严格文件领地隔离**：每个 Worker 只允许创建和编辑分配给自己的文件，严禁修改其他 Worker 的文件或 `contracts.js`、`package.json`、`server.js`。
2. **玩家可见文本零技术栈词**：UI、提示、日志、断案、考评中严禁出现 `Three.js`、`WebGL`、`Shader`、`PBR`、`Canvas`、`FPS`、`DOM`、`JSON` 等技术词汇；一律使用古风官署与沙盘词汇（如「微缩景深」「画质精工」「库银」「路引」）。
3. **死磕参考图微缩沙盘质感**：
   - 斜 45° 长焦低畸变俯视角（窄 FOV `22°`）+ 上下缘 **Tilt-Shift 移轴虚化** + 低角度暖金斜阳软阴影；
   - **暖赭斑驳夯土** × **深青灰筒瓦飞檐** × **靛蓝商肆布棚** × **朱红迎风旌旗** × **入夜暖橘灯笼火把**。
4. **自检要求**：完工汇报前必须在 `/home/antigravity/hexi-magistrate` 执行 `node --check <你的文件路径>` 确保零语法错误，并在蜂群留言板 `@coordinator` 汇报完成的导出接口与亮点。

---

## 二、五大模块职责与精确接口契约

### 1. `engine-renderer` 负责：`public/js/renderer.js`
使用 `'three'` 与 `'three/addons/postprocessing/...'`（`EffectComposer`, `RenderPass`, `ShaderPass`, `UnrealBloomPass`, `OutputPass`）。
导出 `export function createRendererSystem(containerEl)`，返回：
- `scene`: `THREE.Scene`
- `camera`: `THREE.PerspectiveCamera`（`fov = 22`，长焦等轴测感微缩视角）
- `renderer`: `THREE.WebGLRenderer`（`PCFSoftShadowMap`，`ACESFilmicToneMapping`）
- `composer`: `EffectComposer`（含 `RenderPass` + `UnrealBloomPass` + 自研 **Tilt-Shift 移轴景深 & 暖金胶片微缩调色 & 柔和暗角 ShaderPass** + `OutputPass`）
- `controlsState`: `{ target: THREE.Vector3, yaw: number, pitch: number, distance: number }`
- `setTiltShift(enabled)`: 开关移轴上下缘散景虚化（`uBlurStrength` 平滑切换）
- `updateAtmosphere({ dayProgress, phase, weather, nightMarketActive, dt })`:
  - 驱动三态光影（晴昼低斜暖阳 `2048/4096` 软阴影 → 鎏金夕照长影 → 夜色冷月青蓝天光 + 灯笼泛光增强）；
  - 驱动天气（`clear` 碧空晴沙 / `dry_wind` 焚风燥热偏金黄雾 / `sandstorm` 漫天 3D 黄沙粒子横吹 + 浓黄沙尘雾 + 日光压暗）。
- `panCamera(dx, dz)` / `orbitCamera(dYaw, dPitch)` / `zoomCamera(dZoom)` / `focusWorldPoint(wx, wz)`
- `screenToGround(clientX, clientY)`: 与 `y = 0` 平面求交，返回 `{ x, z }` 或 `null`
- `worldToScreen(wx, wy, wz)`: 将世界坐标投影到屏幕像素 `{ x, y, visible }`
- `update(dt, keysPressed)`: 平滑阻尼插值更新相机，响应 `KeyW/A/S/D` 或方向键平移、`KeyQ/E` 旋转
- `render()`: 调用 `composer.render()`
- `resize()`: 响应窗口尺寸变化并同步 `composer` 与自定义 Shader 分辨率

---

### 2. `art-diorama` 负责：`public/js/textures.js` 与 `public/js/models.js`
- `public/js/textures.js` 导出 `export function getTextureAtlas()`：
  - 在浏览器端用离屏 `<canvas>`（512×512）程序化生成高细节纹理与凹凸贴图（夯土层理斑驳抹灰纹理、深青灰凹凸瓦垄纹理、积沙石板路纹理、风纹沙漠纹理、木纹、靛蓝粗布纹理）；若在无 `document` 的 Node 测试环境下调用，优雅回退为 `THREE.DataTexture`。
- `public/js/models.js` 导出 `export function createModelFactory()`，返回：
  - `createDioramaPlinth(worldSize)`: `64×64` 沙盘外围的 **胡桃木博物馆展台边框 + 夯土岩层地质剖面底座**（厚度约 `3.2` 单位，令整个世界宛如置于案头的实体微缩沙盘模型！）。
  - `createTerrainChunkMesh(grid)`: 根据 `32×32` `grid[gx][gz]`（含 `terrain`, `canal`）生成带细微沙丘起伏的地形网格、下凹绿洲水渠河床与半透明波光水面、原始丝路车辙古道。
  - `createRoadMesh({ isBridge, mask })`: `mask` 位掩码 `N=1, E=2, S=4, W=8`（分别对应 `gz-1, gx+1, gz+1, gx-1`）。普通格为磨损青石板路（边缘积沙）；`isBridge === true` 时生成 **横跨水渠的古风木桥（木梁、桥面木板、两侧木栏立柱）**！
  - `createWallMesh({ mask, hasFlag, hasTorch })`: 收分夯土城墙，侧面带参考图标志性的 **浅色抹灰内凹斑驳墙芯**，顶部带女墙垛口；拐角或端点自动加厚为角墩敌台；`hasFlag` 挂载迎风飘动的朱红战旗，`hasTorch` 挂载铸铁火把壁灯（入夜亮起暖光）。
  - `createBuildingMesh(type, rotation, options)`:
    - `'gate'` (`3×1`): **全图视觉灵魂**！严格对标参考图：下部厚重夯土包砖城台、半圆拱形城门洞与开启的双扇铆钉木城门、拱门上方黑底金字匾额（绘制「河西雄关」字样纹理）、城台上方朱漆廊柱与 **深青灰筒瓦歇山飞檐城楼（起翘翼角、脊兽、檐下四角暖橘灯笼）**！注意：`rotation === 0` 时城墙沿东西向（宽 3 格沿 X，城门通道沿南北 Z 穿行？等一下——统一规定！见下方方向约定！）。
    - **【重要方向统一约定】**：
      - 丝路主干古道默认自西（`gx = 0`）向东（`gx = 31`）贯通（位于 `gz = 15..16`）！
      - `rotation = 0`：`size = [w, d]` 沿 `(gx .. gx+w-1, gz .. gz+d-1)` 展开；
      - `rotation = 1`（旋转 90°）：尺寸交换为 `[d, w]`，网格旋转 `Math.PI / 2`！
      - 因此对于 `'gate'`（默认 `size: [3, 1]`）：
        - `rotation = 0` 时占 X 方向 3 格、Z 方向 1 格（适配东西向城墙，拱门通道供南北 Z 向通行）；
        - `rotation = 1` 时占 X 方向 1 格、Z 方向 3 格（适配南北向城墙，拱门通道供东西 X 向丝路主道驼队通行！）。
        - 故构建 `'gate'` 模型局部坐标时：在 `rotation = 0` 下，长边沿局部 X 轴（宽 `3 * TILE_SIZE = 6.0`），城门拱洞沿局部 Z 轴贯穿！这样旋转 `rotation = 1`（`group.rotation.y = Math.PI / 2`）后，长边自动沿 Z 轴（南北城墙），拱洞自动沿 X 轴（东西丝路大道）贯通！
    - `'market'` (`2×2`): 双层木构白墙青瓦商铺 + **靛蓝斜撑布棚** + 货箱陶瓮 + 夜市串灯。
    - `'inn'` (`2×2`): 丝路客栈酒肆，二楼木雕栏杆、迎风酒旗、拴驼木桩、茶桌灯笼。
    - `'yamen'` (`3×2`): 威严县衙官署，青瓦正堂、朱红明柱、院门登闻鼓、照壁与古树。
    - `'granary'` (`2×2`): 常平粮仓，厚重平顶土库结合坡顶仓廒，**平顶晒台陈列成排陶罐**（致敬参考图左侧土屋晒罐细节）与粮袋。
    - `'house'` (`2×2`): 西北土坯民坊（融合参考图左上平顶土坯屋晒陶罐 + 右下白墙木骨青瓦门廊小院，窗户入夜透出温暖烛光）。
    - `'well'` (`1×1`): 坎儿井石砌井台、木辘轳遮阳棚、蓄水石槽。
    - `'watchtower'` (`1×1`): 高耸夯土底座木构巡夜谯楼，悬铜锣、设楼下太平水龙大水缸与火盆。
    - `'farm'` (`2×2`): 绿洲田垄沟渠与庄稼，提供 `mesh.userData.setIrrigated(isWet)` 方法实时切换翠绿丰茂 / 枯黄干裂外观。
  - `createSceneryProp(kind, seed)`: `'poplar'`（金秋胡杨树，错落树冠投影极美）、`'rock'`（戈壁砾石）、`'stele'`（奉旨筑城石碑）、`'refugee_tent'`（城外流民粗布窝棚与篝火堆）、`'fire_fx'`（失火建筑顶部的跃动火舌与滚滚黑烟粒子组）。
  - `createCaravanActor(seed)`: 胡商牵驼人 + 2 峰双峰骆驼（背负彩毯香料货包），支持 `actor.userData.animate(time, moveSpeed, isWaiting)` 四肢与驼颈自然摆动。
  - `createCitizenActor(role, seed)`: 微缩小人（`'villager'` | `'farmer'` | `'merchant'` | `'watchman'` 更夫手持发光灯笼），支持 `actor.userData.animate(time, moveSpeed, isNight)`。
  - `updateNightLighting(rootGroup, { nightFactor, nightMarketActive, time })`: 统一遍历或通过注册表更新所有灯笼/壁灯/窗户的自发光强度（`nightMarketActive` 时商肆与客栈灯火璀璨；宵禁时仅城门、城墙火把、谯楼与更夫灯笼亮起，民坊微弱烛光）、旗帜随风摆动、水渠波光与火焰烟雾动画。

---

### 3. `world-builder` 负责：`public/js/world.js`
导入 `./contracts.js` 并接收 `(scene, modelFactory)`，导出 `export function createWorldSystem(scene, modelFactory)`，返回：
- `worldGroup`, `grid`, `entities`
- `initMap(mode)`:
  - `'blank'`（**荒漠白纸开疆**）：生成 `32×32` 地形——`gz = 15` 为自西向东贯通的原始丝路古道 (`TERRAIN_TYPES.TRACK`)；一条蜿蜒清澈的绿洲水渠 (`canal = true`) 自南侧流向东南；两岸带 `OASIS_SOIL`；点缀 14~18 棵金秋胡杨树 (`poplar`)、戈壁顽石与中央路旁一座 `stele`（奉旨筑城界碑）。
  - `'preset'`（**阳关旧制 · 参考图样板关城**）：在同款绿洲底图上，精心预置一座高度神似参考图的微缩边城——南北向夯土城墙与角墩红旗（约 `gx = 13`，横跨大段南北）、跨东西古道的 **飞檐关门楼 (`gate`, `rotation = 1`)**、城内外铺满青石板主街与跨水渠 **古风木桥**、街北平顶土坯民坊与常平粮仓、紧贴城墙内外的 **靛蓝布棚胡汉商肆** 与丝路客栈、县衙官署、坎儿井水坊、巡夜谯楼与绿洲屯田！
- `getFootprint(type, gx, gz, rotation)`: 根据 `BUILDING_CATALOG[type].size` 与 `rotation` (`0` 或 `1`) 返回覆盖格子数组 `[{gx, gz}, ...]`。
- `canPlace(toolId, gx, gz, rotation, gameState)`: 校验边界、库银（考虑 `corveeLevel === 'heavy'` 时营建费用 8 折！）、地形冲突（如水渠上允许铺 `road` 自动变木桥，但普通房屋不可直接盖在水渠上；`demolish` 校验是否有可拆之物）。返回 `{ ok, reason, cost, cells }`。
- `applyToolAt(toolId, gx, gz, rotation, gameState)` 与 `applyLineTool(toolId, cellsList, gameState)`:
  - 支持单击与连续拖拉筑城（墙、路、渠、拆除）；
  - 建造城墙/道路后自动刷新自身与四邻的 `mask`（`N=1,E=2,S=4,W=8`；城墙邻接 `'gate'` 也视为连通！城墙每间隔 3~4 格自动配 `hasFlag` / `hasTorch`）；
  - 道路铺在 `canal` 格上自动设 `isBridge: true` 生成木桥；
  - 建筑落成时播放微缩弹性落定动画（`0.2 -> 1.08 -> 1.0`）与沙尘粒子，并在建筑空隙边缘智能点缀小胡杨或杂物；
  - 自动重算 `gameState.housingCap`、`grainCap`、`waterSupply`、`waterDemand`、`workersUsed` 及 `recomputeCoverage()`！
- `updatePreviewGhost(toolId, cellsList, rotation, canBuild)` / `clearPreviewGhost()`
- `pickEntityAt(gx, gz)`: 返回该格所在建筑实体或地形摘要信息（供点击查看详情/救火/拆除）。
- `recomputeCoverage()`: 计算每格 `irrigated`（距任何 `canal` 格 `<= 3` 格或距 `well` `<= 5` 格）与每个建筑 `watchCovered`（距 `watchtower` 或 `yamen` `<= 6` 格），调用农田 `setIrrigated`。
- `setEntityFire(entityId, onFire)` / `syncRefugeeCamp(count)`
- `getGates()` / `getBuildingsByType(type)`
- `findPath(startGx, startGz, goalGx, goalGz, options)`: A* 寻路，优先走石板路/木桥/关门洞（代价 `1.0`），其次古道车辙（`2.2`），再次荒漠沙地（`4.5`），避开城墙、非门建筑与无桥水渠（若目标在建筑内，允许走到建筑相邻道路/空地）。返回世界坐标路径点数组 `[{ x, z, gx, gz }, ...]`。
- `update(dt, time, atmosphereState)`: 更新建造弹跳动画、尘土粒子、胡杨摇曳与 `modelFactory.updateNightLighting`。

---

### 4. `sim-governance` 负责：`public/js/events-data.js` 与 `public/js/simulation.js`
- `public/js/events-data.js`：
  - 精心撰写至少 **10 宗极具古代边塞真实感与两难权衡的公堂断案 / 紧急奏报**（涵盖五大治理维度：西域粟特大商队通关拥堵与行贿通关案、大旱沙暴豪强囤粮居奇案、城门税吏私设陋规贪墨案、河西流民叩关争水垦荒案、灯火夜市走水与胡汉货损罗生门、镇戎边军校尉强借常平仓军粮案、关外细作混入商队夜探城防案等），每案含古雅简练案情与 2~3 项朱批裁决（各有鲜明利弊与后续影响）。
  - 季末第 12 日钦差考成评定生成器 `evaluateImperialExam(gameState, world)`：综合五维指标与累计政绩，评定品阶（如 **「特进 · 河西柱石（上上考）」**、**「优考 · 安边循吏（上中考）」**、**「称职 · 守土无过（中平考）」**、**「罢黜 · 边关失察（下考）」**），生成朝廷考语与五维雷达/条形摘要。
- `public/js/simulation.js` 导出 `export function createSimulationSystem({ gameState, world, modelFactory, callbacks })`：
  - 推进 `12` 日昼夜时钟（支持暂停 `0x`、`1x`、`2x`、`3x`）与天象演变（如第 4~5 日焚风旱象，第 6~7 日黄沙漫卷大沙暴，第 8 日碧空雨润）；
  - 驱动 **3D 丝路驼队 (`CaravanActor`)**：定期从西侧古道（`gx = 0, gz = 15`）入图，寻路前往关门楼 (`gate`)：
    - 若玩家设 **「严查路引」**，每支驼队在关门外驻留查验较久，后续驼队会在城门外真实排起蜿蜒驼队长龙！若设 **「驰禁宽放」** 则快速鱼贯入关，但小概率降低治安或诱发夜盗；
    - 入关后前往 `market` / `inn` 驻足交易，触发 `callbacks.onToast(wx, 2.2, wz, '+XX 两商税', 'gold')` 与驼铃/碎银音效，随后沿古道东出玉门（`gx = 31`）！若城内尚无 `gate` 或 `market`，过境仅收微薄路税并提示筑关建肆。
  - 驱动 **市井小人与巡夜更夫 (`CitizenActor`)**：按人口与建筑在民坊、水坊、农田、商肆间往返劳作；入夜后，若行 **「击鼓宵禁」**，百姓归家，由谯楼派出提灯更夫沿街巡逻；若行 **「灯火夜市」**，百姓商客涌向商肆客栈彻夜欢腾、夜间持续产税，但未受谯楼覆盖的商肆/民坊有概率 **真实起火冒烟 (`world.setEntityFire`)**！
  - 驱动 **水粮平准、流民徭役与应急官署政令**：
    - `executeEmergencyAction(actionId)` 支持：
      - `'granary_relief'`（开常平仓平粜赈济：耗粮 `80` 石，平抑粮价、大幅提升民心）；
      - `'admit_refugees'`（开棚招抚城外流民入籍：安置流民入空余民坊容量，补充劳力）；
      - `'fight_fire'`（急调民夫水龙扑救全城火情：耗银 `25` 两立即扑灭所有失火建筑）；
      - `'anti_graft'`（巡查整肃门吏：提振吏治清廉，震慑贪墨）。

---

### 5. `ui-audio` 负责：`public/index.html`、`public/styles.css`、`public/js/ui.js`、`public/js/audio.js`
- **美学定位**：克制高级的 **「敦煌宣纸 · 玄墨朱砂 · 泥金官印」** 东方官署美学（Vanilla CSS，衬线宋楷古韵字体栈 `'Noto Serif SC', 'Songti SC', 'STSong', serif`），**严禁遮挡中心沙盘（保留 85% 以上通透 3D 视野）**，严禁紫色暗黑霓虹、严禁网格背景、严禁花哨渐变字、严禁任何技术栈字眼！
- `public/index.html`：
  - 必须包含 `<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script>` 及 `<script type="module" src="/js/main.js"></script>`。
  - 唯一 `<h1>` 主标题《河西守令》，所有交互按钮具备清晰唯一的 `id` 便于浏览器自动化测试。
- **核心界面组件**：
  1. **开卷立关屏 (`#title-screen`)**：大气古雅，简述守令使命，提供两大开局按钮：
     - `#btn-start-blank`：**「白纸开疆 · 奉旨筑城」**（荒漠绿洲从零自由画路砌墙立关）
     - `#btn-start-preset`：**「阳关旧制 · 样板关城」**（直接接管参考图级成型边塞雄关）
  2. **顶部官署总账栏 (`#top-ledger-bar`)**：
     - 左侧：纪日与时辰天象（如 `第 三 日 · 鎏金夕照 · 碧空晴沙`）+ 速度控制按钮（`#btn-speed-0` 暂停、`#btn-speed-1`、`#btn-speed-2`、`#btn-speed-3`）；
     - 中部：核心资粮（库银、存粮/粮价、水脉供需、丁口/城外流民）+ 四维治绩指示（民心、治安、吏治、繁荣）；
     - 右侧：快捷功能按钮——`#btn-toggle-edicts`（衙署政令抽屉，带待办红点）、`#btn-toggle-tiltshift`（微缩景深开关）、`#btn-load-demo`（切换样板/重开）、`#btn-toggle-mute`（雅乐音效开关）。
  3. **底部营造司工具坞 (`#bottom-build-dock`)**：
     - 4 个分类页签（`城防古道` / `水粮民生` / `商贸官署` / `整修拆除`）展开对应建造卡片（显示名称、银两耗费、水/劳力影响、简短古风说明），底部附简短操作提示（`左键点选/拖拉筑城 · R 旋转朝向 · 右键拖动旋转沙盘 · 滚轮缩放 · WASD 平移`）。
  4. **右侧可折叠「衙署政令司」抽屉 (`#edict-drawer`)**：
     - 五大实时政令拨盘（引用 `POLICY_DEFS`：关口路引查验、丝路商税榷率、绿洲水脉调配、坊市夜禁制度、徭役工匠征调）；
     - 四项守令应急钧令按钮（`平价开仓放粮`、`招抚城外流民`、`急调水龙救火`、`整肃城门吏治`）及实时治城态势摘要（城门候检驼队数、夜市火险等级、谯楼覆盖率、屯田灌溉率）。
  5. **左下角精简政事邸报 (`#chronicle-feed`)** 与 **选中建筑微卡片 (`#inspector-card`)**（可查看建筑状态、一键扑火或拆除）。
  6. **「升堂断案 · 紧急奏报」宣纸卷轴弹窗 (`#case-modal`)**：展示案由，点击裁决选项时盖下朱砂篆印动画并回调 `onResolveCase(index)`。
  7. **「十有二日 · 钦差考成榜」终局弹窗 (`#exam-modal`)**：展示考评等第、钦差考语、治绩明细，支持 `#btn-continue-endless`（留任无尽治城）或 `#btn-restart-new`（另辟新关）。
- `public/js/audio.js` 导出 `export function createAudioSystem()`：纯 WebAudio 合成丝路驼铃、沙漠微风、筑墙夯土声、碎银入库声、入夜更锣梆子、公堂惊堂木、朱批盖印声与五声音阶古琴泛音。
