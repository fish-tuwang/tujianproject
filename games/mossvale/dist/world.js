(() => {
  'use strict';

  const types = Object.freeze({
    plain:    { name: '一般', color: '#786854', symbol: '◆' },
    grass:    { name: '草', color: '#47753a', symbol: '✿' },
    fire:     { name: '火', color: '#ad4d2b', symbol: '✦' },
    water:    { name: '水', color: '#2d6681', symbol: '≈' },
    electric: { name: '电', color: '#806315', symbol: 'ϟ' },
    wind:     { name: '飞行', color: '#526d86', symbol: '〰' },
    earth:    { name: '地面', color: '#876043', symbol: '▰' },
    stone:    { name: '岩石', color: '#6d613d', symbol: '▲' },
    ice:      { name: '冰', color: '#357383', symbol: '❄' },
    metal:    { name: '钢', color: '#596676', symbol: '⬡' },
    light:    { name: '妖精', color: '#9a4d74', symbol: '✧' },
    dark:     { name: '恶', color: '#655062', symbol: '☾' },
    fighting: { name: '格斗', color: '#925140', symbol: '✊' },
    poison:   { name: '毒', color: '#795090', symbol: '✣' },
    psychic:  { name: '超能力', color: '#a0476c', symbol: '◎' },
    bug:      { name: '虫', color: '#626a25', symbol: '❖' },
    ghost:    { name: '幽灵', color: '#57467c', symbol: '◇' },
    dragon:   { name: '龙', color: '#5d50a0', symbol: '◈' }
  });
  const typeKeys = Object.keys(types);
  const typeByName = Object.fromEntries(typeKeys.map(key => [types[key].name, key]));

  // Modern 18-type rules. Each row is attacking type; columns are defending types.
  const matchups = {
    plain:    [[], ['stone', 'metal'], ['ghost']],
    grass:    [['water', 'earth', 'stone'], ['fire', 'grass', 'poison', 'wind', 'bug', 'dragon', 'metal']],
    fire:     [['grass', 'ice', 'bug', 'metal'], ['fire', 'water', 'stone', 'dragon']],
    water:    [['fire', 'earth', 'stone'], ['water', 'grass', 'dragon']],
    electric: [['water', 'wind'], ['electric', 'grass', 'dragon'], ['earth']],
    wind:     [['grass', 'fighting', 'bug'], ['electric', 'stone', 'metal']],
    earth:    [['fire', 'electric', 'poison', 'stone', 'metal'], ['grass', 'bug'], ['wind']],
    stone:    [['fire', 'ice', 'wind', 'bug'], ['fighting', 'earth', 'metal']],
    ice:      [['grass', 'earth', 'wind', 'dragon'], ['fire', 'water', 'ice', 'metal']],
    metal:    [['ice', 'stone', 'light'], ['fire', 'water', 'electric', 'metal']],
    light:    [['fighting', 'dragon', 'dark'], ['fire', 'poison', 'metal']],
    dark:     [['psychic', 'ghost'], ['fighting', 'dark', 'light']],
    fighting: [['plain', 'ice', 'stone', 'dark', 'metal'], ['poison', 'wind', 'psychic', 'bug', 'light'], ['ghost']],
    poison:   [['grass', 'light'], ['poison', 'earth', 'stone', 'ghost'], ['metal']],
    psychic:  [['fighting', 'poison'], ['psychic', 'metal'], ['dark']],
    bug:      [['grass', 'psychic', 'dark'], ['fire', 'fighting', 'poison', 'wind', 'ghost', 'metal', 'light']],
    ghost:    [['psychic', 'ghost'], ['dark'], ['plain']],
    dragon:   [['dragon'], ['metal'], ['light']]
  };
  const typeChart = Object.freeze(Object.fromEntries(typeKeys.map(attacking => {
    const [strong, weak, immune = []] = matchups[attacking];
    const row = Object.fromEntries(typeKeys.map(defending => {
      if (immune.includes(defending)) return [defending, 0];
      if (weak.includes(defending)) return [defending, 0.5];
      return [defending, strong.includes(defending) ? 2 : 1];
    }));
    return [attacking, Object.freeze(row)];
  })));

  function multiplier(attacking, defenders = []) {
    return defenders.reduce((effect, defending) => effect * (typeChart[attacking]?.[defending] ?? 1), 1);
  }

  const statNames = Object.freeze({
    hp: 'HP', attack: '攻击', defense: '防御', specialAttack: '特攻', specialDefense: '特防', speed: '速度'
  });
  const natureRows = [
    ['hardy', '勤奋'], ['lonely', '怕寂寞', 'attack', 'defense'],
    ['brave', '勇敢', 'attack', 'speed'], ['adamant', '固执', 'attack', 'specialAttack'],
    ['naughty', '顽皮', 'attack', 'specialDefense'], ['bold', '大胆', 'defense', 'attack'],
    ['docile', '坦率'], ['relaxed', '悠闲', 'defense', 'speed'],
    ['impish', '淘气', 'defense', 'specialAttack'], ['lax', '乐天', 'defense', 'specialDefense'],
    ['timid', '胆小', 'speed', 'attack'], ['hasty', '急躁', 'speed', 'defense'],
    ['serious', '认真'], ['jolly', '爽朗', 'speed', 'specialAttack'],
    ['naive', '天真', 'speed', 'specialDefense'], ['modest', '内敛', 'specialAttack', 'attack'],
    ['mild', '慢吞吞', 'specialAttack', 'defense'], ['quiet', '冷静', 'specialAttack', 'speed'],
    ['bashful', '害羞'], ['rash', '马虎', 'specialAttack', 'specialDefense'],
    ['calm', '温和', 'specialDefense', 'attack'], ['gentle', '温顺', 'specialDefense', 'defense'],
    ['sassy', '自大', 'specialDefense', 'speed'], ['careful', '慎重', 'specialDefense', 'specialAttack'],
    ['quirky', '浮躁']
  ];
  const natures = Object.freeze(natureRows.map(([key, name, increased, decreased]) => Object.freeze({
    key, name,
    modifiers: Object.freeze(Object.fromEntries(Object.keys(statNames).map(stat => [
      stat, stat === increased ? 1.1 : stat === decreased ? 0.9 : 1
    ]))),
    effect: increased ? `${statNames[increased]} +10%，${statNames[decreased]} −10%。` : '各项能力无性格修正。'
  })));
  const natureByKey = Object.freeze(Object.fromEntries(natures.map(nature => [nature.key, nature])));

  const abilities = {
    '茂盛': ['overgrow', 'HP 低于或等于三分之一时，草属性招式威力提升。', true],
    '猛火': ['blaze', 'HP 低于或等于三分之一时，火属性招式威力提升。', true],
    '激流': ['torrent', 'HP 低于或等于三分之一时，水属性招式威力提升。', true],
    '虫之预感': ['swarm', 'HP 低于或等于三分之一时，虫属性招式威力提升。', true],
    '飘浮': ['levitate', '免疫地面属性招式。', true],
    '静电': ['static', '受到接触招式攻击时，可能使对手麻痹。', true],
    '火焰之躯': ['flame-body', '受到接触招式攻击时，可能使对手灼伤。', true],
    '毒刺': ['poison-point', '受到接触招式攻击时，可能使对手中毒。', true],
    '孢子': ['effect-spore', '受到接触招式攻击时，可能使对手中毒、麻痹或睡眠。', true],
    '威吓': ['intimidate', '出场时降低对手的攻击。', true],
    '储水': ['water-absorb', '受到水属性招式攻击时，免疫伤害并恢复 HP。', true],
    '蓄电': ['volt-absorb', '受到电属性招式攻击时，免疫伤害并恢复 HP。', true],
    '引火': ['flash-fire', '免疫火属性招式，承受攻击后提升自身火属性招式的威力。', true],
    '结实': ['sturdy', '满 HP 时受到足以击倒的攻击，保留 1 HP。', true],
    '毅力': ['guts', '陷入异常状态后提高攻击。', true],
    '厚脂肪': ['thick-fat', '受到火属性和冰属性招式时，伤害减半。', true],
    '适应力': ['adaptability', '进一步提高与自身属性相同的招式威力。', true],
    '技术高手': ['technician', '提高威力较低的招式造成的伤害。', true],
    '避雷针': ['lightning-rod', '吸引电属性招式并免疫伤害，受到该招式时提高特攻。'],
    '叶绿素': ['chlorophyll', '在晴天下提高速度。'],
    '悠游自如': ['swift-swim', '在雨天下提高速度。'],
    '拨沙': ['sand-rush', '在沙暴天气提高速度。'],
    '太阳之力': ['solar-power', '在晴天下提升特攻，每回合损失部分 HP。'],
    '雨盘': ['rain-dish', '在雨天下每回合恢复少量 HP。'],
    '早起': ['early-bird', '陷入睡眠状态时，更快醒来。'],
    '天恩': ['serene-grace', '提高招式追加效果的触发概率。'],
    '多重鳞片': ['multiscale', '在满 HP 时减轻所受的招式伤害。'],
    '再生力': ['regenerator', '离开场地时恢复部分 HP。'],
    '自然回复': ['natural-cure', '离开场地时治愈异常状态。'],
    '压迫感': ['pressure', '使对手对自身使用招式时消耗更多 PP。'],
    '同步': ['synchronize', '中毒、麻痹或灼伤时，也可能让使其进入该状态的对手陷入同样的状态。'],
    '活力': ['hustle', '提高攻击，但物理招式更难命中。'],
    '柔软': ['limber', '免疫麻痹状态。'],
    '纯朴': ['unaware', '在攻击或受到攻击时，忽略对手相关的能力变化。'],
    '捡拾': ['pickup', '在特定情况下拾取其他宝可梦用过的物品。'],
    '过滤': ['filter', '减轻效果绝佳的攻击造成的伤害。'],
    '下载': ['download', '出场时比较对手的防御和特防，选择提升攻击或特攻。'],
    '不屈之心': ['steadfast', '因畏缩而无法行动时提高速度。'],
    '不服输': ['defiant', '能力被对手降低时大幅提高攻击。'],
    '不眠': ['insomnia', '免疫睡眠状态。'],
    '健壮胸肌': ['big-pecks', '防止对手降低自己的防御。'],
    '免疫': ['immunity', '免疫中毒和剧毒状态。'],
    '冰冻之躯': ['ice-body', '在下雪或冰雹天气中恢复 HP，效果依版本而定。'],
    '分析': ['analytic', '在其他宝可梦之后使用招式时，提高招式威力。'],
    '化学变化气体': ['neutralizing-gas', '使场上多数其他特性暂时失效。'],
    '危险预知': ['anticipation', '出场时察觉对手持有的部分危险招式。'],
    '友情防守': ['friend-guard', '减轻同场队友受到的招式伤害。'],
    '发光': ['illuminate', '部分现代版本中可防止命中率降低，较早版本影响野外遭遇。'],
    '变身者': ['imposter', '出场时主动变身成面前的对手。'],
    '叶子防守': ['leaf-guard', '在大晴天下预防异常状态。'],
    '坚硬脑袋': ['rock-head', '免除部分反作用力招式造成的自身伤害。'],
    '复制': ['trace', '出场时复制一项能够复制的对手特性。'],
    '复眼': ['compound-eyes', '提高招式的命中率。'],
    '奇迹皮肤': ['wonder-skin', '降低部分针对自己的变化招式的命中率。'],
    '好胜': ['competitive', '能力被对手降低时大幅提高特攻。'],
    '察觉': ['frisk', '出场时查看对手携带的道具。'],
    '干劲': ['vital-spirit', '免疫睡眠状态。'],
    '干燥皮肤': ['dry-skin', '受到水属性招式或处于雨天时回复 HP，烈日和火属性招式会造成额外负担。'],
    '引爆': ['aftermath', '被接触招式击倒后，使攻击者损失部分 HP。'],
    '强行': ['sheer-force', '提高部分带追加效果的招式的威力，同时移除对应的追加效果。'],
    '怪力钳': ['hyper-cutter', '防止对手降低自己的攻击。'],
    '恒净之躯': ['clear-body', '防止对手降低自身的能力等级。'],
    '恶臭': ['stench', '用攻击招式命中时，有机会使对手畏缩。'],
    '愤怒穴位': ['anger-point', '被击中要害时，将攻击提升到最高等级。'],
    '我行我素': ['own-tempo', '预防混乱，部分版本中也能抵抗威吓。'],
    '战斗盔甲': ['battle-armor', '防止对手的攻击击中要害。'],
    '收获': ['harvest', '有机会重新获得已吃掉的树果。'],
    '斗争心': ['rivalry', '对同性对手的伤害增强，对异性对手的伤害减弱。'],
    '无关天气': ['cloud-nine', '使场上的天气效果暂时失效。'],
    '无防守': ['no-guard', '自身使用和受到的招式通常不会因命中判定落空。'],
    '日照': ['drought', '出场时使天气转为大晴天。'],
    '有色眼镜': ['tinted-lens', '提高被对手属性抵抗的招式的伤害。'],
    '正义之心': ['justified', '受到恶属性招式攻击时提升攻击。'],
    '毒手': ['poison-touch', '使用接触招式攻击时，有机会让目标中毒。'],
    '水幕': ['water-veil', '免疫灼伤状态。'],
    '污泥浆': ['liquid-ooze', '使对手以吸取类招式本应回复的 HP 转为伤害。'],
    '沙之力': ['sand-force', '沙暴中提高岩石、地面和钢属性招式威力。'],
    '沙穴': ['arena-trap', '限制地面上的部分对手逃跑或替换。'],
    '沙隐': ['sand-veil', '在沙暴中提高闪避能力。'],
    '治愈之心': ['healer', '有机会治愈同场队友的异常状态。'],
    '湿气': ['damp', '禁止场上的爆炸类招式及引爆特性发动。'],
    '湿润之躯': ['hydration', '在雨天解除自身的异常状态。'],
    '狙击手': ['sniper', '招式击中要害时造成额外伤害。'],
    '破格': ['mold-breaker', '使用招式时可忽略对手的一些防护特性。'],
    '硬壳盔甲': ['shell-armor', '防止对手的攻击击中要害。'],
    '碎裂铠甲': ['weak-armor', '受到物理招式攻击后降低防御，提高速度。'],
    '磁力': ['magnet-pull', '限制场上部分钢属性对手逃跑或替换。'],
    '神奇鳞片': ['marvel-scale', '处于异常状态时提高防御。'],
    '穿透': ['infiltrator', '使用招式时可穿过替身或部分屏障。'],
    '精神力': ['inner-focus', '预防畏缩，部分版本中也能抵抗威吓。'],
    '紧张感': ['unnerve', '使对手暂时无法食用携带的树果。'],
    '胆怯': ['rattled', '受到虫、幽灵或恶属性招式攻击时提升速度。'],
    '胆量': ['scrappy', '使一般或格斗属性招式能命中幽灵属性对手。'],
    '自信过度': ['moxie', '用伤害招式击倒对手后提高攻击。'],
    '舍身': ['reckless', '提高部分会伤及自身的攻击招式的威力。'],
    '蜕皮': ['shed-skin', '在回合结束时有机会自行解除异常状态。'],
    '诅咒之躯': ['cursed-body', '受到攻击时有机会让对方的对应招式暂时无法使用。'],
    '贪吃鬼': ['gluttony', '让某些原本在 HP 很低时使用的树果提前生效。'],
    '蹒跚': ['tangled-feet', '混乱时提高闪避能力。'],
    '轻装': ['unburden', '在使用或失去携带的道具后提高速度。'],
    '连续攻击': ['skill-link', '让攻击次数不固定的部分连续招式打到上限。'],
    '迟钝': ['oblivious', '能抵抗着迷与部分干扰行动的效果。'],
    '迷人之躯': ['cute-charm', '受到接触招式攻击时，有机会让异性对手着迷。'],
    '逃跑': ['run-away', '让自己更容易从野生宝可梦战斗中撤退。'],
    '铁拳': ['iron-fist', '提高拳类招式的威力。'],
    '锐利目光': ['keen-eye', '防止命中率降低。'],
    '防尘': ['overcoat', '预防部分天气的持续伤害，并免疫粉末类招式。'],
    '隔音': ['soundproof', '免疫多数声音类招式。'],
    '雪隐': ['snow-cloak', '在下雪或冰雹天气中提高闪避能力。'],
    '预知梦': ['forewarn', '出场时预先看见对手的一个危险招式。'],
    '飞毛腿': ['quick-feet', '存在异常状态时提高速度。'],
    '魔法防守': ['magic-guard', '免除多数不由直接攻击造成的伤害。'],
    '鳞粉': ['shield-dust', '防止对手攻击招式的部分追加效果。'],
    '黏着': ['sticky-hold', '防止携带的道具被对手夺走或交换。']
  };

  function abilityRecord(name) {
    const [key, effect, simulated = false] = abilities[name] ?? [name, '已收录特性名称。'];
    return Object.freeze({ key, name, effect, simulated });
  }

  const regions = Object.freeze([
    {
      id: 'meadow', name: '溪畔草甸', terrain: '草甸',
      description: '浅溪穿过野花坡。低等级的波波、小拉达与绿毛虫经常在附近活动。',
      minLevel: 1, maxLevel: 10, unlockLevel: 1,
      types: ['grass', 'plain', 'bug', 'wind', 'electric', 'light'],
      color: '#719653', accent: '#d2d486'
    },
    {
      id: 'forest', name: '蘑灯森林', terrain: '森林',
      description: '树根和落叶给草属性、虫属性与毒属性宝可梦提供藏身之处。',
      minLevel: 10, maxLevel: 15, unlockLevel: 10,
      types: ['grass', 'bug', 'poison', 'plain', 'wind', 'electric'],
      color: '#4e7954', accent: '#bbb877'
    },
    {
      id: 'coast', name: '潮汐海湾', terrain: '海洋',
      description: '退潮后可沿礁池前进，常能遇见水属性宝可梦。',
      minLevel: 15, maxLevel: 20, unlockLevel: 15,
      types: ['water', 'ice', 'wind', 'electric', 'dragon'],
      color: '#5e99a6', accent: '#b4d6d0'
    },
    {
      id: 'mountain', name: '云脊山脉', terrain: '山脉',
      description: '山洞和碎石斜坡连在一起，小拳石、大岩蛇等宝可梦出没。',
      minLevel: 20, maxLevel: 25, unlockLevel: 20,
      types: ['stone', 'earth', 'fighting', 'fire', 'ice', 'metal'],
      color: '#877b72', accent: '#d3c4a3'
    },
    {
      id: 'ruins', name: '星落遗迹', terrain: '遗迹',
      description: '倒塌的石柱间常有幽灵与超能力属性宝可梦，偶尔能遇见罕见的同伴。',
      minLevel: 25, maxLevel: 30, unlockLevel: 25,
      types: ['ghost', 'psychic', 'dragon', 'light', 'poison', 'dark'],
      color: '#746889', accent: '#ccb3d0'
    }
  ].map(region => Object.freeze({
    ...region, types: Object.freeze(region.types),
    recommendedTypes: Object.freeze(region.types.slice(0, 3))
  })));

  const starterIds = Object.freeze([1, 7, 4]);
  const nearby = new Set([1, 4, 7, 10, 13, 16, 19, 21, 23, 25, 27, 29, 32, 35, 37, 39, 43, 46, 48, 52, 54, 56, 58, 60, 69, 77, 79, 83, 84, 98, 129, 133]);

  function speciesTier(total) {
    if (total <= 360) return 1;
    if (total <= 430) return 2;
    if (total <= 510) return 3;
    return 4;
  }

  function speciesHabitats(id, keys, tier) {
    const habitats = new Set();
    if (nearby.has(id) || tier <= 2 && keys.some(key => regions[0].types.includes(key))) habitats.add('meadow');
    if (keys.some(key => regions[1].types.includes(key))) habitats.add('forest');
    if (keys.some(key => ['water', 'ice'].includes(key)) || [83, 84, 85, 103, 147, 148, 149].includes(id)) habitats.add('coast');
    if (keys.some(key => regions[3].types.includes(key)) || [41, 42].includes(id)) habitats.add('mountain');
    if (!habitats.size || tier >= 3 || keys.some(key => regions[4].types.includes(key))) habitats.add('ruins');
    return Object.freeze([...habitats]);
  }

  const species = Object.freeze(globalThis.MossAtlasPokemon.map(record => {
    const { abilityNames, types: labels, baseStats, ...details } = record;
    const keys = Object.freeze(labels.map(label => typeByName[label]));
    const individualAbilities = Object.freeze(abilityNames.map(abilityRecord));
    const main = individualAbilities[0];
    const stats = Object.freeze(baseStats);
    const tier = speciesTier(Object.values(stats).reduce((sum, value) => sum + value, 0));
    return Object.freeze({
      ...details, types: keys, stats, baseStats: stats, abilities: individualAbilities, tier,
      ability: main.name, abilityKind: main.key, abilityEffect: main.effect,
      habitats: speciesHabitats(record.id, keys, tier),
      summary: [record.height == null ? null : `身高 ${record.height} 米`, record.weight == null ? null : `体重 ${record.weight} 千克`]
        .filter(Boolean).join(' · ')
    });
  }));
  const byId = Object.freeze(Object.fromEntries(species.map(entry => [entry.id, entry])));

  const imageCache = new Map();
  const canvasRequests = new WeakMap();

  function imageEntry(id) {
    if (imageCache.has(id)) return imageCache.get(id);
    const creature = byId[id];
    if (!creature || typeof Image === 'undefined') return null;
    const image = new Image();
    const loaded = new Promise(resolve => {
      image.addEventListener('load', () => resolve(image), { once: true });
      image.addEventListener('error', () => resolve(null), { once: true });
    });
    image.src = creature.image;
    const entry = { image, loaded };
    imageCache.set(id, entry);
    return entry;
  }

  function drawCreature(canvas, id) {
    const size = canvas.width === canvas.height ? canvas.width : 128;
    if (canvas.width !== size) canvas.width = size;
    if (canvas.height !== size) canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) return Promise.resolve(false);
    context.clearRect(0, 0, size, size);
    const request = {};
    canvasRequests.set(canvas, request);

    const entry = imageEntry(id);
    if (!entry) return Promise.resolve(false);
    const paint = image => {
      if (!image || canvasRequests.get(canvas) !== request) return false;
      const padding = size <= 32 ? 1 : 4;
      const scale = (size - padding * 2) / Math.max(image.naturalWidth, image.naturalHeight);
      const width = Math.round(image.naturalWidth * scale);
      const height = Math.round(image.naturalHeight * scale);
      context.imageSmoothingEnabled = size > 32 && !canvas.dataset?.pixel;
      context.drawImage(image, Math.round((size - width) / 2), Math.round((size - height) / 2), width, height);
      return true;
    };
    if (entry.image.complete && entry.image.naturalWidth) return Promise.resolve(paint(entry.image));
    return entry.loaded.then(paint);
  }

  const priorityImages = [...starterIds, 3, 76, 80, 126, 113, 18, 98];
  const allImages = new Set([...priorityImages, ...species.map(entry => entry.id)]);
  const assetsReady = Promise.all([...allImages].map(id => imageEntry(id)?.loaded ?? null))
    .then(images => ({ loaded: images.filter(Boolean).length, total: species.length }));

  globalThis.MossWorld = Object.freeze({
    species, byId, types, typeChart, multiplier, statNames, regions, starterIds, drawCreature,
    assetsReady, natures, natureByKey,
    source: Object.freeze({
      catalog: '本地 Little Atlas 宝可梦图鉴',
      imageUsage: '本地缓存原图，保持文件字节不变',
      ruleSet: '现代 18 属性',
      typeChartUrl: 'https://diamondpearl.pokemon.com/en-us/trainersguide/fundamentals/battling/',
      naturesUrl: 'https://diamondpearl.pokemon.com/en-us/trainersguide/fundamentals/raising/'
    })
  });
})();
