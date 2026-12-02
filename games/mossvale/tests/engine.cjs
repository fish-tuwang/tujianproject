'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

global.window = globalThis;
for (const moduleName of ['pokemon-data', 'world', 'town', 'expeditions', 'equipment', 'engine']) {
  require(path.join(__dirname, '..', 'dist', moduleName + '.js'));
}

function createHarness(seed = 42) {
  let time = 2000000000000;
  const memory = new Map();
  const storage = {getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value)};
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let game = MossGame.createGame({storage, now: () => time, rng: random});
  return {
    get game() {return game;},
    get time() {return time;},
    memory,
    advance(milliseconds) {time += milliseconds; return game.settle();},
    at(next) {time = next; return game.settle();},
    reload() {game = MossGame.createGame({storage, now: () => time, rng: random}); return game;}
  };
}

function scoreMove(game, move, active, enemy) {
  const attacker = game.unitStats(active.uid);
  const target = MossWorld.byId[enemy.id];
  const stat = move.category === 'physical' ? attacker.attack : attacker.specialAttack;
  const defense = target.stats[move.category === 'physical' ? 'defense' : 'specialDefense'];
  const stab = MossWorld.byId[active.id].types.includes(move.element) ? 1.5 : 1;
  return stat * move.power * move.multiplier * move.accuracy * stab / Math.max(1, defense);
}

function fight(game) {
  for (let turns = 0; turns < 150 && game.state.battle.status === 'active'; turns++) {
    const battle = game.state.battle;
    const active = battle.party.find(unit => unit.uid === battle.activeUid);
    const choices = game.battleMoves().sort((a, b) => scoreMove(game, b, active, battle.enemy) - scoreMove(game, a, active, battle.enemy));
    assert.ok(game.battleAction({type: 'attack', moveId: choices[0].id}).ok);
  }
  assert.notEqual(game.state.battle.status, 'active');
  return game.state.battle;
}

function equipBest(game) {
  for (const unit of game.state.roster.filter(member => game.state.team.includes(member.uid))) {
    for (const slot of Object.keys(MossEquipment.slots)) {
      const worn = new Set(game.state.roster.flatMap(member => Object.values(member.equipment)));
      const options = game.state.inventory.filter(item => MossEquipment.byId[item.id].slot === slot && !worn.has(item.uid));
      const value = item => Object.values(MossEquipment.byId[item.id].stats).reduce((sum, stat) => sum + stat, 0);
      options.sort((a, b) => value(b) - value(a));
      if (options[0]) assert.ok(game.equip(unit.uid, options[0].uid).ok);
    }
  }
}

function loadoutSnapshot(game) {
  return {gold: game.state.gold, wins: game.state.wins, roster: game.state.roster,
    routes: game.state.routeProgress, inventory: game.state.inventory,
    recoveries: game.state.recoveries, battle: game.state.expedition.lastBattle,
    nextRewardAt: game.state.expedition.nextRewardAt, materials: game.state.town.materials};
}

// Actual local catalog semantics and individual natures drive the existing entry points.
assert.equal(MossWorld.species.length, 151);
assert.equal(MossWorld.byId[1].name, '妙蛙种子');
assert.equal(MossWorld.byId[151].name, '梦幻');
assert.deepEqual(MossWorld.byId[6].types, ['fire', 'wind']);
assert.equal(MossWorld.multiplier('electric', ['earth']), 0);
assert.equal(MossWorld.multiplier('water', ['earth', 'stone']), 4);
assert.equal(MossWorld.multiplier('plain', ['ghost']), 0);
assert.equal(MossWorld.natures.length, 25);
const basics = createHarness();
assert.equal(basics.game.unitAbility('p1').key, 'overgrow');
assert.equal(Object.keys(basics.game.unitStats('p1')).length, 6);
const originalNature = basics.game.unitNature('p1');
basics.game.state.roster[0].natureKey = 'modest';
assert.equal(basics.game.unitNature('p1').name, MossWorld.natureByKey.modest.name);
assert.notDeepEqual(originalNature.modifiers, basics.game.unitNature('p1').modifiers);

