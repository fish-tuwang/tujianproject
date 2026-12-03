"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({ channel:"chrome", headless:true });
  try {
    const page = await browser.newPage({ viewport:{width:1440,height:980}, reducedMotion:"reduce" });
    await page.clock.install({time:new Date("2030-01-01T00:00:00Z")});
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const url = pathToFileURL(path.resolve(__dirname,"../dist/index.html")).href;
    await page.goto(url);
    const save = () => page.evaluate(() => JSON.parse(localStorage.getItem("mossvale.save.v3")));
    const button = name => page.getByRole("button",{ name, exact:true });
    const act = (name,value) => page.locator(`button[data-action="${name}"]${value ? `[data-value="${value}"]` : ""}:visible`);
    await page.getByText("初生村落",{exact:true}).waitFor();
    await button("回到镇中心").click();
    assert.match(await page.locator("#map-size").innerText(), /38\s*×\s*26/);
    assert.equal(await page.locator(".town-life-list li").count(), 2 + Object.keys((await save()).locals ?? {}).length);

    const tiles = await page.evaluate(() => {
      const s=JSON.parse(localStorage.getItem("mossvale.save.v3"));
      const canvas = document.createElement("canvas");
      const map = MossTown.createMap(canvas);
      map.resetCamera();
      const center=[]; let exterior=null;
      for(let y=0;y<MossTown.H;y++) for(let x=0;x<MossTown.W;x++) {
        const point=map.cellPosition(x,y);
        if (x>=24 && !exterior && MossTown.canPlace(s.buildings,"dorm",x,y,s.roads).ok) exterior={x,y};
        if(point.x<70 || point.x>MossTown.WIDTH-70 || point.y<45 || point.y>MossTown.HEIGHT-70) continue;
        if(MossTown.canPlace(s.buildings,"inn",x,y,s.roads).ok) center.push({ x,y,point });
      }
      map.destroy();
      return {road:center[0],inn:center.find(t => t.x!==center[0].x || t.y!==center[0].y),exterior};
    });
    assert.ok(tiles.exterior,"new area contains a buildable lot");
    assert.ok(tiles.road&&tiles.inn,"visible construction lots");
    const clickTile = async ({point}) => {
      const canvas=page.locator("#town-map");
      const bounds=await canvas.boundingBox();
      const metrics=await canvas.evaluate(node=>[node.width,node.height]);
      await canvas.click({position:{x:point.x*bounds.width/metrics[0],y:point.y*bounds.height/metrics[1]}});
    };
    const roadKey = ({x,y}) => [x,y];
    const roads = async () => (await save()).roads.map(roadKey);
    const before = await save();
    await button("铺路").click();
    await clickTile(tiles.road);
    assert.deepEqual(await roads(),[roadKey(tiles.road)]);
    assert.ok((await save()).gold<before.gold);
    await page.reload();
    assert.deepEqual(await roads(),[roadKey(tiles.road)]);
    await button("回到镇中心").click();
    await button("清除道路").click();
    await clickTile(tiles.road);
    assert.deepEqual(await roads(),[]);
    await button("清除道路").click();
    await act("building","inn").click();
    await clickTile(tiles.inn);
    const built = await save();
    assert.ok(built.buildings.some(b=>b.key==="inn" && b.x===tiles.inn.x && b.y===tiles.inn.y));
    await act("management","facilities").click();
    await act("facility",`${tiles.inn.x},${tiles.inn.y}`).click();
    await button("拆除建筑").click();
    await button("保留建筑").click();
    assert.ok((await save()).buildings.some(b=>b.key==="inn"));
    await button("拆除建筑").click();
    await button("确认拆除").click();
    assert.ok(!(await save()).buildings.some(b=>b.key==="inn"));
    assert.ok((await save()).gold>built.gold);
    await page.clock.fastForward(4*60000);
    await page.waitForFunction(() => {
      const state = JSON.parse(localStorage.getItem("mossvale.save.v3"));
      return Object.values(state.life).some(entry=>entry.wins>0&&entry.spent>0);
    });
    const life = await save();
    assert.ok(Object.values(life.life).some(entry=>entry.lastBattle&&entry.earned>0));
    assert.ok((await page.locator(".town-life-list").innerText()).includes("消费"));
    await page.reload();
    const reopened = await save();
    assert.deepEqual(Object.values(reopened.life).map(entry=>entry.spent), Object.values(life.life).map(entry=>entry.spent));
    assert.deepEqual(errors,[]);
    console.log("PASS: file URL, expanded buildable land, road add/save/remove, inn build/cancel/confirm demolition, pocket money/spending persisted, no browser errors");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
