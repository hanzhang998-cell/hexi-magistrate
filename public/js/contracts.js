// 《河西守令》全局架构契约、色板、建筑图鉴与治理常量（只读共享契约）

export const GRID_SIZE = 32;
export const TILE_SIZE = 2.0;
export const HALF_WORLD = (GRID_SIZE * TILE_SIZE) / 2; // 32.0

export const SEASON_TOTAL_DAYS = 12;
export const DAY_DURATION_SECONDS = 48; // 1x 速度下一昼夜 48 秒

// 昼夜三态与天象
export const DAY_PHASES = {
  DAY: 'day',       // 0.00 - 0.48 晴昼沙阳
  DUSK: 'dusk',     // 0.48 - 0.70 鎏金夕照
  NIGHT: 'night'    // 0.70 - 1.00 边关夜色（宵禁冷月 / 灯火夜市）
};

export const WEATHER_TYPES = {
  CLEAR: 'clear',         // 碧空晴沙
  DRY_WIND: 'dry_wind',   // 焚风旱象
  SANDSTORM: 'sandstorm'  // 黄沙漫卷
};

// 参考图核心微缩沙盘色板（暖赭夯土 × 冷青灰瓦 × 靛蓝布棚 × 朱红战旗 × 暖橘夜灯）
export const PALETTE = {
  sandLight: 0xe4c69c,
  sandMid: 0xd4b080,
  sandDark: 0xb58d5d,
  oasisWater: 0x3d7d74,
  oasisBank: 0x9b8b63,
  rammedEarth: 0xc58357,
  rammedEarthDark: 0x9c5f3b,
  plasterPatch: 0xdec09d,
  slateTileDark: 0x33434f,
  slateTileMid: 0x485c6b,
  slateTileRidge: 0x697d8c,
  timberDark: 0x4c3324,
  timberWarm: 0x764f36,
  whiteWall: 0xe9dcc7,
  indigoAwning: 0x2c5378,
  crimsonFlag: 0xb93224,
  goldPlaque: 0xd9a74a,
  lanternGlow: 0xff9b3d,
  foliageAutumn: 0xc9963b,
  foliageOlive: 0x7c7b43,
  plinthWood: 0x2b1e17,
  plinthStrata: 0x6e4c36
};

// 网格坐标 <-> 世界坐标转换（格子中心点）
export function gridToWorld(gx, gz) {
  return {
    x: (gx - GRID_SIZE / 2 + 0.5) * TILE_SIZE,
    z: (gz - GRID_SIZE / 2 + 0.5) * TILE_SIZE
  };
}

export function worldToGrid(wx, wz) {
  const gx = Math.floor(wx / TILE_SIZE + GRID_SIZE / 2);
  const gz = Math.floor(wz / TILE_SIZE + GRID_SIZE / 2);
  return { gx, gz };
}

export function inBounds(gx, gz) {
  return gx >= 0 && gx < GRID_SIZE && gz >= 0 && gz < GRID_SIZE;
}

// 地形底层类型
export const TERRAIN_TYPES = {
  SAND: 'sand',         // 荒漠黄沙
  TRACK: 'track',       // 原始丝路车辙古道（可通行、可直接在上面铺石板路或立关门）
  CANAL: 'canal',       // 绿洲水渠（铺路经过时自动架设古风木桥！）
  OASIS_SOIL: 'oasis',  // 河畔肥沃绿洲土（农田高产加成）
  ROCK: 'rock'          // 砾石戈壁（不可耕种，建墙稳固）
};

// 建造分类
export const BUILD_CATEGORIES = [
  { id: 'defense', label: '城防古道' },
  { id: 'livelihood', label: '水粮民生' },
  { id: 'commerce', label: '商贸官署' },
  { id: 'manage', label: '整修拆除' }
];