// Manual combat awards one result, loot is equippable, invalid placement is atomic.
const manual = createHarness(12);
const beforeInvalid = manual.game.state.gold;
assert.equal(manual.game.placeBuilding('farm', 9, 4).ok, false);
assert.equal(manual.game.state.gold, beforeInvalid);
assert.ok(manual.game.recruit(4).ok);
assert.ok(manual.game.startBattle('meadow').ok);
let result = fight(manual.game);
assert.equal(result.status, 'won');
assert.equal(result.reward.loot.length, 1);
assert.ok(manual.game.state.roster.some(unit => unit.xp > 0 || unit.level > 3));
const once = manual.game.state.gold;
assert.equal(manual.game.battleAction({type: 'attack', moveId: 'strike'}).ok, false);
assert.equal(manual.game.state.gold, once);
assert.ok(manual.game.closeBattle().ok);
const loot = result.reward.loot[0];
const armorStats = manual.game.unitStats('p1');
assert.ok(manual.game.equip('p1', loot.uid).ok);
assert.notDeepEqual(manual.game.unitStats('p1'), armorStats);
assert.equal(manual.game.equip('p2', loot.uid).ok, false);
assert.ok(manual.game.unequip('p1', MossEquipment.byId[loot.id].slot).ok);
assert.ok(manual.game.equip('p2', loot.uid).ok);
assert.ok(manual.game.claimGoal('first-win').ok);
assert.equal(manual.game.claimGoal('first-win').ok, false);

// Identical deterministic encounter seeds produce the same hourly offline and foreground state.
const online = createHarness();
const offline = createHarness();
for (const fixture of [online, offline]) {
  assert.ok(fixture.game.recruit(4).ok);
  assert.ok(fixture.game.startExpedition('brook-watch').ok);
}
const endTime = online.time + 60 * 60 * 1000;
while (online.time + 17000 < endTime) online.advance(17000);
online.at(endTime);
offline.at(endTime);
assert.deepEqual(loadoutSnapshot(online.game), loadoutSnapshot(offline.game));
const payoutGold = offline.game.state.gold;
assert.equal(offline.game.settle().report, null);
offline.reload();
assert.equal(offline.game.state.gold, payoutGold);
assert.equal(offline.game.settle().report, null);
offline.at(offline.time - 60000);
assert.equal(offline.game.state.gold, payoutGold);
assert.ok(offline.game.state.expedition.lastBattle.log.length > 0);
assert.ok(offline.game.pauseExpedition().ok);
const paid = offline.game.state.gold;
assert.ok(offline.game.startExpedition('brook-watch').ok);
assert.equal(offline.game.state.gold, paid);

// Week-long backlogs are processed in bounded batches without changing event ordering.
const frequent = createHarness();
const weekOffline = createHarness();
for (const fixture of [frequent, weekOffline]) {
  assert.ok(fixture.game.recruit(4).ok);
  assert.ok(fixture.game.startExpedition('brook-watch').ok);
}
const weekEnd = frequent.time + 7 * 24 * 60 * 60 * 1000;
while (frequent.time < weekEnd) frequent.at(Math.min(weekEnd, frequent.time + 60 * 60 * 1000));
let weekReport = weekOffline.at(weekEnd).report;
let catchupBatches = 1;
while (weekReport?.pending && catchupBatches < 10) {
  weekReport = weekOffline.game.settle().report;
  catchupBatches++;
}
assert.ok(catchupBatches > 1 && catchupBatches < 10);
assert.deepEqual(loadoutSnapshot(frequent.game), loadoutSnapshot(weekOffline.game));

// A weak, ill-equipped solo party really loses, goes to the hospital, and resumes after recovery.
const medical = createHarness();
medical.game.state.roster[0].level = 1;
assert.ok(medical.game.toggleTeam('p2').ok);
assert.ok(medical.game.startExpedition('brook-watch').ok);
let hospitalSeen = false;
let recoverySeen = false;
let totalAttempts = 0;
for (let step = 0; step < 100; step++) {
  const report = medical.advance(20000).report;
  totalAttempts += report?.attempts ?? 0;
  if (Object.keys(medical.game.state.recoveries).length) {
    hospitalSeen = true;
    assert.equal(medical.game.recoveryStatus('p1').recovering, true);
  }
  if (report?.recovered.length) recoverySeen = true;
}
assert.ok(hospitalSeen && recoverySeen);
assert.ok(totalAttempts > 3);
assert.ok(medical.game.expeditionStatus('brook-watch').defeats > 0);
medical.reload();
assert.ok(medical.game.state.expedition);

// Economic legacy migration preserves old saves while avoiding unrelated creature-ID reinterpretation.
const migration = createHarness();
const old = JSON.parse(JSON.stringify(migration.game.state));
old.version = 2;
old.gold = 4321;
old.roster[0].id = 151;
migration.memory.delete(MossGame.SAVE_KEY);
migration.memory.set('mossvale.save.v2', JSON.stringify(old));
migration.reload();
assert.equal(migration.game.state.gold, 4321);
assert.equal(migration.game.state.roster[0].id, 1);
assert.ok(migration.memory.has('mossvale.save.v2'));
assert.equal(migration.game.state.expedition, null);

