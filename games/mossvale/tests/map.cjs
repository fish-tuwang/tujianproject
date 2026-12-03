'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const context={};
context.window=context;
context.MossResidents={profiles:[]};
vm.createContext(context);
const source=fs.readFileSync(path.resolve(__dirname,'../dist/town.js'),'utf8').replace(
  '  window.MossTown=', '  window.mapTest={walkingSpace,walkBetween,planWalk,footprints,footprintDepth,plansFor,currentActors};\n  window.MossTown=');
vm.runInContext(source,context);
const town=context.MossTown;
const {walkingSpace,walkBetween,planWalk,footprints,footprintDepth,plansFor,currentActors}=context.mapTest;
const cell=(x,y)=>({x,y});
const key=({x,y})=>y*town.W+x;

assert.deepEqual([town.W,town.H],[38,26]);
assert.deepEqual([town.WIDTH,town.HEIGHT],[960,580]);
assert.equal(town.terrainAt(20,9),'bridge');
assert.equal(town.terrainAt(20,20),'bridge');
assert.equal(town.terrainAt(33,16),'grass');
assert.ok(town.canPlace([], 'inn', 33,16).ok);
assert.equal(town.CATALOG.find(i=>i.key==='inn').beds,4);
assert.equal(town.canPlaceRoad([],[],20,7).ok,false);
assert.equal(town.canPlaceRoad([],[],20,9).ok,false);
assert.equal(town.canPlaceRoad([],town.initialBuildings,9,4).ok,false);
assert.equal(town.canPlaceRoad([],[],33,16).ok,true);
assert.equal(town.canPlaceRoad([cell(33,16)],[],33,16).ok,false);
assert.equal(town.canPlace([], 'inn', 33,16,[cell(34,17)]).ok,false);

const start=cell(5,5), reachable=cell(6,5), end=cell(8,5);
const split=new Set([start,reachable,end].map(key));
const prefer=new Set();
const route=(a,b)=>walkBetween(a,b,split,prefer);
assert.equal(route(start,end).length,0);
const plan=planWalk([{cell:start},{cell:end},{cell:reachable}], route);
assert.ok(plan.legs.every(l=>key(l.from)!==key(end)&&key(l.to)!==key(end)));
for(let i=0;i<plan.legs.length;i++) {
  const first=plan.legs[i], second=plan.legs[(i+1)%plan.legs.length];
  assert.equal(key(first.to),key(second.from),'continuous including cycle wrap');
  assert.ok(Math.abs(first.from.x-first.to.x)+Math.abs(first.from.y-first.to.y)<=1,'never skip cells');
}
const sites=footprints(town.initialBuildings);
const allowed=walkingSpace(sites);
assert.equal(allowed.has(key(cell(9,4))),false);
assert.equal(allowed.has(key(cell(20,7))),false);
const crossed=walkBetween(cell(5,9),cell(33,16),allowed,prefer);
assert.ok(crossed.length>20);
assert.ok(crossed.every(p=>allowed.has(key(p))));

const empty=walkingSpace([]);
const preferred=new Set([cell(5,4),cell(12,5),...Array.from({length:7},(_,i)=>cell(6+i,4))].map(key));
const paved=walkBetween(cell(5,5),cell(12,5),empty,preferred);
assert.ok(paved.filter(pos=>preferred.has(key(pos))).length>5);

const front={x:400,y:500};
assert.equal(footprintDepth(front,400),500);
assert.equal(footprintDepth(front,480),460);
assert.ok(470>footprintDepth(front,480),'a walker beside the front wall is not hidden by its tip');
assert.ok(440<footprintDepth(front,480),'a walker behind the side wall is still occluded');

const roster=Array.from({length:15},(_,idx)=>({uid:'p'+idx,id:idx+1}));
const now=1000;
const life={
  p0:{phase:'away',activity:'gate',nextAt:now+10000},
  p1:{phase:'shopping',activity:'market',nextAt:now+10000},
  p2:{phase:'sleeping',activity:'inn',innX:33,innY:16,nextAt:now+45000},
  p3:{phase:'recovering',activity:'clinic',nextAt:now+10000},
};
const withInn=[...sites,...footprints([{key:'inn',x:33,y:16}])];
const lifePlans=plansFor(withInn,roster,{},now,()=>({}),new Set(),new Set(),life,new Set(),0,[]);
assert.equal(lifePlans.length,15);
assert.equal(currentActors(lifePlans,0).length,14);
const lodger=lifePlans.find(p=>p.id==='p2');
assert.ok(Math.abs(lodger.stopCell.x-33)+Math.abs(lodger.stopCell.y-16)<=4);
const local=walkingSpace(withInn);
assert.ok(lifePlans.every(p=>p.legs.every(l=>local.has(key(l.from))&&local.has(key(l.to)))));
const returned=plansFor(withInn,roster,{},now,()=>({}),new Set(),new Set(),
  {...life,p0:{phase:'returning',activity:'gate',nextAt:now+10000}},new Set(),20,lifePlans);
assert.equal(currentActors(returned,20).length,15);
console.log('map geometry, two bridges, road validation/preference, connected legs, depth and 15 scheduled actors passed');

const secondMarket={key:'market',x:31,y:16};
const crowdedTown=[...withInn,...footprints([secondMarket])];
const roles=[{id:'planner',speciesId:3}];context.MossResidents.profiles=roles;
const exact=plansFor(crowdedTown,roster,{},now,()=>({}),new Set(),new Set(),{
  ...life,p1:{phase:'shopping',activity:'market',shopX:31,shopY:16,nextAt:now+18000},
  planner:{phase:'away',activity:'gate',nextAt:now+10000}
},new Set(),0,[]);
const customer=exact.find(p=>p.id==='p1');
assert.ok(Math.abs(customer.stopCell.x-31)+Math.abs(customer.stopCell.y-16)<=4);
assert.ok(!currentActors(exact,0).some(p=>p.id==='planner'));
const arrival=returned.find(p=>p.id==='p0');
assert.ok(arrival.legs.some(l=>l.from!==l.to),'returning resident walks through gate into town');
console.log('exact shop, named local schedule and visible return route passed');