// 全部可建造项目图鉴（拖拉线型 dragMode: 'line' | 单击落建 dragMode: 'single'）
export const BUILDING_CATALOG = {
  road: {
    id: 'road',
    name: '石板古道',
    category: 'defense',
    dragMode: 'line',
    size: [1, 1],
    costSilver: 6,
    upkeepSilver: 0,
    workersNeeded: 0,
    waterDelta: 0,
    desc: '铺设青石驿道，加速商队与百姓通行；跨水渠处自动架设木桥。'
  },
  wall: {
    id: 'wall',
    name: '夯土城墙',
    category: 'defense',
    dragMode: 'line',
    size: [1, 1],
    costSilver: 14,
    upkeepSilver: 0,
    workersNeeded: 0,
    waterDelta: 0,
    desc: '版筑夯土高墙，自动衔接垛口、拐角敌台、朱红旌旗与夜巡壁灯，拱卫关防治安。'
  },
  gate: {
    id: 'gate',
    name: '飞檐关门楼',
    category: 'defense',
    dragMode: 'single',
    size: [3, 1], // 3格宽关门城楼（按 R 旋转朝向：东西向城墙或南北向城墙）
    costSilver: 95,
    upkeepSilver: 4,
    workersNeeded: 3,
    waterDelta: 0,
    desc: '歇山青瓦重檐雄关，设拱门查验路引、征收丝路商税，乃一城咽喉。'
  },
  canal: {
    id: 'canal',
    name: '引水暗渠',
    category: 'livelihood',
    dragMode: 'line',
    size: [1, 1],
    costSilver: 12,
    upkeepSilver: 0,
    workersNeeded: 0,
    waterDelta: 2,
    desc: '引雪山绿洲活水入城，滋养周边三格内农田与民坊。'
  },
  well: {
    id: 'well',
    name: '坎儿井水坊',
    category: 'livelihood',
    dragMode: 'single',
    size: [1, 1],
    costSilver: 45,
    upkeepSilver: 1,
    workersNeeded: 1,
    waterDelta: 14,
    desc: '汲取地下潜流清泉，大幅补给全城水脉并润泽邻近坊市。'
  },
  farm: {
    id: 'farm',
    name: '绿洲屯田',
    category: 'livelihood',
    dragMode: 'single',
    size: [2, 2],
    costSilver: 38,
    upkeepSilver: 0,
    workersNeeded: 3,
    waterDelta: -5,
    grainPerDay: 28,
    desc: '垦殖边塞麦粟，每日产出存粮；靠近水渠或水坊增产，断水则枯黄减产。'
  },
  granary: {
    id: 'granary',
    name: '常平粮仓',
    category: 'livelihood',
    dragMode: 'single',
    size: [2, 2],
    costSilver: 70,
    upkeepSilver: 2,
    workersNeeded: 2,
    waterDelta: 0,
    grainCapBonus: 350,
    desc: '厚墙陶瓮储粮重地，提升存粮上限，支持旱灾沙暴时「平价开仓放粮」。'
  },
  house: {
    id: 'house',
    name: '土坯民坊',
    category: 'livelihood',
    dragMode: 'single',
    size: [2, 2],
    costSilver: 42,
    upkeepSilver: 0,
    workersNeeded: 0,
    housingCap: 12,
    waterDelta: -3,
    desc: '西北平顶土屋与青瓦门廊，安置百姓与叩关流民，提供城池劳力与丁税。'
  },
  market: {
    id: 'market',
    name: '胡汉商肆',
    category: 'commerce',
    dragMode: 'single',
    size: [2, 2],
    costSilver: 75,
    upkeepSilver: 3,
    workersNeeded: 3,
    waterDelta: -2,
    desc: '靛蓝布棚街市，吸引过关驼队驻足交易；开放灯火夜市时税银倍增。'
  },
  inn: {
    id: 'inn',
    name: '丝路客栈',
    category: 'commerce',
    dragMode: 'single',
    size: [2, 2],
    costSilver: 85,
    upkeepSilver: 3,
    workersNeeded: 3,
    waterDelta: -3,
    desc: '飞檐木栏酒肆驿舍，供胡汉商旅歇脚饮宴，显著提升商贸繁荣与民心。'
  },
  yamen: {
    id: 'yamen',
    name: '县衙官署',
    category: 'commerce',
    dragMode: 'single',
    size: [3, 2],
    costSilver: 110,
    upkeepSilver: 5,
    workersNeeded: 4,
    waterDelta: -2,
    desc: '守令升堂理事之所，肃清吏治贪墨、提振全城治安，解锁深度政令与断案加成。'
  },
  watchtower: {
    id: 'watchtower',
    name: '巡夜谯楼',
    category: 'defense',
    dragMode: 'single',
    size: [1, 1],
    costSilver: 52,
    upkeepSilver: 2,
    workersNeeded: 2,
    waterDelta: -1,
    coverageRadius: 6,
    desc: '内置更夫铜锣与太平水龙缸，镇守六格内治安并扑灭夜市走水火患。'
  },
  demolish: {
    id: 'demolish',
    name: '整修拆除',
    category: 'manage',
    dragMode: 'line',
    size: [1, 1],
    costSilver: 0,
    upkeepSilver: 0,
    workersNeeded: 0,
    waterDelta: 0,
    desc: '拆除既有墙垣、道路或建筑（返还四成工料银两），重新规划坊市格局。'
  }
};

