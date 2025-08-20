(() => {
  const DATA_URL = "../data/new_articles.json";
  const GRASS_JSON_URL = "./sprites/grass/grass.json";
  const FLOWER_JSON_URL = "./sprites/flowers/flowers.json";

  const grassLayer = d3.select("#layer-grass");
  const flowerLayer = d3.select("#layer-flowers");
  const grid = { cols: 12, rows: 6, tileSize: 128 };

  // tooltip for the flower when the user hovers over
  const tooltip = d3
    .select("body")
    .append("div")
    .attr("class", "tooltip")
    .style("opacity", 0);

  const escapeHtml = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (m) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }[m])
    );

  // sprite lists
  let grassSheets = [];
  let flowerSheets = [];

  // track flower sprite animations
  const animTimers = new Map();
  let prevCount = -1;
  let flowerLoopId = null;

  // fetch json files with arrays of the flower and grass sprites
  async function loadArray(url) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`http ${res.status}`);
      const arr = await res.json();
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      console.warn("json:", url, e);
      return [];
    }
  }

  // load news articles and filter out ones without titles
  async function fetchArticles() {
    const res = await fetch(DATA_URL, { cache: "no-store" });
    const raw = await res.json();
    const arr = Array.isArray(raw) ? raw : [raw];
    return arr.filter((a) => {
      const t = (a && a.title ? a.title : "").trim();
      return !!t;
    });
  }

  // remove flower timers
  function clearFlowerTimers() {
    animTimers.forEach((id) => clearInterval(id));
    animTimers.clear();
  }
  function clearFlowerLoop() {
    if (flowerLoopId) {
      clearInterval(flowerLoopId);
      flowerLoopId = null;
    }
  }

  // random number generator for grass and flowers to add extra variety
  function randomNumber(a, b, salt = 0) {
    const x = Math.sin(a * 12.9898 + b * 78.233 + salt * 0.5) * 43758.5453;
    return x - Math.floor(x);
  }

  // create grass variation
  function chooseGrass(r, c, files) {
    let list = (
      files && files.length
        ? files
        : ["grass000.png", "grass001.png", "grass003.png", "grass002.png"]
    ).map((p) => p.split("/").pop());

    const grass000 = list.includes("grass000.png");
    const grass001 = list.includes("grass001.png");
    const grass003 = list.includes("grass003.png");

    let w0 = grass000 ? 0.38 : 0;
    let w1 = grass001 ? 0.38 : 0;
    let w3 = grass003 ? 0.18 : 0;

    const others = list.filter(
      (f) => f !== "grass000.png" && f !== "grass001.png" && f !== "grass003.png"
    );

    const r01 = randomNumber(r + 1, c + 1, 11);

    let acc = 0;
    if (w0 > 0 && r01 < (acc += w0)) return "grass000.png";
    if (w1 > 0 && r01 < (acc += w1)) return "grass001.png";
    if (w3 > 0 && r01 < (acc += w3)) return "grass003.png";

    // if we have no common grass sprites, choose one with random number
    if (others.length > 0) {
      const k = Math.floor(randomNumber(c + 3, r + 5, 23) * others.length);
      return others[k];
    }

    return list[Math.floor(randomNumber(r + 9, c + 13, 31) * list.length)];
  }

  // choose the flower sprite
  function pickFlowerPng(idx, r, c, files, life) {
    const n = Math.round(Number(life) || 0);
    const clamp = Math.max(0, Math.min(10, n));
    const desired = `flower${String(clamp).padStart(3, "0")}.png`;

    let list = (
      Array.isArray(files) && files.length
        ? files
        : ["flower000.png", "flower001.png", "flower002.png", "flower003.png"]
    ).map((p) => p.split("/").pop());

    const exact = list.indexOf(desired);
    if (exact >= 0) return list[exact];

    const r01 = randomNumber(idx + clamp + 3, r + 7, c + 11);
    return list[Math.floor(r01 * list.length)];
  }

  // create the grass layer
  function drawGrass() {
    grassLayer.selectAll("*").remove();

    // build full grid of cells
    const cells = [];
    for (let r = 0; r < grid.rows; r++)
      for (let c = 0; c < grid.cols; c++)
        cells.push({ r, c, idx: r * grid.cols + c });

    // one grass tile per cell
    const tiles = grassLayer
      .selectAll(".tile")
      .data(cells, (d) => d.idx)
      .join("div")
      .attr("class", "tile")
      .style("grid-column", (d) => d.c + 1)
      .style("grid-row", (d) => d.r + 1);

    tiles.each(function (d) {
      const el = d3.select(this);
      el.selectAll("*").remove();

      // weighted grass sprite selection to help with grass variety
      const filename = chooseGrass(d.r, d.c, grassSheets);
      const src =
        filename.startsWith("./") || filename.startsWith("/")
          ? filename
          : `./sprites/grass/${filename}`;

      el.append("img")
        .attr("class", "grass")
        .attr("src", src)
        .attr("alt", "grass");
    });
  }

  // spawn flower tile
  function spawnFlowerTile(d) {
    const el = flowerLayer
      .append("div")
      .datum(d)
      .attr("class", "tile")
      .style("grid-column", d.c + 1)
      .style("grid-row", d.r + 1);

    el.selectAll("*").remove();

    const life = Math.max(
      0,
      Math.min(10, Math.round(Number(d.life_length ?? 5)))
    );
    const file = pickFlowerPng(
      d.idx ?? 0,
      d.r ?? 0,
      d.c ?? 0,
      flowerSheets,
      life
    );
    const sheet =
      file.startsWith("./") || file.startsWith("/")
        ? file
        : `./sprites/flowers/${file}`;
    const sprite = el.append("div").attr("class", "anim-sprite");
    sprite.style("background-image", `url(${sheet})`);

    // frame speed based on life length/sentiment
    const frames = 8;
    const minSec = 20;
    const maxSec = 60;
    const totalSec = minSec + (life / 10) * (maxSec - minSec);
    const frameMs = Math.max(120, Math.floor((totalSec * 1000) / frames));

    // tooltip text
    const title = d.title || "Untitled";
    const descRaw = d.description || d.content || "";
    const short =
      descRaw.trim().replace(/\s+/g, " ").slice(0, 140) +
      (descRaw.length > 140 ? "…" : "");
    const lifeVal = Number.isFinite(Number(d.life_len))
      ? Number(d.life_len)
      : life;

    // tooltip behaviour
    function showTip(ev) {
      tooltip
        .html(
          `<div class="title">${escapeHtml(title)}</div>
           <div class="desc">${escapeHtml(short)}</div>
           <div class="meta">Life / Sentiment: ${escapeHtml(
             lifeVal
           )} / 10</div>`
        )
        .style("opacity", 1);
      positionTip(ev);
    }
    function hideTip() {
      tooltip.style("opacity", 0);
    }
    function positionTip(ev) {
      const pad = 14;
      const x = Math.min(window.innerWidth - 16, ev.clientX + pad);
      const y = Math.max(16, ev.clientY - pad);
      tooltip.style("left", x + "px").style("top", y + "px");
    }

    // click flower to open the article
    if (d.url) {
      el.classed("clickable", true)
        .attr("tabindex", 0)
        .on("click", () => window.open(d.url, "_blank", "noopener"))
        .on("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            window.open(d.url, "_blank", "noopener");
          }
        });
    }

    // mouse tooltip events
    el.on("mouseenter", (ev) => showTip(ev))
      .on("mousemove", (ev) => positionTip(ev))
      .on("mouseleave", () => hideTip());

    // run sprite animation, then remove the flower
    let f = (d.r * grid.cols + d.c) % frames;
    let shown = 0;
    const id = setInterval(() => {
      const x = (f / (frames - 1)) * 100;
      sprite.style("background-position", `${x}% 0%`);
      f = (f + 1) % frames;
      shown += 1;
      if (shown >= frames) {
        clearInterval(id);
        animTimers.delete(d.idx);
        sprite.classed("despawning", true);
        setTimeout(() => sprite.remove(), 200);
        hideTip();
      }
    }, frameMs);
    animTimers.set(d.idx, id);
  }

  // spawn flowers one at a time
  function drawFlowers(articles) {
    flowerLayer.selectAll("*").remove();
    clearFlowerTimers();
    clearFlowerLoop();

    const max = grid.cols * grid.rows;
    const n = Math.min(articles.length, max);

    // mix around the flower positions
    const positions = [];
    for (let r = 0; r < grid.rows; r++) {
      for (let c = 0; c < grid.cols; c++) {
        positions.push({ r, c });
      }
    }
    // use fisher-yates shuffle to randomise positions
    // video used for help: https://www.youtube.com/watch?v=ZLoW8g1g5g0
    for (let i = positions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [positions[i], positions[j]] = [positions[j], positions[i]];
    }

    // queue of flowers to add
    const queue = Array.from({ length: n }, (_, i) => {
      const pos = positions[i];
      return { ...articles[i], r: pos.r, c: pos.c, idx: i };
    });

    function addNext() {
      if (!queue.length) {
        clearFlowerLoop();
        return;
      }
      spawnFlowerTile(queue.shift());
    }
    addNext();
    flowerLoopId = setInterval(addNext, 10000);
  }

  // start function
  async function start() {
    let [gList, fList] = await Promise.all([
      loadArray(GRASS_JSON_URL),
      loadArray(FLOWER_JSON_URL),
    ]);

    grassSheets = (gList || []).map((g) => g.split("/").pop());
    flowerSheets = (fList || []).map((f) => f.split("/").pop());

    drawGrass();
    rescaleGarden();

    async function refresh() {
      const articles = await fetchArticles();
      if (articles.length !== prevCount) {
        prevCount = articles.length;
        drawFlowers(articles);
        rescaleGarden();
      }
    }
    await refresh();
  }

  start();

  // resize grid so tiles fit wrapper when screen is resized
  function rescaleGarden() {
    const root = document.documentElement;
    const wrapper = document.querySelector(".garden-wrapper");
    const garden = document.querySelector(".garden");
    if (!wrapper || !garden) return;

    const cs = getComputedStyle(root);
    const cols = Math.max(1, parseInt(cs.getPropertyValue("--cols")) || 12);
    const rows = Math.max(1, parseInt(cs.getPropertyValue("--rows")) || 6);
    const gap = Math.max(0, parseInt(cs.getPropertyValue("--gap")) || 8);

    const availWidth = Math.floor(wrapper.clientWidth);
    const availHeight = Math.floor(wrapper.clientHeight);

    const tileWidth = Math.floor((availWidth - (cols - 1) * gap) / cols);
    const tileHeight = Math.floor((availHeight - (rows - 1) * gap) / rows);
    const tile = Math.max(16, Math.min(tileWidth, tileHeight));

    root.style.setProperty("--tile-size", `${tile}px`);

    const gardenWidth = cols * tile + (cols - 1) * gap;
    const gardenHeight = rows * tile + (rows - 1) * gap;
    garden.style.width = `${gardenWidth}px`;
    garden.style.height = `${gardenHeight}px`;
  }
  window.addEventListener("load", rescaleGarden);
  window.addEventListener("resize", rescaleGarden);
})();
