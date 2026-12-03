"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "../dist");
const screenshots = path.resolve(__dirname, "../../../artifacts/mossvale");
const initialTime = 1790000000000;
const key = "mossvale.save.v3";
const mime = { ".html":"text/html; charset=utf-8", ".css":"text/css", ".js":"text/javascript", ".webp":"image/webp" };

function serverForGame() {
  return http.createServer((request,response) => {
    const relative = decodeURIComponent(new URL(request.url,"http://localhost").pathname);
    const file = path.resolve(root, "." + (relative === "/" ? "/index.html" : relative));
    if (!file.startsWith(root + path.sep)) return response.writeHead(403).end();
    fs.readFile(file,(error,data) => {
      if (error) return response.writeHead(404).end();
      response.writeHead(200,{"Content-Type":mime[path.extname(file)] || "application/octet-stream"});
      response.end(data);
    });
  });
}

async function main() {
  fs.mkdirSync(screenshots,{recursive:true});
  const server = serverForGame();
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const browser = await chromium.launch({channel:"chrome",headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:"reduce"});
    page.setDefaultTimeout(9000);
    const errors = [];
    const remoteImages = [];
    page.on("pageerror",error => errors.push(error.message));
    page.on("response",response => { if(response.status()>=400) errors.push(response.status()+" "+response.url()); });
    page.on("request",request => {
      if (request.resourceType()==="image" && !request.url().startsWith(url) && !request.url().startsWith("data:")) remoteImages.push(request.url());
    });
    await page.addInitScript(time => {
      Date.now = () => Number(sessionStorage.getItem("qa.time") || time);
      let seed=42;
      Math.random=() => {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    },initialTime);
    const act=(action,value) => page.locator('[data-action="'+action+'"]'+(value===undefined?"":'[data-value="'+value+'"]')+":visible").first();
    const nav=view => page.locator('.navigation [data-view="'+view+'"]').click();
    const save=() => page.evaluate(saveKey=>JSON.parse(localStorage.getItem(saveKey)),key);
    const tick=async time => {
      await page.evaluate(value=>sessionStorage.setItem("qa.time",String(value)),time);
      await page.waitForTimeout(1150);
    };
    const noOverflow=async target => assert.equal(await target.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0);
    await page.goto(url);
    const assets=await page.evaluate(()=>MossWorld.assetsReady);
    assert.deepEqual(assets,{loaded:151,total:151});
    await page.waitForFunction(()=>document.querySelector("#town-overview").textContent.includes("发展"));
    assert.equal(await page.title(),"宝可梦 · 苔谷镇");
    assert.deepEqual(remoteImages,[]);
    const rendered=await page.evaluate(async ()=>{
      const fingerprints=[];
      for (const species of MossWorld.species) {
        const canvas=document.createElement("canvas");
        canvas.width=canvas.height=32;
        await MossWorld.drawCreature(canvas,species.id);
        const pixels=canvas.getContext("2d").getImageData(0,0,32,32).data;
        if (!pixels.some((value,index)=>index%4===3 && value>0)) throw new Error("Blank #"+species.id);
        let hash=2166136261;
        for(const value of pixels) hash=Math.imul(hash^value,16777619)>>>0;
        fingerprints.push(hash);
      }
      return {unique:new Set(fingerprints).size, names:[1,4,7,25,113,151].map(id=>MossWorld.byId[id].name)};
    });
    assert.equal(rendered.unique,151);
    assert.deepEqual(rendered.names,["妙蛙种子","小火龙","杰尼龟","皮卡丘","吉利蛋","梦幻"]);
    await page.screenshot({path:path.join(screenshots,"pokemon-town.png"),fullPage:true});

    await act("management","facilities").click();
    const beforeUpgrade=await save();
    await act("facility","5,6").click();
    await page.getByRole("dialog").getByText("林间宿舍",{exact:true}).waitFor();
    await act("upgrade-building").click();
    const afterUpgrade=await save();
    assert.equal(afterUpgrade.buildings.find(building=>building.key==="dorm").level,2);
    assert.ok(afterUpgrade.gold<beforeUpgrade.gold);
    await act("close-building").click();

    await nav("recruit");
    await act("recruit","4").click();
    assert.equal((await save()).roster.length,3);
    assert.equal((await save()).team.length,3);
    assert.ok((await save()).roster.every(unit=>unit.natureKey && unit.abilityKey));
    await act("unit","p1").click();
    await page.getByRole("dialog").getByText("性格",{exact:false}).waitFor();
    assert.equal(await page.locator("dialog[open] .detail-stats strong").count(),6);
    await page.keyboard.press("Escape");

    await nav("town");
    await act("management","goals").click();
    await page.locator(".management-row").filter({hasText:"伙伴集结"}).getByRole("button",{name:"领取",exact:true}).click();
    await act("management","research").click();
    await act("research","field-notes").click();
    assert.ok((await save()).town.research.includes("field-notes"));

    await act("zoom-out").click();
    await act("zoom-out").click();
    await act("building","dorm").click();
    const target=await page.evaluate(saveKey=>{
      const state=JSON.parse(localStorage.getItem(saveKey));
      const screen = MossTown.createMap(document.createElement("canvas"));
      screen.resetCamera();
      try {
        for(let y=0;y<MossTown.H;y++) for(let x=0;x<MossTown.W;x++) {
          const point=screen.cellPosition(x,y);
          if (point.x>35 && point.y>35 && point.x<MossTown.WIDTH-35 && point.y<MossTown.HEIGHT-50
            && MossTown.canPlace(state.buildings,"dorm",x,y,state.roads).ok) return {x,y,point};
        }
      } finally { screen.destroy(); }
    },key);
    const bounds=await page.locator("#town-map").boundingBox();
    await page.mouse.click(bounds.x+bounds.width*target.point.x/960,bounds.y+bounds.height*target.point.y/580);
    assert.equal((await save()).buildings.length,8);
    await page.locator(".management-row").count();
    await noOverflow(page);

    await nav("residents");
    assert.equal(await page.locator(".resident").count(),7);
    await page.getByRole("button",{name:/吉利蛋/}).first().click();
    assert.match(await page.locator(".resident-note").innerText(),/吉利蛋/);
    const speech=await page.locator(".scene-lines").innerText();
    await act("next-dialogue").click();
    assert.notEqual(await page.locator(".scene-lines").innerText(),speech);
    await page.screenshot({path:path.join(screenshots,"pokemon-residents.png"),fullPage:true});

    await nav("explore");
    await act("explore-mode","manual").click();
    await act("explore","meadow").click();
    await page.screenshot({path:path.join(screenshots,"pokemon-battle.png"),fullPage:true});
    for(let turn=0;turn<50 && (await save()).battle.status==="active";turn++) {
      const moves=await page.locator('[data-action=attack]:visible').evaluateAll(buttons=>buttons.map(button=>({id:button.dataset.value,text:button.innerText})));
      const score=move=>Number(move.text.match(/威力 (\d+)/)?.[1]||0)*Number(move.text.match(/×([0-9.]+)/)?.[1]||0);
      moves.sort((left,right)=>score(right)-score(left));
      await act("attack",moves[0].id).click();
    }
    assert.equal((await save()).battle.status,"won");
    const loot=(await save()).battle.reward.loot;
    assert.ok(loot.length);
    await act("show-gear").click();
    await act("equip",loot[0].uid).click();
    assert.ok(Object.values((await save()).roster[0].equipment).includes(loot[0].uid));
    const gearSlot=Object.keys((await save()).roster[0].equipment)[0];
    await act("unequip",gearSlot).click();
    assert.equal(Object.keys((await save()).roster[0].equipment).length,0);
    await nav("explore");
    await act("close-battle").click();
    await act("explore-mode","dispatch").click();
    await act("start-expedition","brook-watch").click();
    const departed=await save();
    await tick(departed.expedition.nextRewardAt+1);
    assert.ok((await save()).expedition.lastBattle);
    assert.ok((await save()).routeProgress["brook-watch"].attempts>=1);
    await page.screenshot({path:path.join(screenshots,"pokemon-idle.png"),fullPage:true});
    await tick(initialTime+30*60000);
    await page.reload();
    await page.waitForFunction(saveKey=>JSON.parse(localStorage.getItem(saveKey)).day>=2,key);
    const paid=await save();
    await page.reload();
    assert.equal((await save()).gold,paid.gold);
    await nav("explore");
    await act("pause-expedition").click();
    assert.equal((await save()).expedition,null);

    await act("explore-mode","manual").click();
    await act("explore","meadow").click();
    for(let turn=0;turn<180 && (await save()).battle.status==="active";turn++) await act("guard").click();
    assert.equal((await save()).battle.status,"lost");
    assert.ok(Object.keys((await save()).recoveries).length);
    await act("show-hospital").click();
    assert.ok(await page.locator("#hospital [data-recovery]").count());
    const recoveryEnd=Math.max(...Object.values((await save()).recoveries).map(patient=>patient.readyAt));
    await tick(recoveryEnd+1);
    assert.equal(Object.keys((await save()).recoveries).length,0);
    await nav("explore");
    await act("close-battle").click();
    await act("explore","meadow").click();
    assert.ok((await save()).battle.party.length);
    await act("retreat").click();
    await act("close-battle").click();

    await nav("dex");
    await page.locator("#dex-search").fill("151");
    assert.equal(await page.locator(".dex-entry").count(),1);
    assert.match(await page.locator(".dex-entry").innerText(),/梦幻/);
    await act("detail","151").click();
    await page.getByRole("dialog").getByText("种族特攻",{exact:true}).waitFor();
    await page.keyboard.press("Escape");
    await act("show-chart").click();
    assert.equal(await page.locator(".chart tbody td").count(),324);
    await noOverflow(page);
    assert.deepEqual(errors,[]);

    for(const width of [320,390,768]) {
      const phone=await browser.newPage({viewport:{width,height:850},isMobile:width<500,hasTouch:true,reducedMotion:"reduce"});
      const phoneErrors=[];
      phone.on("pageerror",error=>phoneErrors.push(error.message));
      await phone.goto(url);
      await phone.evaluate(()=>MossWorld.assetsReady);
      for(const view of ["town","recruit","residents","explore","dex"]) {
        await phone.locator('.navigation [data-view="'+view+'"]').click();
        await noOverflow(phone);
      }
      if(width===390) {
        await phone.locator('.navigation [data-view=town]').click();
        await phone.screenshot({path:path.join(screenshots,"pokemon-mobile.png"),fullPage:true});
      }
      assert.deepEqual(phoneErrors,[]);
      await phone.close();
    }

    const file=await browser.newPage({reducedMotion:"reduce"});
    const fileErrors=[];
    file.on("pageerror",error=>fileErrors.push(error.message));
    await file.goto(pathToFileURL(path.join(root,"index.html")).href);
    assert.deepEqual(await file.evaluate(()=>MossWorld.assetsReady),{loaded:151,total:151});
    await file.getByText("初生村落",{exact:true}).waitFor();
    assert.deepEqual(fileErrors,[]);
    await file.close();
    console.log("浏览器验收通过。151 张本地图鉴图片、所有角色替换、等轴格子施工、设施升级、目标研究、NPC 对话、招募、升级掉装、穿脱、实际挂机野战、离线不重领、自动住院康复、18 属性图鉴、手机布局与直接打开 HTML 均通过。");
  } finally {
    await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}

main().catch(error=>{console.error(error.stack);process.exitCode=1;});