// 五大古代治理政令初始值与枚举
export const DEFAULT_POLICIES = {
  gateInspection: 'balanced', // 'strict' 严查路引 | 'balanced' 常例盘查 | 'open' 驰禁宽放
  taxRate: 'normal',          // 'low' 轻税养商(6%) | 'normal' 常平什一(11%) | 'high' 重征榷税(18%)
  waterPriority: 'balanced',  // 'farms' 先保屯田 | 'balanced' 农坊均配 | 'trade' 折银售商
  nightPolicy: 'curfew',      // 'curfew' 击鼓宵禁 | 'night_market' 灯火夜市
  corveeLevel: 'normal'       // 'light' 缓役惜民 | 'normal' 常例轮役 | 'heavy' 急征抢筑
};

export const POLICY_DEFS = {
  gateInspection: {
    label: '关口路引查验',
    options: [
      { value: 'strict', label: '严查路引', hint: '治安+、细作绝迹，但驼队通关缓慢易排长龙' },
      { value: 'balanced', label: '常例盘查', hint: '通关速率与关防稳妥兼顾' },
      { value: 'open', label: '驰禁宽放', hint: '商队鱼贯入城繁荣大增，但易混入私贩夜贼' }
    ]
  },
  taxRate: {
    label: '丝路商税榷率',
    options: [
      { value: 'low', label: '轻税招徕', hint: '税银略减，胡汉商帮云集、民心与繁荣稳升' },
      { value: 'normal', label: '常平什一', hint: '依律什一抽税，商民相安' },
      { value: 'high', label: '重征充库', hint: '短期库银猛增，但商队绕道、豪强怨怼且诱发吏治贪墨' }
    ]
  },
  waterPriority: {
    label: '绿洲水脉调配',
    options: [
      { value: 'farms', label: '优先保田', hint: '旱季亦保屯田丰产，民坊供水略紧' },
      { value: 'balanced', label: '坊田均配', hint: '按需均分坎儿井与水渠清泉' },
      { value: 'trade', label: '售水济商', hint: '向过境驼队高价售水补贴库银，农田易受旱减产' }
    ]
  },
  nightPolicy: {
    label: '坊市夜禁制度',
    options: [
      { value: 'curfew', label: '击鼓宵禁', hint: '入夜闭坊更夫巡街，治安稳固、绝无火患' },
      { value: 'night_market', label: '灯火夜市', hint: '满城暖灯彻夜通商、税银翻倍，须配巡夜谯楼防走水盗案' }
    ]
  },
  corveeLevel: {
    label: '徭役工匠征调',
    options: [
      { value: 'light', label: '缓役惜民', hint: '民心舒畅，日常城维护费略增' },
      { value: 'normal', label: '常例轮役', hint: '依丁轮戍修缮，劳逸适度' },
      { value: 'heavy', label: '急征抢筑', hint: '营建省银两成、关防加固，但久行必伤民心' }
    ]
  }
};

// 创建新局初始状态（纯内存状态）
export function createInitialGameState(mode = 'blank') {
  return {
    mode, // 'blank' 荒漠白纸开疆 | 'preset' 阳关样板关城
    started: false,
    paused: false,
    speed: 1, // 0(暂停), 1, 2, 3
    day: 1,
    dayProgress: 0.22, // 从清晨暖阳开始
    phase: DAY_PHASES.DAY,
    weather: WEATHER_TYPES.CLEAR,
    seasonEnded: false,
    endlessMode: false,

    // 核心资粮与人口
    silver: mode === 'preset' ? 420 : 680,
    grain: mode === 'preset' ? 420 : 340,
    grainCap: 500,
    grainPrice: 10, // 每石粮市价（旱灾/囤粮会飙升）
    waterSupply: 18,
    waterDemand: 0,
    population: mode === 'preset' ? 46 : 18,
    housingCap: mode === 'preset' ? 60 : 20,
    workersTotal: 14,
    workersUsed: 0,
    refugeesOutside: 0,

    // 五维考成核心指标 (0 - 100)
    morale: 76,      // 民心
    security: 74,    // 治安
    integrity: 80,   // 吏治
    prosperity: mode === 'preset' ? 58 : 28, // 繁荣

    // 累计政绩统计（用于季末钦差考成）
    stats: {
      caravansServed: 0,
      taxCollected: 0,
      refugeesSettled: 0,
      casesResolved: 0,
      firesExtinguished: 0,
      tributePaid: 0,
      wallsBuilt: 0
    },

    policies: { ...DEFAULT_POLICIES },
    activeTool: null,      // 当前选中建造工具 id 或 null
    toolRotation: 0,       // 0: 东西向(默认), 1: 南北向
    tiltShiftEnabled: true,
    audioMuted: false,

    selectedEntityId: null,
    activeCase: null,      // 当前待朱批公案/急递折子对象
    logs: [
      {
        day: 1,
        text: '奉朝廷诏：授尔河西守令印信，择绿洲要冲筑关通商、抚民安边，期满十有二日钦差考成。',
        tone: 'edict'
      }
    ]
  };
}
