(function () {
  "use strict";

  const SAVE_KEY = "mossvale.save.v3";
  const LEGACY_SAVE_KEYS = ["mossvale.save.v2", "mossvale.save.v1"];
  const VERSION = 3;
  const TEAM_LIMIT = 3;
  const LEVEL_LIMIT = 30;
  const DUNGEON_ID = "dungeon";
  const DUNGEON_NAME = "无尽地宫";
  const ITEM_COPIES = TEAM_LIMIT + 1;
  const MARKET_TIERS = {
    1: { price: 120, minLevel: 1, level: 3, count: 4 },
    2: { price: 280, minLevel: 4, level: 5, count: 3 },
    3: { price: 520, minLevel: 8, level: 9, count: 3 },
    4: { price: 900, minLevel: 13, level: 14, count: 2 }
  };
  const STAT_KEYS = ["hp", "attack", "defense", "specialAttack", "specialDefense", "speed"];
  const MAX_IDLE_ATTEMPTS = 5000;
  const ROAD_COST = 6;
  const LIFE_STEP_LIMIT = 32; // distinguish bounded offline catch-up from route settlement
  const LIFE_PHASES = new Set(["idle", "departing", "away", "returning", "shopping",
    "seeking", "sleeping", "homeless", "recovering"]);
  const SHOP_ITEMS = [
    ["market", "树果", 5], ["cafe", "热饮", 8], ["restaurant", "便当", 10],
    ["workshop", "修好的行囊", 9], ["weaponShop", "爪套保养", 12],
    ["armorShop", "护具保养", 12], ["farm", "新鲜果子", 4], ["spring", "温泉入场券", 10]
  ];
  const NO_BED_LINES = [
    "旅店没空床？行吧，借我个门槛，我先眯一会儿。",
    "打完怪回来，居然连枕头都要排队。",
    "我就问一句，屋顶算床位吗？",
    "今晚又睡外面。要是下雨，我可要来敲门。",
    "金币是赚到了，怎么买不到一张空床呢？",
    "再开一间旅店吧，我保证不打呼噜……大概。"
  ];
  const BUILDING_GATES = { weaponShop: 2, armorShop: 2, restaurant: 2, spring: 3, research: 2 };
  const RESEARCH = [
    { id: "field-notes", name: "野外笔记", description: "整理巡护记录，所有战斗经验增加 10%。", stars: 1, cost: 180, materialCost: 3 },
    { id: "town-planning", name: "街区规划", description: "设施可以升至 3 级，日常营业收入增加 10%。", stars: 2, cost: 480, materialCost: 8 },
    { id: "crafting", name: "装备锻造", description: "工坊可使用探险材料锻造已经达到掉落等级的装备。", stars: 2, cost: 600, materialCost: 10 },
    { id: "care", name: "康复护理", description: "医院自动治疗耗时再缩短 20%。", stars: 2, cost: 450, materialCost: 8 },
    { id: "commerce", name: "商旅路线", description: "城镇营业收入增加 20%，招募费用降低 5%。", stars: 3, cost: 1600, materialCost: 24 },
    { id: "advanced-training", name: "联合训练", description: "所有战斗经验增加 15%，城镇设施可升至 5 级。", stars: 4, cost: 3200, materialCost: 40 }
  ];
  const MOVES = {
    plain: { name: "撞击", category: "physical", power: 40, contact: true, accuracy: 100 },
    grass: { name: "藤鞭", category: "physical", power: 45, contact: true, accuracy: 100 },
    fire: { name: "火花", category: "special", power: 40, contact: false, accuracy: 100 },
    water: { name: "水枪", category: "special", power: 40, contact: false, accuracy: 100 },
    electric: { name: "电击", category: "special", power: 40, contact: false, accuracy: 100 },
    wind: { name: "起风", category: "special", power: 40, contact: false, accuracy: 100 },
    earth: { name: "掷泥", category: "special", power: 20, contact: false, accuracy: 100 },
    stone: { name: "落石", category: "physical", power: 50, contact: false, accuracy: 90 },
    ice: { name: "细雪", category: "special", power: 40, contact: false, accuracy: 100 },
    metal: { name: "金属爪", category: "physical", power: 50, contact: true, accuracy: 95 },
    light: { name: "妖精之风", category: "special", power: 40, contact: false, accuracy: 100 },
    dark: { name: "咬住", category: "physical", power: 60, contact: true, accuracy: 100 },
    fighting: { name: "空手劈", category: "physical", power: 50, contact: true, accuracy: 100 },
    poison: { name: "毒针", category: "physical", power: 15, contact: false, accuracy: 100 },
    psychic: { name: "念力", category: "special", power: 50, contact: false, accuracy: 100 },
    bug: { name: "虫之抵抗", category: "special", power: 50, contact: false, accuracy: 100 },
    ghost: { name: "舌舔", category: "physical", power: 30, contact: true, accuracy: 100 },
    dragon: { name: "龙息", category: "special", power: 60, contact: false, accuracy: 100 }
  };

  function defaultStorage() {
    try {
      return globalThis.localStorage;
    } catch {
      return undefined;
    }
  }

  function failure(reason) {
    return { ok: false, reason };
  }

  function xpToNext(level) {
    return 24 + level * 8;
  }

  function createGame({ storage = defaultStorage(), rng = Math.random, now = Date.now } = {}) {
    const world = globalThis.MossWorld;
    const town = globalThis.MossTown;
    const equipment = globalThis.MossEquipment;
    const { ROUTES, TOWN_DAY_MS, MAX_SPEED_PERCENT } = globalThis.MossExpeditions;
    const routeById = new Map(ROUTES.map((route) => [route.id, route]));
    const catalog = new Map(town.CATALOG.map((building) => [building.key, building]));
    const regions = new Map(world.regions.map((region) => [region.id, region]));
    const locals = globalThis.MossResidents?.profiles ?? [];
    const localIndexes = new Map(locals.map((profile,index) => [profile.id,index+1]));
    const habitatByRegion = new Map(world.regions.map((region) => [
      region.id, world.species.filter((species) => species.habitats.includes(region.id))
    ]));
    const rotatingStock = Object.keys(MARKET_TIERS).map(Number).map((tier) => {
      return world.species.filter((species) => species.tier === tier)
        .map((species) => species.id)
        .sort((a, b) => stockOrder(a) - stockOrder(b));
    });

    let randomSource = rng;

    function stockOrder(id) {
      return Math.imul(id, 2654435761) >>> 0;
    }

    function speciesOf(unit) {
      return world.byId[unit.id];
    }

    function readClock() {
      const time = Math.floor(now());
      return naturalNumber(time) ? time : Date.now();
    }

    function newIdleFields() {
      const clockAt = readClock();
      return {
        clockAt,
        nextDayAt: clockAt + TOWN_DAY_MS,
        expedition: null,
        routeProgress: {}
      };
    }

    function newAdventureFields() {
      return { inventory: [], recoveries: {}, dungeon: { deepest: 0 } };
    }

    function makeUnit(id, uid, level) {
      const nature = world.natures[(id * 7 + Number(uid.replace(/\D/g, "")) * 3) % world.natures.length];
      return { uid, id, level, xp: 0, equipment: {}, natureKey: nature.key,
        abilityKey: world.byId[id].abilities[0].key };
    }

    function newState() {
      const roster = world.starterIds.slice(0, 2).map((id, index) => makeUnit(id, `p${index + 1}`, 3));
      const idle = newIdleFields();
      const townsfolk = Object.fromEntries(locals.map((profile,index) =>
        [profile.id,makeUnit(profile.speciesId,profile.id,4+index%3)]));
      return {
        version: VERSION,
        day: 1,
        gold: 1200,
        buildings: town.initialBuildings.map((building) => ({ ...building })),
        roster,
        team: roster.map((unit) => unit.uid),
        discovered: roster.map((unit) => unit.id),
        events: [{ day: 1, text: "苔谷镇开张了，两位伙伴已在宿舍安顿下来。" }],
        wins: 0,
        battle: null,
        ...idle,
        ...newAdventureFields(),
        roads: [],
        locals: townsfolk,
        life: Object.fromEntries([...roster,...Object.values(townsfolk)].map((unit) => [unit.uid, newLife(unit, idle.clockAt)])),
        town: { research: [], claimedGoals: [], materials: 0 }
      };
    }

    function naturalNumber(value, minimum = 0) {
      return Number.isSafeInteger(value) && value >= minimum;
    }

    function lifeIndex(unit) {
      return localIndexes.get(unit.uid) ?? Number(unit.uid.slice(1));
    }

    function newLife(unit, at) {
      return { phase: "idle", activity: null, line: "", gold: 0,
        nextAt: at + (localIndexes.has(unit.uid) ? 100000+lifeIndex(unit)*14000 : 55000+lifeIndex(unit)%11*1400),
        cycle: 0, wins: 0, earned: 0, spent: 0, hpPercent: 100, innX: null, innY: null };
    }

    function attachTownLife(saved) {
      const keys = new Set();
      const roads = (Array.isArray(saved.roads) ? saved.roads : []).filter((road) => {
        if (!naturalNumber(road?.x) || !naturalNumber(road.y) || road.x >= town.W || road.y >= town.H) return false;
        const tag = `${road.x},${road.y}`;
        if (keys.has(tag)) return false;
        keys.add(tag);
        return true;
      }).map(({x,y}) => ({x,y}));
      const start = Math.max(saved.clockAt, readClock());
      const townsfolk = Object.fromEntries(locals.map((profile,index) => {
        const old=saved.locals?.[profile.id];
        const level=naturalNumber(old?.level,1) && old.id===profile.speciesId ? Math.min(LEVEL_LIMIT,old.level) : 4+index%3;
        const unit=makeUnit(profile.speciesId,profile.id,level);
        if (naturalNumber(old?.xp)) unit.xp=Math.min(old.xp,xpToNext(level)-1);
        return [profile.id,unit];
      }));
      const life = Object.fromEntries([...saved.roster,...Object.values(townsfolk)].map((unit) => {
        const base = newLife(unit, start);
        const row = saved.life?.[unit.uid];
        if (!row || !LIFE_PHASES.has(row.phase) || !naturalNumber(row.nextAt, 1)) return [unit.uid, base];
        const restored = { ...base, phase: row.phase, nextAt: row.nextAt, paused: row.paused === true,
          activity: typeof row.activity === "string" && (catalog.has(row.activity) || ["gate","square"].includes(row.activity)) ? row.activity : null,
          line: typeof row.line === "string" ? row.line.slice(0, 180) : "" };
        for (const key of ["gold","cycle","wins","earned","spent","hpPercent"]) {
          if (naturalNumber(row[key])) restored[key] = Math.min(row[key], key === "hpPercent" ? 100 : 1000000000);
        }
        for (const key of ["innX","innY","shopX","shopY"]) if (naturalNumber(row[key])) restored[key] = row[key];
        const battle = row.lastBattle;
        if (battle && knownSpecies(battle.enemyId) && naturalNumber(battle.at)
          && naturalNumber(battle.gold) && naturalNumber(battle.xp)) {
          restored.lastBattle = { enemyId: battle.enemyId, at: battle.at,
            gold: battle.gold, xp: battle.xp, won: battle.won === true };
        }
        const purchase = row.lastPurchase;
        if (purchase && SHOP_ITEMS.some(([key]) => key === purchase.shop)
          && typeof purchase.item === "string" && naturalNumber(purchase.price) && naturalNumber(purchase.at)) {
          restored.lastPurchase = { shop: purchase.shop, item: purchase.item.slice(0, 32),
            price: purchase.price, at: purchase.at };
        }
        return [unit.uid, restored];
      }));
      return { ...saved, roads, life, locals:townsfolk };
    }

    function knownSpecies(id) {
      return naturalNumber(id, 1) && Boolean(world.byId[id]);
    }

    function validUnit(unit) {
      return unit && knownSpecies(unit.id) && naturalNumber(unit.level, 1);
    }

    function validCombatant(unit) {
      return validUnit(unit) && naturalNumber(unit.maxHp, 1)
        && naturalNumber(unit.hp) && unit.hp <= unit.maxHp
        && naturalNumber(unit.hits) && naturalNumber(unit.hitsTaken)
        && typeof unit.charged === "boolean";
    }

    function validBattle(battle, rosterIds) {
      if (battle === null) return true;
      if (!battle || !(regions.has(battle.regionId)
        || (battle.regionId === DUNGEON_ID && naturalNumber(battle.depth, 1))) || !validCombatant(battle.enemy)
        || !Array.isArray(battle.party) || !battle.party.length
        || !battle.party.every((unit) => validCombatant(unit) && rosterIds.has(unit.uid))
        || !naturalNumber(battle.turn, 1) || typeof battle.healUsed !== "boolean"
        || !Array.isArray(battle.log) || !battle.log.every((entry) => typeof entry === "string")
        || !["active", "won", "lost", "retreated"].includes(battle.status)) return false;

      const active = battle.party.find((unit) => unit.uid === battle.activeUid);
      if (battle.status === "active") return Boolean(active?.hp && battle.enemy.hp);
      if (battle.status === "won") {
        return Boolean(battle.reward && naturalNumber(battle.reward.gold) && naturalNumber(battle.reward.xp));
      }
      return true;
    }

    function attachAdventureFields(saved, rosterIds) {
      const { inventory, recoveries, dungeon } = { ...newAdventureFields(), ...saved };
      if (!Array.isArray(inventory) || !inventory.every((item) => item
        && typeof item.uid === "string" && /^i\d+$/.test(item.uid)
        && Object.hasOwn(equipment.byId, item.id))) return null;
      const byUid = new Map(inventory.map((item) => [item.uid, item]));
      if (byUid.size !== inventory.length || !recoveries || typeof recoveries !== "object"
        || Array.isArray(recoveries) || !Object.entries(recoveries).every(([uid, entry]) => rosterIds.has(uid)
          && naturalNumber(entry?.startedAt) && naturalNumber(entry.readyAt, entry.startedAt))
        || !naturalNumber(dungeon?.deepest)) return null;

      const equippedUids = new Set();
      const roster = [];
      for (const unit of saved.roster) {
        const slots = unit.equipment ?? {};
        if (typeof slots !== "object" || Array.isArray(slots)) return null;
        for (const [slot, itemUid] of Object.entries(slots)) {
          const item = byUid.get(itemUid);
          if (!item || equipment.byId[item.id].slot !== slot || equippedUids.has(itemUid)) return null;
          equippedUids.add(itemUid);
        }
        roster.push({ ...unit, equipment: slots });
      }
      if (!saved.town || !Array.isArray(saved.town.research) || !Array.isArray(saved.town.claimedGoals)
        || !naturalNumber(saved.town.materials)) return null;
      for (const unit of roster) {
        if (!world.natureByKey[unit.natureKey] || !world.byId[unit.id].abilities.some((ability) => ability.key === unit.abilityKey)) return null;
      }
      return { ...saved, inventory, recoveries, dungeon, roster };
    }

    function migrateLegacy(raw) {
      let saved;
      try { saved = JSON.parse(raw ?? "null"); } catch { return null; }
      if (![1, 2].includes(saved?.version) || !naturalNumber(saved.gold) || !naturalNumber(saved.day, 1)
        || !Array.isArray(saved.buildings)) return null;
      const next = newState();
      next.gold = saved.gold;
      next.day = saved.day;
      const buildings = saved.buildings.filter((building) => catalog.has(building?.key)
        && naturalNumber(building.x) && naturalNumber(building.y)
        && building.x + catalog.get(building.key).size <= town.W
        && building.y + catalog.get(building.key).size <= town.H).map((building) => ({...building, level: 1}));
      if (buildings.length) next.buildings = buildings;
      const hospital = town.initialBuildings.find((building) => building.key === "clinic");
      if (hospital && !next.buildings.some((building) => building.key === "clinic")
        && town.canPlace(next.buildings, hospital.key, hospital.x, hospital.y).ok) next.buildings.push({...hospital});
      next.inventory = Array.isArray(saved.inventory) ? saved.inventory.filter((item) => equipment.byId[item.id]
        && /^i\d+$/.test(item.uid)).map((item) => ({uid:item.uid, id:item.id})) : [];
      next.events.unshift({day: next.day, text: "宝可梦居民已入住。旧版金币、建筑和装备已保留，远征重新开始。"});
      return next;
    }

    function validIdle(saved, rosterIds) {
      if (!naturalNumber(saved.clockAt) || !naturalNumber(saved.nextDayAt, 1)
        || !saved.routeProgress || Array.isArray(saved.routeProgress)
        || typeof saved.routeProgress !== "object") return false;

      const progressEntries = Object.entries(saved.routeProgress);
      if (!progressEntries.every(([id, progress]) => {
        const route = routeById.get(id);
        return route && progress?.started === true
          && naturalNumber(progress.clears) && progress.clears <= route.goal
          && naturalNumber(progress.totalRuns) && progress.clears === Math.min(route.goal, progress.totalRuns)
          && naturalNumber(progress.intervalMs, 1)
          && naturalNumber(progress.remainingMs) && progress.remainingMs <= progress.intervalMs;
      })) return false;

      if (saved.expedition === null) return true;
      const expedition = saved.expedition;
      return Boolean(expedition && saved.battle?.status !== "active" && routeById.has(expedition.routeId)
        && saved.routeProgress[expedition.routeId] && Array.isArray(expedition.party)
        && expedition.party.length > 0 && expedition.party.length <= TEAM_LIMIT
        && new Set(expedition.party).size === expedition.party.length
        && expedition.party.every((uid) => rosterIds.has(uid))
        && naturalNumber(expedition.intervalMs, 1) && naturalNumber(expedition.startedAt)
        && naturalNumber(expedition.nextRewardAt, 1) && naturalNumber(expedition.speedPercent)
        && expedition.speedPercent <= MAX_SPEED_PERCENT
        && naturalNumber(expedition.goldPerRun, 1) && naturalNumber(expedition.xpPerRun, 1)
        && naturalNumber(expedition.xpCap, 1) && expedition.xpCap <= LEVEL_LIMIT);
    }

    function parseSave(raw, allowLegacy = false) {
      let saved;
      try {
        saved = JSON.parse(raw ?? "null");
      } catch {
        return null;
      }
      if ((saved?.version !== VERSION) || !naturalNumber(saved.day, 1)
        || !naturalNumber(saved.gold) || !naturalNumber(saved.wins)
        || !Array.isArray(saved.roster) || !saved.roster.length
        || !saved.roster.every((unit) => validUnit(unit) && /^p\d+$/.test(unit.uid) && naturalNumber(unit.xp))
        || !Array.isArray(saved.buildings) || !saved.buildings.every((building) => building
          && catalog.has(building.key) && naturalNumber(building.x) && naturalNumber(building.y))
        || !Array.isArray(saved.discovered) || !saved.discovered.every(knownSpecies)
        || !Array.isArray(saved.events) || !saved.events.every((event) => event
          && naturalNumber(event.day, 1) && typeof event.text === "string")) return null;

      const rosterIds = new Set(saved.roster.map((unit) => unit.uid));
      if (rosterIds.size !== saved.roster.length || !Array.isArray(saved.team)
        || saved.team.length > TEAM_LIMIT || new Set(saved.team).size !== saved.team.length
        || !saved.team.every((uid) => rosterIds.has(uid)) || !validBattle(saved.battle, rosterIds)) return null;
      const restored = validIdle(saved, rosterIds) ? attachAdventureFields(saved, rosterIds) : null;
      return restored ? attachTownLife(restored) : null;
    }

    function readStorage(key) {
      try {
        return storage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    }

    let savedPayload = readStorage(SAVE_KEY);
    let state = parseSave(savedPayload);
    if (!state) {
      state = (savedPayload === null ? LEGACY_SAVE_KEYS.map((key) => migrateLegacy(readStorage(key))).find(Boolean) : null) ?? newState();
      save();
    } else if (savedPayload) {
      const existing = JSON.parse(savedPayload);
      if (!existing.life || !existing.locals || !existing.roads) save();
    }

    function save() {
      if (!storage) return;
      try {
        const payload = JSON.stringify(state);
        storage.setItem(SAVE_KEY, payload);
        savedPayload = payload;
      } catch {
        // The current session remains playable if browser storage is disabled or full.
      }
    }

    function refreshSave() {
      const payload = readStorage(SAVE_KEY);
      if (!payload || payload === savedPayload) return;
      const saved = parseSave(payload);
      if (saved) {
        saved.clockAt = Math.max(saved.clockAt, state.clockAt);
        savedPayload = payload;
        state = saved;
      }
    }

    function completed(details = {}) {
      save();
      return { ok: true, ...details };
    }

    function record(text) {
      state.events.unshift({ day: state.day, text });
      state.events.length = Math.min(20, state.events.length);
    }

    function discover(id) {
      if (!state.discovered.includes(id)) state.discovered.push(id);
    }

    function rating() {
      const variety = new Set(state.buildings.map((building) => building.key)).size;
      const improvements = state.buildings.reduce((sum, building) => sum + (building.level ?? 1) - 1, 0);
      const mastered = ROUTES.filter((route) => state.routeProgress[route.id]?.clears === route.goal).length;
      const score = variety * 8 + improvements * 4 + state.roster.length * 3 + Math.min(80, state.wins)
        + mastered * 12 + Math.floor(state.discovered.length / 3) + state.town.research.length * 12;
      const thresholds = [0, 65, 125, 220, 340];
      const stars = thresholds.filter((threshold) => score >= threshold).length;
      return { stars, score, nextScore: thresholds[stars] ?? null };
    }

    function goalRecords() {
      const mastered = ROUTES.filter((route) => state.routeProgress[route.id]?.clears === route.goal).length;
      const upgraded = state.buildings.filter((building) => (building.level ?? 1) > 1).length;
      const definitions = [
        ["first-win", "镇外初战", "击败第一只野生宝可梦，带回巡护报告。", state.wins, 1, 120, 3],
        ["first-team", "伙伴集结", "招募第三位宝可梦，组成完整小队。", state.roster.length, 3, 180, 3],
        ["first-route", "溪桥巡护队", "完整掌握第一条自动派遣路线。", mastered, 1, 240, 5],
        ["shopping-street", "商街开业", "把镇上设施增加到八座。", state.buildings.length, 8, 240, 5],
        ["renovation", "舒适生活", "完成三座设施的升级。", upgraded, 3, 400, 8],
        ["collectors", "关都见闻", "在野外遇见二十种宝可梦。", state.discovered.length, 20, 500, 10],
        ["five-routes", "林间交通网", "掌握五条不同的派遣路线。", mastered, 5, 800, 16],
        ["three-stars", "三星小镇", "让城镇评定达到三星。", rating().stars, 3, 1000, 20],
        ["research-town", "知识在流动", "完成四项城镇研究。", state.town.research.length, 4, 1400, 24],
        ["all-routes", "关都巡护网", "掌握全部二十五条派遣路线。", mastered, ROUTES.length, 5000, 60]
      ];
      return definitions.map(([id, name, description, value, target, gold, materials]) => ({
        id, name, description, value: Math.min(value, target), target, gold, materials,
        complete: value >= target, claimed: state.town.claimedGoals.includes(id)
      }));
    }

    function townStatus() {
      return { ...rating(), materials: state.town.materials, goals: goalRecords() };
    }

    function claimGoal(id) {
      settle();
      const goal = goalRecords().find((entry) => entry.id === id);
      if (!goal || !goal.complete || goal.claimed) return failure("这个发展目标还不能领取奖励。");
      state.town.claimedGoals.push(id);
      state.gold += goal.gold;
      state.town.materials += goal.materials;
      record(`完成「${goal.name}」，获得 ${goal.gold} 金币与 ${goal.materials} 份材料。`);
      return completed({ gold: goal.gold, materials: goal.materials });
    }

    function researchList() {
      const { stars } = rating();
      const hasStation = state.buildings.some((building) => building.key === "research");
      return RESEARCH.map((entry) => {
        const completed = state.town.research.includes(entry.id);
        let reason = "";
        if (completed) reason = "研究已完成";
        else if (stars < entry.stars) reason = `需要 ${entry.stars} 星城镇`;
        else if (entry.stars > 1 && !hasStation) reason = "需要建造研究站";
        else if (state.gold < entry.cost) reason = "金币不足";
        else if (state.town.materials < entry.materialCost) reason = "探险材料不足";
        return { ...entry, completed, available: !reason, reason };
      });
    }

    function research(id) {
      settle();
      const entry = researchList().find((item) => item.id === id);
      if (!entry?.available) return failure(entry?.reason ?? "找不到这项研究。");
      state.gold -= entry.cost;
      state.town.materials -= entry.materialCost;
      state.town.research.push(id);
      record(`「${entry.name}」研究完成。`);
      return completed();
    }

    function constructionStatus(key) {
      const entry = catalog.get(key);
      const stars = entry?.unlockStars ?? BUILDING_GATES[key] ?? 1;
      const reason = !entry || entry.fixed ? "这项设施无法新建。" : rating().stars < stars ? `需要 ${stars} 星城镇` : "";
      return { available: !reason, reason };
    }

    function buildingStatus(x, y) {
      const building = state.buildings.find((entry) => {
        const size = catalog.get(entry.key).size;
        return x >= entry.x && x < entry.x + size && y >= entry.y && y < entry.y + size;
      });
      if (!building) return null;
      const entry = catalog.get(building.key);
      const level = building.level ?? 1;
      const maxLevel = state.town.research.includes("advanced-training") ? 5
        : state.town.research.includes("town-planning") ? 3 : 2;
      const cost = Math.round(Math.max(160, entry.cost) * (0.7 + level * 0.45));
      let reason = "";
      if (level >= maxLevel) reason = level === 5 ? "设施已达到最高等级" : "完成街区规划或联合训练可继续升级";
      else if (state.gold < cost) reason = "金币不足";
      return {
        key: building.key, x: building.x, y: building.y, level, maxLevel, cost,
        income: Math.round((entry.income ?? 0) * (1 + (level - 1) * 0.4)),
        beds: Math.floor((entry.beds ?? 0) * (1 + (level - 1) * 0.5)),
        ready: !reason, reason
      };
    }

    function demolitionStatus(x,y) {
      if (!Number.isInteger(x) || !Number.isInteger(y)) return {available:false, reason:"请选择一座设施。", refund:0};
      const status = buildingStatus(x,y);
      if (!status) return {available:false, reason:"这里没有设施可拆。", refund:0};
      const rule = catalog.get(status.key);
      if (rule.fixed) return { ...status, available:false, reason:"镇务所是固定设施，不能拆除。", refund:0 };
      let invested = rule.cost;
      for (let level=1;level<status.level;level++) invested += Math.round(Math.max(160, rule.cost) * (0.7 + level * 0.45));
      return { ...status, available:true, reason:"", refund:Math.floor(invested * 0.4) };
    }

    function demolishBuilding(x,y) {
      settle();
      if (battleIsActive()) return townOnlyFailure();
      const target = demolitionStatus(x,y);
      if (!target.available) return failure(target.reason);
      const index = state.buildings.findIndex((building) => building.x === target.x && building.y === target.y);
      state.buildings.splice(index,1);
      state.gold += target.refund;
      for (const [uid,row] of Object.entries(state.life)) {
        if (["sleeping","seeking"].includes(row.phase) && row.innX === target.x && row.innY === target.y) {
          seekLodging(uid,row,state.clockAt);
        } else if (row.phase === "shopping" && row.shopX === target.x && row.shopY === target.y) {
          chooseShop(uid,row,state.clockAt);
        }
      }
      record(`${catalog.get(target.key).name}已拆除，退回 ${target.refund} 金币。`);
      return completed({refund:target.refund, building:target});
    }

    function placeRoad(x,y) {
      settle();
      if (battleIsActive()) return townOnlyFailure();
      if (!Number.isInteger(x) || !Number.isInteger(y)) return failure("请选择地图上的格子。");
      const result = town.canPlaceRoad(state.roads,state.buildings,x,y);
      if (!result.ok) return result;
      if (state.gold < ROAD_COST) return failure(`铺路需要 ${ROAD_COST} 金币。`);
      state.gold -= ROAD_COST;
      state.roads.push({x,y});
      return completed({road:{x,y},cost:ROAD_COST});
    }

    function removeRoad(x,y) {
      settle();
      if (battleIsActive()) return townOnlyFailure();
      const index = state.roads.findIndex((road) => road.x === x && road.y === y);
      if (index < 0) return failure("这里只能铲除玩家铺设的道路。");
      const [road] = state.roads.splice(index,1);
      return completed({road});
    }

    function upgradeBuilding(x, y) {
      settle();
      const status = buildingStatus(x, y);
      if (!status?.ready) return failure(status?.reason ?? "请选择一座设施。");
      const building = state.buildings.find((entry) => entry.x === status.x && entry.y === status.y);
      state.gold -= status.cost;
      building.level = status.level + 1;
      record(`${catalog.get(building.key).name}升到了 Lv.${building.level}。`);
      return completed({ building });
    }

    function craftingList() {
      const workshop = state.buildings.some((building) => building.key === "workshop");
      const unlocked = state.town.research.includes("crafting");
      return equipment.catalog.filter((entry) => !entry.minDepth).map((entry) => {
        const cost = 60 + entry.rarity * 50 + entry.minLevel * 7;
        const materialCost = entry.rarity * 3;
        let reason = "";
        if (!workshop) reason = "需要手作工坊";
        else if (!unlocked) reason = "需要完成装备锻造研究";
        else if (summary().highestLevel < entry.minLevel) reason = `伙伴最高等级需要 Lv.${entry.minLevel}`;
        else if (state.gold < cost) reason = "金币不足";
        else if (state.town.materials < materialCost) reason = "探险材料不足";
        else if (state.inventory.filter((item) => item.id === entry.id).length >= ITEM_COPIES) reason = "这类装备库存已足够";
        return { id: entry.id, cost, materialCost, available: !reason, reason };
      });
    }

    function craft(itemId) {
      settle();
      const recipe = craftingList().find((entry) => entry.id === itemId);
      if (!recipe?.available) return failure(recipe?.reason ?? "这件装备无法锻造。");
      const loot = collectLoot(equipment.byId[itemId]);
      if (!loot) return failure("这类装备库存已足够。");
      state.gold -= recipe.cost;
      state.town.materials -= recipe.materialCost;
      record(`工坊锻造了「${equipment.byId[itemId].name}」。`);
      return completed({ loot });
    }

    function summary() {
      let beds = 0;
      let income = 0;
      let recruitDiscount = 0;
      let rewardPercent = 0;
      let recoverPercent = 0;
      let bonusXP = 0;
      let attackBonus = 0;
      let defenseBonus = 0;
      let recoverySpeed = 0;

      for (const building of state.buildings) {
        const entry = catalog.get(building.key);
        const level = building.level ?? 1;
        beds += Math.floor((entry.beds ?? 0) * (1 + (level - 1) * 0.5));
        income += Math.round((entry.income ?? 0) * (1 + (level - 1) * 0.4));
        recruitDiscount += entry.bonus?.recruitDiscount ?? 0;
        rewardPercent += entry.bonus?.rewardPercent ?? 0;
        recoverPercent += entry.bonus?.recoverPercent ?? 0;
        bonusXP += entry.bonus?.bonusXP ?? 0;
        attackBonus += (entry.bonus?.attackBonus ?? 0) * level;
        defenseBonus += (entry.bonus?.defenseBonus ?? 0) * level;
        recoverySpeed += entry.bonus?.recoverySpeed ?? 0;
      }

      const layout = town.layoutBonuses?.(state.buildings);
      const researched = new Set(state.town.research);
      if (researched.has("field-notes")) bonusXP += 10;
      if (researched.has("advanced-training")) bonusXP += 15;
      if (researched.has("care")) recoverySpeed += 20;
      if (researched.has("commerce")) recruitDiscount += 5;
      income = Math.round(income * (1 + (researched.has("town-planning") ? 0.1 : 0) + (researched.has("commerce") ? 0.2 : 0)));
      return {
        beds,
        income: income + (layout?.income ?? 0),
        highestLevel: Math.max(...state.roster.map((unit) => unit.level)),
        teamLimit: TEAM_LIMIT,
        wins: state.wins,
        recruitDiscount: Math.min(40, recruitDiscount),
        rewardPercent: Math.min(50, rewardPercent),
        recoverPercent: Math.min(60, recoverPercent),
        bonusXP: Math.min(75, bonusXP),
        healAvailable: recoverPercent > 0,
        layoutIncome: layout?.income ?? 0,
        layoutLinks: layout?.links ?? [],
        expeditionSpeed: layout?.expeditionSpeed ?? 0,
        attackBonus: Math.min(15, attackBonus), defenseBonus: Math.min(15, defenseBonus),
        recoverySpeed: Math.min(60, recoverySpeed),
        townRating: rating().stars, ratingPoints: rating().score, materials: state.town.materials
      };
    }

    function readyTeam() {
      return state.team.filter((uid) => !recoveryStatus(uid).recovering)
        .map((uid) => state.roster.find((unit) => unit.uid === uid));
    }

    function currentTime() {
      return Math.max(state.clockAt, readClock());
    }

    function idleStatus() {
      return { now: currentTime(), nextDayAt: state.nextDayAt, dayLengthMs: TOWN_DAY_MS, expedition: state.expedition };
    }

    function recoveryStatus(uid) {
      const recovery = state.recoveries[uid];
      const remainingMs = recovery ? Math.max(0, recovery.readyAt - currentTime()) : 0;
      return { recovering: remainingMs > 0, remainingMs, readyAt: recovery?.readyAt ?? null };
    }

    function gearStat(unit, key) {
      let total = 0;
      for (const itemUid of Object.values(unit.equipment ?? {})) {
        const item = state.inventory.find((entry) => entry.uid === itemUid);
        total += equipment.byId[item?.id]?.stats[key] ?? 0;
      }
      return total;
    }

    function collectLoot(template) {
      if (!template || state.inventory.filter((item) => item.id === template.id).length >= ITEM_COPIES) return null;
      const nextId = Math.max(0, ...state.inventory.map((entry) => Number(entry.uid.slice(1)))) + 1;
      const item = { uid: `i${nextId}`, id: template.id };
      state.inventory.push(item);
      return item;
    }

    function dismantle(itemUid) {
      settle();
      if (battleIsActive() || state.expedition) return failure("请结束战斗或暂停派遣后整理装备。");
      const item = state.inventory.find((entry) => entry.uid === itemUid);
      if (!item) return failure("找不到这件装备。");
      if (state.roster.some((unit) => Object.values(unit.equipment).includes(itemUid))) return failure("请先卸下正在穿戴的装备。");
      const materials = equipment.byId[item.id].rarity * 2;
      state.inventory = state.inventory.filter((entry) => entry.uid !== itemUid);
      state.town.materials += materials;
      record(`分解「${equipment.byId[item.id].name}」，回收 ${materials} 份材料。`);
      return completed({ materials });
    }

    function equip(uid, itemUid) {
      settle();
      if (battleIsActive() || state.expedition) return failure("请结束当前战斗或暂停派遣后更换装备。");
      const unit = state.roster.find((member) => member.uid === uid);
      const item = state.inventory.find((entry) => entry.uid === itemUid);
      if (!unit || !item) return failure("找不到这位伙伴或这件装备。");
      const wornBy = state.roster.find((member) => Object.values(member.equipment).includes(itemUid));
      if (wornBy && wornBy !== unit) return failure("这件装备正在使用，请先从原伙伴身上卸下。");
      const template = equipment.byId[item.id];
      unit.equipment[template.slot] = itemUid;
      return completed();
    }

    function unequip(uid, slot) {
      settle();
      if (battleIsActive() || state.expedition) return failure("请结束当前战斗或暂停派遣后更换装备。");
      const unit = state.roster.find((member) => member.uid === uid);
      if (!unit || !Object.hasOwn(equipment.slots, slot) || !unit.equipment[slot]) return failure("这个位置没有装备。");
      delete unit.equipment[slot];
      return completed();
    }

    function forecast(route, party, totals) {
      const aligned = party.filter((unit) => speciesOf(unit).types.some((type) => route.recommendedTypes.includes(type))).length;
      const meanLevel = party.length ? party.reduce((total, unit) => total + unit.level, 0) / party.length : 0;
      const levelBonus = Math.max(0, Math.min(5, Math.floor((meanLevel - route.minLevel) / 3)));
      const gearBonus = party.filter((unit) => gearStat(unit, "speed") > 0).length;
      const speedPercent = Math.min(MAX_SPEED_PERCENT, aligned * 5 + levelBonus + gearBonus + totals.expeditionSpeed);
      return {
        speedPercent,
        intervalMs: Math.ceil(route.durationMs * (100 - speedPercent) / 100),
        goldPerRun: Math.round(route.gold * (100 + aligned * 5 + totals.rewardPercent) / 100),
        xpPerRun: Math.round(route.xp * (100 + totals.bonusXP) / 100),
        xpCap: route.xpCap
      };
    }

    function expeditionStatus(routeId) {
      const route = routeById.get(routeId);
      if (!route) return { available: false, reason: "找不到这条派遣路线。" };
      const totals = summary();
      const saved = state.routeProgress[routeId];
      const active = state.expedition?.routeId === routeId ? state.expedition : null;
      const party = readyTeam();
      const projection = active ?? forecast(route, party, totals);
      const prior = routeById.get(route.requiredRouteId);
      const clears = saved?.clears ?? 0;
      const cost = saved ? 0 : route.cost;
      let reason = "";
      if (active) reason = "这条路线正在执行";
      else if (state.expedition) reason = "请先暂停当前派遣";
      else if (battleIsActive()) reason = "请先完成当前战斗";
      else if (prior && (state.routeProgress[prior.id]?.clears ?? 0) < prior.goal) {
        reason = `需先完成「${prior.name}」`;
      } else if (totals.highestLevel < route.minLevel) reason = `伙伴最高等级需达到 Lv.${route.minLevel}`;
      else if (!party.length) reason = "请先派出可行动的伙伴";
      else if (state.gold < cost) reason = `首次派遣需要 ${cost} 金币`;
      const remainingMs = active
        ? Math.max(0, active.nextRewardAt - currentTime())
        : saved ? Math.ceil(saved.remainingMs * projection.intervalMs / saved.intervalMs) : projection.intervalMs;

      return {
        available: !reason, reason, started: Boolean(saved), clears, totalRuns: saved?.totalRuns ?? 0,
        remainingMs, durationMs: route.durationMs, intervalMs: projection.intervalMs,
        nextRewardAt: active?.nextRewardAt ?? null, running: Boolean(active), mastered: clears === route.goal,
        speedPercent: projection.speedPercent, cost, goldPerRun: projection.goldPerRun,
        xpPerRun: projection.xpPerRun, xpCap: projection.xpCap,
        enemy: expeditionEncounter(route, saved?.attempts ?? 0), lastBattle: active?.lastBattle ?? null,
        attempts: saved?.attempts ?? 0, defeats: saved?.defeats ?? 0,
        recoveringUntil: active?.recoveringUntil ?? null
      };
    }

    function startExpedition(routeId) {
      settle();
      const status = expeditionStatus(routeId);
      if (!status.available) return failure(status.reason);
      const route = routeById.get(routeId);
      const party = readyTeam();
      const progress = state.routeProgress[routeId] ?? { started: true, clears: 0, totalRuns: 0 };
      progress.remainingMs = status.remainingMs;
      progress.intervalMs = status.intervalMs;
      state.routeProgress[routeId] = progress;
      state.gold -= status.cost;
      state.expedition = {
        ...forecast(route, party, summary()),
        routeId,
        party: party.map((unit) => unit.uid),
        startedAt: state.clockAt,
        nextRewardAt: state.clockAt + status.remainingMs
      };
      reserveTownLife(party,state.clockAt);
      record(`队伍出发，开始执行「${route.name}」。`);
      return completed({ expedition: state.expedition });
    }

    function pauseExpedition() {
      settle();
      const expedition = state.expedition;
      if (!expedition) return failure("当前没有正在执行的派遣。");
      const progress = state.routeProgress[expedition.routeId];
      progress.remainingMs = Math.min(expedition.intervalMs, Math.max(0, expedition.nextRewardAt - state.clockAt));
      state.expedition = null;
      record(`「${routeById.get(expedition.routeId).name}」已暂停，派遣进度已保留。`);
      return completed();
    }

    function grantXP(unit, experience, cap) {
      const before = experience;
      while (unit.level < cap && experience > 0) {
        const needed = xpToNext(unit.level) - unit.xp;
        const allocated = Math.min(needed, experience);
        unit.xp += allocated;
        experience -= allocated;
        if (allocated === needed) {
          unit.level++;
          unit.xp = 0;
        }
      }
      return before - experience;
    }

    function hashedRoll(number) {
      return (Math.imul(number, 2654435761) >>> 0) / 4294967296;
    }

    function expeditionEncounter(route, attempt) {
      const seed = (ROUTES.indexOf(route) + 1) * 10007 + attempt * 499;
      const region = regions.get(route.regionId);
      const level = Math.max(region.minLevel, Math.min(region.maxLevel, route.minLevel + Math.floor(hashedRoll(seed + 3) * 2)));
      const all = habitatByRegion.get(region.id);
      const suitable = all.filter((species) => MARKET_TIERS[species.tier].minLevel <= level + 1);
      const pool = suitable.length ? suitable : all;
      const wild = pool[Math.floor(hashedRoll(seed + 17) * pool.length)];
      return {id: wild.id, level};
    }

    function randomSequence(seed) {
      return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
    }

    function simulateExpeditionBattle(route, expedition, party, attempt, at) {
      const encounter = expeditionEncounter(route, attempt);
      const battle = {
        regionId: route.regionId, enemy: combatant(encounter), party: party.map(combatant),
        activeUid: party[0].uid, turn: 1, log: [], at, status: "active"
      };
      const chooseActive = () => battle.party.filter((unit) => unit.hp > 0).sort((left, right) => {
        const threat = (unit) => {
          const attack = bestMove(unit, battle.enemy);
          const defense = bestMove(battle.enemy, unit);
          return attack.power * attack.multiplier / Math.max(0.25, defense.multiplier);
        };
        return threat(right) - threat(left);
      })[0];
      let active = chooseActive();
      battle.activeUid = active.uid;
      applyEntry(battle, active, battle.enemy);
      applyEntry(battle, battle.enemy, active);
      log(battle, `遭遇 Lv.${encounter.level} ${speciesOf(battle.enemy).name}，${speciesOf(active).name}出战。`);
      for (let turn = 0; turn < 120 && battle.enemy.hp && active; turn++) {
        const attack = bestMove(active, battle.enemy);
        const counter = bestMove(battle.enemy, active);
        if (stat(active, "speed") >= stat(battle.enemy, "speed")) {
          hit(battle, active, battle.enemy, attack);
          if (battle.enemy.hp && active.hp) hit(battle, battle.enemy, active, counter);
        } else {
          hit(battle, battle.enemy, active, counter);
          if (active.hp) hit(battle, active, battle.enemy, attack);
        }
        statusDamage(battle, active);
        statusDamage(battle, battle.enemy);
        battle.turn++;
        if (battle.enemy.hp && !active.hp) {
          active = chooseActive();
          if (active) {
            battle.activeUid = active.uid;
            applyEntry(battle, active, battle.enemy);
            log(battle, `${speciesOf(active).name}接替出战。`);
          }
        }
      }
      battle.status = battle.enemy.hp === 0 ? "won" : "lost";
      if (battle.status === "lost") {
        for (const unit of battle.party.filter((member) => member.hp > 0)) sendToHospital(battle, unit);
        log(battle, "小队撤回医院，康复后会自动继续派遣。");
      }
      return battle;
    }

    function recoverAt(time, report) {
      for (const [uid, recovery] of Object.entries(state.recoveries)) {
        if (time < recovery.readyAt) continue;
        const unit = state.roster.find((member) => member.uid === uid);
        delete state.recoveries[uid];
        report.recovered.push({uid, id: unit.id});
      }
    }

    function settleExpedition(time, report) {
      const expedition = state.expedition;
      if (!expedition || time < expedition.nextRewardAt) return;
      const route = routeById.get(expedition.routeId);
      const progress = state.routeProgress[route.id];
      progress.attempts ??= 0;
      progress.defeats ??= 0;
      let processed = 0;
      const oldRandomSource = randomSource;
      try {
        while (expedition.nextRewardAt <= time && processed < MAX_IDLE_ATTEMPTS) {
          const at = expedition.nextRewardAt;
          recoverAt(at, report);
          const party = expedition.party.map((uid) => state.roster.find((member) => member.uid === uid))
            .filter((unit) => !state.recoveries[unit.uid]);
          if (!party.length) {
            const readyAt = Math.min(...expedition.party.map((uid) => state.recoveries[uid]?.readyAt ?? at));
            expedition.recoveringUntil = readyAt;
            expedition.nextRewardAt = readyAt + expedition.intervalMs;
            continue;
          }
          expedition.recoveringUntil = null;
          const seed = (ROUTES.indexOf(route) + 1) * 12497 + progress.attempts * 6101;
          randomSource = randomSequence(seed);
          const injuriesBefore = new Set(Object.keys(state.recoveries));
          const battle = simulateExpeditionBattle(route, expedition, party, progress.attempts, at);
          progress.attempts++;
          report.attempts++;
          processed++;
          report.routeId = route.id;
          discover(battle.enemy.id);
          const loot = [];
          let gold = 0;
          let xp = 0;
          if (battle.status === "won") {
            const previousClears = progress.clears;
            progress.totalRuns++;
            progress.clears = Math.min(route.goal, progress.totalRuns);
            state.wins++;
            report.runs++;
            gold = expedition.goldPerRun;
            const gathered = Math.max(1, Math.floor(battle.enemy.level / 10));
            state.town.materials += gathered;
            report.materials += gathered;
            const item = collectLoot(equipment.rollDrop({enemyLevel: battle.enemy.level, regionId: route.regionId,
              oddsRoll: progress.totalRuns === 1 ? 0 : roll(), itemRoll: roll()}));
            if (item) {loot.push(item); report.loot.push(item);}
            for (const checkpoint of route.checkpoints) {
              if (previousClears < checkpoint.clears && progress.clears >= checkpoint.clears) {
                report.checkpoints.push({routeId: route.id, ...checkpoint});
                gold += checkpoint.gold;
                state.town.materials += 2;
                report.materials += 2;
                record(`巡护目标「${checkpoint.label}」达成。`);
              }
            }
            for (const unit of party) {
              const previousLevel = unit.level;
              const awarded = grantXP(unit, expedition.xpPerRun, expedition.xpCap);
              report.xp += awarded;
              xp += awarded;
              if (unit.level > previousLevel) report.levels.push({uid: unit.uid, level: unit.level});
            }
            report.expeditionGold += gold;
          } else {
            progress.defeats++;
            report.defeats++;
          }
          for (const [uid, recovery] of Object.entries(state.recoveries)) {
            if (injuriesBefore.has(uid)) continue;
            report.evacuated.push({uid, id: state.roster.find((member) => member.uid === uid).id, readyAt: recovery.readyAt});
          }
          expedition.lastBattle = {enemy: battle.enemy, party: battle.party, status: battle.status,
            at, turns: battle.turn - 1, log: battle.log.slice(-8), gold, xp, loot};
          expedition.nextRewardAt = at + expedition.intervalMs;
          const patients = expedition.party.map((uid) => state.recoveries[uid]);
          if (patients.every((entry) => entry && entry.readyAt > at)) {
            expedition.recoveringUntil = Math.min(...patients.map((entry) => entry.readyAt));
            if (expedition.recoveringUntil > expedition.nextRewardAt) {
              expedition.nextRewardAt = expedition.recoveringUntil + expedition.intervalMs;
            }
          }
        }
      } finally {
        randomSource = oldRandomSource;
      }
      progress.remainingMs = Math.min(expedition.intervalMs, Math.max(0, expedition.nextRewardAt - time));
      report.pending = expedition.nextRewardAt <= time;
    }

    function setLifePhase(row, phase, activity, line, at, duration) {
      Object.assign(row,{phase,activity,line,nextAt:at+duration});
    }

    function lifeUnit(uid) {
      return state.locals[uid] ?? state.roster.find((unit) => unit.uid === uid);
    }

    function lifeBeds() {
      return state.buildings.flatMap((building) => {
        const entry = catalog.get(building.key);
        const beds = Math.floor((entry.beds ?? 0) * (1 + ((building.level ?? 1) - 1) * 0.5));
        return beds ? [{ ...building,beds }] : [];
      }).sort((a,b) => Number(b.key === "inn") - Number(a.key === "inn"));
    }

    function bedOccupants(rows,bed,except) {
      return Object.entries(rows).filter(([uid,entry]) => uid !== except && !entry.paused
        && ["seeking","sleeping"].includes(entry.phase) && entry.innX === bed.x && entry.innY === bed.y).length;
    }

    function availableBed(uid) {
      return lifeBeds().find((bed) => bedOccupants(state.life,bed,uid) < bed.beds);
    }

    function seekLodging(uid,row,at,complain=true) {
      const bed = availableBed(uid);
      row.innX = bed?.x ?? null;
      row.innY = bed?.y ?? null;
      if (bed) {
        setLifePhase(row,"seeking",bed.key,bed.key === "inn" ? "回旅店睡一觉，明天再出发。" : "终于有张床了，腿都走酸了。",at,12000);
        return true;
      }
      if (complain) {
        const index = (lifeIndex(lifeUnit(uid)) + row.cycle * 3) % NO_BED_LINES.length;
        const line = NO_BED_LINES[index];
        setLifePhase(row,"homeless","square",line,at,27000);
        record(`${speciesOf(lifeUnit(uid)).name}：「${line}」`);
      }
      return false;
    }

    function chooseShop(uid,row,at) {
      const choices = SHOP_ITEMS.flatMap(([key,item,price]) => {
        if (row.gold < price) return [];
        const shop = state.buildings.find((building) => building.key === key);
        return shop ? [{...shop,item,price}] : [];
      });
      const choice = choices[(lifeIndex(lifeUnit(uid)) + row.cycle) % (choices.length || 1)];
      row.shopX = choice?.x ?? null;
      row.shopY = choice?.y ?? null;
      if (choice) setLifePhase(row,"shopping",choice.key,`先去买${choice.item}，这是我自己打怪赚的！`,at,18000);
      else seekLodging(uid,row,at);
    }

    function soloBattle(unit,row,at) {
      const seed = lifeIndex(unit) * 1409 + row.cycle * 229 + unit.id * 617;
      const oldRandomSource = randomSource;
      randomSource = randomSequence(seed);
      try {
        const region = [...world.regions].reverse().find((zone) => zone.minLevel <= unit.level - 2) ?? world.regions[0];
        const level = Math.max(region.minLevel,Math.min(region.maxLevel,unit.level - 2));
        const choices = habitatByRegion.get(region.id);
        const pool = choices.filter((species) => MARKET_TIERS[species.tier].minLevel <= level + 1);
        const wilds = pool.length ? pool : choices;
        const enemy = combatant({id:wilds[Math.floor(roll()*wilds.length)].id,level});
        const ally = combatant(unit);
        ally.hp = Math.max(1,Math.round(ally.maxHp * Math.max(45,row.hpPercent) / 100));
        const battle = {personal:true,at,regionId:region.id,enemy,party:[ally],activeUid:ally.uid,turn:1,log:[]};
        applyEntry(battle,ally,enemy);
        applyEntry(battle,enemy,ally);
        for (let step=0;step<32 && ally.hp && enemy.hp;step++) {
          const faster = stat(ally,"speed") >= stat(enemy,"speed") ? ally : enemy;
          const slower = faster === ally ? enemy : ally;
          hit(battle,faster,slower,bestMove(faster,slower));
          if (faster.hp && slower.hp) hit(battle,slower,faster,bestMove(slower,faster));
          statusDamage(battle,ally);
          statusDamage(battle,enemy);
          battle.turn++;
        }
        const won = !enemy.hp && ally.hp > 0;
        const gold = won ? 10 + Math.min(12,level) : 0;
        const xp = grantXP(unit,won ? 12 + Math.min(24, Math.floor(level * 1.5)) : 3,LEVEL_LIMIT);
        row.hpPercent = Math.max(10,Math.round(100 * ally.hp / ally.maxHp));
        return {enemyId:enemy.id,at,won,gold,xp};
      } finally { randomSource = oldRandomSource; }
    }

    function proceedLife(unit,row,at,report) {
      const uid=unit.uid;
      switch (row.phase) {
        case "idle":
        case "recovering":
          row.cycle++;
          row.innX = row.innY = row.shopX = row.shopY = null;
          setLifePhase(row,"departing","gate","出门活动一下，顺便赚点零花钱。",at,15000);
          break;
        case "departing":
          setLifePhase(row,"away","gate","正在城外和野生宝可梦交手。",at,28000+(lifeIndex(unit)%5)*3500);
          break;
        case "away": {
          const previousLevel=unit.level;
          const fight = soloBattle(unit,row,at);
          row.lastBattle = fight;
          if (unit.level > previousLevel) record(`${speciesOf(unit).name}在镇外历练后升到了 Lv.${unit.level}。`);
          row.gold += fight.gold;
          row.earned += fight.gold;
          if (fight.won) row.wins++;
          const name = world.byId[fight.enemyId].name;
          const line = fight.won ? `打赢了${name}，赚了 ${fight.gold} 金币！` : `没打过${name}，我先回去歇会儿。`;
          setLifePhase(row,"returning","gate",line,at,15000);
          break;
        }
        case "returning":
          chooseShop(uid,row,at);
          break;
        case "shopping": {
          const offer = SHOP_ITEMS.find(([type]) => row.activity === type);
          const shop = offer && state.buildings.some((building) => building.key === offer[0]
            && building.x === row.shopX && building.y === row.shopY);
          if (shop && row.gold >= offer[2]) {
            const [key,item,price] = offer;
            row.gold -= price;
            row.spent += price;
            row.lastPurchase = {shop:key,item,price,at};
            report.commerceGold += price;
            record(`${speciesOf(unit).name}在${catalog.get(key).name}买了${item}，花费 ${price} 金币。`);
          }
          seekLodging(uid,row,at);
          break;
        }
        case "seeking": {
          const bed = lifeBeds().find((building) => building.x === row.innX && building.y === row.innY);
          if (bed) setLifePhase(row,"sleeping",bed.key,"别叫我，梦里还有三盘树果。",at,45000);
          else seekLodging(uid,row,at);
          break;
        }
        case "sleeping":
          row.hpPercent=100;
          row.innX=row.innY=null;
          setLifePhase(row,"idle",null,"睡饱啦，今天又有精神了。",at,24000+lifeIndex(unit)%7*1500);
          break;
        case "homeless":
          if (!seekLodging(uid,row,at,false)) {
            row.hpPercent=Math.min(100,row.hpPercent+25);
            setLifePhase(row,"idle","square","在广场歇了一会儿。下回早点回来抢床！",at,32000+lifeIndex(unit)%8*1500);
          }
          break;
      }
    }

    function townLifeBlocked(unit,time) {
      const injury=state.recoveries[unit.uid];
      const injured=injury?.readyAt > time;
      const assigned=state.expedition?.party.includes(unit.uid)
        || (battleIsActive() && state.battle.party.some((member) => member.uid === unit.uid));
      return injured ? "recovering" : assigned ? "idle" : null;
    }

    function reserveLifeRow(row,phase,at) {
      row.paused=true;
      row.innX=row.innY=row.shopX=row.shopY=null;
      setLifePhase(row,phase,phase === "recovering" ? "clinic" : null,"",at,30000);
    }

    function reserveTownLife(party,at) {
      for (const unit of party) if (state.life[unit.uid]) reserveLifeRow(state.life[unit.uid],"idle",at);
    }

    function settleTownLife(time,report) {
      const candidates=[];
      for (const unit of [...state.roster,...Object.values(state.locals)]) {
        const row=state.life[unit.uid] ?? (state.life[unit.uid]=newLife(unit,time));
        const blocked=townLifeBlocked(unit,time);
        if (blocked) {
          if (!row.paused || row.phase !== blocked) {
            reserveLifeRow(row,blocked,time);
            report.lifeChanges++;
          }
          continue;
        }
        if (row.paused) {
          row.paused=false;
          setLifePhase(row,"idle",null,"",time,30000+lifeIndex(unit)%9*1800);
          report.lifeChanges++;
        }
        candidates.push({unit,row,steps:0});
      }
      for (;;) {
        let next=null;
        for (const candidate of candidates) if (candidate.row.nextAt <= time
          && (!next || candidate.row.nextAt < next.row.nextAt)) next=candidate;
        if (!next) break;
        if (next.steps >= LIFE_STEP_LIMIT) {
          // Bound a long offline catch-up without replaying or paying any discarded timestamps.
          next.row.nextAt=time+30000+lifeIndex(next.unit)%7*1500;
          continue;
        }
        proceedLife(next.unit,next.row,next.row.nextAt,report);
        next.steps++;
        report.lifeChanges++;
      }
    }

    function townLifeStatus() {
      const rows=Object.values(state.life);
      const beds=lifeBeds();
      const capacity=beds.reduce((n,bed) => n+bed.beds,0);
      const occupied=beds.reduce((n,bed) => n+bedOccupants(state.life,bed),0);
      return {beds:capacity,occupied,free:Math.max(0,capacity-occupied),
        away:rows.filter((row) => row.phase==="away").length,
        shoppers:rows.filter((row) => row.phase==="shopping").length,
        homeless:rows.filter((row) => row.phase==="homeless").length,
        earned:rows.reduce((n,row) => n+row.earned,0),spent:rows.reduce((n,row) => n+row.spent,0),
        wins:rows.reduce((n,row) => n+row.wins,0)};
    }

    function settle() {
      refreshSave();
      const fromAt = state.clockAt;
      const time = currentTime();
      state.clockAt = time;
      const report = {
        fromAt, toAt: time, elapsedMs: time - fromAt, days: 0, townGold: 0, runs: 0,
        expeditionGold: 0, gold: 0, xp: 0, routeId: null, checkpoints: [], levels: [], loot: [], recovered: [], attempts: 0, defeats: 0, evacuated: [], pending: false, materials: 0, lifeChanges: 0, commerceGold: 0
      };
      if (time >= state.nextDayAt) {
        report.days = 1 + Math.floor((time - state.nextDayAt) / TOWN_DAY_MS);
        report.townGold = report.days * summary().income;
        state.nextDayAt += report.days * TOWN_DAY_MS;
        state.day += report.days;
        record(`城镇结算 ${report.days} 天收入，共获得 ${report.townGold} 金币。`);
      }
      settleExpedition(time, report);
      if (!report.pending) {
        recoverAt(time, report);
        settleTownLife(time,report);
      }
      report.gold = report.townGold + report.expeditionGold + report.commerceGold;
      state.gold += report.gold;
      if (!(report.days || report.attempts || report.recovered.length || report.lifeChanges)) return { ok: true, report: null };
      return completed({ report });
    }

    function battleIsActive() {
      return state.battle?.status === "active";
    }

    function townOnlyFailure() {
      return failure("请先结束当前探索。");
    }

    function offerFor(id, totals) {
      const { tier, name } = world.byId[id];
      const { price: basePrice, minLevel, level } = MARKET_TIERS[tier];
      const baseWithVariation = basePrice + (id % 5) * 15;
      const price = Math.max(1, Math.round(baseWithVariation * (1 - totals.recruitDiscount / 100)));
      let reason = "";
      if (state.roster.some((unit) => unit.id === id)) reason = `${name}已加入`;
      else if (totals.highestLevel < minLevel) reason = `伙伴最高等级需达到 Lv.${minLevel}`;
      else if (state.gold < price) reason = "金币不足";
      return { id, price, minLevel, level, tier, available: !reason, reason };
    }

    function offers() {
      const totals = summary();
      return rotatingStock.flatMap((stock, index) => {
        const tier = index + 1;
        const count = MARKET_TIERS[tier].count;
        const offset = ((state.day - 1) * count) % stock.length;
        const todaysStock = new Set();
        if (tier === 1 && state.day === 1 && world.starterIds[2]) todaysStock.add(world.starterIds[2]);
        for (let slot = 0; slot < stock.length && todaysStock.size < count; slot++) {
          const id = stock[(offset + slot) % stock.length];
          if (state.day === 1 && world.starterIds.slice(0, 2).includes(id)) continue;
          todaysStock.add(id);
        }
        return Array.from(todaysStock, (id) => offerFor(id, totals));
      });
    }

    function recruit(id) {
      settle();
      if (battleIsActive()) return townOnlyFailure();
      const offer = offers().find((entry) => entry.id === Number(id));
      if (!offer) return failure("今天的招募名单没有这位伙伴。");
      if (!offer.available) return failure(offer.reason);
      const uid = `p${state.roster.length + 1}`;
      const unit = makeUnit(offer.id, uid, offer.level);
      state.gold -= offer.price;
      state.roster.push(unit);
      state.life[uid] = newLife(unit,state.clockAt);
      if (!state.expedition && state.team.length < TEAM_LIMIT) state.team.push(uid);
      discover(offer.id);
      record(`花费 ${offer.price} 金币，招募了 Lv.${unit.level} ${speciesOf(unit).name}。`);
      return completed({ unit });
    }

    function toggleTeam(uid) {
      settle();
      if (battleIsActive()) return townOnlyFailure();
      if (state.expedition) return failure("暂停派遣后即可调整队伍。");
      if (!state.roster.some((unit) => unit.uid === uid)) return failure("没有找到这位伙伴。");
      const index = state.team.indexOf(uid);
      if (index >= 0) {
        state.team.splice(index, 1);
      } else {
        if (state.team.length >= TEAM_LIMIT) return failure(`探索队伍最多有 ${TEAM_LIMIT} 位伙伴。`);
        state.team.push(uid);
      }
      return completed();
    }

    function placeBuilding(key, x, y) {
      settle();
      if (battleIsActive()) return townOnlyFailure();
      const access = constructionStatus(key);
      if (!access.available) return failure(access.reason);
      const entry = catalog.get(key);
      if (!entry || entry.fixed) return failure("这里没有可建造的项目。");
      if (!Number.isInteger(x) || !Number.isInteger(y)) return failure("请选择地图上的格子。");
      const placement = town.canPlace(state.buildings, key, x, y, state.roads);
      if (!placement.ok) return placement;
      if (state.gold < entry.cost) return failure(`建造${entry.name}需要 ${entry.cost} 金币。`);
      state.gold -= entry.cost;
      state.buildings.push({ key, x, y, level: 1 });
      record(`${entry.name}建成了，占地 ${entry.size}×${entry.size} 格。`);
      return completed();
    }

    function advanceDay() {
      settle();
      return failure("每过 20 分钟，城镇会自动结算一天收入。");
    }

    function regionStatus(regionId) {
      if (regionId === DUNGEON_ID) return dungeonStatus();
      const region = regions.get(regionId);
      if (!region) return { available: false, reason: "找不到这个探索区域。" };
      if (summary().highestLevel < region.unlockLevel) {
        return { available: false, reason: `伙伴最高等级需达到 Lv.${region.unlockLevel}` };
      }
      return { available: true, reason: "" };
    }

    function dungeonStatus() {
      const finalRoute = ROUTES.at(-1);
      const { deepest } = state.dungeon;
      const depth = deepest + 1;
      let reason = "";
      if ((state.routeProgress[finalRoute.id]?.clears ?? 0) < finalRoute.goal) reason = "完成远星巡航网后开放";
      else if (summary().highestLevel < 25) reason = "伙伴最高等级需达到 Lv.25";
      return { available: !reason, reason, depth, deepest, enemyLevel: 30 + depth + Math.floor(Math.log2(depth)) };
    }

    function natureFor(unit) {
      return world.natureByKey[unit.natureKey] ?? world.natureByKey.hardy;
    }

    function abilityFor(unit) {
      const abilities = speciesOf(unit).abilities;
      return abilities.find((entry) => entry.key === unit.abilityKey) ?? abilities[0];
    }

    function unitNature(uid) {
      const unit = state.roster.find((entry) => entry.uid === uid);
      return unit ? natureFor(unit) : null;
    }

    function unitAbility(uid) {
      const unit = state.roster.find((entry) => entry.uid === uid);
      return unit ? abilityFor(unit) : null;
    }

    function stat(unit, key) {
      const base = speciesOf(unit).stats[key];
      const nature = natureFor(unit).modifiers[key] ?? 1;
      const gear = gearStat(unit, key);
      const raw = key === "hp" ? Math.floor((2 * base + 15) * unit.level / 100) + unit.level + 10
        : Math.floor((2 * base + 15) * unit.level / 100) + 5;
      const infrastructure = unit.uid ? summary() : null;
      let result = Math.floor(raw * nature) + gear;
      if (key === "attack" || key === "specialAttack") result += infrastructure?.attackBonus ?? 0;
      if (key === "defense" || key === "specialDefense") result += infrastructure?.defenseBonus ?? 0;
      if (key === "speed" && unit.status === "paralyzed") result = Math.max(1, Math.floor(result / 2));
      if (key === "attack" && abilityFor(unit).key === "guts" && unit.status) result = Math.floor(result * 1.5);
      return result;
    }

    function unitStats(uid) {
      const unit = state.roster.find((entry) => entry.uid === uid);
      return unit ? Object.fromEntries(STAT_KEYS.map((key) => [key, stat(unit, key)])) : null;
    }

    function combatant(unit) {
      const maxHp = stat(unit, "hp");
      return { ...unit, hp: maxHp, maxHp, hits: 0, hitsTaken: 0, charged: false,
        status: null, sleepTurns: 0, attackStage: 0, fireBoost: false };
    }

    function applyEntry(battle, unit, opponent) {
      if (abilityFor(unit).key !== "intimidate") return;
      opponent.attackStage = Math.max(-6, (opponent.attackStage ?? 0) - 1);
      log(battle, `${speciesOf(unit).name}的威吓降低了${speciesOf(opponent).name}的攻击。`);
    }

    function roll() {
      return Math.max(0, Math.min(0.999999999, randomSource()));
    }

    function fieldEncounter(region, party) {
      const squadLevel = Math.round(party.reduce((sum, unit) => sum + unit.level, 0) / party.length);
      const low = Math.max(region.minLevel, Math.min(region.maxLevel, squadLevel - 2));
      const high = Math.max(low, Math.min(region.maxLevel, squadLevel + (state.wins ? 2 : 0)));
      const level = low + Math.floor(roll() * (high - low + 1));
      const habitat = habitatByRegion.get(region.id);
      const appropriate = habitat.filter((species) => MARKET_TIERS[species.tier].minLevel <= level + 1);
      const pool = appropriate.length ? appropriate : habitat;
      const wild = pool[Math.floor(roll() * pool.length)];
      return { wild, level, location: region.name };
    }

    function dungeonEncounter() {
      const { depth, enemyLevel } = dungeonStatus();
      const pool = habitatByRegion.get("ruins").filter((species) => species.tier >= 3);
      const wild = pool[(depth - 1) % pool.length];
      return { wild, level: enemyLevel, depth, location: `${DUNGEON_NAME}第 ${depth} 层` };
    }

    function startBattle(regionId) {
      settle();
      if (battleIsActive()) return failure("请先完成当前战斗。");
      if (state.expedition) return failure("暂停挂机派遣后即可手动探索。");
      const access = regionStatus(regionId);
      if (!access.available) return failure(access.reason);
      if (!state.team.length) return failure("请先派出至少一位伙伴。");
      const ready = readyTeam();
      if (!ready.length) return failure("出战伙伴正在医院休养。");
      const { wild, level, depth, location } = regionId === DUNGEON_ID
        ? dungeonEncounter()
        : fieldEncounter(regions.get(regionId), ready);
      if (!wild) return failure("这一带暂时没有可以探索的伙伴。");
      const enemy = combatant({ id: wild.id, level });
      const party = ready.map(combatant);
      state.battle = {
        regionId,
        ...(depth ? { depth } : {}),
        enemy,
        party,
        activeUid: party[0].uid,
        turn: 1,
        log: [`在${location}遇到了 Lv.${enemy.level} ${wild.name}！`, `${speciesOf(party[0]).name}准备出战。`],
        status: "active",
        reward: null,
        healUsed: false
      };
      applyEntry(state.battle, party[0], enemy);
      applyEntry(state.battle, enemy, party[0]);
      discover(wild.id);
      reserveTownLife(ready,state.clockAt);
      return completed({ battle: state.battle });
    }

    function movesFor(unit, target) {
      const species = speciesOf(unit);
      const defenderTypes = speciesOf(target).types;
      const elements = [...new Set(["plain", ...species.types])];
      const moves = elements.map((element) => {
        const entry = MOVES[element];
        const ability = abilityFor(target).key;
        const immune = (element === "earth" && ability === "levitate")
          || (element === "water" && ability === "water-absorb")
          || (element === "electric" && ability === "volt-absorb")
          || (element === "fire" && ability === "flash-fire");
        return { id: element === "plain" ? "strike" : `element:${element}`, element, ...entry,
          multiplier: immune ? 0 : world.multiplier(element, defenderTypes) };
      });
      if (moves.every((move) => move.multiplier === 0)) moves.push({id: "struggle", element: "plain", name: "挣扎", category: "physical", power: 50, contact: true, accuracy: 100, multiplier: 1});
      return moves;
    }

    function battleMoves() {
      if (!battleIsActive()) return [];
      const { party, activeUid, enemy } = state.battle;
      return movesFor(party.find((unit) => unit.uid === activeUid), enemy);
    }

    function log(battle, text) {
      battle.log.push(text);
      if (battle.log.length > 36) battle.log.shift();
    }

    function bestMove(unit, target) {
      return movesFor(unit, target).reduce((best, move) => {
        const expected = (entry) => entry.power * entry.multiplier * entry.accuracy
          * stat(unit, entry.category === "physical" ? "attack" : "specialAttack")
          / Math.max(1, stat(target, entry.category === "physical" ? "defense" : "specialDefense"))
          * (speciesOf(unit).types.includes(entry.element) ? 1.5 : 1);
        return expected(move) > expected(best) ? move : best;
      });
    }

    function battleLocation(battle) {
      return battle.depth ? `${DUNGEON_NAME}第 ${battle.depth} 层` : regions.get(battle.regionId).name;
    }

    function sendToHospital(battle, unit) {
      if (battle.personal || !unit.uid || state.recoveries[unit.uid]) return;
      const baseTime = 60000 + Math.min(90000, unit.level * 1500);
      const totals = summary();
      const hasHospital = state.buildings.some((building) => building.key === "clinic");
      const factor = hasHospital ? Math.max(20, 100 - totals.recoverPercent - totals.recoverySpeed) : 180;
      const wait = Math.max(30000, Math.ceil(baseTime * factor / 100));
      const at = battle.at ?? state.clockAt;
      state.recoveries[unit.uid] = { startedAt: at, readyAt: at + wait };
      log(battle, `${speciesOf(unit).name}返回医院休养，预计 ${Math.ceil(wait / 1000)} 秒后恢复。`);
      record(`${speciesOf(unit).name}已送至医院，预计 ${Math.ceil(wait / 1000)} 秒后返回队伍。`);
    }

    function setStatus(battle, unit, status, source) {
      const types = speciesOf(unit).types;
      if (unit.status || (status === "burned" && types.includes("fire"))
        || (status === "poisoned" && (types.includes("poison") || types.includes("metal")))
        || (status === "paralyzed" && types.includes("electric"))) return;
      unit.status = status;
      unit.sleepTurns = status === "asleep" ? 2 : 0;
      const names = {burned: "灼伤", poisoned: "中毒", paralyzed: "麻痹", asleep: "睡眠"};
      log(battle, `${speciesOf(unit).name}因${source}陷入${names[status]}。`);
    }

    function canAct(battle, unit) {
      if (unit.status === "asleep") {
        if (unit.sleepTurns > 0) {
          unit.sleepTurns--;
          log(battle, `${speciesOf(unit).name}还在睡觉。`);
          return false;
        }
        unit.status = null;
        log(battle, `${speciesOf(unit).name}醒来了。`);
      }
      if (unit.status === "paralyzed" && roll() < 0.25) {
        log(battle, `${speciesOf(unit).name}因麻痹无法行动。`);
        return false;
      }
      return true;
    }

    function hit(battle, attacker, defender, move, guarding = false) {
      if (!canAct(battle, attacker)) return;
      const attackSpecies = speciesOf(attacker);
      const defenseSpecies = speciesOf(defender);
      const attackAbility = abilityFor(attacker).key;
      const defenseAbility = abilityFor(defender).key;
      const prefix = `${attackSpecies.name}使出${move.name}`;
      if (roll() * 100 >= move.accuracy) {
        log(battle, `${prefix}，但没有命中。`);
        return;
      }
      const absorbs = (move.element === "water" && defenseAbility === "water-absorb")
        || (move.element === "electric" && defenseAbility === "volt-absorb");
      if (absorbs) {
        const healing = restore(defender, 25);
        log(battle, `${defenseSpecies.name}以${abilityFor(defender).name}吸收招式，恢复 ${healing} HP。`);
        return;
      }
      if (move.element === "fire" && defenseAbility === "flash-fire") {
        defender.fireBoost = true;
        log(battle, `${defenseSpecies.name}的引火吸收了火焰。`);
        return;
      }
      if (move.multiplier === 0 || (move.element === "earth" && defenseAbility === "levitate")) {
        log(battle, `${prefix}，${defenseSpecies.name}免疫了。`);
        return;
      }
      const physical = move.category === "physical";
      const attackKey = physical ? "attack" : "specialAttack";
      const defenseKey = physical ? "defense" : "specialDefense";
      const stage = attacker.attackStage ?? 0;
      const stageMultiplier = physical ? (stage >= 0 ? (2 + stage) / 2 : 2 / (2 - stage)) : 1;
      const ratio = stat(attacker, attackKey) * stageMultiplier / Math.max(1, stat(defender, defenseKey));
      let damage = ((2 * attacker.level / 5 + 2) * move.power * ratio / 50 + 2) * move.multiplier;
      const effects = [];
      const sameType = attackSpecies.types.includes(move.element) && move.id !== "struggle";
      if (sameType) damage *= attackAbility === "adaptability" ? 2 : 1.5;
      const lowHealthTypes = {overgrow: "grass", blaze: "fire", torrent: "water", swarm: "bug"};
      if (attacker.hp * 3 <= attacker.maxHp && lowHealthTypes[attackAbility] === move.element) {
        damage *= 1.5;
        effects.push(abilityFor(attacker).name);
      }
      if (attackAbility === "technician" && move.power <= 60) damage *= 1.5;
      if (attacker.fireBoost && move.element === "fire") damage *= 1.5;
      if (defenseAbility === "thick-fat" && ["fire", "ice"].includes(move.element)) damage *= 0.5;
      if (physical && attacker.status === "burned" && attackAbility !== "guts") damage *= 0.5;
      if (attacker.charged) {
        damage *= 1.3;
        attacker.charged = false;
        effects.push("蓄力");
      }
      if (guarding) damage *= 0.42;
      damage = Math.max(1, Math.floor(damage * (0.85 + roll() * 0.15)));
      if (defenseAbility === "sturdy" && defender.hp === defender.maxHp && damage >= defender.hp) {
        damage = defender.hp - 1;
        effects.push("结实");
      }
      damage = Math.min(defender.hp, damage);
      attacker.hits++;
      defender.hitsTaken++;
      defender.hp -= damage;
      const matchup = move.multiplier === 1 ? "" : `，属性倍率 ×${move.multiplier}`;
      const triggered = effects.length ? `（${effects.join("、")}）` : "";
      log(battle, `${prefix}，造成 ${damage} 伤害${matchup}${triggered}。`);
      if (move.contact && roll() < 0.3) {
        const contactStatuses = { static: "paralyzed", "flame-body": "burned", "poison-point": "poisoned" };
        const effect = contactStatuses[defenseAbility] ?? (defenseAbility === "effect-spore" ? ["poisoned", "paralyzed", "asleep"][Math.floor(roll() * 3)] : null);
        if (effect) setStatus(battle, attacker, effect, abilityFor(defender).name);
      }
      if (!defender.hp) {
        log(battle, `${defenseSpecies.name}失去了战斗能力。`);
        sendToHospital(battle, defender);
      }
      if (move.id === "struggle" && attacker.hp > 0) {
        attacker.hp = Math.max(0, attacker.hp - Math.max(1, Math.floor(attacker.maxHp / 4)));
        if (!attacker.hp) sendToHospital(battle, attacker);
      }
    }

    function statusDamage(battle, unit) {
      if (!unit.hp || !["burned", "poisoned"].includes(unit.status)) return;
      const amount = Math.max(1, Math.floor(unit.maxHp / (unit.status === "burned" ? 16 : 8)));
      unit.hp = Math.max(0, unit.hp - amount);
      log(battle, `${speciesOf(unit).name}受到 ${amount} 点异常状态伤害。`);
      if (!unit.hp) sendToHospital(battle, unit);
    }

    function restore(unit, percent) {
      const healing = Math.min(unit.maxHp - unit.hp, Math.max(1, Math.round(unit.maxHp * percent / 100)));
      unit.hp += healing;
      return healing;
    }

    function finishTurn(battle) {
      const current = battle.party.find((unit) => unit.uid === battle.activeUid);
      statusDamage(battle, current);
      statusDamage(battle, battle.enemy);
      if (!battle.enemy.hp) {
        winBattle(battle);
        return;
      }

      let active = battle.party.find((unit) => unit.uid === battle.activeUid);
      if (!active.hp) {
        active = battle.party.find((unit) => unit.hp);
        if (!active) {
          battle.activeUid = null;
          battle.status = "lost";
          log(battle, "探险队返回城镇休整。");
          record(`探索${battleLocation(battle)}失利，队伍已返回城镇。`);
          return;
        }
        battle.activeUid = active.uid;
        applyEntry(battle, active, battle.enemy);
        log(battle, `${speciesOf(active).name}接替上场。`);
      }

      battle.turn++;
    }

    function winBattle(battle) {
      const totals = summary();
      const wild = speciesOf(battle.enemy);
      const depth = battle.depth ?? 0;
      const dungeonGold = depth ? 90 + depth * 17 : 0;
      const dungeonXP = depth ? 138 + depth * 8 : 0;
      const gold = Math.round((44 + battle.enemy.level * 12 + wild.tier * 8 + dungeonGold) * (1 + totals.rewardPercent / 100));
      const xp = Math.round((21 + battle.enemy.level * 6 + wild.tier * 4 + dungeonXP) * (1 + totals.bonusXP / 100));
      const levels = [];
      const template = equipment.rollDrop({
        enemyLevel: battle.enemy.level,
        regionId: battle.regionId,
        oddsRoll: state.wins === 0 || (depth && depth % 4 === 0) ? 0 : roll(),
        itemRoll: roll(),
        depth
      });
      const item = collectLoot(template);
      state.gold += gold;
      state.wins++;
      const materials = Math.max(1, Math.floor(battle.enemy.level / 8)) + (depth ? 1 : 0);
      state.town.materials += materials;
      if (depth) state.dungeon.deepest = depth;

      for (const participant of battle.party) {
        const unit = state.roster.find((member) => member.uid === participant.uid);
        const previousLevel = unit.level;
        grantXP(unit, xp, depth ? Infinity : LEVEL_LIMIT);
        if (unit.level > previousLevel) {
          levels.push({ uid: unit.uid, level: unit.level });
          log(battle, `${speciesOf(unit).name}升到了 Lv.${unit.level}！`);
        }
      }

      battle.status = "won";
      battle.reward = { gold, xp, levels, materials, loot: item ? [item] : [] };
      log(battle, `战斗胜利，获得 ${gold} 金币，出战经验奖励 ${xp}。`);
      if (item) log(battle, `获得装备「${template.name}」。`);
      record(`在${battleLocation(battle)}击败 Lv.${battle.enemy.level} ${wild.name}，获得 ${gold} 金币${item ? `和「${template.name}」` : ""}。`);
    }

    function battleAction(action = {}) {
      settle();
      if (!battleIsActive()) return failure("当前没有进行中的战斗。");
      const battle = state.battle;
      const active = battle.party.find((unit) => unit.uid === battle.activeUid);
      const enemy = battle.enemy;

      switch (action.type) {
        case "attack": {
          const moves = movesFor(active, enemy);
          const move = action.moveId
            ? moves.find((entry) => entry.id === action.moveId)
            : moves.find((entry) => entry.id === `element:${action.element}`)
              ?? moves.find((entry) => entry.element === action.element);
          if (!move) return failure("这位伙伴还不会这个招式。");
          const retaliation = bestMove(enemy, active);
          if (stat(active, "speed") >= stat(enemy, "speed")) {
            hit(battle, active, enemy, move);
            if (enemy.hp) hit(battle, enemy, active, retaliation);
          } else {
            hit(battle, enemy, active, retaliation);
            if (active.hp) hit(battle, active, enemy, move);
          }
          break;
        }
        case "guard":
          active.charged = true;
          log(battle, `${speciesOf(active).name}进入防御姿态，为下一击蓄力。`);
          hit(battle, enemy, active, bestMove(enemy, active), true);
          break;
        case "heal": {
          const { recoverPercent } = summary();
          if (!recoverPercent) return failure("建好医务所后即可携带补给。");
          if (battle.healUsed) return failure("本次探索的补给已用完。");
          if (active.hp === active.maxHp) return failure("当前伙伴的体力已满。");
          battle.healUsed = true;
          const healing = restore(active, recoverPercent);
          log(battle, `医务所补给为${speciesOf(active).name}恢复了 ${healing} HP。`);
          return completed({ battle });
        }
        case "switch": {
          const next = battle.party.find((unit) => unit.uid === action.uid);
          if (!next || !next.hp || next === active) return failure("请选择一位可接替上场的伙伴。");
          battle.activeUid = next.uid;
          applyEntry(battle, next, enemy);
          log(battle, `${speciesOf(next).name}接替${speciesOf(active).name}出战。`);
          hit(battle, enemy, next, bestMove(enemy, next));
          break;
        }
        case "retreat":
          battle.status = "retreated";
          log(battle, "探险队撤回了城镇。");
          record(`队伍从${battleLocation(battle)}撤回了城镇。`);
          return completed({ battle });
        default:
          return failure("请选择一个战斗行动。");
      }

      finishTurn(battle);
      return completed({ battle });
    }

    function closeBattle() {
      settle();
      if (battleIsActive()) return failure("请先完成战斗或撤回城镇。");
      state.battle = null;
      return completed();
    }

    function reset() {
      state = newState();
      return completed();
    }

    return {
      get state() { return state; },
      summary,
      townStatus, claimGoal, researchList, research, buildingStatus, upgradeBuilding,
      constructionStatus, craftingList, craft, demolitionStatus, demolishBuilding,
      roadCost:ROAD_COST, placeRoad, removeRoad, townLifeStatus,
      unitNature, unitAbility, unitStats,
      settle,
      idleStatus,
      expeditionStatus,
      startExpedition,
      pauseExpedition,
      recoveryStatus,
      equip,
      unequip,
      dismantle,
      dungeonStatus,
      offers,
      recruit,
      toggleTeam,
      placeBuilding,
      advanceDay,
      regionStatus,
      startBattle,
      battleMoves,
      battleAction,
      closeBattle,
      xpToNext,
      reset
    };
  }

  globalThis.MossGame = Object.freeze({ createGame, SAVE_KEY, LEVEL_LIMIT });
})();
