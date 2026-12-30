// 《河西守令》公堂断案卷宗、急递奏报与十有二日钦差考成评定
import { WEATHER_TYPES } from './contracts.js';

/**
 * 辅助提取沙盘实体列表（兼容 Map / Array / Object）
 */
function extractWorldEntities(world) {
  if (!world || !world.entities) return [];
  if (world.entities instanceof Map) return Array.from(world.entities.values());
  if (Array.isArray(world.entities)) return world.entities;
  if (typeof world.entities === 'object') return Object.values(world.entities);
  return [];
}

/**
 * 十二宗河西边塞公堂断案与急递奏报
 * 覆盖五大治理维度：关口盘查、丝路榷税、绿洲水脉、坊市夜禁、徭役抚民
 */
export const GOVERNANCE_CASES = [
  // 1. 粟特大商队滞关行贿案
  {
    id: 'sogdian_bribe',
    title: '粟特大商队滞关行贿案',
    category: '关防商政',
    tag: '关防吏治 · 急递呈堂',
    petitioner: '西关把总 · 密禀',
    minDay: 2,
    milestoneDay: 2,
    dynamicScore(gs, metrics) {
      let score = 0;
      if (gs.policies.gateInspection === 'strict') score += 35;
      if ((metrics?.gateQueueCount || 0) >= 2) score += 40;
      if (gs.day >= 2) score += 15;
      return score;
    },
    desc: '康国大商首康拂耽延率四十峰香料驼队抵关，因关门勘验严密滞留沙外。彼暗遣管事奉上波斯瑟瑟珠与赤金二十两，求免卸驼开箱、径入坊市开张。门吏捧匣屏息，候守令钧裁。',
    options: [
      {
        label: '当堂退金 · 按律逐箱细验',
        desc: '严词叱退私馈，申明雄关铁律，令门吏依序核验路引货单，毫厘不苟。',
        hint: '吏治 +10 · 治安 +6 · 繁荣 -5',
        effects: {
          integrity: 10,
          security: 6,
          prosperity: -5
        },
        outcomeLog: '【公堂朱批】守令当堂封还波斯金珠，严令按律勘验驼货，关门风气凛然一肃。'
      },
      {
        label: '设急递官牙 · 纳加倍保银速验',
        desc: '化私馈为明课，准大宗香料商队缴纳双倍勘合保银，增派书吏专道速验放行。',
        hint: '库银 +75 · 繁荣 +7 · 吏治 -4',
        effects: {
          silver: 75,
          prosperity: 7,
          integrity: -4
        },
        outcomeLog: '【公堂朱批】特设急递官牙专道验放，康国驼队欢跃入市，官库进银七十五两。'
      },
      {
        label: '默许门吏通融 · 速引胡商入市',
        desc: '睁一眼闭一眼收下孝敬充作衙署公用，命关门免检大开，速引西域奇货繁荣街市。',
        hint: '库银 +45 · 繁荣 +11 · 吏治 -12 · 治安 -7',
        effects: {
          silver: 45,
          prosperity: 11,
          integrity: -12,
          security: -7
        },
        outcomeLog: '【公堂朱批】关门免检放行，西域商旅云集坊市，然门吏私相授受之风暗滋。'
      }
    ]
  },

  // 2. 城门税吏私设「验驼钱」贪墨案
  {
    id: 'gate_camel_fee',
    title: '城门税吏私设「验驼钱」贪墨案',
    category: '官署吏治',
    tag: '肃贪澄吏 · 登闻鼓诉',
    petitioner: '于阗玉商 · 击鼓鸣冤',
    minDay: 3,
    milestoneDay: 3,
    dynamicScore(gs) {
      let score = 0;
      if (gs.integrity < 74) score += 45;
      if (gs.policies.taxRate === 'high') score += 35;
      if (gs.day >= 3) score += 18;
      return score;
    },
    desc: '于阗老玉商击院前登闻鼓泣诉：守关税吏于朝廷正课之外，每峰骆驼私索「卸鞍验印钱」三百文；稍有迟疑，便借故扣押路引三日。查户房书吏竟上下串通分肥。',
    options: [
      {
        label: '枷号关门示众 · 严追赃银充公',
        desc: '锁拿首恶税吏枷号城门三日，尽数追缴私敛赃款入库，以儆效尤。',
        hint: '库银 +55 · 吏治 +14 · 民心 +6 · 繁荣 -3',
        effects: {
          silver: 55,
          integrity: 14,
          morale: 6,
          prosperity: -3
        },
        outcomeLog: '【公堂朱批】贪吏枷号雄关门洞示众，追出赃银五十五两，过往胡汉商旅额手称庆。'
      },
      {
        label: '镌立青石税碑 · 设铜匦许商直诉',
        desc: '拨银镌刻《河西商税定例碑》立于关前，悬举报铜匦由县衙亲启，永绝浮收陋规。',
        hint: '库银 -35 · 吏治 +12 · 繁荣 +9 · 民心 +5',
        effects: {
          silver: -35,
          integrity: 12,
          prosperity: 9,
          morale: 5
        },
        outcomeLog: '【公堂朱批】青石税碑矗立关门，税则昭然若揭，西域商帮闻风争趋河西。'
      },
      {
        label: '念边关俸薄 · 责杖罚俸留任催科',
        desc: '边地苦寒难觅熟手书吏，仅予杖责罚俸半年，责令戴罪征税补库。',
        hint: '库银 +28 · 治安 +2 · 吏治 -9 · 民心 -4',
        effects: {
          silver: 28,
          security: 2,
          integrity: -9,
          morale: -4
        },
        outcomeLog: '【公堂朱批】税吏罚俸留任，催科虽勤，然坊间私议官官相护，陋规难绝。'
      }
    ]
  },

  // 3. 焚风大旱 · 绿洲豪强截渠争水案
  {
    id: 'oasis_water_feud',
    title: '焚风大旱 · 绿洲豪强截渠争水案',
    category: '水脉民生',
    tag: '水政急务 · 渠首械斗',
    petitioner: '屯田渠长 · 飞马告急',
    minDay: 4,
    milestoneDay: 4,
    dynamicScore(gs, metrics) {
      let score = 0;
      if (gs.weather === WEATHER_TYPES.DRY_WIND) score += 55;
      if ((metrics?.waterBalance ?? 0) < 2) score += 35;
      if (gs.day >= 4) score += 20;
      return score;
    },
    desc: '焚风连日炙烤沙州，雪山来水骤减三成。城东豪姓曹氏昨夜率家丁私筑土坝截断支渠浇灌自家蒲萄园，致下游三十亩官屯麦苗焦卷，贫农执锄聚于渠首，械斗一触即发！',
    options: [
      {
        label: '毁坝平渠 · 官署统发铜水牌昼夜均配',
        desc: '立遣衙役拆毁私坝，铸造官署铜水牌按昼夜时辰轮灌，选清廉水官巡渠监守。',
        hint: '库银 -30 · 存粮 +40 · 民心 +11 · 吏治 +7 · 水脉优先保田',
        effects: {
          silver: -30,
          grain: 40,
          morale: 11,
          integrity: 7,
          setPolicy: { key: 'waterPriority', value: 'farms' }
        },
        outcomeLog: '【公堂朱批】私坝立毁，清泉复入屯田沟洫，官铸铜水牌均分昼夜，贫农感泣归耕。'
      },
      {
        label: '先保屯田军民粮 · 罚曹氏献粟赎罪',
        desc: '严斥曹氏擅截官渠之罪，免其枷责而罚纳陈粟七十石充入常平仓，开闸救苗。',
        hint: '存粮 +70 · 民心 +7 · 繁荣 -6',
        effects: {
          grain: 70,
          morale: 7,
          prosperity: -6
        },
        outcomeLog: '【公堂朱批】曹氏认罚输粟七十石赎罪，屯田得水复青，唯城中富户大姓颇生戒心。'
      },
      {
        label: '许豪强折纳高额水课 · 留银另凿新井',
        desc: '默许大户纳重银买水自灌，以所得水课充实府库，徐图日后添凿坎儿井。',
        hint: '库银 +85 · 民心 -11 · 吏治 -6',
        effects: {
          silver: 85,
          morale: -11,
          integrity: -6
        },
        outcomeLog: '【公堂朱批】豪强欣然输银八十五两独占上水，下游屯农望干裂田垄兴叹。'
      }
    ]
  },

  // 4. 瓜沙流民三百叩关乞食案
  {
    id: 'guasha_refugees',
    title: '瓜沙流民三百叩关乞食案',
    category: '抚民垦殖',
    tag: '流民叩关 · 边政大计',
    petitioner: '守城门尉 · 急报',
    minDay: 4,
    milestoneDay: 5,
    dynamicScore(gs) {
      let score = 0;
      if (gs.refugeesOutside >= 8) score += 55;
      if (gs.day >= 5) score += 25;
      return score;
    },
    desc: '黑水河上游改道沙埋良田，瓜、沙二州失地饥民扶老携幼抵关跪泣，求开恩入城编户垦荒。然关内坊舍水粮亦有定数，城头甲士按刀请示开闭。',
    options: [
      {
        label: '大开雄关招抚 · 散粮给种编户屯垦',
        desc: '大开城门迎入饥民，拨官仓粟米与耕犁安插荒滩，有空坊即入籍，余者暂驻待编。',
        hint: '存粮 -55 · 库银 -30 · 民心 +13 · 繁荣 +6 · 治安 -4 · 大举安插流民',
        effects: {
          grain: -55,
          silver: -30,
          morale: 13,
          prosperity: 6,
          security: -4,
          addRefugees: 10,
          autoSettleRefugees: 18
        },
        outcomeLog: '【公堂朱批】雄关洞开迎抚饥黎，散粮授锄编入民籍，关城丁口与垦殖生气骤旺！'
      },
      {
        label: '关外设棚施粥 · 按空余民坊分批核纳',
        desc: '于城垣避风处搭席棚熬粥赈济，核验身家清白后按城内空余民坊容量稳妥吸纳。',
        hint: '存粮 -35 · 民心 +7 · 治安 +4 · 稳妥候编入籍',
        effects: {
          grain: -35,
          morale: 7,
          security: 4,
          addRefugees: 10,
          autoSettleRefugees: 8
        },
        outcomeLog: '【公堂朱批】城外粥棚热气腾腾，饥民依序核验迁入空余民坊，抚民与关防两得其宜。'
      },
      {
        label: '严闭关门拒纳 · 给三日干粮遣返他境',
        desc: '虑及城中水粮不支、良莠难辨，紧闭城门不纳，略散粗饼劝往东境州县。',
        hint: '存粮 -10 · 治安 +7 · 民心 -14 · 吏治 -3',
        effects: {
          grain: -10,
          security: 7,
          morale: -14,
          integrity: -3,
          clearRefugees: true
        },
        outcomeLog: '【公堂朱批】铁门紧锁遣散流民，城内虽一时清净，然沙外啼饥之声令军民恻然。'
      }
    ]
  },

  // 5. 黄沙暴袭城 · 粮商囤积居奇案
  {
    id: 'sandstorm_hoarding',
    title: '黄沙暴袭城 · 粮商囤积居奇案',
    category: '平准粮政',
    tag: '沙暴急变 · 粮市腾贵',
    petitioner: '常平仓大使 · 急禀',
    minDay: 5,
    milestoneDay: 6,
    dynamicScore(gs) {
      let score = 0;
      if (gs.weather === WEATHER_TYPES.SANDSTORM) score += 60;
      if (gs.grainPrice >= 15) score += 45;
      if (gs.day >= 6) score += 20;
      return score;
    },
    desc: '黑风卷起百丈黄沙蔽日，丝路商道断绝。城内三家大粮行乘危挂牌闭粜，暗将粟米市价哄抬至平日三倍，坊巷妇孺携空斗啼饥于县衙阶前！',
    options: [
      {
        label: '立开常平官仓 · 悬牌平价开粜安民',
        desc: '动用常平仓官粮八十石设棚平粜，以官粮压垮黑市高价，令囤户不攻自破。',
        hint: '存粮 -80 · 粮价骤降 · 民心 +14 · 治安 +8',
        effects: {
          grain: -80,
          grainPriceDelta: -7,
          morale: 14,
          security: 8
        },
        outcomeLog: '【公堂朱批】常平官仓大开平粜，粮价应声回落，合城百姓欢呼万家生佛！'
      },
      {
        label: '差役锁拿奸商 · 强令限价并籍没浮粮',
        desc: '发签票锁拿三大粮行掌柜，强定官价开卖，并抄没半数囤粮充入官仓。',
        hint: '存粮 +85 · 粮价回落 · 治安 +5 · 繁荣 -12',
        effects: {
          grain: 85,
          grainPriceDelta: -5,
          security: 5,
          integrity: 3,
          prosperity: -12
        },
        outcomeLog: '【公堂朱批】雷霆锁拿囤粮奸商籍没浮粟，米价虽平，然往来粮商颇怀兔死狐悲之惧。'
      },
      {
        label: '任从市价涨落 · 课征三成暴利羡余税',
        desc: '不强抑粮行市价，改对高价米肆加征三成羡余重税，收银充实边库。',
        hint: '库银 +95 · 粮价续涨 · 民心 -13 · 治安 -7',
        effects: {
          silver: 95,
          grainPriceDelta: 3,
          morale: -13,
          security: -7
        },
        outcomeLog: '【公堂朱批】官府抽收米商重税入库九十五两，然斗米尺珠，小户人家炊烟渐稀。'
      }
    ]
  },

  // 6. 灯火夜市胡商香料铺走水案
  {
    id: 'night_market_fire',
    title: '灯火夜市胡商香料铺走水案',
    category: '夜禁坊政',
    tag: '坊市火患 · 胡汉讼争',
    petitioner: '巡街坊正 · 呈状',
    minDay: 5,
    milestoneDay: 7,
    dynamicScore(gs, metrics) {
      let score = 0;
      if (gs.policies.nightPolicy === 'night_market') score += 45;
      if ((metrics?.activeFiresCount || 0) > 0 || gs.stats.firesExtinguished > 0) score += 40;
      if (gs.day >= 7) score += 18;
      return score;
    },
    desc: '昨夜坊市灯火喧阗，昭武九姓胡商安诺盘之乳香铺油灯倾覆引燃彩毡，火借夜风殃及毗邻汉商秦记绸缎庄。两家各执一词互索百两重赔，胡汉商帮聚众对峙堂下。',
    options: [
      {
        label: '公堂勘损平摊 · 拨银增置街头太平水龙',
        desc: '亲勘火场厘清过失令两家平分货损，官库另拨四十五两于坊巷广设太平水缸与铜锣。',
        hint: '库银 -45 · 治安 +10 · 繁荣 +7 · 民心 +6',
        effects: {
          silver: -45,
          security: 10,
          prosperity: 7,
          morale: 6
        },
        outcomeLog: '【公堂朱批】守令秉公折狱，并拨银遍置街头太平水龙大缸，胡汉商贾皆叩首心服。'
      },
      {
        label: '宽免远来番商 · 官银抚恤受损汉铺',
        desc: '念胡商万里负贩不易免其赔累，由县衙库银拨款抚恤秦记绸庄以安商心。',
        hint: '库银 -55 · 繁荣 +12 · 民心 -5',
        effects: {
          silver: -55,
          prosperity: 12,
          morale: -5
        },
        outcomeLog: '【公堂朱批】官银代偿货损以示怀柔远人，西域商帮争相传颂，唯本地坐贾微有怨言。'
      },
      {
        label: '重罚失火铺户与坊正 · 严收坊市夜禁',
        desc: '重罚失火胡商四十两，杖责失察坊正，即日改行击鼓宵禁以绝火患。',
        hint: '库银 +40 · 治安 +9 · 繁荣 -11 · 改行击鼓宵禁',
        effects: {
          silver: 40,
          security: 9,
          prosperity: -11,
          setPolicy: { key: 'nightPolicy', value: 'curfew' }
        },
        outcomeLog: '【公堂朱批】重罚失火商铺并严令入夜击鼓宵禁，火患立绝，然夜市繁华顿归沉寂。'
      }
    ]
  },

  // 7. 镇戎军校尉持令强借常平军粮案
  {
    id: 'garrison_grain_loan',
    title: '镇戎军校尉持令强借常平军粮案',
    category: '边军粮政',
    tag: '军镇索粮 · 折冲尊俎',
    petitioner: '镇戎军校尉 · 按剑索饷',
    minDay: 7,
    milestoneDay: 8,
    dynamicScore(gs) {
      let score = 0;
      if (gs.day >= 8) score += 45;
      if (gs.grain >= 180) score += 15;
      return score;
    },
    desc: '节度使麾下镇戎军校尉披甲按剑闯入大堂，称塞外逻骑断炊，仅凭一纸白条强索常平仓救荒粮一百二十石，言辞倨傲，隐以岁末军镇考语相挟。',
    options: [
      {
        label: '执朝廷仓律力争 · 核验兵符仅拨半数',
        desc: '端坐堂上出示户部常平仓律，查验火牌实数后仅准借支五十五石，立券限秋后归仓。',
        hint: '存粮 -55 · 吏治 +11 · 民心 +7',
        effects: {
          grain: -55,
          integrity: 11,
          morale: 7,
          tributeBonus: 55
        },
        outcomeLog: '【公堂朱批】守令据仓律不卑不亢折冲，仅借半数余粮保民，校尉慑于法度画押领粮而去。'
      },
      {
        label: '倾仓支应百十石 · 备酒肉犒军结好军镇',
        desc: '悉数拨付一百一十石精粟，另出库银二十五两买牛酒劳军，博节度使幕府欢心。',
        hint: '存粮 -110 · 库银 -25 · 治安 +11 · 吏治 -6 · 民心 -7',
        effects: {
          grain: -110,
          silver: -25,
          security: 11,
          integrity: -6,
          morale: -7,
          tributeBonus: 110
        },
        outcomeLog: '【公堂朱批】倾仓支应军饷并厚犒边骑，逻骑允诺护卫西路商道，然常平官仓骤虚。'
      },
      {
        label: '设宴劝谕豪商义捐助饷 · 授旌义匾额',
        desc: '置酒邀集城中富商大贾共筹边饷，官府亲题「急公好义」金匾旌表，官仓仅贴补少许。',
        hint: '库银 -20 · 存粮 -25 · 治安 +7 · 吏治 +4 · 繁荣 -5',
        effects: {
          silver: -20,
          grain: -25,
          security: 7,
          integrity: 4,
          prosperity: -5,
          tributeBonus: 70
        },
        outcomeLog: '【公堂朱批】城中商绅感守令诚意凑粮助军，边骑得饱而常平官仓无损。'
      }
    ]
  },

  // 8. 关外细作混入商队绘制城防图被擒案
  {
    id: 'frontier_spy_map',
    title: '关外细作混入商队绘制城防图被擒案',
    category: '雄关防务',
    tag: '关防机密 · 夜审细作',
    petitioner: '巡夜更夫 · 扭送升堂',
    minDay: 6,
    milestoneDay: 9,
    dynamicScore(gs) {
      let score = 0;
      if (gs.policies.gateInspection === 'open') score += 50;
      if (gs.security < 64) score += 35;
      if (gs.day >= 9) score += 30;
      return score;
    },
    desc: '三更梆响，巡夜更夫于谯楼暗影处擒获一名假扮牵驼夫之关外细作，自靴筒搜出羊皮炭笔所绘关城坎儿井、粮仓与城门换防草图，审讯供称坊间尚伏有接应暗桩。',
    options: [
      {
        label: '全城戒严三日大索 · 关口改行严查路引',
        desc: '闭坊挨户清查客栈生面胡客，连根拔除暗桩三处，并令关口即刻改行严查路引。',
        hint: '治安 +14 · 吏治 +5 · 繁荣 -9 · 关口改严查路引',
        effects: {
          security: 14,
          integrity: 5,
          prosperity: -9,
          setPolicy: { key: 'gateInspection', value: 'strict' }
        },
        outcomeLog: '【公堂朱批】全城戒严雷霆清剿暗桩，关门严勘路引，雄关防务稳若磐石。'
      },
      {
        label: '秘不张扬放长线 · 悬赏精干快班夜捣窝点',
        desc: '封锁走风消息，拨三十两赏银募老练衙役暗随其联络暗号，一举擒获潜伏头目而不惊扰商市。',
        hint: '库银 -30 · 治安 +11 · 吏治 +6 · 繁荣 +3',
        effects: {
          silver: -30,
          security: 11,
          integrity: 6,
          prosperity: 3
        },
        outcomeLog: '【公堂朱批】快班衙役顺藤摸瓜夜擒暗桩渠魁，坊市胡汉商旅秋毫无惊，照常互市。'
      },
      {
        label: '明正典刑悬首关门 · 晓谕不株连无辜胡商',
        desc: '将细作当众正法震慑关外窥伺，同时张榜安抚守法西域商旅，免生猜忌人人自危。',
        hint: '治安 +7 · 民心 +5 · 吏治 -2',
        effects: {
          security: 7,
          morale: 5,
          integrity: -2
        },
        outcomeLog: '【公堂朱批】细作伏诛震慑塞外，安民榜文贴出后坊市人心速定，余党潜迹远遁。'
      }
    ]
  },

  // 9. 急征徭役修墙 · 民夫罢工鼓噪案
  {
    id: 'corvee_strike',
    title: '急征徭役修墙 · 民夫罢工鼓噪案',
    category: '徭役营建',
    tag: '版筑劳怨 · 工地鼓噪',
    petitioner: '督工典史 · 仓皇禀报',
    minDay: 6,
    milestoneDay: 10,
    dynamicScore(gs) {
      let score = 0;
      if (gs.policies.corveeLevel === 'heavy') score += 55;
      if (gs.morale < 65) score += 35;
      if (gs.stats.wallsBuilt >= 14) score += 15;
      if (gs.day >= 10) score += 30;
      return score;
    },
    desc: '连旬版筑夯土高墙、疏浚暗渠，役夫肩肿手裂。今晨北垣工地百余民夫弃夯杵席地鼓噪，求减工期、添发麦饭，督工典史请调披甲门兵持棍弹压。',
    options: [
      {
        label: '亲赴工地温言抚慰 · 犒银发粮并改缓役',
        desc: '屏退刀杖亲至夯墙下慰勉父老，当场拨银三十五两、粟二十五石设肉粥犒劳，并改行缓役惜民。',
        hint: '库银 -35 · 存粮 -25 · 民心 +15 · 治安 +5 · 改行缓役惜民',
        effects: {
          silver: -35,
          grain: -25,
          morale: 15,
          security: 5,
          setPolicy: { key: 'corveeLevel', value: 'light' }
        },
        outcomeLog: '【公堂朱批】守令亲临工地赐粥抚民、轻减徭役，民夫感泣欢呼，夯歌复震云霄！'
      },
      {
        label: '行以工代赈之法 · 拨官粮募关外流民轮替',
        desc: '发常平仓粮五十五石折作工食，招募健壮流民入城替补疲敝丁夫轮番歇息，筑城抚民两全。',
        hint: '存粮 -55 · 民心 +9 · 繁荣 +4 · 招抚流民入籍',
        effects: {
          grain: -55,
          morale: 9,
          prosperity: 4,
          autoSettleRefugees: 8
        },
        outcomeLog: '【公堂朱批】以工代赈募流民替补轮休，疲民得息而饥民得食，城垣版筑井然不辍。'
      },
      {
        label: '锁拿鼓噪首恶杖责 · 严令限期夯筑完墙',
        desc: '军法弹压锁拿三名领头役夫杖责示众，省下抚恤工银，勒令日落前夯完城垣。',
        hint: '库银 +20 · 治安 +4 · 民心 -15 · 吏治 -5',
        effects: {
          silver: 20,
          security: 4,
          morale: -15,
          integrity: -5
        },
        outcomeLog: '【公堂朱批】首恶受杖，役夫敢怒不敢言重拾夯杵，城墙虽坚而巷陌怨气暗结。'
      }
    ]
  },

  // 10. 西域贡使过境索要夫马酒宴案
  {
    id: 'tribute_envoy',
    title: '西域贡使过境索要夫马酒宴案',
    category: '驿传考功',
    tag: '贡使过境 · 清浊大考',
    petitioner: '驿馆驿丞 · 叩禀',
    minDay: 10,
    milestoneDay: 11,
    dynamicScore(gs) {
      return gs.day >= 11 ? 75 : 0;
    },
    desc: '护送于阗贡玉入京之礼部伴使一行过境歇马，随从数十骑气焰熏天，除定额驿粮外，索要胡姬盛筵、健驼二十峰及白银百两「程仪」，扬言回京即往吏部考功司议论河西政声。',
    options: [
      {
        label: '谨守朝廷驿传定例 · 清茶素馔拒送程仪',
        desc: '依会典驿传正额供奉刍秣饮食，婉言谢绝百两私馈，一身清骨任凭毁誉。',
        hint: '库银 -15 · 吏治 +15 · 民心 +7',
        effects: {
          silver: -15,
          integrity: 15,
          morale: 7
        },
        outcomeLog: '【公堂朱批】守令谨依驿律清茶相待、分毫不馈私仪，伴使虽悻悻，河西清名却直达御前！'
      },
      {
        label: '引贡使登关阅市 · 促成贡团余货合法互市',
        desc: '恭请伴使登飞檐关楼俯览盛市，特准随团商从于城内胡汉商肆合法互市，既全礼数又收市税。',
        hint: '库银 +20 · 繁荣 +10 · 吏治 +6',
        effects: {
          silver: 20,
          prosperity: 10,
          integrity: 6
        },
        outcomeLog: '【公堂朱批】贡使登楼叹服雄关气象，随行驼货于商肆畅销两利，宾主尽欢而国课反增。'
      },
      {
        label: '张灯设盛筵厚赠百两 · 托其回京美言考功',
        desc: '动用库银百两置办珍馐厚礼奉上，博伴使满面春风，许诺回朝于考功郎中前极力吹嘘。',
        hint: '库银 -100 · 繁荣 +6 · 吏治 -14 · 民心 -5',
        effects: {
          silver: -100,
          prosperity: 6,
          integrity: -14,
          morale: -5
        },
        outcomeLog: '【公堂朱批】百两纹银与美酒奉入驿馆，伴使击节称善而去，唯库银大损，清议微词。'
      }
    ]
  },

  // 11. 祁连融洪夹沙 · 坎儿井暗渠淤塞案（动态短板触发）
  {
    id: 'karez_silt_crisis',
    title: '祁连融洪夹沙 · 坎儿井暗渠淤塞案',
    category: '水脉工程',
    tag: '水脉预警 · 暗渠清淤',
    petitioner: '司水老匠 · 捧泥呈验',
    minDay: 5,
    milestoneDay: null,
    dynamicScore(gs, metrics) {
      let score = 0;
      if ((metrics?.waterBalance ?? 5) <= 0) score += 60;
      if ((metrics?.irrigationRate ?? 100) < 65) score += 35;
      if (gs.day >= 7) score += 12;
      return score;
    },
    desc: '祁连山午后暖风骤融冰川，洪流裹挟细沙涌入暗渠总口，城外两眼坎儿井竖井淤泥及膝，井台辘轳汲上皆是浑浆，民坊与麦田同时告渴。',
    options: [
      {
        label: '官银募老匠下井清淤 · 加筑青石澄沙池',
        desc: '拨库银四十五两厚募谙熟潜流之水匠淘净暗渠，并于渠首砌筑青石沉沙池永固水脉。',
        hint: '库银 -45 · 水脉永增 +6 · 存粮 +25 · 民心 +8',
        effects: {
          silver: -45,
          bonusWater: 6,
          grain: 25,
          morale: 8
        },
        outcomeLog: '【公堂朱批】青石澄沙池落成，坎儿井清泉奔涌更胜往昔，绿洲麦浪翻碧。'
      },
      {
        label: '急调坊丁连夜淘井 · 省库银以解燃眉',
        desc: '按户抽调壮丁秉烛连夜入渠挑泥疏浚，不费官库分毫，天明即复清流。',
        hint: '水脉永增 +3 · 存粮 +15 · 民心 -7',
        effects: {
          bonusWater: 3,
          grain: 15,
          morale: -7
        },
        outcomeLog: '【公堂朱批】坊丁彻夜挑泥疏通暗渠，井泉虽复清冽，然百姓泥涂满身颇觉劳苦。'
      }
    ]
  },

  // 12. 胡汉商帮联名请立「河西平准公牙」案（高繁荣商贸动态触发）
  {
    id: 'merchant_guild_charter',
    title: '胡汉商帮联名请立「河西平准公牙」案',
    category: '丝路商税',
    tag: '商帮具状 · 互市新政',
    petitioner: '胡汉众商首 · 联名呈禀',
    minDay: 6,
    milestoneDay: null,
    dynamicScore(gs) {
      let score = 0;
      if (gs.prosperity >= 62) score += 45;
      if (gs.stats.caravansServed >= 6) score += 30;
      return score;
    },
    desc: '雄关商路日盛，粟特康氏、回鹘马帮与秦晋绸商联名具状，请于胡汉商肆旁立「河西平准公牙」，由商帮公举牙头评定驼货成色、统一丈量尺斗并代收商课。',
    options: [
      {
        label: '准立平准公牙 · 官派廉吏监印共管衡器',
        desc: '颁给官印牙帖准商帮自治互市，由县衙派清正户曹核校斗秤，胡汉交易大便。',
        hint: '库银 +60 · 繁荣 +11 · 吏治 +7',
        effects: {
          silver: 60,
          prosperity: 11,
          integrity: 7
        },
        outcomeLog: '【公堂朱批】河西平准公牙挂牌开市，官督商办斗秤公允，驼铃商税源源入库！'
      },
      {
        label: '官署独揽牙行专利 · 高价标卖官牙帖',
        desc: '驳回商帮自治，由官署独设官牙并竞标售卖特许牙帖，立收巨额帖银充库。',
        hint: '库银 +110 · 繁荣 -6 · 吏治 -6',
        effects: {
          silver: 110,
          prosperity: -6,
          integrity: -6
        },
        outcomeLog: '【公堂朱批】官署标卖专营牙帖立进白银百一十两，然牙行抽佣苛细，客商微叹不便。'
      }
    ]
  }
];

