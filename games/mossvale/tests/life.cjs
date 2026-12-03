"use strict";

const assert=require("node:assert/strict");
const path=require("node:path");
global.window=globalThis;
for (const name of ["pokemon-data","world","residents","town","expeditions","equipment","engine"]) {
  require(path.join(__dirname,"..","dist",name+".js"));
}
const START=2000000000000;
function harness() {
  let time=START, raw;
  const storage={getItem:key=>key===MossGame.SAVE_KEY ? raw : null,setItem(_key,data){raw=data;}};
  const open=()=>MossGame.createGame({storage,now:()=>time,rng:()=>0.43});
  let game=open();
  return {
    get game(){return game;},
    get time(){return time;},
    at(at){time=at;return game.settle();},
    reload(data){if(data) raw=JSON.stringify(data);game=open();return game;},
  };
}

const old=harness();
assert.ok(old.game.startExpedition("brook-watch").ok);
const legacy=structuredClone(old.game.state);
const recoverAt=START+48000;
legacy.recoveries.p1={startedAt:START,readyAt:recoverAt};
delete legacy.life;
delete legacy.locals;
delete legacy.roads;
old.reload(legacy);
assert.equal(old.game.state.gold,legacy.gold);
assert.deepEqual(old.game.state.recoveries,legacy.recoveries);
assert.deepEqual(old.game.state.expedition,legacy.expedition);
assert.deepEqual(old.game.state.roster,legacy.roster);
assert.equal(Object.keys(old.game.state.locals).length,7);
assert.deepEqual(old.game.state.roads,[]);
const oldReport=old.at(START+50000).report;
assert.ok(oldReport.recovered.some(row=>row.uid==="p1"));
assert.equal(old.game.state.expedition.routeId,"brook-watch");
assert.equal(old.game.state.life.p1.paused,true);

const h=harness();
const life=()=>h.game.state.life;
const goldStart=h.game.state.gold;
let shopGold=0, seenAway=false, seenReturn=false, seenSleep=false, seenLocal=false;
for(let tick=START+2000;tick<=START+600000;tick+=2000) {
  const report=h.at(tick).report;
  shopGold+=report?.commerceGold??0;
  seenAway ||= life().p1.phase==="away";
  seenReturn ||= life().p1.phase==="returning" && Boolean(life().p1.lastBattle);
  seenSleep ||= life().p1.phase==="sleeping" && h.game.townLifeStatus().occupied>0;
  seenLocal ||= Object.keys(h.game.state.locals).some(uid=>life()[uid]?.lastBattle);
}
assert.ok(seenAway && seenReturn && seenSleep && seenLocal);
assert.ok(shopGold>0);
assert.equal(h.game.state.gold-goldStart,shopGold);
assert.equal(Object.values(life()).reduce((sum,row)=>sum+row.spent,0),shopGold);
assert.ok(h.game.state.roster.some(unit=>unit.xp>0 || unit.level>3));
assert.ok(Object.values(h.game.state.locals).some(unit=>unit.xp>0 || life()[unit.uid].lastBattle?.xp>0));
for (const row of Object.values(life())) assert.equal(row.gold,row.earned-row.spent);
const snapshot=structuredClone(h.game.state);
h.reload();
assert.equal(h.game.settle().report,null);
assert.equal(h.game.state.gold,snapshot.gold);
for (const uid of Object.keys(snapshot.life)) {
 assert.equal(life()[uid].nextAt,snapshot.life[uid].nextAt);
 assert.equal(life()[uid].gold,snapshot.life[uid].gold);
}
const far=h.at(h.time+7*24*60*60*1000).report;
assert.ok(far.lifeChanges<=32*Object.keys(life()).length);
assert.equal(h.game.settle().report,null);

const stepped=harness(), skipped=harness();
const horizon=START+360000;
for(let t=START+1000;t<=horizon;t+=1000) stepped.at(t);
skipped.at(horizon);
assert.equal(skipped.game.state.gold,stepped.game.state.gold);
assert.deepEqual(skipped.game.townLifeStatus(),stepped.game.townLifeStatus());
assert.deepEqual(skipped.game.state.life,stepped.game.state.life);

const priority=harness();
priority.at(START+76000);
assert.equal(priority.game.state.life.p1.phase,"away");
assert.ok(priority.game.startBattle("meadow").ok);
assert.equal(priority.game.state.life.p1.paused,true);
assert.notEqual(priority.game.state.life.p1.phase,"away");
assert.ok(priority.game.battleAction({type:"retreat"}).ok);
assert.ok(priority.game.closeBattle().ok);
assert.equal(priority.game.state.life.p1.paused,false);

const space=harness();
const lastDorm=space.game.state.buildings.find(building=>building.key==="dorm");
assert.equal(space.game.demolitionStatus(9,4).available,false);
const refund=space.game.demolitionStatus(lastDorm.x,lastDorm.y).refund;
assert.equal(refund,88);
assert.equal(space.game.demolishBuilding(lastDorm.x,lastDorm.y).refund,refund);
assert.ok(space.game.recruit(4).ok,"Recruitment no longer requires a spare bed");
const waiting=structuredClone(space.game.state);
for (const uid of ["p1","p2","p3"]) Object.assign(waiting.life[uid],{phase:"returning",activity:"gate",nextAt:START+1000});
space.reload(waiting);
space.at(START+1000);
assert.equal(space.game.townLifeStatus().occupied,2);
assert.equal(space.game.townLifeStatus().homeless,1);
const stranded=Object.entries(space.game.state.life).find(([,row])=>row.phase==="homeless")?.[0];
assert.ok(stranded && /床|睡外面|枕头|旅店/.test(space.game.state.life[stranded].line));

if (MossTown.canPlaceRoad) {
  let cell=null;
  for(let y=0;y<MossTown.H && !cell;y++) for(let x=0;x<MossTown.W && !cell;x++) {
    if(MossTown.canPlaceRoad(space.game.state.roads,space.game.state.buildings,x,y).ok) cell={x,y};
  }
  assert.ok(cell);
  assert.equal(space.game.placeRoad(cell.x,cell.y).cost,6);
  assert.equal(space.game.placeRoad(cell.x,cell.y).ok,false);
  space.reload();
  assert.deepEqual(space.game.state.roads,[cell]);
  assert.equal(space.game.removeRoad(cell.x,cell.y).ok,true);
}
if (MossTown.CATALOG.some(asset=>asset.key==="inn")) {
  let spot=null;
  for(let y=0;y<MossTown.H && !spot;y++) for(let x=0;x<MossTown.W && !spot;x++) {
    if(MossTown.canPlace(space.game.state.buildings,"inn",x,y,space.game.state.roads).ok) spot={x,y};
  }
  assert.ok(spot);
  assert.ok(space.game.placeBuilding("inn",spot.x,spot.y).ok);
  space.at(space.game.state.life[stranded].nextAt);
  assert.equal(space.game.state.life[stranded].activity,"inn");
  assert.ok(["seeking","sleeping"].includes(space.game.state.life[stranded].phase));
}

console.log(JSON.stringify({passed:true,shopGold,namedResidents:7,migratedExpeditionAndRecovery:true,
  lowCapacityComplaints:true,deduplicatedReload:true,boundedCatchup:true}));
