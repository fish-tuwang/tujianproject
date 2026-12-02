(function () {
  "use strict";

  const TOWN_DAY_MS = 20 * 60 * 1000;
  const MAX_SPEED_PERCENT = 25;

  // Each route defines a license, repeatable job, and three permanent checkpoints.
  const rows = [
    ["brook-watch", "meadow", "溪桥巡护", "沿浅溪检查过桥的木板，帮晚归的伙伴带路。", 3, ["grass", "water", "plain"], 45, 8, 45, 8, 8, ["桥桩检查", "夜灯点齐", "溪桥安全巡护线"]],
    ["windmill-fields", "meadow", "风车田拾遗", "沿麦田寻找被风吹散的风车叶和工具。", 4, ["wind", "grass"], 120, 22, 160, 20, 11, ["找回叶片", "修复田间风车", "丈量全部农道"]],
    ["moss-medicine", "meadow", "苔岸药圃", "在湿润的苔岸采集药叶，给镇上的医务所送样。", 5, ["grass", "water"], 240, 28, 280, 34, 17, ["采到第一束草药", "完整药叶样本", "稳定供应药圃"]],
    ["dew-grazing", "meadow", "夜露草场", "清晨接力巡牧，记录夜露下的草场足迹。", 6, ["fire", "plain", "earth"], 420, 32, 420, 58, 24, ["记录新足迹", "找到牧场水源", "连通草场观察点"]],
    ["shallow-supply", "meadow", "浅溪补给线", "踏勘渡口和车道，把谷物运到林地的前哨。", 7, ["water", "earth", "wind"], 600, 35, 500, 86, 30, ["找到安全渡口", "送达林前谷物", "贯通草甸补给线"]],

    ["fungal-lantern", "forest", "蘑灯小径", "收集落下的蘑灯孢子，照亮潮湿的树根。", 7, ["fire", "light", "grass"], 480, 36, 580, 81, 33, ["拾到新鲜孢子", "树根标灯亮起", "标清林地入口"]],
    ["high-canopy", "forest", "树冠观测站", "从树梢观察地面兽道，在旧树上搭记录棚。", 8, ["wind", "grass", "electric"], 600, 45, 650, 98, 37, ["抵达最高树枝", "完成树冠第一轮记录", "建成观测站"]],
    ["root-cellar", "forest", "树根粮仓", "循倒木下的根窖搬运坚果，保持仓道干燥。", 9, ["earth", "fire", "metal"], 720, 40, 750, 121, 43, ["钻入第一间根窖", "转运过半粮袋", "整理整片根窖"]],
    ["whisper-grove", "forest", "影树密林", "按长短鸣声寻找隐蔽林径，带回完整的回声记录。", 10, ["dark", "light", "wind"], 900, 37, 900, 155, 48, ["录到林地回声", "标出三条兽道", "完成密林回声图"]],
    ["fern-crossing", "forest", "蕨河林道", "越过蕨类密布的河谷，打通通往海边的运货路。", 11, ["water", "grass", "earth"], 900, 42, 1100, 172, 55, ["找到溪谷岔口", "固定林道吊桥", "打通海湾运道"]],

    ["tide-pool", "coast", "潮池取样", "退潮时收集礁池样本，涨潮前安全撤回。", 11, ["water", "stone", "electric"], 720, 41, 1200, 150, 56, ["收好首份盐样", "记录完整潮差", "完成礁池样本库"]],
    ["shellbank", "coast", "贝脊滩涂", "循贝壳堆成的沙脊寻找适合搭棚的高地。", 12, ["earth", "water", "stone"], 900, 44, 1400, 185, 63, ["标记第一道沙脊", "搭起潮滩储物棚", "绘成贝脊地形图"]],
    ["windward-buoys", "coast", "迎风航标", "顺风检查近海航标，给靠岸小船校准水道。", 13, ["wind", "electric", "light"], 1080, 43, 1600, 223, 69, ["寻回漂流浮标", "校过北湾灯色", "点亮完整近海航线"]],
    ["salt-shelf", "coast", "盐崖索道", "把盐袋从出露礁岸搬到崖顶的干燥转运站。", 14, ["stone", "metal", "wind"], 1200, 46, 1800, 263, 76, ["找好索道支点", "送达首轮盐货", "连通崖顶转运站"]],
    ["cold-current", "coast", "冷流海沟", "追踪暖潮交界的冷流，寻到通向山脚的观潮点。", 15, ["ice", "water", "light"], 1200, 47, 2000, 287, 84, ["测得低温潮痕", "记满冷流坐标", "确认山脚观潮点"]],

    ["stone-marker", "mountain", "岩垭路标", "在背风坡检查山路石标，补齐坍塌的步道。", 15, ["stone", "earth", "wind"], 1080, 48, 2150, 263, 86, ["扶正山口石标", "修复背风步道", "完成岩垭巡护图"]],
    ["glacier-tea", "mountain", "雪线茶棚", "向雪线上的茶棚送燃料和茶叶，沿途调查冰裂。", 16, ["ice", "fire", "metal"], 1200, 49, 2350, 306, 96, ["暖起第一炉水", "找到安全雪径", "稳定供应茶棚"]],
    ["ore-ridge", "mountain", "赤矿脊线", "标出不稳的矿面，从岩脊采回镇工坊需要的矿样。", 17, ["fire", "metal", "stone"], 1440, 50, 2600, 357, 107, ["采下赤矿样本", "固定矿面监测桩", "建成整条矿脊矿册"]],
    ["cloud-spanners", "mountain", "云脊绳桥", "沿峡谷悬架铺设绳桥，让山货能安全通过。", 18, ["wind", "electric", "metal"], 1500, 51, 2850, 401, 118, ["固定桥缆", "完成中段承重检查", "云脊绳桥通行"]],
    ["stone-post", "mountain", "石门驿站", "勘测山腰旧驿站并开出通往石柱谷的物资路。", 19, ["earth", "stone", "light"], 1500, 52, 3150, 436, 130, ["找到驿站地基", "铺通石门坡道", "打通遗迹物资线"]],

    ["dusk-columns", "ruins", "暮色石柱", "黄昏巡视古石柱，把反光的矿粒依次归位。", 19, ["dark", "light", "stone"], 1440, 53, 3500, 427, 132, ["记录石柱反光", "辨清古谷刻痕", "校准暮色石柱阵"]],
    ["stardust-channel", "ruins", "星砂密道", "顺着石柱附近的星砂找到通风的地下走廊。", 20, ["earth", "dark", "wind"], 1500, 54, 3800, 479, 145, ["迎来第一缕地风", "打通密道分岔", "测绘整段星砂密道"]],
    ["lumen-basin", "ruins", "回光石盆", "沿石盆边缘架起记录杆，观察周期涌出的微光。", 21, ["light", "water", "ice"], 1800, 55, 4200, 559, 160, ["竖起第一根标杆", "记全一轮回光", "建成石盆观测环"]],
    ["crown-orrery", "ruins", "星轮台", "运上山风吹落的青铜轮片，恢复石台的运转。", 22, ["metal", "electric", "fire"], 1800, 58, 4700, 618, 180, ["收齐轮片", "让星轮初次转动", "恢复星轮台运作"]],
    ["far-star-network", "ruins", "远星巡航网", "把林道、海标、山岗和星轮串成苔谷镇的长期巡护网。", 24, ["light", "dark", "metal"], 1800, 60, 5500, 710, 205, ["校验镇外巡线", "联网五区哨点", "远星巡航网全线通报"]]
  ];

  const ROUTES = Object.freeze(rows.map((row, index) => {
    const [id, regionId, name, description, minLevel, recommendedTypes, seconds, goal, cost, gold, xp, labels] = row;
    const milestones = [1, Math.ceil(goal / 2), goal];
    const costShares = [0.2, 0.3, 0.55];
    const checkpoints = labels.map((label, position) => Object.freeze({
      clears: milestones[position],
      label,
      gold: Math.round(cost * costShares[position]) + (position + 1) * gold
    }));
    return Object.freeze({
      id, regionId, name, description, minLevel: index < 5 ? minLevel : [0, 10, 15, 20, 25][Math.floor(index / 5)] + index % 5, durationMs: seconds * 1000,
      goal, cost, gold, xp, xpCap: Math.min(30, (index < 5 ? minLevel : [0, 10, 15, 20, 25][Math.floor(index / 5)] + index % 5) + 3),
      requiredRouteId: rows[index - 1]?.[0] ?? null,
      recommendedTypes: Object.freeze(recommendedTypes),
      checkpoints: Object.freeze(checkpoints)
    });
  }));

  const BY_ID = Object.freeze(Object.fromEntries(ROUTES.map((route) => [route.id, route])));
  const BASE_CAMPAIGN_MS = ROUTES.reduce((sum, route) => sum + route.durationMs * route.goal, 0);
  const MIN_CAMPAIGN_MS = ROUTES.reduce((sum, route) => {
    const fastestClear = Math.ceil(route.durationMs * (100 - MAX_SPEED_PERCENT) / 100);
    return sum + fastestClear * route.goal;
  }, 0);

  globalThis.MossExpeditions = Object.freeze({
    ROUTES, BY_ID, TOWN_DAY_MS, MAX_SPEED_PERCENT, BASE_CAMPAIGN_MS, MIN_CAMPAIGN_MS
  });
})();