/**
 * 为待触发公案附加运行时兼容属性（确保 UI 无论读取 options/choices 或 desc/description 均完整呈现）
 */
export function instantiateCaseForModal(template, currentDay) {
  const options = template.options.map((opt, index) => {
    const combinedHint = opt.desc ? `${opt.desc}（${opt.hint}）` : opt.hint;
    return {
      index,
      label: opt.label,
      title: opt.label,
      desc: opt.desc,
      description: opt.desc,
      hint: combinedHint,
      effectText: opt.hint,
      impact: opt.hint,
      effects: { ...opt.effects },
      outcomeLog: opt.outcomeLog
    };
  });

  return {
    id: template.id,
    title: template.title,
    category: template.category,
    tag: template.tag,
    petitioner: template.petitioner,
    day: currentDay,
    desc: template.desc,
    description: template.desc,
    body: template.desc,
    options,
    choices: options
  };
}

/**
 * 根据当前纪日里程碑与治城短板，遴选最贴切的一宗待审公案
 */
export function pickNextGovernanceCase(gameState, derivedMetrics, resolvedIdsSet) {
  const day = gameState.day;
  const candidates = GOVERNANCE_CASES.filter(
    (c) => !resolvedIdsSet.has(c.id) && day >= (c.minDay || 2)
  );
  if (candidates.length === 0) return null;

  let bestCase = null;
  let bestScore = -1;

  for (const item of candidates) {
    let score = typeof item.dynamicScore === 'function'
      ? item.dynamicScore(gameState, derivedMetrics)
      : 10;

    // 当日里程碑案件强优先，保证十二日叙事节奏跌宕有序
    if (item.milestoneDay === day) {
      score += 50;
    } else if (item.milestoneDay && day > item.milestoneDay) {
      score += 22;
    }

    if (score > bestScore) {
      bestScore = score;
      bestCase = item;
    }
  }

  // 至少达到基础触发阈值才升堂，避免无由强弹
  if (!bestCase || bestScore < 20) return null;
  return instantiateCaseForModal(bestCase, day);
}