// A complete authored campaign is reachable by normal idle/recruit/equip actions.
const campaign = createHarness();
assert.ok(campaign.game.recruit(4).ok);
const campaignStart = campaign.time;
for (const route of MossExpeditions.ROUTES) {
  const access = campaign.game.expeditionStatus(route.id);
  assert.ok(access.available, route.id + ': ' + access.reason);
  assert.ok(campaign.game.startExpedition(route.id).ok);
  let rounds = 0;
  while (!campaign.game.expeditionStatus(route.id).mastered && rounds < 20) {
    campaign.advance(campaign.game.expeditionStatus(route.id).intervalMs * route.goal);
    rounds++;
  }
  assert.ok(campaign.game.expeditionStatus(route.id).mastered, route.id);
  assert.ok(campaign.game.pauseExpedition().ok);
  equipBest(campaign.game);
}
const elapsedHours = (campaign.time - campaignStart) / 3600000;
assert.ok(elapsedHours >= 200);
assert.ok(MossExpeditions.MIN_CAMPAIGN_MS >= 200 * 3600000);
assert.ok(campaign.game.dungeonStatus().available);

// Township goals, upgrade gates, materials, research, and crafting are functional state transitions.
for (const goal of campaign.game.townStatus().goals.filter(goal => goal.complete && !goal.claimed)) {
  assert.ok(campaign.game.claimGoal(goal.id).ok);
}
const searchLot = key => {
  for (let y = 0; y < MossTown.H; y++) for (let x = 0; x < MossTown.W; x++) {
    if (MossTown.canPlace(campaign.game.state.buildings, key, x, y).ok) return [x, y];
  }
};
for (const key of ['research', 'workshop']) {
  if (!campaign.game.state.buildings.some(building => building.key === key)) {
    const lot = searchLot(key);
    assert.ok(lot, key);
    assert.ok(campaign.game.placeBuilding(key, ...lot).ok);
  }
}
for (const id of ['field-notes','town-planning','crafting','care']) assert.ok(campaign.game.research(id).ok, id);
const house = campaign.game.state.buildings.find(building => building.key === 'dorm');
const housingBefore = campaign.game.summary().beds;
assert.ok(campaign.game.upgradeBuilding(house.x, house.y).ok);
assert.equal(campaign.game.buildingStatus(house.x, house.y).level, 2);
assert.ok(campaign.game.summary().beds > housingBefore);
const wornItems = new Set(campaign.game.state.roster.flatMap(unit => Object.values(unit.equipment)));
const surplus = campaign.game.state.inventory.find(item => !wornItems.has(item.uid) && !MossEquipment.byId[item.id].minDepth);
assert.ok(surplus);
assert.ok(campaign.game.dismantle(surplus.uid).ok);
const recipe = campaign.game.craftingList().find(item => item.available);
assert.ok(recipe);
const itemsBefore = campaign.game.state.inventory.length;
assert.ok(campaign.game.craft(recipe.id).ok);
assert.equal(campaign.game.state.inventory.length, itemsBefore + 1);

// Endless dungeon state and unbounded player leveling continue beyond the normal level cap.
let depthWins = 0;
for (let tries = 0; tries < 120 && depthWins < 20; tries++) {
  const ready = Math.max(campaign.time, ...Object.values(campaign.game.state.recoveries).map(entry => entry.readyAt));
  campaign.at(ready);
  assert.ok(campaign.game.startBattle('dungeon').ok);
  const fightResult = fight(campaign.game);
  if (fightResult.status === 'won') depthWins++;
  assert.ok(campaign.game.closeBattle().ok);
}
assert.ok(depthWins >= 10);
assert.ok(campaign.game.state.roster.some(unit => unit.level > 30));
const beforeReload = campaign.game.dungeonStatus();
campaign.reload();
assert.deepEqual(campaign.game.dungeonStatus(), beforeReload);
console.log(JSON.stringify({passed:true, campaignHours: Number(elapsedHours.toFixed(2)), routes:MossExpeditions.ROUTES.length,
  automaticBattleParity:true, hospitalRecovery:true, dungeonDepth:beforeReload.deepest,
  highestLevel:campaign.game.summary().highestLevel, equipment:MossEquipment.catalog.length}));
