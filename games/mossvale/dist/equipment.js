(() => {
  'use strict';

  const slots = Object.freeze({
    armor:     Object.freeze({ name: '护甲', description: '由软甲、编织甲和鳞片甲保护躯干。' }),
    guard:     Object.freeze({ name: '护具', description: '腕边、翼根或足边的护垫。' }),
    claws:     Object.freeze({ name: '爪套', description: '可绑在爪、蹄或触腕上的打击配件。' }),
    accessory: Object.freeze({ name: '饰品', description: '能披挂或系在身上的轻便配件。' })
  });

  const rarities = Object.freeze({
    1: Object.freeze({ name: '常见', color: '#667252' }),
    2: Object.freeze({ name: '精工', color: '#39715f' }),
    3: Object.freeze({ name: '珍稀', color: '#65517c' }),
    4: Object.freeze({ name: '遗珍', color: '#936424' })
  });

  // Level and depth describe the wild encounter that can drop the item.
  const entries = [
    ['reed-armor', '溪麻软甲', 'armor', 1, 1, { hp: 5, defense: 2 }, '溪边长麻织得柔软，裹到身上仍能活动四肢。'],
    ['moss-guard', '垫苔护腕', 'guard', 1, 1, { defense: 3 }, '折叠的苔垫卡进木护托，潮天也贴得很稳。'],
    ['flint-claws', '磨砾爪套', 'claws', 1, 1, { attack: 3 }, '用溪石磨出小小的棱，绑带可按肢体松紧调节。'],
    ['kite-pin', '蒲风结扣', 'accessory', 1, 1, { speed: 3 }, '蒲草结轻得像飘絮，装行囊时也能系在外侧。'],
    ['bark-armor', '树皮夹甲', 'armor', 2, 5, { hp: 8, defense: 4 }, '薄树皮包在双层布之间，旁边留出舒展的空隙。'],
    ['root-guard', '虬根护带', 'guard', 2, 5, { hp: 3, defense: 5 }, '能随着身体弯曲的木根，内侧缠了一圈软绒。'],
    ['cinder-wraps', '炭纹握套', 'claws', 2, 6, { attack: 6, speed: 1 }, '压实的炭纹布包住爪端，外缘拴着两道硬条。'],
    ['dew-bell', '藏露响铃', 'accessory', 2, 7, { hp: 5, speed: 4 }, '用夹了一滴晨露的透明石作铃舌，跑起来只听见轻响。'],
    ['fern-armor', '深苔织甲', 'armor', 2, 10, { hp: 11, defense: 5 }, '蕨丝交织的内衬贴在活苔底上，沾露后色泽更深。', ['forest', 'dungeon']],
    ['burr-guard', '壳刺护翼', 'guard', 2, 10, { defense: 6, speed: 2 }, '取失去活性的壳刺翻面排好，能扣住腕边也能护翼。', ['forest', 'dungeon']],
    ['bramble-claws', '棘枝爪环', 'claws', 2, 12, { attack: 8, defense: 2 }, '保存完好的老棘木做成双环，打磨过的尖端仍坚韧。', ['forest', 'dungeon']],
    ['tide-charm', '潮纹挂扣', 'accessory', 2, 15, { hp: 4, speed: 7 }, '薄薄的贝扣被水磨出了双圈纹，正好绕过行囊扣。', ['coast', 'dungeon']],
    ['reef-armor', '层礁鳞甲', 'armor', 3, 16, { hp: 14, defense: 7 }, '几片曲面礁鳞相互搭扣，里面留有垫在鳞下的浮纹。', ['coast', 'dungeon']],
    ['shell-guard', '海涡护带', 'guard', 3, 17, { hp: 6, defense: 9 }, '旋纹海壳分成两瓣，绑在触腕或翅根都很稳。', ['coast', 'dungeon']],
    ['salt-claws', '盐锋握指', 'claws', 3, 18, { attack: 10, speed: 2 }, '把浪打得光滑的硬盐角串上布带，是礁区常见的打击配件。', ['coast', 'dungeon']],
    ['cloud-brooch', '云脊胸针', 'accessory', 3, 20, { hp: 5, speed: 9 }, '拾自高处风穴的薄铜片，轻得在掌心也会晃动。', ['mountain', 'dungeon']],
    ['ridge-armor', '山门岩甲', 'armor', 3, 20, { hp: 17, defense: 9 }, '一片片青灰岩板挂在皮绳上，缝里夹着挡风的绒草。', ['mountain', 'dungeon']],
    ['iron-guard', '砾纹肢护', 'guard', 3, 21, { defense: 11, speed: 3 }, '云脊山道挖出的细铁网，绕着肢体还能自由收紧。', ['mountain', 'dungeon']],
    ['anvil-claws', '晚炉爪套', 'claws', 3, 22, { attack: 12, defense: 3 }, '山腰炉房最后一轮余热打出的部件，带着炉心的橘色。', ['mountain', 'dungeon']],
    ['star-armor', '星纹护甲', 'armor', 4, 25, { hp: 22, defense: 12 }, '遗迹长廊里的星纹布绕过鳞面，能贴合体形的起伏。', ['ruins', 'dungeon']],
    ['mirror-guard', '镜砂护翼', 'guard', 4, 25, { hp: 9, defense: 14 }, '柔亮的镜砂嵌进薄片中，收拢时像敛起的羽毛。', ['ruins', 'dungeon']],
    ['sigil-claws', '碑刻爪套', 'claws', 4, 26, { attack: 15, speed: 4 }, '古石纹用细铜丝缝成夹层，迎风时能听见轻轻的铮鸣。', ['ruins', 'dungeon']],
    ['star-lantern', '坠星铜铃', 'accessory', 4, 27, { hp: 10, speed: 13 }, '钟口接住光时漏出一串金点，有伙伴把它系在尾端。', ['ruins', 'dungeon']],
    ['echo-armor', '回响鳞甲', 'armor', 4, 30, { hp: 30, defense: 16 }, '深层石室的薄鳞掠过彼此，发出像脚步远去的声音。', ['dungeon'], 1],
    ['vault-guard', '玄砾肢护', 'guard', 4, 30, { hp: 12, defense: 18 }, '深洞流沙结成轻薄的硬壳，护带边缘埋着缓冲夹片。', ['dungeon'], 3],
    ['rift-claws', '岩隙爪环', 'claws', 4, 30, { attack: 19, defense: 5 }, '狭缝中两片斜岩交叉压合，爪环沾灯光就显出暖色。', ['dungeon'], 5],
    ['hollow-pin', '无声洞铃', 'accessory', 4, 30, { hp: 15, speed: 17 }, '只有铃舌触到光线时才会振动，适合带去深处探路。', ['dungeon'], 8]
  ];

  const catalog = Object.freeze(entries.map(([
    id, name, slot, rarity, minLevel, stats, description, regionIds, minDepth = 0
  ]) => Object.freeze({
    id, name, slot, rarity, minLevel, minDepth,
    stats: Object.freeze(stats),
    description,
    regionIds: regionIds ? Object.freeze(regionIds) : undefined
  })));

  const byId = Object.freeze(Object.fromEntries(catalog.map(item => [item.id, item])));
  const rarityWeights = [0, 8, 5, 3, 2];

  function dropWeight(item, enemyLevel) {
    const levelDistance = Math.max(0, enemyLevel - item.minLevel);
    const recentEncounter = 1 / (1 + levelDistance / 7) ** 2;
    const locationBonus = item.regionIds ? 2 : 1;
    return rarityWeights[item.rarity] * recentEncounter * locationBonus;
  }

  function rollDrop({ enemyLevel, regionId, oddsRoll, itemRoll, depth = 0 }) {
    const chance = Math.min(0.56, 0.29 + enemyLevel * 0.006 + Math.min(depth, 10) * 0.008);
    if (!Number.isFinite(oddsRoll) || oddsRoll >= chance) return null;
    const eligible = catalog.filter(item => item.minLevel <= enemyLevel
      && item.minDepth <= depth && (!item.regionIds || item.regionIds.includes(regionId)));
    if (!eligible.length) return null;

    const weights = eligible.map(item => dropWeight(item, enemyLevel));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const roll = Number.isFinite(itemRoll) ? Math.max(0, Math.min(0.999999999, itemRoll)) : 0;
    let remaining = total * roll;
    for (let index = 0; index < eligible.length; index += 1) {
      remaining -= weights[index];
      if (remaining < 0) return eligible[index];
    }
    return eligible.at(-1);
  }

  globalThis.MossEquipment = Object.freeze({ slots, rarities, catalog, byId, rollDrop });
})();