/**
 * 单项分值评语生成
 */
function describeDimension(key, score) {
  if (key === 'morale') {
    if (score >= 82) return '万民归心，巷陌讴歌，流亡皆愿附籍';
    if (score >= 65) return '黎庶安业，炊烟和乐，偶有劳怨皆得抚平';
    if (score >= 45) return '民生勉强温饱，赋役水粮尚须宽恤';
    return '怨嗟盈路，饥疲交迫，抚字大失其道';
  }
  if (key === 'security') {
    if (score >= 82) return '雄关锁钥固若金汤，夜不闭户、细作绝迹';
    if (score >= 65) return '更柝严明，城防整肃，商道大抵安靖';
    if (score >= 45) return '巡防偶有疏漏，宵小私贩时或潜行';
    return '关防废弛，火盗频仍，边鄙岌岌可危';
  }
  if (key === 'integrity') {
    if (score >= 82) return '弊绝风清，门无私谒，清誉冠绝河西';
    if (score >= 65) return '官署奉公守法，胥吏知所敬畏';
    if (score >= 45) return '关卡偶存浮收陋规，尚待严加整饬';
    return '苞苴公行，胥吏蠹法，有玷朝廷官箴';
  }
  if (key === 'prosperity') {
    if (score >= 82) return '驼铃连云，万国商贾骈集，丝路冠冕';
    if (score >= 65) return '胡汉互市兴旺，商肆客栈百货俱全';
    if (score >= 45) return '商旅往来如常，市井尚可扩充招徕';
    return '市肆萧条，商帮裹足，丝路咽喉失色';
  }
  // foundation (边备仓廪)
  if (score >= 82) return '崇墉百雉、仓廪充溢、清渠润泽良田';
  if (score >= 65) return '关城规制初备，府库粮秣足资战守';
  if (score >= 45) return '城郭粗立，水粮储备仅够支应日常';
  return '城垣残缺、府库空虚，难当边塞重镇';
}

