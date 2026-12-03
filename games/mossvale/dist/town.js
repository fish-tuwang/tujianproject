(() => {
  'use strict';

  const W = 24;
  const H = 15;
  const WIDTH = 960;
  const HEIGHT = 580;
  const HALF_W = 24;
  const HALF_H = 12;
  const ORIGIN = { x: H * HALF_W + 12, y: 63 };

  const CATALOG = Object.freeze([
    { key: 'hall', name: '镇务所', category: '设施', size: 3, cost: 0, income: 20, beds: 2, fixed: true,
      description: '照料镇务，提供两张床位。' },
    { key: 'dorm', name: '林间宿舍', category: '民生', size: 2, cost: 220, income: 0, beds: 3,
      description: '增加 3 张床位，招募更多伙伴。' },
    { key: 'market', name: '露天集市', category: '经营', size: 2, cost: 260, income: 38, beds: 0,
      description: '出售山谷特产，每日收入 38 金币。' },
    { key: 'farm', name: '方格农园', category: '经营', size: 3, cost: 180, income: 30, beds: 0,
      description: '种植当季作物，每日收入 30 金币。' },
    { key: 'cafe', name: '山谷咖啡馆', category: '经营', size: 2, cost: 320, income: 56, beds: 0,
      bonus: { recruitDiscount: 5 }, description: '每日收入 56 金币，招募费用降低 5%。' },
    { key: 'workshop', name: '手作工坊', category: '经营', size: 3, cost: 480, income: 88, beds: 0,
      bonus: { rewardPercent: 10 }, description: '每日收入 88 金币，战斗金币奖励增加 10%。' },
    { key: 'clinic', name: '苔谷医院', category: '民生', size: 2, cost: 340, income: 0, beds: 0,
      bonus: { recoverPercent: 20 }, description: '伙伴在野外倒下后自动送医，到时康复。每次探索可补给 1 次，恢复 20% 生命。' },
    { key: 'training', name: '苔石训练场', category: '设施', size: 3, cost: 420, income: 0, beds: 0,
      bonus: { bonusXP: 20 }, description: '伙伴练习格斗与配合，战斗经验增加 20%。' },
    { key: 'weaponShop', name: '灵爪武具铺', category: '经营', size: 2, cost: 380, income: 32, beds: 0, unlockStars: 2,
      bonus: { attackBonus: 2 }, description: '打磨爪套和用具，每日收入 32 金币，伙伴攻击 +2。' },
    { key: 'armorShop', name: '山布护甲铺', category: '经营', size: 2, cost: 390, income: 34, beds: 0, unlockStars: 2,
      bonus: { defenseBonus: 2 }, description: '编制护甲与护带，每日收入 34 金币，伙伴防御 +2。' },
    { key: 'restaurant', name: '河畔食堂', category: '经营', size: 3, cost: 475, income: 72, beds: 0, unlockStars: 2,
      bonus: { rewardPercent: 5 }, description: '供应定食与远行便当，每日收入 72 金币，战斗金币增加 5%。' },
    { key: 'spring', name: '山泉浴场', category: '民生', size: 3, cost: 540, income: 42, beds: 0, unlockStars: 3,
      bonus: { recoverySpeed: 10 }, description: '用温泉帮助伙伴恢复，每日收入 42 金币，住院等待缩短 10%。' },
    { key: 'research', name: '生态研究站', category: '设施', size: 2, cost: 510, income: 0, beds: 0, unlockStars: 2,
      bonus: { bonusXP: 12 }, description: '整理野外调查笔记，战斗经验增加 12%。' },
  ].map(item => Object.freeze({ ...item, bonus: item.bonus && Object.freeze(item.bonus) })));
  const items = new Map(CATALOG.map(item => [item.key, item]));

  const initialBuildings = Object.freeze([
    { key: 'hall', x: 9, y: 4 },
    { key: 'dorm', x: 5, y: 6 },
    { key: 'clinic', x: 7, y: 6 },
    { key: 'farm', x: 12, y: 4 },
    { key: 'market', x: 13, y: 7 },
    { key: 'cafe', x: 6, y: 10 },
    { key: 'training', x: 12, y: 10 },
  ].map(Object.freeze));

  const LAYOUT_RULES = Object.freeze([
    { fromKey: 'farm', toKey: 'market', name: '田边集市', income: 18, expeditionSpeed: 0,
      description: '沿边相邻的农园和集市，每对每日增加 18 金币。' },
    { fromKey: 'workshop', toKey: 'market', name: '工坊寄售', income: 24, expeditionSpeed: 0,
      description: '沿边相邻的工坊和集市，每对每日增加 24 金币。' },
    { fromKey: 'clinic', toKey: 'dorm', name: '临近补给', income: 0, expeditionSpeed: 5,
      description: '沿边相邻的医院和宿舍，每对缩短 5% 探索时间，上限 10%。' },
    { fromKey: 'farm', toKey: 'restaurant', name: '田间餐桌', income: 22, expeditionSpeed: 0,
      description: '沿边相邻的农园和食堂，每对每日增加 22 金币。' },
    { fromKey: 'weaponShop', toKey: 'armorShop', name: '武装街', income: 25, expeditionSpeed: 0,
      description: '沿边相邻的武具铺和护甲铺，每对每日增加 25 金币。' },
  ].map(Object.freeze));

  const leftBank = [20,20,19,19,18,18,17,17,17,18,18,17,16,15,14];
  const rightBank = [22,22,22,21,21,20,20,20,21,21,22,22,23,24,24];
  const westWoods = [8,8,7,6,4,2,2,2,2,2,1,1,1,1,1];
  const northWoods = [4,4,4,3,2,2,2,1,1,1,2,2,2,2,3,3,2,2,2,1,0,0,0,2];
  const directions = [[1,0], [0,1], [-1,0], [0,-1]];

  function terrainAt(x, y) {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= W || y < 0 || y >= H) return null;
    const river = x >= leftBank[y] && x <= rightBank[y];
    if (y === 9) return river ? 'bridge' : 'path';
    if (river) return 'water';
    if ((x === 10 && y >= 7 && y <= 12) || (x === 9 && y >= 12) || (x === 6 && y === 8)) return 'path';
    if (x < westWoods[y] || y < northWoods[x] || (x === 23 && y < 6)) return 'forest';
    return 'grass';
  }

  function canPlace(buildings, key, x, y) {
    const item = items.get(key);
    if (!item || item.fixed) return { ok: false, reason: '这座建筑不能在这里施工。' };
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + item.size > W || y + item.size > H) {
      return { ok: false, reason: '建筑必须完整放在地图内。' };
    }
    for (const building of buildings) {
      const size = items.get(building.key)?.size;
      if (size && x < building.x + size && x + item.size > building.x &&
          y < building.y + size && y + item.size > building.y) return { ok: false, reason: '这片格子已有建筑。' };
    }
    for (let row = y; row < y + item.size; row += 1) {
      for (let col = x; col < x + item.size; col += 1) {
        if (terrainAt(col, row) !== 'grass') return { ok: false, reason: '施工需要连续的空草地。' };
      }
    }
    return { ok: true, reason: '' };
  }

  function sharesEdge(a, b) {
    const right = a.x + a.size;
    const bottom = a.y + a.size;
    const otherRight = b.x + b.size;
    const otherBottom = b.y + b.size;
    return ((right === b.x || otherRight === a.x) && a.y < otherBottom && b.y < bottom)
      || ((bottom === b.y || otherBottom === a.y) && a.x < otherRight && b.x < right);
  }

  function countAdjacentPairs(first, second) {
    const assignments = new Map();
    function assign(current, visited) {
      for (const neighbor of second) {
        if (visited.has(neighbor) || !sharesEdge(current, neighbor)) continue;
        visited.add(neighbor);
        const previous = assignments.get(neighbor);
        if (!previous || assign(previous, visited)) {
          assignments.set(neighbor, current);
          return true;
        }
      }
      return false;
    }
    for (const building of first) assign(building, new Set());
    return assignments.size;
  }

  function layoutBonuses(buildings) {
    const byKey = new Map();
    const seen = new Set();
    for (const { key, x, y } of buildings) {
      const size = items.get(key)?.size;
      if (!size || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + size > W || y + size > H) continue;
      const position = `${key}:${x}:${y}`;
      if (seen.has(position)) continue;
      seen.add(position);
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push({ x, y, size });
    }
    const links = [];
    let income = 0;
    let expeditionSpeed = 0;
    for (const rule of LAYOUT_RULES) {
      const count = countAdjacentPairs(byKey.get(rule.fromKey) ?? [], byKey.get(rule.toKey) ?? []);
      if (!count) continue;
      const link = { name: rule.name, description: rule.description, count,
        income: count * rule.income, expeditionSpeed: Math.min(10, count * rule.expeditionSpeed) };
      income += link.income;
      expeditionSpeed += link.expeditionSpeed;
      links.push(link);
    }
    return { income, expeditionSpeed, links };
  }

  function project(x, y, z = 0, origin = ORIGIN) {
    return { x: origin.x + (x - y) * HALF_W, y: origin.y + (x + y) * HALF_H - z };
  }

  function unproject(x, y) {
    const across = (x - ORIGIN.x) / HALF_W;
    const down = (y - ORIGIN.y) / HALF_H;
    return { x: Math.floor((down + across) / 2), y: Math.floor((down - across) / 2) };
  }

  function cellPosition(x, y) {
    return project(x + 0.5, y + 0.5);
  }

  function makeCanvas(document, width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function rect(ctx, color, x, y, width, height) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
  }

  function polygon(ctx, color, points, edge) {
    ctx.beginPath();
    points.forEach(({ x, y }, index) => {
      if (index) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (edge) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = edge;
      ctx.stroke();
    }
  }

  function line(ctx, color, start, end, width = 1) {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function surface(ctx, p, color, x, y, w, h, z = 0, border) {
    polygon(ctx, color, [p(x,y,z), p(x+w,y,z), p(x+w,y+h,z), p(x,y+h,z)], border);
  }

  function block(ctx, p, [top, east, south], x, y, w, d, height, z = 0) {
    const a = p(x,y,z+height);
    const b = p(x+w,y,z+height);
    const c = p(x+w,y+d,z+height);
    const e = p(x,y+d,z+height);
    polygon(ctx,east,[b,c,p(x+w,y+d,z),p(x+w,y,z)]);
    polygon(ctx,south,[e,c,p(x+w,y+d,z),p(x,y+d,z)]);
    polygon(ctx,top,[a,b,c,e]);
  }

  function seed(x, y, extra = 0) {
    return (Math.imul(x + 303, 7334147) ^ Math.imul(y + 301, 22695477) ^ Math.imul(extra + 19, 6849283)) >>> 0;
  }

  const groundColors = {
    grass: ['#9fbb55','#a8c25a','#a7bf56','#aac45d','#a3bd58','#b0c763'],
    forest: ['#658742','#6c9046','#6f9449','#75984a'],
    water: ['#4ca69e','#489d99','#53aaa2','#4aa5a3','#43968f'],
    path: ['#dfbd76','#e4c780','#d8b675','#e2c47d'],
    bridge: ['#b58655'],
  };

  function displayedTerrain(x, y) {
    const inside = terrainAt(x,y);
    if (inside) return inside;
    const row = Math.max(0, Math.min(H - 1, y));
    const drift = y < 0 ? Math.floor(-y / 4) : -Math.max(0,Math.floor((y-H+1)/4));
    if (x >= leftBank[row]+drift && x <= rightBank[row]+drift) return 'water';
    if (y === 9 || (x === 9 && y >= H && y < H + 4)) return 'path';
    if (x < 0 && y > 7 && y < 12) return 'grass';
    return 'forest';
  }

  function beach(ctx, x, y, direction, color, offset, width) {
    const edges = [[1-offset-width,0,width,1],[0,1-offset-width,1,width],[offset,0,width,1],[0,offset,1,width]];
    surface(ctx, project, color, x + edges[direction][0], y + edges[direction][1], edges[direction][2], edges[direction][3]);
  }

  function paintGround(ctx) {
    rect(ctx, '#49673e', 0,0,WIDTH,HEIGHT);
    const props = [];
    for (let y = -27; y < 36; y += 1) {
      for (let x = -24; x < 46; x += 1) {
        const point = cellPosition(x,y);
        if (point.x < -50 || point.x > WIDTH+50 || point.y < -25 || point.y > HEIGHT+55) continue;
        const kind = displayedTerrain(x,y);
        const colors = groundColors[kind];
        const value = seed(x,y);
        const color = colors[value % colors.length];
        surface(ctx,project,color,x,y,1,1,0,color);
        const px = point.x;
        const py = point.y;
        if (kind === 'water') {
          directions.forEach(([dx,dy], index) => {
            if (displayedTerrain(x+dx,y+dy) !== 'water' && displayedTerrain(x+dx,y+dy) !== 'bridge') {
              beach(ctx,x,y,index,'#83bd9a',0,0.17);
              beach(ctx,x,y,index,'#c5c481',0,0.07);
            }
          });
          rect(ctx, value%5 === 0 ? '#97d2bd' : '#65b3a8', px-12+value%12, py-3, 5+value%9, 1);
          rect(ctx, '#3b918e',px-6,py+3,4+value%6,1);
          if (value%29 === 0) {
            rect(ctx,'#368679',px-4,py,10,3);
            rect(ctx,'#89ab5b',px-4,py-2,8,3);
            rect(ctx,'#efd196',px+1,py-4,2,2);
          }
        } else if (kind === 'bridge') {
          for (let board = 0; board < 6; board += 1) {
            surface(ctx,project,board%2 ? '#c79a60' : '#b98652',x+board/6,y,0.154,1);
            line(ctx,'#e7b776',project(x+board/6,y,1),project(x+board/6,y+1,1),1);
          }
          for (const edge of [0,1]) {
            line(ctx,'#6d553a',project(x,y+edge,7),project(x+1,y+edge,7),3);
            line(ctx,'#e5b479',project(x,y+edge,8),project(x+1,y+edge,8));
            const post = project(x+0.08,y+edge,0);
            rect(ctx,'#73513a',post.x-1,post.y-11,4,13);
            rect(ctx,'#dfaf71',post.x-2,post.y-12,5,2);
          }
        } else if (kind === 'path') {
          directions.forEach(([dx,dy], index) => {
            if (!['path','bridge'].includes(displayedTerrain(x+dx,y+dy))) beach(ctx,x,y,index,'#bba46b',0,0.10);
          });
          for (let i = 0; i < 6; i += 1) {
            const fleck = seed(x,y,i);
            rect(ctx, i%2 ? '#f0d497' : '#c8aa68',px-10+fleck%20,py-5+(fleck>>>5)%10,2+fleck%4,1);
          }
        } else {
          rect(ctx,'#819c4c',px-9,py+4,5,1);
          rect(ctx,'#b9ce72',px-4,py+2,2,2);
          rect(ctx,'#91a950',px+8,py-2,4,1);
          if (kind === 'forest' && value%9 !== 2) {
            props.push({ x:x+0.26+(value%21)/48, y:y+0.32+((value>>>6)%21)/48,
              kind:value%5===0?'leaf':'pine', size:29+(value>>>8)%27, seed:value });
          } else if (value%13 === 0) {
            props.push({ x:x+0.55,y:y+0.63,kind:'stone',size:14,seed:value });
          } else if (value%4 === 0) {
            rect(ctx,'#ede4a5',px-4,py-1,3,2);
            rect(ctx,'#d58c67',px,py+2,2,2);
            rect(ctx,'#d7c577',px+5,py,2,1);
          }
        }
      }
    }
    for (const [x,y,kind,size] of [
      [3.6,8.3,'lamp',20],[8.4,8.4,'lamp',20],[11.7,8.4,'lamp',20],[16.5,8.4,'lamp',20],
      [5.2,10.4,'flowers',15],[8.6,10.3,'flowers',15],[9.4,3.5,'leaf',36],[15.55,9.68,'flowers',15],
      [12.1,7.4,'flowers',15],[16.6,11.6,'leaf',36],[4.8,12.6,'leaf',32],[10.7,13.1,'stone',18],
      [18.2,8.1,'sign',17],[2,9.7,'sign',17],[10.8,12.7,'sign',18],[10.85,8.8,'fountain',27],
    ]) props.push({ x,y,kind,size,seed:seed(Math.floor(x),Math.floor(y)) });
    return props;
  }

  function disc(ctx,color,x,y,rx,ry) {
    for (let row = -ry; row <= ry; row += 1) {
      const span = Math.floor(rx * Math.sqrt(1 - (row/(ry+0.2))**2));
      rect(ctx,color,x-span,y+row,2*span+1,1);
    }
  }

  function drawProp(ctx, kind, size, value) {
    const x = 34;
    const y = 65;
    if (kind === 'pine' || kind === 'leaf') {
      const r = Math.floor(size*0.29);
      disc(ctx,'rgba(46,67,36,.35)',x+6,y+2,r+7,5);
      rect(ctx,'#6b4f34',x-2,y-16,6,16);
      rect(ctx,'#a67c46',x-2,y-13,2,12);
      if (kind === 'leaf') {
        disc(ctx,'#315d3d',x+1,y-size/2,r+7,r+2);
        disc(ctx,'#538343',x-2,y-size/2-3,r+5,r+1);
        disc(ctx,'#78a749',x-5,y-size/2-5,r,r-2);
        disc(ctx,'#97bb56',x-7,y-size/2-8,Math.max(4,r-4),Math.max(3,r-7));
        disc(ctx,'#6f9d44',x+6,y-size/2,r-1,r-4);
      } else {
        const top = y-size;
        const palette = value%2 ? ['#294d36','#396b43','#4f884b','#83a755'] : ['#285344','#376f4c','#559653','#8db75f'];
        for (const [fraction,half,rows] of [[0.49,r+3,0.41],[0.24,r+1,0.39],[0,r-2,0.42]]) {
          const yy = top + Math.round(fraction*size);
          const high = Math.round(rows*size);
          for (let lineNo=0; lineNo<high; lineNo+=1) {
            const span = 1+Math.floor(half*lineNo/high);
            rect(ctx,palette[0],x-span,yy+lineNo,span*2+2,1);
            rect(ctx,palette[1],x-span+1,yy+lineNo,span*2-1,1);
            if (span>2) rect(ctx,palette[2],x-span+2,yy+lineNo,span,1);
          }
          rect(ctx,palette[3],x-2,yy+3,2,1);
        }
      }
      return;
    }
    if (kind === 'fountain') {
      disc(ctx,'#738858',x,y,15,7);
      disc(ctx,'#b4b2a0',x,y-2,13,6);
      disc(ctx,'#4a948e',x,y-3,10,4);
      rect(ctx,'#9ab5a9',x-2,y-15,4,11);
      rect(ctx,'#d0d5bb',x-6,y-17,12,4);
      rect(ctx,'#82cfc5',x-5,y-13,2,8);
      rect(ctx,'#9bddd2',x+4,y-14,1,10);
      return;
    }
    if (kind === 'flowers') {
      disc(ctx,'#657e3e',x,y,10,4);
      for (const [dx,dy,c] of [[-6,-3,'#ffd776'],[-1,-2,'#f2ad8d'],[4,-4,'#e9db90'],[8,-1,'#f2a186']]) {
        rect(ctx,'#527741',x+dx,y+dy,2,4);
        rect(ctx,c,x+dx-1,y+dy-2,4,2);
      }
      return;
    }
    if (kind === 'stone') {
      disc(ctx,'#70865d',x+1,y,8,3);
      disc(ctx,'#a0aa91',x,y-2,6,3);
      rect(ctx,'#c4c9ad',x-3,y-4,4,1);
      return;
    }
    rect(ctx,'#704e36',x-1,y-size+3,4,size-2);
    rect(ctx,'#b18149',x-1,y-size+3,1,size-2);
    if (kind === 'lamp') {
      rect(ctx,'#625038',x-5,y-size-1,11,7);
      rect(ctx,'#f6d57e',x-3,y-size,7,5);
      rect(ctx,'#ffedaa',x-3,y-size,6,1);
      rect(ctx,'#7d643d',x-3,y-size-3,7,2);
    } else {
      rect(ctx,'#866143',x-8,y-size,17,7);
      rect(ctx,'#ddb477',x-7,y-size+1,15,4);
      rect(ctx,'#987845',x-3,y-size+2,8,1);
    }
  }

  const roofs = {
    hall: ['#e89c5b','#a14d39','#c96043','#7d4839','#f5b271'],
    dorm: ['#9dbb6c','#587340','#769957','#536940','#b5c484'],
    clinic: ['#8cceb0','#438477','#65ac97','#3d7165','#aed8b8'],
    market: ['#e7b06b','#a47443','#c98952','#775439','#f0ca86'],
    cafe: ['#eab665','#9e6c45','#c58b4e','#765638','#f0cb7c'],
    workshop: ['#b57d5d','#794937','#a9654c','#653e31','#d49360'],
    restaurant: ['#eb8a5b','#a45341','#c96d4c','#833d3d','#f6aa69'],
    weaponShop: ['#cc9855','#80583f','#a87a44','#664835','#e2b66c'],
    armorShop: ['#83a6b0','#456573','#638c99','#354e61','#b2c7bd'],
    research: ['#b5abc8','#706584','#9184aa','#62556d','#d5c4d6'],
  };
  const shades = {
    stone: ['#e6d0a0','#ac8d62','#d9b880'],
    green: ['#e6d4a6','#a2a677','#dcd6a0'],
    cream: ['#f4dfae','#b69d77','#e9c99b'],
    clay: ['#d9ad82','#976c51','#c9956d'],
    wood: ['#b9915c','#785739','#9e7449'],
    hedge: ['#91b55c','#527745','#709b4e'],
  };

  function frontRect(ctx,p,color,x,y,z,wide,high) {
    polygon(ctx,color,[p(x,y,z+high),p(x+wide,y,z+high),p(x+wide,y,z),p(x,y,z)]);
  }

  function sideRect(ctx,p,color,x,y,z,deep,high) {
    polygon(ctx,color,[p(x,y,z+high),p(x,y+deep,z+high),p(x,y+deep,z),p(x,y,z)]);
  }

  function sidePane(ctx,p,x,y,z) {
    sideRect(ctx,p,'#6a5943',x,y,z,0.35,11);
    sideRect(ctx,p,'#426b65',x+0.002,y+0.045,z+1,0.26,8);
    sideRect(ctx,p,'#8fbbae',x+0.004,y+0.044,z+6,0.26,2);
    sideRect(ctx,p,'#cdb482',x+0.006,y+0.148,z+1,0.047,8);
    sideRect(ctx,p,'#ddc690',x+0.008,y-0.02,z-1,0.40,2);
  }

  function windowPane(ctx,p,x,y,z) {
    frontRect(ctx,p,'#6c5642',x,y,z,0.37,10);
    frontRect(ctx,p,'#49776e',x+0.04,y+0.003,z+1,0.30,8);
    frontRect(ctx,p,'#a9d2b4',x+0.05,y+0.006,z+6,0.26,2);
    frontRect(ctx,p,'#dabb80',x+0.16,y+0.009,z+1,0.04,8);
    frontRect(ctx,p,'#f8dfab',x-0.02,y+0.014,z-1,0.42,2);
  }

  function house(ctx,p,kind,x,y,w,d,height,rise) {
    const [light,dark,mid,edge,glint] = roofs[kind];
    const wall = kind==='clinic' || kind==='research' ? shades.green : kind==='workshop' ? shades.clay : shades.cream;
    block(ctx,p,wall,x,y,w,d,height);
    sideRect(ctx,p,'#917957',x+w+0.004,y,1,d,3);
    sideRect(ctx,p,'#c2a473',x+w+0.006,y,4,d,1);
    sidePane(ctx,p,x+w+0.011,y+0.17,7);
    if(d>1.3) sidePane(ctx,p,x+w+0.012,y+d-0.53,7);
    if(kind==='hall') {
      sidePane(ctx,p,x+w+0.012,y+0.17,21);
      sidePane(ctx,p,x+w+0.013,y+d-0.53,21);
    }
    const left = x-0.11;
    const right = x+w+0.11;
    const back = y-0.14;
    const front = y+d+0.14;
    const ridge = y+d/2;
    polygon(ctx,dark,[p(left,back,height),p(right,back,height),p(right,ridge,height+rise),p(left,ridge,height+rise)],edge);
    polygon(ctx,dark,[p(right,back,height),p(right,ridge,height+rise),p(right,front,height)],edge);
    for (let strip=0; strip<6; strip+=1) {
      const t = strip/6;
      const s = (strip+1)/6;
      const at = ridge+(front-ridge)*t;
      const next = ridge+(front-ridge)*s;
      polygon(ctx,strip%3===0?light:mid,[p(left,at,height+rise*(1-t)),p(right,at,height+rise*(1-t)),
        p(right,next,height+rise*(1-s)),p(left,next,height+rise*(1-s))]);
      line(ctx,strip%2?mid:glint,p(left,at,height+rise*(1-t)),p(right,at,height+rise*(1-t)),1);
      for (let mark=0.21+(strip%2)*0.17; mark<w; mark+=0.31) {
        line(ctx,dark,p(x+mark,at,height+rise*(1-t)),p(x+mark,next,height+rise*(1-s)),1);
      }
    }
    line(ctx,edge,p(left,front,height-1),p(right,front,height-1),3);
    line(ctx,glint,p(left,ridge,height+rise),p(right,ridge,height+rise),2);
    const door = x+w/2-0.19;
    frontRect(ctx,p,'#705339',door,y+d+0.012,0,0.38,17);
    frontRect(ctx,p,kind==='clinic'?'#86a286':'#a4734c',door+0.04,y+d+0.02,1,0.29,15);
    const knob = p(door+0.23,y+d+0.026,7);
    rect(ctx,'#f3cc72',knob.x,knob.y,2,2);
    windowPane(ctx,p,x+0.12,y+d+0.02,6);
    windowPane(ctx,p,x+w-0.48,y+d+0.02,6);
    block(ctx,p,shades.stone,door-0.04,y+d,0.47,0.22,2);
  }

  function tinyFlag(ctx,p,x,y,z,color) {
    const top=p(x,y,z+14);
    const feet=p(x,y,z);
    rect(ctx,'#715538',feet.x,top.y,2,14);
    rect(ctx,color,top.x+2,top.y+1,11,5);
    rect(ctx,'#f6d996',top.x+2,top.y+1,10,1);
    rect(ctx,color,top.x+2,top.y+6,7,2);
  }

  function fence(ctx,p,x,y,w,axis) {
    const end = axis==='x'?p(x+w,y,6):p(x,y+w,6);
    line(ctx,'#886646',p(x,y,6),end,3);
    line(ctx,'#dab079',p(x,y,7),{x:end.x,y:end.y-1});
    for (let s=0;s<=w+0.01;s+=0.35) {
      const point=axis==='x'?p(x+s,y):p(x,y+s);
      rect(ctx,'#78583d',point.x-1,point.y-9,4,10);
      rect(ctx,'#d4ac75',point.x-1,point.y-9,4,2);
    }
  }

  function storefront(ctx,p,x,y,w,stripes) {
    for (let stripe=0;stripe<10;stripe+=1) {
      const left=x+stripe*w/10;
      polygon(ctx,stripes[stripe%2],[p(left,y,20),p(left+w/10,y,20),p(left+w/10,y+0.43,14),p(left,y+0.43,14)]);
    }
    line(ctx,'#9f6349',p(x,y+0.43,14),p(x+w,y+0.43,14),2);
    for (const left of [x,x+w-0.08]) block(ctx,p,shades.wood,left,y+0.36,0.08,0.08,14);
    block(ctx,p,shades.wood,x+0.23,y+0.25,w-0.47,0.17,6);
    for (let i=0;i<5;i+=1) {
      const [top,east,south]=[['#e8a85d','#a85640','#c37544'],['#a7c167','#577c46','#83a254'],
        ['#f2c67b','#b18a46','#cc9f56']][i%3];
      block(ctx,p,[top,east,south],x+0.28+i*(w-0.56)/5,y+0.26,0.14,0.14,3,6);
    }
  }

  function buildingArt(ctx,p,item,level) {
    const size=item.size;
    surface(ctx,p,'#668442',0.03,0.04,size-0.05,size-0.05);
    surface(ctx,p,'#c0a86e',0.10,0.10,size-0.23,size-0.24);
    surface(ctx,p,'#deca87',0.14,0.14,size-0.33,size-0.35);
    for (let n=0;n<7;n+=1) {
      const node=p(0.28+(n*17%31)*0.035,size-0.29+(n%3)*0.04);
      rect(ctx,n%2?'#c7ad74':'#ead598',node.x,node.y,3,1);
    }
    if (item.key==='farm') {
      surface(ctx,p,'#a17b4c',0.27,0.27,2.43,2.1);
      for(let row=0;row<5;row+=1) {
        const yy=0.38+row*0.38;
        surface(ctx,p,'#866443',0.36,yy,2.24,0.21);
        for(let column=0;column<7;column+=1) {
          const point=p(0.43+column*0.31,yy+0.08);
          rect(ctx,'#4b7041',point.x-2,point.y-3,5,4);
          rect(ctx,row%2?'#acc568':'#83ac51',point.x-3,point.y-5,6,3);
          if((column+row)%3===0) rect(ctx,'#e8a45b',point.x-1,point.y-1,3,2);
        }
      }
      fence(ctx,p,0.33,2.52,2.2,'x');
      block(ctx,p,shades.wood,2.11,2.14,0.4,0.39,10);
      surface(ctx,p,'#7bb7a8',2.17,2.20,0.27,0.26,10);
    } else if (item.key==='training') {
      surface(ctx,p,'#b3955d',0.33,0.34,2.28,2.22);
      surface(ctx,p,'#eed496',0.47,0.47,1.97,1.94);
      surface(ctx,p,'#c0a070',0.81,0.80,1.30,1.25,0,'#eadcb0');
      fence(ctx,p,0.24,0.31,2.25,'x');
      fence(ctx,p,0.29,0.31,2.01,'y');
      for (const x of [0.73,1.47,2.18]) {
        const foot=p(x,0.94), face=p(x,0.94,18);
        rect(ctx,'#8b623f',foot.x-1,foot.y-19,3,21);
        disc(ctx,'#8b5d42',face.x,face.y,8,8);
        disc(ctx,'#eccc8d',face.x,face.y-1,6,6);
        disc(ctx,'#be7258',face.x,face.y-1,3,3);
      }
      tinyFlag(ctx,p,2.35,2.46,0,'#bd7954');
    } else if (item.key==='spring') {
      block(ctx,p,['#91c9bc','#8b9073','#bdad87'],0.39,0.35,2.22,2.15,5);
      surface(ctx,p,'#5ca99f',0.53,0.50,1.94,1.84,6);
      for (const [x,y] of [[0.83,0.77],[1.26,1.23],[1.86,0.98],[1.57,1.76]]) {
        const steam=p(x,y,7);
        rect(ctx,'#a0c9b9',steam.x-4,steam.y,10,2);
        rect(ctx,'rgba(229,241,219,.70)',steam.x-1,steam.y-14,4,9);
        rect(ctx,'rgba(236,246,222,.90)',steam.x+2,steam.y-21,5,8);
      }
      fence(ctx,p,0.31,2.55,2.15,'x');
    } else {
      const large=size===3;
      const bodyW=size-0.57;
      const bodyD=size-(item.key==='market'||item.key==='cafe'||item.key==='restaurant'?1.21:0.94);
      const wallH=item.key==='hall'?37:large?26:21;
      const roofH=item.key==='hall'?22:large?17:14;
      house(ctx,p,item.key,0.28,0.22,bodyW,bodyD,wallH,roofH);
      if (['market','cafe','restaurant'].includes(item.key)) {
        storefront(ctx,p,0.35,0.24+bodyD,bodyW-0.15,item.key==='cafe'?['#fff0bb','#82a765']:['#efd097','#cf7d60']);
      }
      if (item.key==='hall') {
        block(ctx,p,shades.cream,1.01,0.72,0.67,0.57,15,wallH+9);
        house(ctx,(x,y,z=0)=>p(x,y,z+wallH+18),'hall',0.98,0.69,0.72,0.63,11,12);
        tinyFlag(ctx,p,1.29,1.01,wallH+40,'#efbc5b');
      } else if (item.key==='clinic') {
        const sign=p(0.97,0.24+bodyD,19);
        rect(ctx,'#e8ebc3',sign.x-7,sign.y-5,14,10);
        rect(ctx,'#6b9b74',sign.x-1,sign.y-4,3,8);
        rect(ctx,'#6b9b74',sign.x-4,sign.y-1,9,3);
      } else if (item.key==='workshop' || item.key==='restaurant') {
        block(ctx,p,shades.clay,2.04,0.53,0.28,0.28,24,wallH+6);
        block(ctx,p,shades.stone,2.01,0.50,0.34,0.34,3,wallH+30);
      } else if (item.key==='weaponShop' || item.key==='armorShop' || item.key==='research') {
        const sign=p(0.97,0.24+bodyD,19);
        rect(ctx,'#775c4c',sign.x-6,sign.y-4,12,7);
        rect(ctx,item.key==='research'?'#d1b4d8':'#e4cf94',sign.x-3,sign.y-3,6,4);
      }
      for (const x of [0.29,size-0.47]) {
        block(ctx,p,shades.clay,x,size-0.50,0.22,0.19,5);
        block(ctx,p,shades.hedge,x+0.018,size-0.49,0.18,0.16,4,5);
      }
    }
    if(level>1) {
      for(let rank=1;rank<Math.min(level,5);rank+=1) tinyFlag(ctx,p,0.15+rank*0.29,size-0.31,0,rank%2?'#e9ba67':'#7bb3a1');
      const badge=p(size-0.28,size-0.32,5);
      rect(ctx,'#503d35',badge.x-7,badge.y-8,14,10);
      ctx.font='bold 8px sans-serif';
      ctx.textAlign='center';
      ctx.fillStyle='#f7e5a9';
      ctx.fillText(String(level),badge.x,badge.y);
    }
  }

  const atlases = new WeakMap();
  function cacheFor(document) {
    if(!atlases.has(document)) atlases.set(document,new Map());
    return atlases.get(document);
  }

  function decorativeSprite(document, prop) {
    const cache=cacheFor(document);
    const key=`prop:${prop.kind}:${prop.size}:${prop.seed%2}`;
    if(!cache.has(key)) {
      const canvas=makeCanvas(document,68,71);
      drawProp(canvas.getContext('2d'),prop.kind,prop.size,prop.seed);
      cache.set(key,canvas);
    }
    return cache.get(key);
  }

  function buildingSprite(document, key, level=1) {
    const item=items.get(key);
    if(!item) return null;
    const cache=cacheFor(document);
    const id=`building:${key}:${level}`;
    if(!cache.has(id)) {
      const origin={x:item.size*HALF_W+4,y:key==='hall'?94:67};
      const canvas=makeCanvas(document,2*origin.x,origin.y+item.size*HALF_H*2+4);
      const ctx=canvas.getContext('2d');
      buildingArt(ctx,(x,y,z=0)=>project(x,y,z,origin),item,level);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let left=canvas.width, top=canvas.height, right=0, bottom=0;
      for(let y=0;y<canvas.height;y+=1) for(let x=0;x<canvas.width;x+=1) {
        if(pixels[(y*canvas.width+x)*4+3]<32) continue;
        left=Math.min(left,x);
        top=Math.min(top,y);
        right=Math.max(right,x+1);
        bottom=Math.max(bottom,y+1);
      }
      cache.set(id,{canvas,origin,pixels,bounds:{x:left,y:top,w:right-left,h:bottom-top}});
    }
    return cache.get(id);
  }

  function drawIcon(canvas,key) {
    const sprite=buildingSprite(canvas.ownerDocument,key);
    if(canvas.width===300 && canvas.height===150) {
      canvas.width=80;
      canvas.height=80;
    }
    const ctx=canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if(!sprite) return;
    const crop=sprite.bounds;
    const scale=Math.min((canvas.width-6)/crop.w,(canvas.height-6)/crop.h);
    const w=Math.round(crop.w*scale);
    const h=Math.round(crop.h*scale);
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(sprite.canvas,crop.x,crop.y,crop.w,crop.h,Math.round((canvas.width-w)/2),Math.round((canvas.height-h)/2),w,h);
  }

  function footprints(buildings) {
    return buildings.flatMap(b=>items.has(b.key)?[{...b,size:items.get(b.key).size}]:[]);
  }

  const occupied = (building,x,y)=>x>=building.x&&x<building.x+building.size&&y>=building.y&&y<building.y+building.size;
  const cellKey = ({x,y})=>y*W+x;

  function walkingSpace(sites) {
    const result=new Set();
    for(let y=0;y<H;y+=1) for(let x=0;x<W;x+=1) {
      if(['grass','path','bridge'].includes(terrainAt(x,y)) && !sites.some(b=>occupied(b,x,y))) result.add(y*W+x);
    }
    return result;
  }

  function entrance(site, walkable) {
    const middle=Math.floor(site.size/2);
    for (const cell of [{x:site.x+middle,y:site.y+site.size},{x:site.x+site.size,y:site.y+middle},
      {x:site.x-1,y:site.y+middle},{x:site.x+middle,y:site.y-1}]) {
      if(terrainAt(cell.x,cell.y) && walkable.has(cellKey(cell))) return cell;
    }
    return null;
  }

  function walkBetween(start,end,accessible) {
    const queue=[start];
    const trail=new Map([[cellKey(start),null]]);
    const endKey=cellKey(end);
    for(let index=0;index<queue.length;index+=1) {
      const cell=queue[index], id=cellKey(cell);
      if(id===endKey) {
        const route=[cell];
        let previous=trail.get(id);
        while(previous) { route.push(previous); previous=trail.get(cellKey(previous)); }
        return route.reverse();
      }
      const next=directions.map(([dx,dy])=>({x:cell.x+dx,y:cell.y+dy}))
        .sort((a,b)=>Number(terrainAt(b.x,b.y)==='path')-Number(terrainAt(a.x,a.y)==='path'));
      for(const step of next) {
        const key=cellKey(step);
        if(!terrainAt(step.x,step.y)||!accessible.has(key)||trail.has(key)) continue;
        trail.set(key,cell);
        queue.push(step);
      }
    }
    return [start];
  }

  const roleStops = {
    planner:['hall','market','square'], builder:['workshop','weaponShop','training','gate'],
    ferry:['bridge','market','square'], cook:['cafe','farm','restaurant','market'],
    medic:['clinic','spring','dorm','square'], scout:['gate','training','research','bridge'],
    clerk:['market','hall','dorm','square'],
  };
  const gathering = { square:{x:11,y:9}, gate:{x:2,y:9}, bridge:{x:20,y:9} };
  const companionStops = ['dorm','market','cafe','farm','training','weaponShop','armorShop','restaurant','research','spring'];

  function planWalk(stops, accessible) {
    const legs=[];
    let total=0;
    function push(from,to,length,activity) {
      legs.push({from,to,at:total,length,activity});
      total+=length;
    }
    stops.forEach(({cell,activity},index)=>{
      if(index===0) push(cell,cell,27,activity);
      const next=stops[(index+1)%stops.length];
      const path=walkBetween(cell,next.cell,accessible);
      for(let i=1;i<path.length;i+=1) push(path[i-1],path[i],14,null);
      if(path.length>1) push(path.at(-1),path.at(-1),22,next.activity);
    });
    return {legs,total};
  }

  function plansFor(sites, roster, recoveries, now, spriteFor, teamAway) {
    const accessible=walkingSpace(sites);
    const swatches=new Map();
    for(const site of sites) {
      const cell=entrance(site,accessible);
      if(cell && !swatches.has(site.key)) swatches.set(site.key,cell);
    }
    const at=key=>swatches.get(key)??gathering[key];
    const profiles=globalThis.MossResidents?.profiles??[];
    const members=roster.filter(member=>!teamAway.has(member.uid)).slice(0,9);
    const actors=profiles.map(profile=>({id:profile.id,speciesId:profile.speciesId,resident:true,
      keys:roleStops[profile.id]??['market','hall','square']}))
      .concat(members.map((member,index)=>{
        const recovery=recoveries[member.uid];
        const resting=recovery&&recovery.readyAt>now;
        const keys=resting?['clinic']:['dorm',companionStops[(index+1)%companionStops.length],
          companionStops[(index+3)%companionStops.length],'square','market'];
        return {id:member.uid,speciesId:member.id,resident:false,resting,keys};
      }));
    return actors.map((actor,index)=>{
      let stops=actor.keys.flatMap(key=>at(key)?[{cell:at(key),activity:key}]:[]);
      if(!stops.length) stops=[{cell:gathering.square,activity:'square'}];
      const plan=planWalk(stops,accessible);
      return {...actor,sprite:spriteFor(actor.speciesId),index,...plan};
    });
  }

  const WALK_PHASES=8, WALK_SIZE=32, WALK_MARGIN=4, WALK_SCALE=2;
  // Each region covers a limb on the original 32px sprite, from its joint to its tip.
  // The face, torso and props stay in place. Opposite phases alternate planted feet.
  const walkRigs=new Map([
    [3,   [[9,22,6,7,0],[23,22,6,7,4],[5,19,4,8,4],[26,19,4,8,0]]], // Venusaur
    [18,  [[22,25,4,5,0],[26,25,3,5,4],[10,13,11,10,0,'wing']]],   // Pidgeot
    [76,  [[10,22,7,9,0],[24,22,6,9,4]]],                          // Golem
    [80,  [[10,23,6,8,0],[21,22,6,9,4]]],                          // Slowbro
    [98,  [[7,21,7,7,0],[25,21,7,7,4]]],                           // Krabby
    [113, [[10,24,6,7,0],[23,24,6,7,4]]],                          // Chansey
    [126, [[12,23,5,7,0],[21,23,5,7,4],[8,16,6,5,4,'arm'],[25,16,6,5,0,'arm']]],
  ]);
  const defaultRig=[[10,22,7,10,0],[22,22,7,10,4]];
  // The atlas is not drawn facing one way: e.g. Golem faces left and Pidgeot right.
  // Frontal sprites have no left/right face to mirror (Krabby naturally scuttles).
  const rightFacing=new Set([2,18,21,28,38,53,61,66,100]);
  const frontFacing=new Set([3,35,41,42,44,50,51,52,56,65,68,74,81,82,90,91,92,98,99,101,
    102,103,109,110,114,120,121,122,124,132,138,139,140,143,145,150,151]);

  function moveFacing(speciesId,leg) {
    const from=cellPosition(leg.from.x,leg.from.y),to=cellPosition(leg.to.x,leg.to.y);
    const horizontal=Math.sign(to.x-from.x), depth=Math.sign(to.y-from.y);
    const source=frontFacing.has(speciesId)?0:rightFacing.has(speciesId)?1:-1;
    return {flip:source!==0&&horizontal!==0&&source!==horizontal,
      heading:depth,stride:source||horizontal||1};
  }
  const footForward=[1.35,0.65,-0.25,-1.25,-1.35,-0.55,0.45,1.25];
  const footLift=[0,0,0,0,0,1.55,2.45,1.4];
  const clampUnit=n=>Math.max(0,Math.min(1,n));

  function walkFrames(icon,speciesId,heading,stride) {
    const rig=walkRigs.get(speciesId)??defaultRig;
    const canvasSize=(WALK_SIZE+2*WALK_MARGIN)*WALK_SCALE;
    return Array.from({length:WALK_PHASES},(_,pose)=>{
      const frame=makeCanvas(icon.ownerDocument,canvasSize,canvasSize);
      const ctx=frame.getContext('2d');
      ctx.imageSmoothingEnabled=false;
      const tile=1, block=tile*WALK_SCALE;
      const offsets=rig.map(([cx,joint,half,length,shift,kind])=>{
        const phase=(pose+shift)%WALK_PHASES;
        const step=footForward[phase];
        return {cx,joint,half,length,kind,dx:kind==='wing'?step*.35:step*stride,
          dy:kind==='wing'?Math.sin(pose*Math.PI/4)*2.8:
            kind==='arm'?step*.6:step*heading*.32-footLift[phase]};
      });
      // Sample with drawImage only: file:// image canvases cannot be read in Chrome/Edge.
      for(let v=0;v<canvasSize;v+=block) {
        let run=null;
        const flush=()=>{
          if(run) ctx.drawImage(icon,run.x,run.y,run.length,tile,run.u,v,run.length*block,block);
          run=null;
        };
        for(let u=0;u<canvasSize;u+=block) {
          const x=(u+block/2)/WALK_SCALE-WALK_MARGIN, y=(v+block/2)/WALK_SCALE-WALK_MARGIN;
          let sx=x,sy=y;
          // Inverse sampling keeps the ankle attached instead of tearing out a translated rectangle.
          for(let iteration=0;iteration<2;iteration+=1) {
            let weight=0,dx=0,dy=0;
            for(const limb of offsets) {
              const side=clampUnit((limb.half-Math.abs(sx-limb.cx))/2);
              const travel=limb.kind==='wing'?clampUnit((15-sx)/10)*clampUnit(1-Math.abs(sy-limb.joint)/limb.length):
                clampUnit((sy-limb.joint)/limb.length);
              const strength=side*travel;
              if(strength>weight) {weight=strength;dx=limb.dx;dy=limb.dy;}
            }
            sx=x-weight*dx;sy=y-weight*dy;
          }
          const ix=Math.floor(sx),iy=Math.floor(sy);
          if(ix<0||iy<0||ix>=WALK_SIZE||iy>=WALK_SIZE) {flush();continue;}
          if(run&&iy===run.y&&ix===run.x+run.length) run.length+=1;
          else {flush();run={x:ix,y:iy,u,length:1};}
        }
        flush();
      }
      return frame;
    });
  }

  function currentActors(actors,ticks) {
    return actors.map(actor=>{
      const position=(actor.index*31+ticks)%actor.total;
      const legIndex=actor.legs.findIndex(entry=>position<entry.at+entry.length);
      const leg=actor.legs[legIndex];
      const t=(position-leg.at)/leg.length;
      const xx=leg.from.x+(leg.to.x-leg.from.x)*t;
      const yy=leg.from.y+(leg.to.y-leg.from.y)*t;
      const point=cellPosition(xx,yy);
      const lane=(actor.index%3-1)*5;
      const moving=leg.from!==leg.to;
      // A pause keeps the direction of arrival, including when the route loops.
      let facing=leg;
      for(let back=1;!moving&&back<actor.legs.length;back+=1) {
        const seen=actor.legs[(legIndex-back+actor.legs.length)%actor.legs.length];
        if(seen.from!==seen.to){facing=seen;break;}
      }
      return {...actor,x:point.x+lane,y:point.y+(actor.index%2)*2,activity:leg.activity,moving,
        ...moveFacing(actor.speciesId,facing),pose:(ticks+actor.index*3)%WALK_PHASES};
    });
  }

  const ACTOR_SIZE=34;
  function drawActor(ctx,actor) {
    const {x,y,sprite,moving,flip,resting,heading,stride,pose}=actor;
    const size=resting?30:ACTOR_SIZE;
    const frame=moving&&!resting?sprite.walk(heading,stride,pose):null;
    const lift=frame&&pose%4===2 ? .6 : 0;
    disc(ctx,'rgba(59,68,42,.29)',x+2,y-1,9,3);
    ctx.save();
    ctx.translate(Math.round(x),Math.round(y));
    if(flip) ctx.scale(-1,1);
    if(frame) {
      const margin=size*WALK_MARGIN/WALK_SIZE;
      ctx.drawImage(frame,-size/2-margin,-size+1-margin-lift,size+2*margin,size+2*margin);
    } else ctx.drawImage(sprite.icon,-size/2,-size+1,size,size);
    ctx.restore();
    if(resting) {
      rect(ctx,'#fff0c2',x+6,y-38,11,9);
      rect(ctx,'#648b70',x+10,y-37,2,7);
      rect(ctx,'#648b70',x+8,y-35,6,2);
    }
  }

  function bubble(ctx,actor,text) {
    if(!actor) return;
    ctx.font='bold 10px sans-serif';
    ctx.textAlign='center';
    const width=Math.max(20,Math.ceil(ctx.measureText(text).width)+11);
    const center=Math.max(width/2+2,Math.min(WIDTH-width/2-2,actor.x));
    const top=actor.y-ACTOR_SIZE-20;
    rect(ctx,'#625136',center-width/2,top,width,17);
    rect(ctx,'#fff2cc',center-width/2+1,top+1,width-2,14);
    rect(ctx,'#625136',actor.x-2,top+15,5,4);
    rect(ctx,'#fff2cc',actor.x-1,top+14,3,4);
    ctx.fillStyle='#4e4836';
    ctx.fillText(text,center,top+11);
  }

  function mark(ctx,x,y,size,allowed) {
    surface(ctx,project,allowed?'rgba(250,235,141,.34)':'rgba(188,68,57,.42)',x,y,size,size,0,allowed?'#fff3b3':'#ffc3a1');
    if(size>1) {
      for(let index=1;index<size;index+=1) {
        const color=allowed?'#ecd78a':'#f59f84';
        line(ctx,color,project(x+index,y),project(x+index,y+size));
        line(ctx,color,project(x,y+index),project(x+size,y+index));
      }
    }
  }

  function paintGrid(ctx) {
    for(let x=0;x<=W;x+=1) line(ctx,'rgba(58,75,51,.19)',project(x,0),project(x,H));
    for(let y=0;y<=H;y+=1) line(ctx,'rgba(58,75,51,.19)',project(0,y),project(W,y));
  }

  function createMap(canvas, options={}) {
    const document=canvas.ownerDocument, view=document.defaultView;
    canvas.width=WIDTH;
    canvas.height=HEIGHT;
    if(canvas.tabIndex<0) canvas.tabIndex=0;
    const ctx=canvas.getContext('2d');
    const ground=makeCanvas(document,WIDTH,HEIGHT);
    const scene=makeCanvas(document,WIDTH,HEIGHT);
    const sceneCtx=scene.getContext('2d');
    sceneCtx.imageSmoothingEnabled=false;
    const props=paintGround(ground.getContext('2d')).map(prop=>{
      const point=project(prop.x,prop.y);
      return {cell:prop,depth:point.y,draw:context=>context.drawImage(decorativeSprite(document,prop),point.x-34,point.y-65)};
    });
    const world=globalThis.MossWorld;
    const sprites=new Map();
    let buildings=initialBuildings, sites=footprints(buildings), roster=[], recoveries={}, teamAway=new Set();
    let now=Date.now(), day=1, wins=0, planSignature='';
    let stage=[], buildingHits=[], plans=[], actors=[], grid=false, selected=null, cursor=null, highlighted=null;
    let zoom=1, anchor={x:440,y:285}, ticks=0, lastFrame=null, frameId, drag=null, moved=false;
    let alive=true, sceneChat=null, nextChat=41;
    const pairCounts=new Map();
    const reduceMotion=view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    function spriteFor(id) {
      if(!sprites.has(id)) {
        const icon=makeCanvas(document,32,32);
        const frames=new Map();
        let ready=false;
        sprites.set(id,{icon,walk(heading,stride,pose){
          if(!ready) return null;
          const key=heading*3+stride;
          if(!frames.has(key)) frames.set(key,walkFrames(icon,id,heading,stride));
          return frames.get(key)[pose];
        }});
        const result=world?.drawCreature(icon,id);
        if(result?.then) result.then(painted=>{ready=painted===true;if(alive) render();}).catch(()=>{});
      }
      return sprites.get(id);
    }

    function layoutStage() {
      sites=footprints(buildings);
      stage=props.filter(prop=>!sites.some(b=>occupied(b,prop.cell.x,prop.cell.y)));
      buildingHits=[];
      for(const building of sites) {
        const sprite=buildingSprite(document,building.key,building.level);
        const point=project(building.x,building.y);
        const base=project(building.x+building.size,building.y+building.size);
        const left=point.x-sprite.origin.x;
        const top=point.y-sprite.origin.y;
        const depth=base.y-6;
        stage.push({depth,draw:context=>context.drawImage(sprite.canvas,left,top)});
        buildingHits.push({building,left,top,sprite,depth});
      }
      stage.sort((a,b)=>a.depth-b.depth);
      buildingHits.sort((a,b)=>b.depth-a.depth);
    }

    function updatePlans() {
      const signature=[day,sites.map(b=>`${b.key}:${b.x}:${b.y}`).join('|'),
        roster.map(member=>`${member.uid}:${member.id}:${Boolean(recoveries[member.uid]?.readyAt>now)}:${teamAway.has(member.uid)}`).join('|')].join('/');
      if(signature===planSignature) return;
      planSignature=signature;
      plans=plansFor(sites,roster,recoveries,now,spriteFor,teamAway);
    }

    function selectChat() {
      if(reduceMotion || selected || sceneChat || ticks<nextChat) return;
      const residents=actors.filter(actor=>actor.resident);
      const pair=residents.flatMap((actor,index)=>residents.slice(index+1).map(other=>[actor,other]))
        .find(([a,b])=>Math.abs(a.x-b.x)<33&&Math.abs(a.y-b.y)<19);
      if(!pair) { nextChat=ticks+12; return; }
      const [first,second]=pair;
      const data=globalThis.MossResidents;
      const key=data.pairKey(first.id,second.id);
      const count=pairCounts.get(key)??0;
      const dialogue=data.getConversation(first.id,second.id,{count,day,wins,buildingCount:buildings.length});
      if(!dialogue?.lines.length) { nextChat=ticks+36; return; }
      pairCounts.set(key,count+1);
      sceneChat={lines:dialogue.lines.slice(0,2),start:ticks};
      nextChat=ticks+135;
    }

    function camera() {
      const width=WIDTH/zoom, height=HEIGHT/zoom;
      return {x:Math.max(0,Math.min(WIDTH-width,anchor.x-width/2)),
        y:Math.max(0,Math.min(HEIGHT-height,anchor.y-height/2)),width,height};
    }

    function render() {
      sceneCtx.drawImage(ground,0,0);
      if(grid) paintGrid(sceneCtx);
      actors=currentActors(plans,ticks);
      const depth=stage.concat(actors.map(actor=>({depth:actor.y,draw:context=>drawActor(context,actor)})));
      depth.sort((a,b)=>a.depth-b.depth);
      for(const object of depth) object.draw(sceneCtx);
      if(cursor) {
        if(selected&&items.has(selected)) {
          const item=items.get(selected), allowed=canPlace(buildings,selected,cursor.x,cursor.y).ok;
          if(allowed) {
            const point=project(cursor.x,cursor.y), sprite=buildingSprite(document,selected);
            sceneCtx.save();
            sceneCtx.globalAlpha=.56;
            sceneCtx.drawImage(sprite.canvas,point.x-sprite.origin.x,point.y-sprite.origin.y);
            sceneCtx.restore();
          }
          mark(sceneCtx,cursor.x,cursor.y,item.size,allowed);
        } else if(!highlighted) mark(sceneCtx,cursor.x,cursor.y,1,true);
      }
      if(sceneChat&&ticks-sceneChat.start>=38) sceneChat=null;
      selectChat();
      if(!selected && sceneChat) {
        const entry=sceneChat.lines[Math.min(sceneChat.lines.length-1,Math.floor((ticks-sceneChat.start)/19))];
        const lineText=Array.from(entry.text.trim());
        const text=lineText.length>12?`${lineText.slice(0,12).join('')}…`:entry.text;
        if(entry.residentId!==highlighted) bubble(sceneCtx,actors.find(actor=>actor.id===entry.residentId),text);
      }
      if(highlighted&&!selected) {
        const actor=actors.find(entity=>entity.id===highlighted);
        const place=items.get(actor?.activity);
        bubble(sceneCtx,actor,actor?.resting?'休养中':place?.name??'···');
      }
      const frame=camera();
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(scene,frame.x,frame.y,frame.width,frame.height,0,0,WIDTH,HEIGHT);
    }

    function update(config) {
      if(config.buildings) { buildings=config.buildings; layoutStage(); }
      grid=config.grid??grid;
      roster=config.roster??roster;
      recoveries=config.recoveries??recoveries;
      now=config.now??now;
      day=config.day??day;
      wins=config.wins??wins;
      if(config.awayUids) teamAway=new Set(config.awayUids);
      if('selected' in config) {
        selected=typeof config.selected==='object'?config.selected?.key??null:config.selected;
        if(selected) setHighlight(null);
      }
      updatePlans();
      render();
    }

    function setZoom(next) {
      if(Number.isFinite(next)) zoom=Math.max(1,Math.min(1.75,next));
      render();
      return zoom;
    }

    function projectedCell(x,y) {
      const point=cellPosition(x,y), frame=camera();
      return {x:(point.x-frame.x)*zoom,y:(point.y-frame.y)*zoom};
    }

    function pointFrom(event) {
      const bounds=canvas.getBoundingClientRect(), frame=camera();
      return {x:frame.x+(event.clientX-bounds.left)/bounds.width*frame.width,
        y:frame.y+(event.clientY-bounds.top)/bounds.height*frame.height};
    }

    function actorAt(point) {
      if(selected) return null;
      return actors.findLast(actor=>(actor.resident?options.onResident:options.onCompanion) &&
        Math.abs(point.x-actor.x)<ACTOR_SIZE/2 && point.y>=actor.y-ACTOR_SIZE && point.y<=actor.y+4)??null;
    }

    function interact(actor) {
      if(!actor) return false;
      if(actor.resident && options.onResident) { options.onResident(actor.id); return true; }
      if(!actor.resident && options.onCompanion) { options.onCompanion(actor.id); return true; }
      return false;
    }

    function setHighlight(actor) {
      const id=actor?.id??null;
      if(highlighted===id) return;
      highlighted=id;
      canvas.style.cursor=id?'pointer':'';
      options.onResidentHover?.(actor?.resident?id:null);
    }

    function setCursor(cell) {
      if(cursor?.x===cell?.x&&cursor?.y===cell?.y) return;
      cursor=cell;
      if(cursor) options.onHover?.(cursor.x,cursor.y);
    }

    function targetCell(point) {
      if(!selected) {
        const hit=buildingHits.find(({left,top,sprite})=>{
          const x=Math.floor(point.x-left), y=Math.floor(point.y-top);
          return x>=0 && x<sprite.canvas.width && y>=0 && y<sprite.canvas.height
            && sprite.pixels[(y*sprite.canvas.width+x)*4+3]>100;
        });
        if(hit) return {x:hit.building.x,y:hit.building.y};
      }
      return unproject(point.x,point.y);
    }

    function onDown(event) {
      moved=false;
      if(zoom<=1 || event.button!==0) return;
      const frame=camera();
      drag={id:event.pointerId,startX:event.clientX,startY:event.clientY,
        centerX:frame.x+frame.width/2,centerY:frame.y+frame.height/2};
    }

    function onUp() {
      drag=null;
      if(moved) canvas.style.cursor='';
    }

    function onMove(event) {
      if(drag&&drag.id===event.pointerId) {
        const changeX=event.clientX-drag.startX, changeY=event.clientY-drag.startY;
        if(moved || Math.hypot(changeX,changeY)>6) {
          moved=true;
          canvas.setPointerCapture(event.pointerId);
          const bounds=canvas.getBoundingClientRect(), frame=camera();
          anchor={x:drag.centerX-changeX*frame.width/bounds.width,y:drag.centerY-changeY*frame.height/bounds.height};
          setHighlight(null);
          setCursor(null);
          canvas.style.cursor='grabbing';
          render();
          return;
        }
      }
      const point=pointFrom(event), cell=targetCell(point);
      setHighlight(actorAt(point));
      setCursor(terrainAt(cell.x,cell.y)?cell:null);
      render();
    }

    function onLeave() { onUp(); setHighlight(null); setCursor(null); render(); }

    function onClick(event) {
      if(moved) { moved=false; return; }
      const point=pointFrom(event);
      if(interact(actorAt(point))) return;
      const cell=targetCell(point);
      if(terrainAt(cell.x,cell.y)) options.onCell?.(cell.x,cell.y);
    }

    const keys={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,1],ArrowRight:[0,-1]};
    function onKey(event) {
      if(event.key==='Escape') {onLeave(); return;}
      const step=keys[event.key];
      if(!step && event.key!=='Enter' && event.key!==' ') return;
      event.preventDefault();
      const current=cursor??{x:10,y:9};
      if(!step) {
        const actor=!selected&&actors.find(entity=>{
          const cell=unproject(entity.x,entity.y);
          return cell.x===current.x&&cell.y===current.y;
        });
        if(!interact(actor)) options.onCell?.(current.x,current.y);
        return;
      }
      const next={x:Math.min(W-1,Math.max(0,current.x+step[0])),y:Math.min(H-1,Math.max(0,current.y+step[1]))};
      const point=cellPosition(next.x,next.y), frame=camera();
      if(point.x<frame.x||point.x>frame.x+frame.width||point.y<frame.y||point.y>frame.y+frame.height) anchor=point;
      setHighlight(null);
      setCursor(next);
      render();
    }

    function animate(time) {
      if(!alive) return;
      if((lastFrame===null||time-lastFrame>=95)&&canvas.isConnected&&canvas.getClientRects().length) {
        lastFrame=time;
        ticks+=1;
        render();
      }
      frameId=view.requestAnimationFrame(animate);
    }

    layoutStage();
    updatePlans();
    render();
    const events=[['pointerdown',onDown],['pointerup',onUp],['pointercancel',onLeave],['pointermove',onMove],
      ['pointerleave',onLeave],['click',onClick],['keydown',onKey],['blur',onLeave]];
    events.forEach(([event,handler])=>canvas.addEventListener(event,handler));
    if(!reduceMotion&&view?.requestAnimationFrame) frameId=view.requestAnimationFrame(animate);
    return {update,setZoom,cellPosition:projectedCell,destroy(){
      alive=false;
      canvas.style.cursor='';
      if(frameId!==undefined) view.cancelAnimationFrame(frameId);
      events.forEach(([event,handler])=>canvas.removeEventListener(event,handler));
    }};
  }

  window.MossTown=Object.freeze({CATALOG,LAYOUT_RULES,W,H,WIDTH,HEIGHT,initialBuildings,
    terrainAt,canPlace,layoutBonuses,cellPosition,createMap,drawIcon});
})();
