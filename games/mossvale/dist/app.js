(() => {
  "use strict";

  const world = window.MossWorld;
  const town = window.MossTown;
  const residents = window.MossResidents;
  const expeditions = window.MossExpeditions;
  const equipment = window.MossEquipment;
  const { icon, drawLandscape } = window.MossVisuals;
  const game = window.MossGame.createGame();
  const viewIds = ["town", "recruit", "residents", "explore", "dex"];
  const categories = ["全部", "民生", "经营", "设施"];
  const tiers = ["", "常见", "少见", "稀有", "珍奇"];
  const terrainNames = { grass: "草地", forest: "林地", path: "道路", water: "水面", bridge: "木桥" };
  const catalog = new Map(town.CATALOG.map(item => [item.key, item]));
  const routes = new Map(expeditions.ROUTES.map(route => [route.id, route]));
  const buildOrder = town.CATALOG.filter(item => !item.fixed).map(item => item.key);
  const pageSize = 24;
  const roads = () => state().roads ?? [];
  const roadModes = new Set(["__road__", "__remove_road__"]);
  const hasRoad = (x,y) => roads().some(road => road.x === x && road.y === y);
  const phaseNames = {
    idle:"在镇上", departing:"正出镇", away:"在镇外打怪", returning:"正在回镇", shopping:"在商店消费",
    seeking:"在找旅店", sleeping:"正在投宿", homeless:"没找到床位", recovering:"在医院休养"
  };
  const ui = {
    view: game.state.battle?.status === "active" ? "explore" : "town",
    building: null,
    buildCategory: "全部",
    grid: true,
    zoom: 1.5,
    hover: null,
    residentHover: null,
    residentId: residents.profiles[0].id,
    partnerId: residents.profiles[1].id,
    conversationCounts: new Map(),
    exploreMode: game.state.battle?.status === "active" ? "manual" : "dispatch",
    dispatchRegion: routes.get(game.state.expedition?.routeId)?.regionId ?? world.regions[0].id,
    idleReport: null,
    gearUnit: game.state.roster[0].uid,
    gearSlot: "",
    gearPage: 0,
    offerTier: 0,
    dexSearch: "",
    dexType: "",
    dexSeen: false,
    dexPage: 0,
    chartOpen: false
  };
  let activeBuilding = null;
  let managementTab = "goals";

  const element = id => document.getElementById(id);
  const number = new Intl.NumberFormat("zh-CN");
  const format = value => number.format(value);
  const byId = id => world.byId[id];
  const pad = id => String(id).padStart(3, "0");
  const decimal = new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 });
  const hourText = milliseconds => decimal.format(milliseconds / 3600000) + " 小时";
  const escape = value => String(value ?? "").replace(/[&<>"']/g, symbol =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[symbol]);
  const state = () => game.state;
  const gold = (amount, low = false) => `<span class="price${low ? " price-low" : ""}">${icon("coin")}${format(amount)}</span>`;
  const spriteStyle = species => `--sprite-bg:color-mix(in srgb,${world.types[species.types[0]].color} 27%, #f6efd9)`;
  const sprite = (id, extra = "") => `<canvas width="64" height="64" data-pixel="true" data-sprite="${id}" class="${extra}" style="${spriteStyle(byId(id))}" aria-hidden="true"></canvas>`;
  const typePills = types => `<span class="type-list">${types.map(key => {
    const type = world.types[key];
    return `<span class="type-pill" style="--tone:${type.color}">${escape(type.name)}</span>`;
  }).join("")}</span>`;
  const rarity = tier => `<span class="tier tier-${tier}">${tiers[tier]}</span>`;

  function heading(id, title, description, action = "") {
    return `<header class="view-heading"><div><h1 id="${id}">${title}</h1><p>${description}</p></div>${action}</header>`;
  }

  function drawCanvases(container) {
    container.querySelectorAll("canvas[data-sprite]").forEach(canvas =>
      world.drawCreature(canvas, Number(canvas.dataset.sprite)));
    container.querySelectorAll("canvas[data-building]").forEach(canvas =>
      town.drawIcon(canvas, canvas.dataset.building));
    container.querySelectorAll("canvas[data-landscape]").forEach(canvas =>
      drawLandscape(canvas, canvas.dataset.landscape, canvas.classList.contains("battle-background")));
  }

  let toastTimer;

  function notify(message, isError = false) {
    const toast = element("toast");
    clearTimeout(toastTimer);
    toast.hidden = false;
    toast.dataset.error = String(isError);
    toast.textContent = message;
    toastTimer = setTimeout(() => { toast.hidden = true; }, isError ? 4300 : 2800);
  }

  function refreshWallet() {
    element("day-count").textContent = `第 ${format(state().day)} 天`;
    element("gold-count").textContent = format(state().gold);
  }

  function countdown(milliseconds) {
    const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const remainder = seconds % 60;
    return (hours ? hours + ":" : "") + String(minutes).padStart(2, "0") + ":" + String(remainder).padStart(2, "0");
  }

  function updateClockLabels() {
    const clock = game.idleStatus();
    const income = game.summary().income;
    element("day-income").textContent = `${countdown(clock.nextDayAt - clock.now)} 后入账 +${format(income)}`;
    const nextReward = element("next-expedition-reward");
    if (nextReward && clock.expedition) {
      const running = game.expeditionStatus(clock.expedition.routeId);
      nextReward.textContent = countdown(running.nextRewardAt - clock.now);
    }
    document.querySelectorAll("[data-recovery]").forEach(label => {
      const treatment = game.recoveryStatus(label.dataset.recovery);
      label.textContent = treatment.recovering ? countdown(treatment.remainingMs) : "已康复";
    });
    const recovery = element("expedition-treatment");
    if (recovery && clock.expedition) {
      const status = game.expeditionStatus(clock.expedition.routeId);
      recovery.textContent = status.recoveringUntil ? countdown(status.recoveringUntil - clock.now) : "";
    }
  }

  function buildingAt(x, y) {
    return state().buildings.find(building => {
      const { size } = catalog.get(building.key);
      return x >= building.x && x < building.x + size && y >= building.y && y < building.y + size;
    });
  }

  function refreshMapHint() {
    const hint = element("placement-hint");
    const item = catalog.get(ui.building);
    const { x, y } = ui.hover ?? {};
    const existing = ui.hover ? buildingAt(x, y) : null;
    const coordinate = element("map-coordinate");
    coordinate.textContent = ui.hover
      ? `(${x + 1}, ${y + 1}) · ${existing ? catalog.get(existing.key).name : hasRoad(x,y) ? "自建道路" : (terrainNames[town.terrainAt(x, y)] ?? "地图外")}`
      : "将指针移到地图上";
    if (roadModes.has(ui.building)) {
      const removing = ui.building === "__remove_road__";
      const check = ui.hover && !removing ? town.canPlaceRoad(roads(),state().buildings,x,y) : null;
      const label = !ui.hover ? "选择地图上的格子" :
        removing ? (hasRoad(x,y) ? "点击清除" : "只能清除自己铺的道路") :
        check.ok ? `点击铺路 · ${game.roadCost ?? 6} 金币/格` : (check.reason || "此处无法铺路");
      hint.innerHTML = `${icon("grid",true)}<strong>${removing ? "清除道路" : "铺路"}</strong>${escape(label)}`;
      return;
    }
    if (!item) {
      const citizen = residents.byId[ui.residentHover];
      hint.innerHTML = citizen
        ? `${icon("talk", true)}点击与 ${escape(citizen.name)} 交谈`
        : `${icon("hammer", true)}选建筑施工，或点居民交谈`;
      return;
    }
    const allowed = ui.hover && town.canPlace(state().buildings, item.key, x, y, roads()).ok;
    let label = ui.hover ? (allowed ? "点击施工" : "此处无法施工") : "请选择空草地";
    if (allowed) {
      const before = town.layoutBonuses(state().buildings);
      const after = town.layoutBonuses([...state().buildings, { key: item.key, x, y }]);
      if (after.income > before.income) label += ` · 联动日收 +${after.income - before.income}`;
      if (after.expeditionSpeed > before.expeditionSpeed) label += ` · 派遣耗时 −${after.expeditionSpeed - before.expeditionSpeed}%`;
    }
    hint.innerHTML = `${icon("hammer", true)}<strong>${item.name} · ${item.size}×${item.size}</strong>${label}`;
  }

  function onCell(x, y) {
    if (roadModes.has(ui.building)) {
      const remove = ui.building === "__remove_road__";
      const result = remove ? game.removeRoad(x,y) : game.placeRoad(x,y);
      if (!result.ok) return notify(result.reason,true);
      render(); // Keep the tool selected so roads can be drawn in a series.
      return notify(remove ? "已清除自建道路" : "道路已铺好");
    }
    if (!ui.building) {
      const building = buildingAt(x, y);
      if (building) {
        showBuilding(building.x, building.y);
      }
      return;
    }
    const item = catalog.get(ui.building);
    const result = game.placeBuilding(item.key, x, y);
    if (!result.ok) return notify(result.reason, true);
    ui.building = null;
    render();
    notify(`${item.name}建成，花费 ${format(item.cost)} 金币`);
  }

  const map = town.createMap(element("town-map"), {
    onCell,
    onResident(id) {
      selectResident(id);
      navigate("residents");
    },
    onCompanion(uid) {
      const unit = state().roster.find(member=>member.uid===uid);
      if (unit) showCreature(unit.id,unit);
    },
    onResidentHover(id) {
      ui.residentHover = id;
      refreshMapHint();
    },
    onHover(x, y) {
      ui.hover = { x, y };
      refreshMapHint();
    }
  });
  function clearHover() {
    ui.hover = null;
    ui.residentHover = null;
    refreshMapHint();
  }
  element("town-map").addEventListener("pointerleave", clearHover);
  element("town-map").addEventListener("blur", clearHover);
  element("map-size").textContent = `${town.W} × ${town.H} 格`;
  map.setZoom(ui.zoom);

  function buildingEffect(item) {
    const effects = [];
    if (item.income) effects.push(`每日 +${item.income} 金币`);
    if (item.beds) effects.push(`床位 +${item.beds}`);
    if (item.bonus?.recruitDiscount) effects.push(`招募省 ${item.bonus.recruitDiscount}%`);
    if (item.bonus?.rewardPercent) effects.push(`战利品 +${item.bonus.rewardPercent}%`);
    if (item.bonus?.recoverPercent) effects.push(`战斗中可治疗一次`);
    if (item.bonus?.bonusXP) effects.push(`战斗经验 +${item.bonus.bonusXP}%`);
    return effects.join(" · ") || item.description;
  }

  function townMetric(name, value, symbol) {
    return `<div class="metric"><span class="metric-icon">${icon(symbol)}</span><div><span>${name}</span><strong>${value}</strong></div></div>`;
  }

  function renderTown() {
    const overview = game.summary();
    document.querySelector("[data-action=cancel-build]").hidden = !ui.building;
    document.querySelector("[data-action=grid]").setAttribute("aria-pressed", String(ui.grid));
    document.querySelectorAll("[data-action=road-mode]").forEach(button=>
      button.setAttribute("aria-pressed",String(button.dataset.value===ui.building)));
    document.querySelector("[data-action=zoom-out]").disabled = ui.zoom <= (town.MIN_ZOOM ?? .5) + .001;
    document.querySelector("[data-action=zoom-in]").disabled = ui.zoom >= 1.75;
    element("build-filters").innerHTML = categories.map(category =>
      `<button type="button" data-action="category" data-value="${category}" aria-pressed="${category === ui.buildCategory}">${category}</button>`).join("");

    const availableBuildings = buildOrder.map(key => catalog.get(key)).filter(item =>
      ui.buildCategory === "全部" || item.category === ui.buildCategory);
    element("building-list").innerHTML = availableBuildings.map(item => {
      const permission = game.constructionStatus(item.key);
      return `
      <button type="button" class="building" data-action="building" data-value="${item.key}" aria-pressed="${item.key === ui.building}" title="${escape(item.description)}">
        <span class="building-thumb" data-building="${item.key}"><canvas data-building="${item.key}" aria-hidden="true"></canvas></span>
        <span><span class="building-title"><strong>${item.name}</strong><small class="footprint">${item.size}×${item.size}</small></span><span class="building-effect">${permission.available ? buildingEffect(item) : escape(permission.reason)}</span></span>
        ${gold(item.cost, state().gold < item.cost)}
      </button>`;
    }).join("");
    drawCanvases(element("building-list"));
    map.update({ buildings: [...state().buildings], selected: ui.building, grid: ui.grid, day: state().day,
      roster: state().roster, recoveries: state().recoveries, now: game.idleStatus().now, wins: state().wins,
      roads: roads(), life: state().life ?? {},
      awayUids: (state().expedition?.party ?? []).filter(uid => !game.recoveryStatus(uid).recovering) });
    refreshMapHint();
    const occupied = game.townLifeStatus?.().occupied ?? 0;
    element("town-stats").innerHTML =
      townMetric("床位使用", `${occupied} / ${overview.beds}`, "bed") +
      townMetric("每日收入", `+${format(overview.income)}`, "coin") +
      townMetric("已建建筑", `${state().buildings.length} 座`, "house");
    element("journal-list").innerHTML = state().events.slice(0, 3).map(event =>
      `<li><time>第 ${event.day} 天</time><span>${escape(event.text)}</span></li>`).join("");
    const layout = town.layoutBonuses(state().buildings);
    const linked = new Map(layout.links.map(link => [link.name, link]));
    element("layout-links").innerHTML = `
      <div class="section-title"><div><h2>${icon("grid")}设施联动</h2><p>将配套设施沿边摆放，建设预览会显示联动收益。</p></div></div>
      <ul>${town.LAYOUT_RULES.map(rule => {
        const active = linked.get(rule.name);
        return `<li data-linked="${Boolean(active)}"><strong>${rule.name}</strong><span>${escape(rule.description)}</span>
          ${active ? `<small>已生效 ×${active.count}</small>` : ""}</li>`;
      }).join("")}</ul>`;
    renderTownProgress();
    renderManagement();
    renderTownLive();
    renderTownLife();
    updateClockLabels();
  }

  function renderTownLife() {
    const entries = state().life ?? {};
    const activeParty = new Set(state().expedition?.party ?? []);
    const battling = new Set(state().battle?.status === "active" ? state().battle.party.map(item=>typeof item==="string"?item:item.uid) : []);
    const root = element("town-life");
    const summary = game.townLifeStatus?.();
    const locals = Object.entries(state().locals ?? {}).map(([uid,unit])=>({...unit,uid,
      id:unit.id ?? residents.byId[uid]?.speciesId,job:residents.byId[uid]?.job})).filter(unit=>byId(unit.id));
    const inhabitants = [...state().roster,...locals];
    root.innerHTML = `<div class="section-title"><div><h2>${icon("bed")}伙伴日常</h2><p>伙伴会自己出门打怪、赚零花钱、回镇消费，再找床位过夜。</p></div><small>${state().roster.length} 位伙伴${locals.length ? ` · ${locals.length} 位居民` : ""}</small></div>
      ${summary ? `<p class="town-life-summary">投宿 ${summary.occupied}/${summary.beds} · 等床位 ${summary.homeless} · 累计消费 ${format(summary.spent)} 金币</p>` : ""}
      <ul class="town-life-list">${inhabitants.map(unit=>{
        const entry = entries[unit.uid] ?? {};
        const treatment = game.recoveryStatus(unit.uid);
        const active = activeParty.has(unit.uid) || battling.has(unit.uid);
        const phase = treatment.recovering ? "recovering" : active ? "away" : entry.phase || "idle";
        const place = !active && catalog.get(entry.activity)?.name;
        const status = active && !treatment.recovering ? "随小队出战" : phaseNames[phase] ?? "在镇上";
        return `<li data-life-phase="${escape(phase)}">${sprite(unit.id)}<div><strong>${escape(byId(unit.id).name)} <small>Lv.${unit.level}${unit.job ? ` · ${escape(unit.job)}` : ""}</small></strong>
          <span>${escape(status)}${place ? ` · ${escape(place)}` : ""}</span>
          ${entry.line && !active ? `<q>${escape(entry.line)}</q>` : ""}</div>
          <div class="life-totals"><span>${gold(entry.gold ?? 0)}</span><small>胜 ${format(entry.wins ?? 0)} · 消费 ${format(entry.spent ?? 0)}${entry.received ? ` · 营收 ${format(entry.received)}` : ""}</small></div></li>`;
      }).join("")}</ul>`;
    drawCanvases(root);
  }

  function renderTownProgress() {
    const status = game.townStatus();
    const ratio = status.nextScore ? Math.min(100, status.score / status.nextScore * 100) : 100;
    const nextGoal = status.goals.find(goal => !goal.claimed);
    element("town-overview").innerHTML = `
      <div class="rating"><span class="rating-stars" aria-label="${status.stars} 星城镇">${"★".repeat(status.stars)}<span>${"☆".repeat(5 - status.stars)}</span></span>
        <strong>${status.stars >= 5 ? "繁荣之镇" : ["","初生村落","河谷小镇","热闹街区","冒险之都"][status.stars]}</strong>
        <span class="rating-track"><i style="width:${ratio}%"></i></span><small>${status.nextScore ? `${status.score} / ${status.nextScore} 发展点` : `${status.score} 发展点`}</small></div>
      <div class="next-goal">${icon("flag")}<span>${nextGoal ? `发展目标 · ${escape(nextGoal.name)}` : "城镇目标已全部达成"}</span>
        <button type="button" class="text-button" data-action="town-goals">${nextGoal?.complete ? "领取奖励" : "查看"}</button></div>
      <span class="material-count">${icon("hammer")} ${format(status.materials)} 材料</span>`;
  }

  function renderManagement() {
    const status = game.townStatus();
    const root = element("town-management");
    const tabs = [["goals","发展目标"],["research","技术研究"],["facilities","已有设施"]];
    root.innerHTML = `<div class="section-title"><h2>${icon("book")}镇务</h2><small>${state().buildings.length} 座设施</small></div>
      <div class="segmented management-tabs">${tabs.map(([key,label]) => `<button type="button" data-action="management" data-value="${key}" aria-pressed="${managementTab === key}">${label}</button>`).join("")}</div>
      <div class="management-content">${managementTab === "goals" ? status.goals.map(goal => `
        <article class="management-row" data-completed="${goal.claimed}">
          <div><h3>${escape(goal.name)}</h3><p>${escape(goal.description)}</p><small>${Math.min(goal.value,goal.target)} / ${goal.target} · 奖励 ${goal.gold} 金币${goal.materials ? ` + ${goal.materials} 材料` : ""}</small></div>
          <button type="button" class="button" data-action="claim-goal" data-value="${goal.id}" ${goal.claimed || !goal.complete ? "disabled" : ""}>${goal.claimed ? "已领取" : goal.complete ? "领取" : "进行中"}</button>
        </article>`).join("") : managementTab === "research" ? game.researchList().map(tech => `
        <article class="management-row" data-completed="${tech.completed}">
          <div><h3>${escape(tech.name)}</h3><p>${escape(tech.description)}</p><small>${tech.completed ? "研究完成" : `${tech.cost} 金币 · ${tech.materialCost} 材料${tech.reason ? ` · ${escape(tech.reason)}` : ""}`}</small></div>
          <button type="button" class="button" data-action="research" data-value="${tech.id}" ${!tech.available || tech.completed ? "disabled" : ""}>${tech.completed ? "已完成" : "研究"}</button>
        </article>`).join("") : state().buildings.map(building => {
          const info = game.buildingStatus(building.x,building.y);
          return `<button type="button" class="facility-row" data-action="facility" data-value="${building.x},${building.y}">
            <canvas data-building="${building.key}" aria-hidden="true"></canvas><span><strong>${catalog.get(building.key).name}</strong><small>Lv.${info.level} · ${info.income ? `日收 ${info.income}` : info.beds ? `${info.beds} 床位` : "功能设施"}</small></span><span>${info.level >= info.maxLevel ? "满级" : "管理"}</span></button>`;
        }).join("")}</div>`;
    drawCanvases(root);
  }

  function renderTownLive() {
    const root = element("town-live");
    const active = state().expedition;
    const patients = Object.keys(state().recoveries).length;
    if (!active) {
      root.innerHTML = `<span class="town-live-party">${state().team.map(uid => {
        const unit = state().roster.find(member => member.uid === uid);
        return `${sprite(unit.id)}<strong>${byId(unit.id).name}</strong><small>Lv.${unit.level}</small>`;
      }).join("")}</span><button type="button" class="button button-green" data-action="open-dispatch">自动探索</button>`;
    } else {
      const status = game.expeditionStatus(active.routeId);
      const battle = status.lastBattle;
      root.innerHTML = `<span class="town-live-party">${sprite(status.enemy?.id ?? state().roster[0].id)}
        <span><strong>${routes.get(active.routeId).name}</strong><small>${status.recoveringUntil ? "医院休整，康复后继续" : battle ? `上次${battle.status === "won" ? "获胜" : "回城"} · 累计 ${status.clears} 次胜利` : "小队正在自动探索"}</small></span></span>
        <button type="button" class="button" data-action="open-dispatch">查看战况</button>`;
    }
    if (patients) root.innerHTML += `<button type="button" class="text-button" data-action="show-hospital">${patients} 位治疗中</button>`;
    drawCanvases(root);
  }

  function showBuilding(x,y,confirmDemolition=false) {
    const info = game.buildingStatus(x,y);
    if (!info) return;
    activeBuilding = {x:info.x,y:info.y};
    const item = catalog.get(info.key);
    const modal = element("building-dialog");
    const demolition = game.demolitionStatus?.(x,y);
    const canDemolish = demolition ? (demolition.ok ?? demolition.available ?? demolition.ready) : !item.fixed;
    const refund = demolition?.refund;
    const demolishText = canDemolish ? `<div class="demolition-actions">
      ${confirmDemolition ? `<p>${escape(item.name)}会被拆除，原地块将腾空。${refund != null ? ` 返还 ${format(refund)} 金币。` : ""}</p>
      <button type="button" class="button" data-action="cancel-demolition">保留建筑</button>
      <button type="button" class="button demolition-button" data-action="confirm-demolition">确认拆除</button>`
      : '<button type="button" class="button demolition-button" data-action="ask-demolition">拆除建筑</button>'}</div>`
      : `<p class="building-upgrade-note">${escape(demolition?.reason ?? "此地标设施不能拆除。")}</p>`;
    modal.setAttribute("aria-labelledby","building-name");
    modal.innerHTML = `<div class="dialog-top"><h2 id="building-name">${item.name}</h2><button type="button" class="tool-button" data-action="close-building" aria-label="关闭建筑管理">${icon("close")}</button></div>
      <div class="building-preview"><canvas data-building="${info.key}" aria-hidden="true"></canvas>
        <div><strong>Lv.${info.level} / ${info.maxLevel}</strong><p>${item.size}×${item.size} 格 · (${info.x+1}, ${info.y+1})</p><p>${item.description}</p></div></div>
      <div class="building-benefits"><span>日收入 <strong>+${info.income}</strong></span><span>床位 <strong>${info.beds}</strong></span></div>
      ${info.level < info.maxLevel ? `<p class="building-upgrade-note">${escape(info.reason || "升级会提升设施收益或服务能力。")}</p><button type="button" class="button button-green" data-action="upgrade-building" ${!info.ready ? "disabled" : ""}>升级 ${gold(info.cost)}</button>` : '<p class="building-upgrade-note">设施已达到最高等级。</p>'}${demolishText}`;
    drawCanvases(modal);
    if (!modal.open) modal.showModal();
  }

  function teamRow(unit, fielded) {
    const creature = byId(unit.id);
    const xpGoal = game.xpToNext(unit.level);
    const xpText = xpGoal > 0 ? `经验 ${unit.xp} / ${xpGoal}` : "等级已满";
    const treatment = game.recoveryStatus(unit.uid);
    const nature = game.unitNature(unit.uid);
    const ability = game.unitAbility(unit.uid);
    return `<div class="team-member">
      ${sprite(unit.id)}<div class="member-info"><strong>${creature.name}</strong>
      <small>Lv.${unit.level} · ${nature.name} · ${ability.name}${treatment.recovering ? " · 治疗中" : ""}</small>
      <small>${xpText}</small>
      <span class="experience" aria-hidden="true"><i style="width:${xpGoal > 0 ? Math.min(100, unit.xp / xpGoal * 100) : 100}%"></i></span></div>
      <button type="button" class="member-detail" data-action="unit" data-value="${unit.uid}" aria-label="查看${creature.name}能力">能力</button>
      <button type="button" class="button" data-action="team" data-value="${unit.uid}" aria-label="${fielded ? "让" + creature.name + "休息" : "让" + creature.name + "出战"}" ${state().expedition || state().battle?.status === "active" ? "disabled" : ""}>${fielded ? "休息" : "出战"}</button>
    </div>`;
  }

  function hospitalMarkup() {
    const patients = state().roster.map(unit => ({ unit, treatment: game.recoveryStatus(unit.uid) }))
      .filter(entry => entry.treatment.recovering);
    return `<section class="panel team-panel" id="hospital">
      <div class="section-title"><h2>${icon("plus")}苔谷医院</h2><small>${patients.length} 位治疗中</small></div>
      ${patients.length ? `<div class="team-list">${patients.map(({unit,treatment}) => `
        <div class="team-member">${sprite(unit.id)}<div class="member-info"><strong>${byId(unit.id).name}</strong><small>回城休养</small></div>
          <strong class="treatment-countdown" data-recovery="${unit.uid}">${countdown(treatment.remainingMs)}</strong></div>`).join("")}</div>` :
        '<p class="formation-note">倒下的伙伴会自动回镇，治疗完成后即可再次出战。</p>'}
    </section>`;
  }

  const gearStatLabels = { hp: "生命", attack: "攻击", defense: "防御", specialAttack: "特攻", specialDefense: "特防", speed: "速度" };

  function gearStats(item) {
    return Object.entries(item.stats).map(([key, value]) => `${gearStatLabels[key]} +${value}`).join(" · ");
  }

  function equipmentMarkup() {
    const { roster, inventory } = state();
    const unit = roster.find(member => member.uid === ui.gearUnit) ?? roster[0];
    const busy = state().battle?.status === "active" || Boolean(state().expedition);
    const belongs = new Map(roster.flatMap(member => Object.values(member.equipment ?? {}).map(uid => [uid, member])));
    const byUid = new Map(inventory.map(item => [item.uid, equipment.byId[item.id]]));
    const visible = [...inventory].reverse().filter(item => !ui.gearSlot || equipment.byId[item.id].slot === ui.gearSlot);
    const pages = Math.max(1, Math.ceil(visible.length / 12));
    ui.gearPage = Math.max(0, Math.min(pages - 1, ui.gearPage));
    const from = ui.gearPage * 12;
    const calculated = game.unitStats(unit.uid);
    return `<section class="panel gear-panel" id="equipment">
      <div class="section-title"><div><h2>${icon("sword")}装备库</h2><p>${busy ? "暂停派遣或完成手动战斗后可换装备。" : "给伙伴穿戴野外缴获的装备，提升实战能力。"}</p></div>
        <small>${format(inventory.length)} 件</small></div>
      <div class="gear-controls"><label for="gear-unit">穿戴伙伴</label><select id="gear-unit">${roster.map(member => `
        <option value="${member.uid}" ${member.uid === unit.uid ? "selected" : ""}>${byId(member.id).name} · Lv.${member.level}</option>`).join("")}</select>
        <label for="gear-slot">分类</label><select id="gear-slot"><option value="">全部装备</option>${Object.entries(equipment.slots).map(([key, slot]) =>
          `<option value="${key}" ${key === ui.gearSlot ? "selected" : ""}>${slot.name}</option>`).join("")}</select>
      </div>
      <div class="unit-stat-strip">${Object.entries(gearStatLabels).map(([key,label]) => `<span>${label}<strong>${calculated[key]}</strong></span>`).join("")}</div>
      <div class="gear-equipped">${Object.entries(equipment.slots).map(([key, slot]) => {
        const item = byUid.get(unit.equipment?.[key]);
        return `<div><small>${slot.name}</small><strong>${item?.name ?? "空位"}</strong>${item ?
          `<span>${gearStats(item)}</span><button type="button" class="text-button" data-action="unequip" data-value="${key}" ${busy ? "disabled" : ""}>卸下</button>` : ""}</div>`;
      }).join("")}</div>
      <div class="gear-grid">${visible.slice(from, from + 12).map(instance => {
        const item = equipment.byId[instance.id];
        const owner = belongs.get(instance.uid);
        const reason = owner ? `由${byId(owner.id).name}穿戴` : "";
        return `<article class="gear-card">
          <div><h3>${item.name}</h3>${rarity(item.rarity)} <small>${equipment.slots[item.slot].name} · Lv.${item.minLevel} 起掉落</small></div>
          <p>${gearStats(item)}</p><small>${escape(item.description)}</small>
          <div class="gear-actions"><button type="button" class="button" data-action="equip" data-value="${instance.uid}" aria-label="装备${item.name}" ${busy || reason ? "disabled" : ""}>${reason || "穿戴"}</button>
          ${!owner ? `<button type="button" class="text-button" data-action="dismantle" data-value="${instance.uid}" aria-label="分解${item.name}获得${item.rarity*2}材料" ${busy ? "disabled" : ""}>分解 +${item.rarity*2} 材料</button>` : ""}</div>
        </article>`;
      }).join("")}</div>
      ${visible.length ? "" : '<p class="empty">这里还没有可显示的战利品。去野外挑战或自动派遣获取装备。</p>'}
      ${pages > 1 ? `<div class="dex-footer"><span>第 ${ui.gearPage + 1} / ${pages} 页</span>
        <span class="dex-pagination"><button type="button" class="button" data-action="gear-prev" ${ui.gearPage === 0 ? "disabled" : ""}>上一页</button>
        <button type="button" class="button" data-action="gear-next" ${ui.gearPage >= pages - 1 ? "disabled" : ""}>下一页</button></span></div>` : ""}
      <details class="crafting"><summary>工坊打造</summary><div class="crafting-grid">${game.craftingList().map(recipe => {
        const item = equipment.byId[recipe.id];
        return `<article><h3>${item.name}</h3><p>${gearStats(item)}</p><small>${recipe.cost} 金币 · ${recipe.materialCost} 材料</small>
          ${recipe.reason ? `<small>${escape(recipe.reason)}</small>` : ""}
          <button type="button" class="button" data-action="craft" data-value="${recipe.id}" ${!recipe.available ? "disabled" : ""}>打造</button></article>`;
      }).join("")}</div></details>
    </section>`;
  }

  function renderRecruit() {
    const overview = game.summary();
    const root = element("view-recruit");
    const offers = game.offers().filter(offer => !ui.offerTier || offer.tier === ui.offerTier);
    const rosterByUid = new Map(state().roster.map(unit => [unit.uid, unit]));
    const inTeam = state().team.map(uid => rosterByUid.get(uid));
    const resting = state().roster.filter(unit => !state().team.includes(unit.uid));
    const offerCards = offers.map(offer => {
      const creature = byId(offer.id);
      return `<article class="offer">
        <div class="offer-art" style="${spriteStyle(creature)}">${rarity(offer.tier)}${sprite(creature.id)}</div>
        <div class="offer-body">
          <div><h3>${creature.name}</h3><span class="offer-level">Lv.${offer.level}</span></div>
          ${typePills(creature.types)}
          <p class="effect-line">${escape(creature.ability)} · 性格入镇时确定</p>
          <div class="offer-actions">${gold(offer.price, state().gold < offer.price)}
            <button type="button" class="button button-quiet" data-action="detail" data-value="${offer.id}" aria-label="查看${creature.name}资料">资料</button>
            <button type="button" class="button button-green" data-action="recruit" data-value="${offer.id}" aria-label="招募${creature.name}" ${offer.available ? "" : "disabled"}>招募</button>
          </div>
          ${offer.reason ? `<p class="offer-lock">${escape(offer.reason)}</p>` : ""}
        </div></article>`;
    }).join("");

    root.innerHTML = heading("recruit-title", "招募与编队", "用金币招募伙伴，最多安排三位一同出战。",
      `<div class="heading-actions"><button type="button" class="button" data-action="show-gear">${icon("sword")}装备库</button>
      <button type="button" class="button" data-action="show-hospital">${icon("plus")}医院</button></div>`) + `
      <div class="recruit-layout">
        <section class="panel offer-panel">
          <div class="section-title"><div><h2>${icon("flag")}今日招募</h2><p>名单随日期轮换${overview.recruitDiscount ? ` · 咖啡馆折扣 ${overview.recruitDiscount}%` : ""}</p></div>
            <span class="summary-inline">${icon("bed")}${state().roster.length} / ${overview.beds} 床位</span></div>
          <div class="segmented offer-filters" aria-label="招募等级">${["全部", ...tiers.slice(1)].map((tier, index) =>
            `<button type="button" data-action="offer-tier" data-value="${index}" aria-pressed="${index === ui.offerTier}">${tier}</button>`).join("")}</div>
          <div class="offer-grid">${offerCards}</div>
        </section>
        <div class="team-stack">
          <section class="panel team-panel">
            <div class="section-title"><h2>${icon("paw")}探险小队</h2><small>${inTeam.length} / ${overview.teamLimit}</small></div>
            <div class="team-list">${inTeam.map(unit => teamRow(unit, true)).join("")}
              ${Array.from({ length: overview.teamLimit - inTeam.length }, () => `<div class="team-slot">${icon("plus")}<small>空队位</small></div>`).join("")}</div>
            <p class="formation-note">${state().expedition ? "小队正在派遣，暂停后可调整队伍。" : "列表第一位健康伙伴先出场，战斗中也能换上其他队员。"}</p>
          </section>
          <section class="panel team-panel">
            <div class="section-title"><h2>${icon("bed")}镇上休息</h2><small>${resting.length} 位</small></div>
            <div class="team-list">${resting.map(unit => teamRow(unit, false)).join("") || '<p class="formation-note">这里目前没有休息的伙伴。</p>'}</div>
          </section>
          ${hospitalMarkup()}
        </div>
      </div>${equipmentMarkup()}`;
    drawCanvases(root);
  }

  function selectResident(id) {
    if (!residents.byId[id]) return;
    if (ui.partnerId === id) ui.partnerId = ui.residentId;
    ui.residentId = id;
  }

  function conversationKey() {
    return [ui.residentId, ui.partnerId].sort().join(":");
  }

  function renderResidents() {
    const root = element("view-residents");
    const host = residents.byId[ui.residentId];
    const guest = residents.byId[ui.partnerId];
    const scene = residents.getConversation(host.id, guest.id, {
      count: ui.conversationCounts.get(conversationKey()) ?? 0,
      day: state().day,
      wins: game.summary().wins,
      buildingCount: state().buildings.length,
      justWon: state().battle?.status === "won" || (state().events[0]?.text.includes("击败") ?? false)
    });
    root.innerHTML = heading("residents-title", "镇上居民", "选两位居民旁听，看看他们如何分工和照顾这座小镇。") + `
      <div class="resident-layout">
        <section class="panel resident-directory">
          <div class="section-title"><h2>${icon("paw")}居民名册</h2><small>${residents.profiles.length} 位</small></div>
          <div class="resident-grid">${residents.profiles.map(profile => `
            <button type="button" class="resident" data-action="resident" data-value="${profile.id}" aria-pressed="${profile.id === host.id}">
              ${sprite(profile.speciesId)}<span><strong>${escape(profile.name)}</strong><small>${escape(profile.job)}</small></span>
            </button>`).join("")}
          </div>
          <div class="resident-note"><strong>${escape(host.name)} · ${escape(host.personality)}</strong>
            <p>${escape(host.work)}</p><p class="resident-quote">“${escape(host.greeting)}”</p>
          </div>
        </section>
        <section class="panel conversation">
          <div class="conversation-bar"><h2>${icon("talk", true)}邻里对话</h2><label for="conversation-partner">和谁聊</label>
            <select id="conversation-partner">${residents.profiles.filter(profile => profile.id !== host.id).map(profile =>
              `<option value="${profile.id}" ${profile.id === guest.id ? "selected" : ""}>${escape(profile.name)} · ${escape(profile.job)}</option>`).join("")}</select>
          </div>
          <div class="conversation-content">
            <h3>${escape(scene.title)}</h3>
            <ul class="scene-lines">${scene.lines.map(line => {
              const speaker = residents.byId[line.residentId];
              return `<li class="scene-line ${speaker.id === host.id ? "" : "scene-line-guest"}">${sprite(speaker.speciesId)}
                <div><small>${escape(speaker.name)}</small><p>${escape(line.text)}</p></div></li>`;
            }).join("")}</ul>
            <button type="button" class="button" data-action="next-dialogue">${icon("talk")}听下一段</button>
          </div>
        </section>
      </div>`;
    drawCanvases(root);
  }

  function exploreModes() {
    return `<div class="segmented explore-modes" aria-label="探险方式">
      <button type="button" data-action="explore-mode" data-value="dispatch" aria-pressed="${ui.exploreMode === "dispatch"}">自动派遣</button>
      <button type="button" data-action="explore-mode" data-value="manual" aria-pressed="${ui.exploreMode === "manual"}">手动挑战</button>
    </div>`;
  }

  function renderExplore() {
    const root = element("view-explore");
    if (state().battle?.status === "active" || (ui.exploreMode === "manual" && state().battle)) {
      renderBattle(root, state().battle);
      return;
    }
    if (ui.exploreMode === "dispatch") {
      renderDispatch(root);
      return;
    }
    const overview = game.summary();
    const dungeon = game.dungeonStatus();
    const ready = state().team.filter(uid => !game.recoveryStatus(uid).recovering).length;
    const teamIssue = state().expedition ? "小队正在派遣" : !ready ? "没有可出战的伙伴" : "";
    root.innerHTML = heading("explore-title", "野外探险", "选择与队伍等级相近的地形，击败野生生物来赚取金币与经验。",
      `<span class="summary-inline">${icon("flag")}队伍 ${state().team.length} 位 · 镇上最高 Lv.${overview.highestLevel}</span>`) +
      exploreModes() + (state().expedition ? '<p class="dispatch-note">小队正在派遣中。暂停派遣后，可手动挑战。</p>' : "") + `
      <div class="region-grid">${world.regions.map(region => {
        const access = game.regionStatus(region.id);
        const reason = access.reason || teamIssue;
        const locked = Boolean(reason);
        return `<article class="panel region"><div class="region-art">
          <canvas data-landscape="${region.id}" aria-hidden="true"></canvas>
          <span class="${locked ? "level-locked" : ""}">${region.terrain} · Lv.${region.minLevel}–${region.maxLevel}</span>
          </div><div class="region-body">
          <h2>${region.name}</h2><p>${region.description}</p>
          ${typePills(region.types.slice(0, 5))}
          <div class="region-actions"><small>${escape(reason)}</small>
            <button class="button button-green" type="button" data-action="explore" data-value="${region.id}" aria-label="前往${region.name}" ${locked ? "disabled" : ""}>${locked ? icon("lock") + (access.available ? " 暂不可出发" : " 未解锁") : icon("compass", true) + " 出发"}</button>
          </div></div></article>`;
      }).join("")}
      <article class="panel region"><div class="region-art">
        <canvas data-landscape="dungeon" aria-hidden="true"></canvas><span class="${dungeon.available ? "" : "level-locked"}">无等级上限 · 第 ${dungeon.depth} 层</span>
        </div><div class="region-body"><h2>无尽地宫</h2><p>每层驻守的对手更强，战利品随深度变化。</p>
        <small>本层 Lv.${dungeon.enemyLevel}${dungeon.deepest ? ` · 最深通关 ${dungeon.deepest} 层` : ""}</small>
        <div class="region-actions"><small>${escape(dungeon.reason || teamIssue)}</small>
          <button class="button button-green" type="button" data-action="explore" data-value="dungeon" ${!dungeon.available || teamIssue ? "disabled" : ""}>${dungeon.available && !teamIssue ? "挑战本层" : "暂不可挑战"}</button>
        </div></div></article></div>`;
    drawCanvases(root);
  }

  function idleReportMarkup(report) {
    if (!report || !(report.gold || report.xp || report.runs || report.recovered?.length)) return "";
    const parts = [];
    if (report.townGold) parts.push(`城镇 +${format(report.townGold)} 金币`);
    if (report.runs) parts.push(`队伍完成 ${format(report.runs)} 轮`);
    if (report.defeats) parts.push(`${format(report.defeats)} 次回城休整`);
    if (report.expeditionGold) parts.push(`派遣 +${format(report.expeditionGold)} 金币`);
    if (report.xp) parts.push(`合计 +${format(report.xp)} 经验`);
    if (report.loot?.length) parts.push(`缴获 ${format(report.loot.length)} 件装备`);
    if (report.materials) parts.push(`+${format(report.materials)} 材料`);
    if (report.recovered?.length) parts.push(`${report.recovered.length} 位伙伴已康复`);
    return `<div class="panel idle-report"><strong>${icon("book")}${report.elapsedMs >= 120000 ? "离线入账" : "最新入账"}</strong>
      <span>${parts.join(" · ")}</span>${report.checkpoints?.length ? `<small>${report.checkpoints.map(mark => escape(mark.label)).join("、")}</small>` : ""}
      ${report.pending ? "<small>正在结算剩余离线战斗…</small>" : ""}</div>`;
  }

  function idleCombatMarkup(status,region) {
    const result = status.lastBattle;
    const enemy = result?.enemy ?? status.enemy;
    const party = result?.party ?? state().team.map(uid => state().roster.find(unit => unit.uid === uid));
    const waiting = status.recoveringUntil > game.idleStatus().now;
    return `<section class="panel idle-combat">
      <div class="section-title"><h2>${icon("sword")}自动野战</h2><small>${waiting ? "自动回城，治疗后重新出发" : result ? `最近一战 · ${result.status === "won" ? "获胜" : "落败"}` : "队伍行进中"}</small></div>
      <div class="idle-combat-stage">
        <canvas class="idle-landscape" data-landscape="${region.id}" aria-hidden="true"></canvas>
        <div class="idle-allies">${party.map(unit => `<div class="idle-pokemon">${sprite(unit.id)}<span>${byId(unit.id).name}</span><small>Lv.${unit.level}</small></div>`).join("")}</div>
        ${enemy ? `<div class="idle-wild idle-pokemon">${sprite(enemy.id)}<span>${byId(enemy.id).name}</span><small>野生 Lv.${enemy.level}</small></div>` : '<span class="idle-travelling">寻找野生宝可梦…</span>'}
      </div>
      ${waiting ? '<p class="idle-recovery">医院治疗剩余 <strong id="expedition-treatment"></strong> · 康复后自动继续</p>' : ""}
      <div class="idle-battle-log">${result ? result.log.slice(-4).map(line => `<p>${escape(line)}</p>`).join("") :
        '<p>队伍会自动选招、战斗和拾取装备。倒下的成员由医院照料。</p>'}</div>
    </section>`;
  }

  function renderDispatch(root) {
    const clock = game.idleStatus();
    const active = clock.expedition;
    const activeRoute = routes.get(active?.routeId);
    const region = world.regions.find(entry => entry.id === ui.dispatchRegion);
    const progress = route => game.expeditionStatus(route.id);
    const mastered = expeditions.ROUTES.filter(route => state().routeProgress[route.id]?.clears >= route.goal).length;
    const regionRoutes = expeditions.ROUTES.filter(route => route.regionId === region.id);
    const partyByUid = new Map(state().roster.map(unit => [unit.uid, unit]));
    const team = (active?.party ?? state().team).map(uid => partyByUid.get(uid)).filter(Boolean);
    const summary = game.summary();
    const activeInfo = activeRoute && progress(activeRoute);
    root.innerHTML = heading("explore-title", "野外探险", "派出小队循环探索。离开游戏也会累计收益，下次打开时自动入账。",
      `<span class="summary-inline">${icon("flag")}已掌握 ${mastered} / ${expeditions.ROUTES.length} 条路线</span>`) +
      exploreModes() + idleReportMarkup(ui.idleReport) + `
      <div class="dispatch-layout">
        <aside class="panel dispatch-board">
          <div class="section-title"><h2>${icon("map")}派遣地形</h2></div>
          <div class="dispatch-nav">${world.regions.map(entry => {
            const available = expeditions.ROUTES.filter(route => route.regionId === entry.id);
            const cleared = available.filter(route => state().routeProgress[route.id]?.clears >= route.goal).length;
            return `<button type="button" data-action="dispatch-region" data-value="${entry.id}" aria-pressed="${entry.id === region.id}">
              <i style="--tone:${entry.color}"></i><span><strong>${entry.name}</strong><small>Lv.${entry.minLevel}–${entry.maxLevel}</small></span>
              <span class="dispatch-count">${cleared} / ${available.length}</span>
            </button>`;
          }).join("")}</div>
          <div class="dispatch-team">
            <strong>${active ? "执行小队" : "当前小队"}</strong>
            <div>${team.map(unit => `<span title="${byId(unit.id).name} · Lv.${unit.level}">${sprite(unit.id)}<small>Lv.${unit.level}</small></span>`).join("") || '<small>请先安排出战伙伴。</small>'}</div>
            <p>设施和队伍属性影响派遣效率。${summary.expeditionSpeed ? `当前设施缩短 ${summary.expeditionSpeed}% 耗时。` : ""}</p>
          </div>
          <div class="campaign-time"><strong>${mastered} / ${expeditions.ROUTES.length}</strong><span>远征图册</span><small>掌握各区路线，研究新设施，最后前往无尽地宫。</small></div>
        </aside>
        <div class="dispatch-workspace">
          ${activeRoute ? `<section class="panel active-dispatch">
            <div><h2>${icon("compass", true)}${activeRoute.name}</h2><p>正在派遣 · 完成 ${format(activeInfo.clears)} / ${format(activeRoute.goal)} 轮 · 耗时 −${activeInfo.speedPercent}%</p></div>
            <div class="active-controls"><span>下次入账 <strong id="next-expedition-reward">${countdown(activeInfo.nextRewardAt - clock.now)}</strong></span>
              <button type="button" class="button" data-action="pause-expedition">暂停派遣</button></div>
          </section>` : ""}
          ${activeInfo ? idleCombatMarkup(activeInfo,world.regions.find(entry => entry.id === activeRoute.regionId)) : ""}
          <section class="panel route-panel">
            <div class="region-art"><canvas data-landscape="${region.id}" aria-hidden="true"></canvas><span>${region.terrain} · Lv.${region.minLevel}–${region.maxLevel}</span></div>
            <div class="route-panel-heading"><h2>${region.name}</h2><p>${region.description}</p></div>
            <div class="route-rows">${regionRoutes.map(route => {
              const status = progress(route);
              const percent = Math.min(100, Math.floor(status.clears / route.goal * 100));
              const disabled = !status.available || Boolean(active);
              const label = status.running ? "派遣中" : status.mastered ? "重复派遣" : status.started ? "继续派遣" : "开始派遣";
              return `<article class="route-row">
                <div class="route-copy">
                  <h3>${route.name} ${status.mastered ? '<span class="tier tier-2">已掌握</span>' : ""}</h3>
                  <p>${route.description}</p>
                  <div class="route-meta">${typePills(route.recommendedTypes)}
                    <small>Lv.${route.minLevel} 解锁 · 每轮 +${format(status.goldPerRun)} 金币 · 训练至 Lv.${status.xpCap}</small></div>
                  <span class="route-progress" role="meter" aria-label="${route.name}进度" aria-valuemin="0" aria-valuemax="${route.goal}" aria-valuenow="${Math.min(status.clears, route.goal)}"><i style="width:${percent}%"></i></span>
                  <small class="route-count">${format(status.clears)} / ${format(route.goal)} 轮 · 标准 ${hourText(route.durationMs * route.goal)} ${route.checkpoints.length ? `· ${route.checkpoints.length} 个奖励节点` : ""}</small>
                  ${status.started && route.checkpoints.length ? `<div class="route-checkpoints">${route.checkpoints.map(mark =>
                    `<span data-earned="${status.clears >= mark.clears}" title="${format(mark.clears)} 轮 · 奖励 ${format(mark.gold)} 金币">${escape(mark.label)}</span>`).join("")}</div>` : ""}
                </div>
                <div class="route-action">
                  ${!status.started && route.cost ? `<span class="route-fee">开拓费 ${gold(route.cost)}</span>` : ""}
                  <button class="button button-green" type="button" data-action="start-expedition" data-value="${route.id}" aria-label="${label}${route.name}" ${disabled ? "disabled" : ""}>${label}</button>
                  ${!status.available && !status.running ? `<small>${escape(status.reason)}</small>` : ""}
                </div>
              </article>`;
            }).join("")}</div>
          </section>
        </div>
      </div>`;
    drawCanvases(root);
  }

  function combatant(unit, category) {
    const species = byId(unit.id);
    const health = Math.round(100 * unit.hp / unit.maxHp);
    return `<article class="combatant">
      <div class="combatant-card"><h2>${species.name}<small>${category} · Lv.${unit.level}</small></h2>
        ${typePills(species.types)}
        <span class="hp ${health <= 28 ? "hp-low" : ""}" role="meter" aria-label="${species.name}生命" aria-valuemin="0" aria-valuemax="${unit.maxHp}" aria-valuenow="${unit.hp}"><i style="width:${health}%"></i></span>
        <small class="hp-text">生命 ${unit.hp} / ${unit.maxHp}</small>
      </div>${sprite(unit.id, "combatant-art")}</article>`;
  }

  function multiplierText(multiplier) {
    if (multiplier === 0) return "免疫";
    if (multiplier > 1) return `克制 ×${multiplier}`;
    if (multiplier < 1) return `抗性 ×${multiplier}`;
    return "常规 ×1";
  }

  function renderBattle(root, battle) {
    const region = world.regions.find(item => item.id === battle.regionId) ?? {id: "dungeon", name: `无尽地宫 · 第 ${battle.depth} 层`};
    const active = battle.party.find(unit => unit.uid === battle.activeUid) ?? battle.party[0];
    const overview = game.summary();
    const resultText = { won: "探索胜利", lost: "队伍已回城治疗", retreated: "已返回营地" };
    const live = battle.status === "active";
    const loot = battle.reward?.loot ?? [];
    const needsCare = battle.party.some(unit => unit.hp <= 0);
    root.innerHTML = heading("explore-title", live ? region.name : resultText[battle.status],
      live ? `第 ${battle.turn} 回合 · 根据克制关系选择招式。` : (battle.reward ? `获得 ${format(battle.reward.gold)} 金币与 ${battle.reward.xp} 经验。` : "返回后可以重新编队再出发。")) + `
      <div class="battle-layout">
        <section class="panel battle-panel">
          <div class="battle-field">
            <canvas class="battle-background" data-landscape="${region.id}" aria-hidden="true"></canvas>
            ${combatant(active, "伙伴")}${combatant(battle.enemy, "野生")}
          </div>
          <div class="battle-actions">${live ? `
            <h2>选择行动</h2>
            <div class="move-grid">${game.battleMoves().map(move => `
              <button type="button" class="move" data-action="attack" data-value="${escape(move.id)}" style="--tone:${world.types[move.element]?.color ?? "#c3bf9b"}">
                <span>${escape(move.name)}</span><small>${world.types[move.element]?.name ?? "一般"} · ${move.category === "special" ? "特殊" : "物理"} · 威力 ${move.power} · ${multiplierText(move.multiplier)}</small>
              </button>`).join("")}</div>
            <div class="battle-secondary">
              <button type="button" class="button" data-action="guard">防守</button>
              ${overview.healAvailable ? `<button type="button" class="button" data-action="heal" ${battle.healUsed ? "disabled" : ""}>${battle.healUsed ? "治疗已用" : "医务所治疗"}</button>` : ""}
              <button type="button" class="button button-quiet" data-action="show-chart">${icon("book")}克制表</button>
              <button type="button" class="button button-quiet" data-action="retreat">撤退</button>
            </div>` : `
            ${loot.length ? `<div class="loot-drop"><strong>${icon("sword")}掉落装备</strong>
              ${loot.map(instance => `<span>${equipment.byId[instance.id].name}</span>`).join("")}</div>` : ""}
            <div class="result-box"><p>${battle.reward ? "金币已存入城镇金库。" : "队伍回到镇上休息。"}${needsCare ? "倒下的伙伴已送医。" : ""}</p>
              <div class="heading-actions">
                ${loot.length ? '<button type="button" class="button" data-action="show-gear">装备库</button>' : ""}
                ${needsCare ? '<button type="button" class="button" data-action="show-hospital">医院</button>' : ""}
                <button type="button" class="button button-green" data-action="close-battle">${icon("map", true)}返回探索地图</button>
              </div>
            </div>`}</div>
        </section>
        <div class="battle-side">
          <section class="panel"><div class="section-title"><h2>${icon("paw")}出战队伍</h2></div>
            <div class="team-list">${battle.party.map(unit => {
              const current = unit.uid === battle.activeUid;
              const species = byId(unit.id);
              return `<div class="team-member battle-member" data-active="${current}" data-fainted="${unit.hp <= 0}">
                ${sprite(unit.id)}<div class="member-info"><strong>${species.name}</strong><small>Lv.${unit.level} · ${unit.hp} / ${unit.maxHp}</small></div>
                ${live && !current && unit.hp > 0 ? `<button type="button" class="button" data-action="switch" data-value="${unit.uid}" aria-label="换上${species.name}">换上</button>` : ""}
                ${current && live ? '<small class="offer-level">在场</small>' : ""}
              </div>`;
            }).join("")}</div>
          </section>
          <section class="panel"><div class="section-title"><h2>${icon("book")}战斗记录</h2></div>
            <ol class="battle-log" aria-live="polite">${battle.log.map(line => `<li>${escape(line)}</li>`).join("")}</ol>
          </section>
        </div>
      </div>`;
    drawCanvases(root);
    const log = root.querySelector(".battle-log");
    log.scrollTop = log.scrollHeight;
  }

  function chart() {
    const entries = Object.entries(world.types);
    const marks = entries.map(([, type]) => `<th scope="col" title="${type.name}">${type.name}</th>`).join("");
    const lines = entries.map(([attacker, type]) => `<tr><th scope="row">${type.name}</th>${entries.map(([defender]) => {
      const value = world.typeChart[attacker][defender];
      const effect = value === 0 ? "immune" : value > 1 ? "up" : value < 1 ? "down" : "normal";
      return `<td data-effect="${effect}">×${value}</td>`;
    }).join("")}</tr>`).join("");
    return `<details class="panel chart-panel" id="type-chart" ${ui.chartOpen ? "open" : ""}>
      <summary>属性克制表</summary><p>每行是出招属性，每列是对手属性。面对双属性对手时，将两列的倍率相乘。</p>
      <div class="chart-scroll"><table class="chart"><thead><tr><th scope="col">攻／守</th>${marks}</tr></thead><tbody>${lines}</tbody></table></div>
    </details>`;
  }

  function renderDex() {
    const root = element("view-dex");
    root.innerHTML = heading("dex-title", "宝可梦图鉴", "关都 001–151 号 · 查看属性、特性与六项种族值。",
      `<button type="button" class="button" data-action="show-chart">${icon("book")}克制表</button>`) + `
      <section class="panel dex-panel">
        <div class="section-title"><h2>${icon("book")}名录</h2><small>已遇见 ${state().discovered.length} / ${world.species.length}</small></div>
        <div class="dex-toolbar">
          <input id="dex-search" type="search" placeholder="搜索编号或名字" aria-label="搜索编号或名字" value="${escape(ui.dexSearch)}" autocomplete="off">
          <select id="dex-type" aria-label="筛选属性"><option value="">所有属性</option>
            ${Object.entries(world.types).map(([key, type]) => `<option value="${key}" ${key === ui.dexType ? "selected" : ""}>${type.name}</option>`).join("")}
          </select>
          <button type="button" class="button button-quiet" data-action="seen" aria-pressed="${ui.dexSeen}">${ui.dexSeen ? "显示所有伙伴" : "只看已遇见"}</button>
        </div>
        <div id="dex-results"></div>
      </section>${chart()}`;
    element("type-chart").addEventListener("toggle", event => { ui.chartOpen = event.currentTarget.open; });
    renderDexResults();
  }

  function renderDexResults() {
    const root = element("dex-results");
    const query = ui.dexSearch.trim().replace(/^#/, "");
    const digits = /^\d+$/.test(query) ? Number(query) : null;
    const seen = new Set(state().discovered);
    const matches = world.species.filter(species =>
      (digits !== null ? species.id === digits : species.name.includes(query)) &&
      (!ui.dexType || species.types.includes(ui.dexType)) && (!ui.dexSeen || seen.has(species.id)));
    const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
    ui.dexPage = Math.max(0, Math.min(ui.dexPage, totalPages - 1));
    const from = ui.dexPage * pageSize;
    root.innerHTML = `
      <div class="dex-grid">${matches.slice(from, from + pageSize).map(species => `
        <button type="button" class="dex-entry" data-action="detail" data-value="${species.id}" aria-label="查看 ${pad(species.id)} ${species.name}">
          <span class="dex-art" style="${spriteStyle(species)}">${sprite(species.id)}<small>#${pad(species.id)}</small>${seen.has(species.id) ? '<span class="dex-state">已遇见</span>' : ""}</span>
          <span class="dex-info"><strong>${species.name}</strong>${typePills(species.types)}</span>
        </button>`).join("")}</div>
      ${matches.length ? "" : '<p class="empty">没有符合筛选的伙伴。</p>'}
      <div class="dex-footer"><span role="status">找到 ${matches.length} 种伙伴</span>
        ${totalPages > 1 ? `<span class="dex-pagination">
          <button type="button" class="button" data-action="dex-prev" ${ui.dexPage === 0 ? "disabled" : ""}>上一页</button>
          <span>${ui.dexPage + 1} / ${totalPages}</span>
          <button type="button" class="button" data-action="dex-next" ${ui.dexPage >= totalPages - 1 ? "disabled" : ""}>下一页</button>
        </span>` : ""}</div>`;
    drawCanvases(root);
  }

  const dialog = element("creature-dialog");

  function showCreature(id, unit = null) {
    const species = byId(id);
    const habitats = world.regions.filter(region => species.habitats.includes(region.id));
    const stats = Object.entries(gearStatLabels);
    const values = unit ? game.unitStats(unit.uid) : species.baseStats;
    const nature = unit ? game.unitNature(unit.uid) : null;
    const ability = unit ? game.unitAbility(unit.uid) : null;
    dialog.setAttribute("aria-labelledby", "creature-name");
    dialog.innerHTML = `<div class="dialog-top"><h2 id="creature-name">#${pad(id)} ${species.name}</h2>
      <button class="tool-button" type="button" data-action="close-detail" aria-label="关闭资料" autofocus>${icon("close")}</button></div>
      <div class="dialog-poster">${sprite(id)}<div>${rarity(species.tier)}${typePills(species.types)}
      <p>${escape(species.summary ?? "")}</p></div></div>
      <dl class="dialog-details">
        ${ability ? `<div><dt>特性 · ${escape(ability.name)}</dt><dd>${escape(ability.effect)}</dd></div>` :
          species.abilities.map(item => `<div><dt>特性 · ${escape(item.name)}</dt><dd>${escape(item.effect)}</dd></div>`).join("")}
        <div><dt>${nature ? `性格 · ${nature.name}` : "个体性格"}</dt><dd>${nature ? escape(nature.effect) : "招募时确定，同一种宝可梦可以具有不同性格。"}</dd></div>
        <div><dt>游戏内栖息地</dt><dd>${habitats.map(region => `${region.name} Lv.${region.minLevel}–${region.maxLevel}`).join("、")}</dd></div>
      </dl>
      <div class="detail-stats">${stats.map(([key, label]) => `<div><strong>${values[key]}</strong><small>${unit ? "" : "种族"}${label}</small></div>`).join("")}</div>
      ${!unit ? `<p class="species-source">${escape(species.statLabel)} · 图像与资料来自本机图鉴</p>` : ""}`;
    drawCanvases(dialog);
    if (!dialog.open) dialog.showModal();
  }

  function render() {
    refreshWallet();
    for (const id of viewIds) element("view-" + id).hidden = id !== ui.view;
    document.querySelectorAll(".navigation button").forEach(button => {
      if (button.dataset.view === ui.view) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    ({ town: renderTown, recruit: renderRecruit, residents: renderResidents, explore: renderExplore, dex: renderDex })[ui.view]();
    updateClockLabels();
  }

  function navigate(view) {
    if (!viewIds.includes(view)) return;
    ui.view = view;
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function handle(result, message) {
    if (!result.ok) return notify(result.reason, true);
    render();
    if (message) notify(typeof message === "function" ? message(result) : message);
  }

  function showRecruitSection(id) {
    if (ui.view !== "recruit") navigate("recruit");
    const section = element(id);
    section.scrollIntoView({ block: "start", behavior: "instant" });
    section.setAttribute("tabindex", "-1");
    section.focus({ preventScroll: true });
  }

  function settleClock() {
    const previous = state();
    const { report } = game.settle();
    if (report && (report.days || report.attempts || report.recovered?.length)) ui.idleReport = report;
    if (report || state() !== previous) {
      refreshWallet();
      const activeMenu = document.activeElement?.matches("select, input");
      if (!activeMenu && ["town", "recruit", "explore"].includes(ui.view) &&
        state().battle?.status !== "active") render();
    }
    updateClockLabels();
  }

  function cancelBuild() {
    ui.building = null;
    renderTown();
  }

  const actions = {
    management: value => { managementTab = value; renderManagement(); },
    "town-goals": () => { managementTab = "goals"; renderManagement(); element("town-management").scrollIntoView({block:"start",behavior:"instant"}); },
    "claim-goal": value => handle(game.claimGoal(value), "发展奖励已入账"),
    research: value => handle(game.research(value), "研究完成"),
    facility: value => { const [x,y] = value.split(",").map(Number); showBuilding(x,y); },
    "close-building": () => element("building-dialog").close(),
    "ask-demolition": () => { if (activeBuilding) showBuilding(activeBuilding.x,activeBuilding.y,true); },
    "cancel-demolition": () => { if (activeBuilding) showBuilding(activeBuilding.x,activeBuilding.y); },
    "confirm-demolition": () => {
      if (!activeBuilding) return;
      const result = game.demolishBuilding(activeBuilding.x,activeBuilding.y);
      if (!result.ok) return notify(result.reason,true);
      element("building-dialog").close();
      activeBuilding = null;
      render();
      notify(result.refund ? `设施已拆除，返还 ${format(result.refund)} 金币` : "设施已拆除");
    },
    "upgrade-building": () => {
      const result = game.upgradeBuilding(activeBuilding.x,activeBuilding.y);
      if (!result.ok) return notify(result.reason,true);
      render();
      showBuilding(activeBuilding.x,activeBuilding.y);
      notify("设施升级完成");
    },
    "open-dispatch": () => { ui.exploreMode = "dispatch"; navigate("explore"); },
    "explore-mode": value => { ui.exploreMode = value; renderExplore(); updateClockLabels(); },
    "dispatch-region": value => { ui.dispatchRegion = value; renderExplore(); updateClockLabels(); },
    "start-expedition": value => handle(game.startExpedition(value), `小队出发 · ${routes.get(value).name}`),
    "pause-expedition": () => handle(game.pauseExpedition(), "派遣已暂停，路线进度已保存"),
    grid: () => { ui.grid = !ui.grid; renderTown(); },
    "zoom-in": () => { ui.zoom = map.setZoom(ui.zoom + .25); renderTown(); },
    "zoom-out": () => { ui.zoom = map.setZoom(ui.zoom - .25); renderTown(); },
    "map-home": () => { ui.zoom = map.resetCamera(); renderTown(); },
    "cancel-build": cancelBuild,
    "road-mode": value => {
      if (!roadModes.has(value)) return;
      ui.building = ui.building === value ? null : value;
      renderTown();
      if (ui.building && matchMedia("(max-width: 780px)").matches) element("map-stage").scrollIntoView({block:"center",behavior:"instant"});
    },
    category: value => { ui.buildCategory = value; renderTown(); },
    building: value => {
      const allowed = game.constructionStatus(value);
      if (!allowed.available) return notify(allowed.reason,true);
      ui.building = ui.building === value ? null : value;
      renderTown();
      if (ui.building && matchMedia("(max-width: 780px)").matches) {
        element("map-stage").scrollIntoView({ block: "center", behavior: "instant" });
      }
    },
    "offer-tier": value => { ui.offerTier = Number(value); renderRecruit(); },
    recruit: value => handle(game.recruit(Number(value)), `${byId(value).name}加入城镇`),
    unit: value => { const unit = state().roster.find(entry => entry.uid === value); showCreature(unit.id,unit); },
    team: value => handle(game.toggleTeam(value)),
    resident: value => { selectResident(value); renderResidents(); },
    "next-dialogue": () => {
      const key = conversationKey();
      ui.conversationCounts.set(key, (ui.conversationCounts.get(key) ?? 0) + 1);
      renderResidents();
    },
    "show-gear": () => showRecruitSection("equipment"),
    "show-hospital": () => showRecruitSection("hospital"),
    equip: value => handle(game.equip(ui.gearUnit, value), "装备已穿戴"),
    unequip: value => handle(game.unequip(ui.gearUnit, value), "装备已卸下"),
    craft: value => handle(game.craft(value), "装备打造完成"),
    dismantle: value => handle(game.dismantle(value), "装备已分解为材料"),
    "gear-prev": () => { ui.gearPage -= 1; renderRecruit(); },
    "gear-next": () => { ui.gearPage += 1; renderRecruit(); },
    explore: value => handle(game.startBattle(value)),
    attack: value => handle(game.battleAction({ type: "attack", moveId: value })),
    guard: () => handle(game.battleAction({ type: "guard" })),
    heal: () => handle(game.battleAction({ type: "heal" })),
    switch: value => handle(game.battleAction({ type: "switch", uid: value })),
    retreat: () => handle(game.battleAction({ type: "retreat" })),
    "close-battle": () => handle(game.closeBattle()),
    detail: value => showCreature(Number(value)),
    "close-detail": () => dialog.close(),
    "show-chart": () => {
      ui.chartOpen = true;
      if (ui.view !== "dex") navigate("dex");
      const details = element("type-chart");
      details.open = true;
      details.querySelector("summary").focus({ preventScroll: true });
      details.scrollIntoView({ block: "start", behavior: "instant" });
    },
    seen: () => { ui.dexSeen = !ui.dexSeen; ui.dexPage = 0; renderDex(); },
    "dex-prev": () => { ui.dexPage -= 1; renderDexResults(); },
    "dex-next": () => { ui.dexPage += 1; renderDexResults(); }
  };

  document.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.dataset.view) return navigate(button.dataset.view);
    const { action, value } = button.dataset;
    if (!actions[action]) return;
    const keyboard = event.detail === 0;
    actions[action](value);
    if (keyboard && !button.isConnected && !dialog.open) {
      const candidate = [...document.querySelectorAll(`button[data-action="${action}"]`)]
        .find(item => !item.disabled && item.dataset.value === value);
      candidate?.focus({ preventScroll: true });
    }
  });

  document.addEventListener("input", event => {
    if (event.target.id !== "dex-search") return;
    ui.dexSearch = event.target.value;
    ui.dexPage = 0;
    renderDexResults();
  });

  document.addEventListener("change", event => {
    const { id, value } = event.target;
    if (id === "dex-type") {
      ui.dexType = value;
      ui.dexPage = 0;
      renderDexResults();
    } else if (id === "conversation-partner") {
      ui.partnerId = value;
      renderResidents();
      element(id).focus({ preventScroll: true });
    } else if (id === "gear-unit" || id === "gear-slot") {
      if (id === "gear-unit") ui.gearUnit = value;
      else { ui.gearSlot = value; ui.gearPage = 0; }
      renderRecruit();
      element(id).focus({ preventScroll: true });
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || dialog.open || element("building-dialog").open || ui.view !== "town" || !ui.building) return;
    cancelBuild();
  });

  const initialReport = game.settle().report;
  if (initialReport) {
    if (initialReport.days || initialReport.attempts || initialReport.recovered?.length) ui.idleReport = initialReport;
    if (initialReport.gold) notify(`离线入账 +${format(initialReport.gold)} 金币`);
  }
  render();
  world.assetsReady.then(() => {
    render();
  }).catch(() => notify("有宝可梦图片载入失败，请重新打开游戏。",true));
  window.setInterval(settleClock, 1000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) settleClock();
  });
})();