/**
 * 第 12 日日暮/结束（或民心、治安提前崩盘 <= 5）朝廷钦差考成总评
 * 输出：{ gradeTitle, badgeText, totalScore, edictVerdict, breakdown: [...], highlights: [...] }
 */
export function evaluateImperialExam(gameState, world) {
  const entities = extractWorldEntities(world);
  const countByType = (type) => entities.filter((e) => e && e.type === type).length;

  const gatesCount = countByType('gate');
  const marketsCount = countByType('market');
  const innsCount = countByType('inn');
  const farmsCount = countByType('farm');
  const housesCount = countByType('house');
  const watchtowersCount = countByType('watchtower');
  const yamenCount = countByType('yamen');
  const granaryCount = countByType('granary');
  const wellsCount = countByType('well');

  const moraleScore = Math.max(0, Math.min(100, Math.round(gameState.morale)));
  const securityScore = Math.max(0, Math.min(100, Math.round(gameState.security)));
  const integrityScore = Math.max(0, Math.min(100, Math.round(gameState.integrity)));
  const prosperityScore = Math.max(0, Math.min(100, Math.round(gameState.prosperity)));

  // 计算第五维「边备仓廪」综合得分 (0 - 100)
  let foundationRaw = 18;
  foundationRaw += Math.min(18, Math.round(gameState.silver / 35));
  foundationRaw += Math.min(18, Math.round(gameState.grain / 28));
  if (gatesCount > 0) foundationRaw += 14;
  if (yamenCount > 0) foundationRaw += 8;
  foundationRaw += Math.min(10, (marketsCount + innsCount) * 4);
  foundationRaw += Math.min(8, farmsCount * 3 + wellsCount * 2 + granaryCount * 3);
  foundationRaw += Math.min(8, watchtowersCount * 3 + Math.floor((gameState.stats?.wallsBuilt || 0) / 5));
  foundationRaw += Math.min(10, Math.round((gameState.stats?.caravansServed || 0) * 0.7));
  if (gameState.waterSupply >= gameState.waterDemand) foundationRaw += 6;
  const foundationScore = Math.max(0, Math.min(100, foundationRaw));

  const earlyCollapse = moraleScore <= 5 || securityScore <= 5;

  let totalScore = Math.round(
    moraleScore * 0.18 +
    securityScore * 0.18 +
    integrityScore * 0.17 +
    prosperityScore * 0.19 +
    foundationScore * 0.28
  );

  // 额外政绩微调加分
  const caravans = gameState.stats?.caravansServed || 0;
  const cases = gameState.stats?.casesResolved || 0;
  const settled = gameState.stats?.refugeesSettled || 0;
  const extraBonus = Math.min(7, Math.floor(caravans / 5) + Math.floor(cases / 3) + Math.floor(settled / 10));
  totalScore = Math.max(0, Math.min(100, totalScore + extraBonus));

  if (earlyCollapse) {
    totalScore = Math.min(38, totalScore);
  }

  const minCore = Math.min(moraleScore, securityScore, integrityScore, prosperityScore);

  let gradeTitle;
  let badgeText;
  let gradeRank;

  if (earlyCollapse || totalScore < 52 || minCore < 22) {
    gradeTitle = '下考 · 政弛罢黜';
    badgeText = '下考罢黜';
    gradeRank = 'C';
  } else if (totalScore >= 83 && minCore >= 52 && gatesCount > 0) {
    gradeTitle = '上上考 · 河西柱石';
    badgeText = '上上特考';
    gradeRank = 'S';
  } else if (totalScore >= 68 && minCore >= 38) {
    gradeTitle = '上中考 · 安边循吏';
    badgeText = '上中优考';
    gradeRank = 'A';
  } else {
    gradeTitle = '中平考 · 守土称职';
    badgeText = '中平称职';
    gradeRank = 'B';
  }

  // 生成钦差考语
  let edictVerdict;
  if (earlyCollapse) {
    const reason = moraleScore <= 5
      ? '苛政失抚、饥民怨沸，致坊巷哗变、人心尽丧'
      : '城防失守、宵小横行，致雄关动摇、烽燧惊心';
    edictVerdict = `制曰：河西咽喉，系朝廷西顾之重。尔受印牧民，本寄安边之望；奈何${reason}，未及瓜期而边邑倾颓。着即收缴守令印绶，削籍听勘，以儆守土失职者。钦此。`;
  } else if (gradeRank === 'S') {
    edictVerdict = `制曰：咨尔河西守令，奉诏开疆十有二日，屹立飞檐雄关于瀚海，导祁连清泉以润屯田。胡汉驼铃昼夜相闻，公堂折狱弊绝风清，流亡归附而仓廪丰实。洵为万里长城、河西柱石！特赐紫金鱼袋，晋阶通奉大夫，留镇雄关。钦此。`;
  } else if (gradeRank === 'A') {
    edictVerdict = `制曰：尔牧守边州，勤于王事。历焚风黄沙之变而市井不惊，设商肆水坊之利而赋课有序；公堂断案颇识宽猛相济之宜，抚辑流移亦见仁人爱物之心。考功司拟定上中优等，加授朝散大夫，赐绯衣银章以旌循良。钦此。`;
  } else if (gradeRank === 'B') {
    const weakSpot =
      moraleScore <= securityScore && moraleScore <= integrityScore && moraleScore <= prosperityScore
        ? '唯民间疾苦尚待体恤，徭役粮价宜加宽平'
        : prosperityScore <= securityScore && prosperityScore <= integrityScore
          ? '唯商路招徕犹嫌未广，坊肆互市尚可恢弘'
          : integrityScore <= securityScore
            ? '唯关卡胥吏偶存浮弊，官箴清节尚须砥砺'
            : '唯夜禁谯楼巡防未周，边备锁钥仍宜加固';
    edictVerdict = `制曰：河西地处极边，风沙苦寒。尔莅任以来，谨守城池、按期输纳，大节无亏，差称守土之责；${weakSpot}。着定中平称职考，留任原官，勉图后效。钦此。`;
  } else {
    edictVerdict = `制曰：边关重镇，非庸碌可胜。观尔任内治状，或仓廪匮乏而水脉失调，或政令乖违而商民交困，城郭未固、治绩乏善可陈。考功定为下等，着解任回籍思过。钦此。`;
  }

  const breakdown = [
    {
      key: 'morale',
      label: '黎庶民心',
      score: moraleScore,
      value: moraleScore,
      max: 100,
      comment: describeDimension('morale', moraleScore)
    },
    {
      key: 'security',
      label: '雄关治安',
      score: securityScore,
      value: securityScore,
      max: 100,
      comment: describeDimension('security', securityScore)
    },
    {
      key: 'integrity',
      label: '官署吏治',
      score: integrityScore,
      value: integrityScore,
      max: 100,
      comment: describeDimension('integrity', integrityScore)
    },
    {
      key: 'prosperity',
      label: '丝路繁荣',
      score: prosperityScore,
      value: prosperityScore,
      max: 100,
      comment: describeDimension('prosperity', prosperityScore)
    },
    {
      key: 'foundation',
      label: '边备仓廪',
      score: foundationScore,
      value: foundationScore,
      max: 100,
      comment: describeDimension('foundation', foundationScore)
    }
  ];

  const taxTotal = Math.round(gameState.stats?.taxCollected || 0);
  const tributeTotal = Math.round(gameState.stats?.tributePaid || 0);
  const firesOut = gameState.stats?.firesExtinguished || 0;

  const highlights = [
    `丝路商政：累计验放西域驼队 ${caravans} 支，征得商课白银 ${taxTotal} 两`,
    `营建规制：立雄关 ${gatesCount} 座、商肆客栈 ${marketsCount + innsCount} 处、屯田水井 ${farmsCount + wellsCount} 处`,
    `生聚抚民：合城编户 ${gameState.population} 丁口（任内招抚流民 ${settled} 口），存银 ${Math.round(gameState.silver)} 两、存粮 ${Math.round(gameState.grain)} 石`,
    `明镜公堂：升堂朱批急递公案 ${cases} 宗${firesOut > 0 ? `，水龙扑救坊间火患 ${firesOut} 起` : '，坊市安稳无虞'}${tributeTotal > 0 ? `，支应边军岁贡 ${tributeTotal} 石/两` : ''}`
  ];

  return {
    gradeTitle,
    badgeText,
    sealText: badgeText,
    gradeRank,
    totalScore,
    earlyCollapse,
    edictVerdict,
    verdict: edictVerdict,
    dayEvaluated: gameState.day,
    breakdown,
    highlights,
    statsSummary: [
      { label: '通关驼队', value: `${caravans} 支` },
      { label: '累计商课', value: `${taxTotal} 两` },
      { label: '抚辑流民', value: `${settled} 口` },
      { label: '朱批断案', value: `${cases} 宗` },
      { label: '结余库银', value: `${Math.round(gameState.silver)} 两` },
      { label: '常平存粮', value: `${Math.round(gameState.grain)} 石` }
    ]
  };
}
