(() => {
  "use strict";

  const glyphs = {
    house: [".....##.....","....####....","...##..##...","..##....##..",".##......##.","###......###","..#......#..","..#..##..#..","..#..##..#..","..#..##..#..","..########..","............"],
    paw: ["............","...##..##...","...##..##...",".##......##.",".##..##..##.","....####....","...######...","..########..","..########..","...##..##...","............","............"],
    talk: ["............","..########..",".#........#.",".#........#.",".#.#.#.#..#.",".#........#.",".#........#.","..########..","...#.#......","...##.......","...#........","............"],
    compass: ["....####....","..##....##..",".#........#.",".#....###.#.","#....###...#","#...####...#","#..####....#","#..###.....#",".#.#......#.",".#........#.","..##....##..","....####...."],
    book: ["............","#####..#####","#...####...#","#........#.#","#.##..#.##.#","#.....#....#","#.##..#.##.#","#.....#....#","#.....#....#","#...####...#","#####..#####","............"],
    sun: [".....##.....","..#..##..#..","............",".#..####..#.","...##++##...","##.#++++#.##","##.#++++#.##","...##++##...",".#..####..#.","............","..#..##..#..",".....##....."],
    coin: ["....####....","..##++++##..",".#++++++++#.",".#++@@@@++#.","#++@@++++++#","#++@+++@+++#","#++@+++@+++#","#++@@++@+++#",".#++@@@@++#.",".#++++++++#.","..##++++##..","....####...."],
    map: ["............","..##..##..#.",".#..##..###.",".#..##+##.#.",".#++##+#..#.",".#++#..#..#.",".#..#..#++#.",".#..#++#++#.",".#..##+#..#.",".###..##..#.",".#..##..##..","............"],
    grid: ["............",".##########.",".#..#..#..#.",".#..#..#..#.",".##########.",".#..#..#..#.",".#..#..#..#.",".##########.",".#..#..#..#.",".#..#..#..#.",".##########.","............"],
    hammer: ["............","....####....","...##++##...","...##++####.","....#######.","....#######.","...##.......","..##........",".##.........",".#..........","............","............"],
    plus: ["............","............",".....##.....",".....##.....",".....##.....","..########..","..########..",".....##.....",".....##.....",".....##.....","............","............"],
    minus: ["............","............","............","............","............","..########..","..########..","............","............","............","............","............"],
    bed: ["............",".#..........",".#..........",".####.......",".#..#..####.",".#######..#.",".##########.",".#........#.",".#........#.","............","............","............"],
    flag: ["............","..########..","..#+++++#...","..#++++#....","..#+++++#...","..########..","..#.........","..#.........","..#.........","..#.........",".####.......","............"],
    close: ["............","............","..##....##..","...##..##...","....####....",".....##.....",".....##.....","....####....","...##..##...","..##....##..","............","............"],
    lock: ["....####....","...##..##...","..##....##..","..##....##..",".##########.",".#++++++++#.",".#+++##+++#.",".#+++##+++#.",".#+++##+++#.",".#++++++++#.",".##########.","............"],
    sword: ["..........##",".........###",".......#####","......####..",".....####...","....####....",".#.####.....",".#####......","..###.......",".#####......","###.........","##.........."]
  };

  const colors = {
    sun: ["#dca34f", "#ffcc72"],
    coin: ["#a5662a", "#f5c25d", "#9b5a26"],
    map: ["#506749", "#83a67e"],
    hammer: ["#776247", "#b4a375"],
    flag: ["#646a45", "#acc077"],
    lock: ["#76684f", "#d7c69c"],
    sword: ["#798365", "#b6c299"]
  };
  const urls = new Map();

  function makeIcon(name, light) {
    const key = light ? name + "-light" : name;
    if (urls.has(key)) return urls.get(key);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 12;
    const ctx = canvas.getContext("2d");

    if (name === "brand") {
      const box = (color, x, y, w, h) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
      };
      box("#e4b663", 8, 1, 3, 3);
      box("#869b5c", 2, 5, 7, 5);
      box("#677d4a", 1, 7, 10, 3);
      box("#4e6a43", 0, 9, 12, 2);
      box("#7caf9a", 7, 8, 3, 1);
      box("#7caf9a", 6, 9, 3, 1);
      box("#8bc0aa", 5, 10, 3, 1);
      box("#38583e", 3, 2, 1, 7);
      box("#38583e", 2, 4, 3, 2);
      box("#38583e", 1, 6, 5, 2);
      box("#537449", 3, 4, 2, 1);
      box("#537449", 2, 6, 2, 1);
    } else {
      const palette = (light && name !== "coin" && name !== "sun") ? ["#e1e6c5", "#adc18e", "#c3d1ab"] :
        (colors[name] || ["#53684a", "#96ab78", "#956b39"]);
      const shades = Object.fromEntries(["#", "+", "@"].map((symbol, index) => [symbol, palette[index] || palette[0]]));
      glyphs[name]?.forEach((line, y) => {
        [...line].forEach((symbol, x) => {
          if (!shades[symbol]) return;
          ctx.fillStyle = shades[symbol];
          ctx.fillRect(x, y, 1, 1);
        });
      });
    }

    const url = canvas.toDataURL("image/png");
    urls.set(key, url);
    return url;
  }

  function icon(name, light = false) {
    return '<img class="icon" aria-hidden="true" alt="" src="' + makeIcon(name, light) + '">';
  }

  const scenes = {
    meadow: {sky:"#c4dbc2", haze:"#e1e7b6", far:"#93b574", near:"#789b58", ground:"#a1bc69", shade:"#829e50", speck:"#c6ce83", dark:"#5b8146", leaf:"#82a457", accent:"#edd49a"},
    forest: {sky:"#b6d3ac", haze:"#dce2b3", far:"#83a876", near:"#578258", ground:"#83a75d", shade:"#6b9055", speck:"#a2ba75", dark:"#375e43", leaf:"#5e884d", accent:"#e3c994"},
    coast: {sky:"#b1d8d4", haze:"#dee8c9", far:"#8fbbc2", near:"#629fae", ground:"#d7c08a", shade:"#c3a873", speck:"#eee0ab", dark:"#507963", leaf:"#7b9b61", accent:"#f6dda5"},
    mountain: {sky:"#b8ced0", haze:"#d7e1c8", far:"#8ea6a4", near:"#6a8992", ground:"#b1b792", shade:"#8e9e84", speck:"#ceccaf", dark:"#566775", leaf:"#7d938a", accent:"#e7ead7"},
    ruins: {sky:"#c6c1ce", haze:"#decac1", far:"#a9a5ad", near:"#80829e", ground:"#acac91", shade:"#909277", speck:"#c6c5aa", dark:"#575e68", leaf:"#747e78", accent:"#e8c3a6"},
    dungeon: {sky:"#55556c", haze:"#7e7181", far:"#73738b", near:"#5d5c72", ground:"#898292", shade:"#716878", speck:"#a39aab", dark:"#454353", leaf:"#806974", accent:"#ebbb8a"}
  };

  function random(seed) {
    return () => {
      seed = Math.imul(seed, 1664525) + 1013904223 | 0;
      return (seed >>> 0) / 4294967296;
    };
  }

  function drawLandscape(canvas, regionId, arena = false) {
    const region = scenes[regionId] ? regionId : "meadow";
    const p = scenes[region];
    const rand = random([...region].reduce((value, letter) => value + letter.charCodeAt(0), 61));
    const width = 240;
    const height = arena ? 106 : 90;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const box = (color, x, y, w, h) => {
      ctx.fillStyle = color;
      ctx.fillRect(Math.floor(x), Math.floor(y), w, h);
    };
    const stairHill = (color, x, foot, wide, tall) => {
      for (let row = 0; row < tall; row += 2) {
        const inset = Math.floor((row / tall) * wide / 6) * 3;
        box(color, x + inset, foot - row, wide - inset * 2, 2);
      }
    };
    const tree = (x, y, size) => {
      box(p.dark, x + size * 4, y + size * 11, size * 3, size * 4);
      box(p.dark, x + size * 4, y, size * 2, size * 2);
      box(p.dark, x + size * 3, y + size, size * 4, size * 5);
      box(p.dark, x + size * 2, y + size * 4, size * 6, size * 5);
      box(p.dark, x, y + size * 8, size * 10, size * 4);
      box(p.leaf, x + size * 2, y + size * 6, size * 3, size * 2);
      box(p.leaf, x + size, y + size * 9, size * 4, size * 2);
    };

    box(p.sky, 0, 0, width, height);
    box(p.haze, 0, 25, width, 21);
    box(p.accent, 178, 11, 11, 10);
    box(p.accent, 180, 9, 7, 14);
    for (const [x, y, w] of [[22,15,33], [91,8,26], [137,28,22], [204,20,20]]) {
      box("#fff5d78c", x, y, w, 3);
      box("#fff5d78c", x + 4, y - 3, w - 10, 3);
    }
    const peaks = region === "mountain" ? [41, 29, 43, 51] : [16, 25, 23, 20];
    peaks.forEach((height, i) => {
      const x = i * 66 - 25;
      stairHill(p.far, x, 56, 108, height);
      if (region === "mountain") stairHill(p.accent, x + 30, 65 - height, 47, 9);
    });
    for (let i = 0; i < 6; i += 1) stairHill(p.near, i * 51 - 32, 62, 80, 13 + rand() * 17);
    box(p.ground, 0, 55, width, height - 55);
    for (let x = 0; x < width; x += 9) {
      const y = 50 + Math.floor(rand() * 6);
      box(p.ground, x, y, 11, 8);
    }
    if (region === "coast") {
      for (let i = 0; i < 11; i += 1) {
        const y = 42 + i * 2;
        const x = 148 + i * 4;
        box(i % 3 === 0 ? "#89bcc2" : "#75aeb9", x, y, width - x, 2);
        box("#e3dec0", x - 4, y, 4, 2);
      }
      box("#6e9291", 221, 62, 19, 4);
      box("#967c5d", 37, 48, 6, 29);
      box("#6f9a6a", 23, 44, 32, 6);
      box("#527966", 20, 49, 13, 5);
      box("#527966", 44, 50, 15, 5);
    } else if (region === "forest") {
      for (let i = 0; i < 17; i += 1) tree(i * 16 - 7, 27 + rand() * 15, i % 4 === 0 ? 2 : 1);
      if (!arena) {
        tree(5, 45, 2);
        tree(213, 44, 2);
      }
    } else if (region === "ruins" || region === "dungeon") {
      for (const [x,y,w,h] of [[17,34,23,27], [45,39,8,21], [169,38,13,19], [196,30,28,29]]) {
        box(p.dark, x, y + 4, w, h);
        box("#9190a2", x, y, w - 3, h);
        box(p.leaf, x - 2, y, w + 2, 3);
        box("#696f80", x + 2, y + 8, w - 7, 2);
        box("#aaad9b", x + 1, y + 15, w - 6, 2);
      }
    } else {
      for (const [x,y,size] of [[4,31,2],[41,38,1],[199,41,1],[220,31,2]]) tree(x, y, size);
    }
    for (let i = 0; i < 95; i += 1) {
      const x = rand() * width;
      const y = 56 + rand() * (height - 55);
      const size = 1 + Math.floor(rand() * 4);
      box(i % 9 === 0 ? p.accent : i % 2 ? p.speck : p.shade, x, y, size, i % 11 === 0 ? 2 : 1);
    }
    if (arena) {
      for (const x of [28, 146]) {
        box(p.shade, x + 5, 88, 55, 4);
        box(p.shade, x, 91, 66, 5);
        box(p.speck, x + 3, 91, 60, 3);
      }
    } else {
      for (const x of [57, 77, 105, 146]) {
        box(p.dark, x, 76 + x % 6, 1, 3);
        box(p.accent, x - 1, 74 + x % 6, 3, 2);
      }
    }
  }

  window.MossVisuals = { icon, drawLandscape };
  document.querySelectorAll("[data-icon]").forEach(element => {
    element.innerHTML = icon(element.dataset.icon, Boolean(element.closest(".topbar, .button-green")));
  });
  const favicon = document.createElement("link");
  favicon.rel = "icon";
  favicon.href = makeIcon("brand");
  document.head.append(favicon);
})();
