(() => {
  var __defProp = Object.defineProperty;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

  // client/src/core/loop.ts
  var GameLoop = class {
    constructor(cb) {
      __publicField(this, "cb", cb);
      __publicField(this, "step", 1 / 60);
      __publicField(this, "running", false);
      __publicField(this, "raf", 0);
      __publicField(this, "last", 0);
      __publicField(this, "acc", 0);
      __publicField(this, "frameCount", 0);
      __publicField(this, "fpsAccum", 0);
      __publicField(this, "fps", 0);
      __publicField(this, "tick", (now) => {
        if (!this.running) return;
        let elapsed = (now - this.last) / 1e3;
        this.last = now;
        if (elapsed > 0.25) elapsed = 0.25;
        this.acc += elapsed;
        this.fpsAccum += elapsed;
        this.frameCount++;
        if (this.fpsAccum >= 0.5) {
          this.fps = Math.round(this.frameCount / this.fpsAccum);
          this.frameCount = 0;
          this.fpsAccum = 0;
        }
        let steps = 0;
        while (this.acc >= this.step && steps < 6) {
          this.cb.fixedUpdate(this.step);
          this.acc -= this.step;
          steps++;
        }
        if (steps === 6) this.acc = 0;
        this.cb.render(this.acc / this.step);
        this.raf = requestAnimationFrame(this.tick);
      });
    }
    start() {
      if (this.running) return;
      this.running = true;
      this.last = performance.now();
      this.acc = 0;
      this.raf = requestAnimationFrame(this.tick);
    }
    stop() {
      this.running = false;
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
    get isRunning() {
      return this.running;
    }
  };

  // client/src/world/tilemap.ts
  var TILE = 16;
  var VIEW_W = 320;
  var VIEW_H = 180;
  var GATE_ZONE_SPLIT_Y = 24 * TILE;
  var VILLAGE_COLS = 56;
  var VILLAGE_ROWS = 38;
  var GUARD_COLS = 20;
  var GUARD_ROWS = 12;
  var BELL_COLS = 52;
  var BELL_ROWS = 42;
  var BELL_GATE_TILES = [
    [42, 7],
    [43, 7]
  ];
  var SOUTH_WALL = {
    baseY: 540,
    topY: 476,
    faceTopY: 489,
    gateLeft: 435,
    gateRight: 461,
    solidTopY: 482,
    solidBottomY: 542,
    /** 주기적인 돌 버팀기둥(buttress) 중심 x — 성문 좌우 대칭 배치 */
    buttressCenters: [70, 148, 226, 304, 382, 514, 592, 670, 748, 826]
  };
  var WorldMap = class {
    constructor(id, cols, rows) {
      __publicField(this, "id");
      __publicField(this, "cols");
      __publicField(this, "rows");
      __publicField(this, "ground");
      __publicField(this, "solid");
      /** 타일 격자보다 촘촘한 픽셀 단위 충돌 사각형(건물·수레·기둥 등) */
      __publicField(this, "solids", []);
      this.id = id;
      this.cols = cols;
      this.rows = rows;
      this.ground = new Uint8Array(cols * rows);
      this.solid = new Uint8Array(cols * rows);
    }
    get widthPx() {
      return this.cols * TILE;
    }
    get heightPx() {
      return this.rows * TILE;
    }
    tile(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return 5 /* WallStone */;
      return this.ground[ty * this.cols + tx];
    }
    setTile(tx, ty, t, isSolid = false) {
      if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return;
      this.ground[ty * this.cols + tx] = t;
      this.solid[ty * this.cols + tx] = isSolid ? 1 : 0;
    }
    fill(tx, ty, w, h, t, isSolid = false) {
      for (let y = ty; y < ty + h; y++) {
        for (let x = tx; x < tx + w; x++) this.setTile(x, y, t, isSolid);
      }
    }
    setSolidRect(rect, isSolid = true) {
      const x0 = Math.floor(rect.x / TILE);
      const y0 = Math.floor(rect.y / TILE);
      const x1 = Math.ceil((rect.x + rect.w) / TILE);
      const y1 = Math.ceil((rect.y + rect.h) / TILE);
      for (let ty = y0; ty < y1; ty++) {
        for (let tx = x0; tx < x1; tx++) {
          if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) continue;
          this.solid[ty * this.cols + tx] = isSolid ? 1 : 0;
        }
      }
    }
    addSolidRect(rect) {
      this.solids.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h });
    }
    /** 타일 하나의 고체 여부를 런타임에 바꿘다(제2장 상단 봉인 문 개방). */
    setSolidCell(tx, ty, isSolid) {
      if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return;
      this.solid[ty * this.cols + tx] = isSolid ? 1 : 0;
    }
    /** 픽셀 좌표의 타일 또는 소품 사각형이 고체인가. 맵 밖은 항상 고체. */
    isSolidPixel(px2, py) {
      const tx = Math.floor(px2 / TILE);
      const ty = Math.floor(py / TILE);
      if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return true;
      if (this.solid[ty * this.cols + tx] === 1) return true;
      for (let i = 0; i < this.solids.length; i++) {
        const r = this.solids[i];
        if (px2 >= r.x && px2 < r.x + r.w && py >= r.y && py < r.y + r.h) return true;
      }
      return false;
    }
    tileAtPixel(px2, py) {
      const tx = Math.floor(px2 / TILE);
      const ty = Math.floor(py / TILE);
      return this.tile(tx, ty);
    }
    /** 선분 위에 벽이 있는지(시야선 판정). 굵기 보정을 위해 수직 방향으로 2px 오프셋도 검사. */
    lineOfSight(x0, y0, x1, y1) {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const dist = Math.hypot(dx, dy);
      if (dist < 1) return true;
      const steps = Math.ceil(dist / 5);
      const nx = -dy / dist * 2;
      const ny = dx / dist * 2;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        const x = x0 + dx * t;
        const y = y0 + dy * t;
        if (this.isSolidPixel(x, y) || this.isSolidPixel(x + nx, y + ny) || this.isSolidPixel(x - nx, y - ny)) {
          return false;
        }
      }
      return true;
    }
  };
  function buildVillageMap() {
    const m = new WorldMap("village", VILLAGE_COLS, VILLAGE_ROWS);
    m.fill(0, 0, VILLAGE_COLS, VILLAGE_ROWS, 0 /* Grass */);
    m.fill(21, 28, 14, 10, 1 /* Cobble */);
    m.fill(25, 24, 6, 14, 2 /* Road */);
    m.fill(25, 9, 6, 16, 2 /* Road */);
    m.fill(14, 11, 29, 16, 1 /* Cobble */);
    m.fill(8, 22, 7, 2, 7 /* Dirt */);
    m.fill(8, 23, 4, 5, 7 /* Dirt */);
    m.fill(4, 24, 11, 8, 3 /* Mud */);
    m.fill(10, 22, 2, 4, 7 /* Dirt */);
    m.fill(12, 12, 4, 12, 7 /* Dirt */);
    m.fill(26, VILLAGE_ROWS - 1, 4, 1, 2 /* Road */);
    const wallH = SOUTH_WALL.solidBottomY - SOUTH_WALL.solidTopY;
    const wallW = VILLAGE_COLS * TILE;
    m.addSolidRect({ x: 0, y: SOUTH_WALL.solidTopY, w: SOUTH_WALL.gateLeft, h: wallH });
    m.addSolidRect({ x: SOUTH_WALL.gateRight, y: SOUTH_WALL.solidTopY, w: wallW - SOUTH_WALL.gateRight, h: wallH });
    for (let x = 0; x < VILLAGE_COLS; x++) {
      if (x < 26 || x > 29) {
        m.setTile(x, 0, 5 /* WallStone */, true);
        m.setTile(x, VILLAGE_ROWS - 1, 5 /* WallStone */, true);
      }
    }
    for (let y = 0; y < VILLAGE_ROWS; y++) {
      m.setTile(0, y, 5 /* WallStone */, true);
      m.setTile(VILLAGE_COLS - 1, y, 5 /* WallStone */, true);
    }
    return m;
  }
  function buildGuardhouseMap() {
    const m = new WorldMap("guardhouse", GUARD_COLS, GUARD_ROWS);
    m.fill(0, 0, GUARD_COLS, GUARD_ROWS, 5 /* WallStone */, true);
    m.fill(1, 1, GUARD_COLS - 2, GUARD_ROWS - 2, 6 /* FloorStone */, false);
    m.fill(9, GUARD_ROWS - 1, 2, 1, 9 /* WoodFloor */, false);
    return m;
  }
  function zoneFor(mapId, y) {
    if (mapId === "guardhouse") return "ordel_guardhouse";
    if (mapId === "belltower") return "ch2_belltower";
    return y >= GATE_ZONE_SPLIT_Y ? "ordel_gate" : "ordel_plaza";
  }
  function buildBelltowerMap() {
    const m = new WorldMap("belltower", BELL_COLS, BELL_ROWS);
    m.fill(0, 0, BELL_COLS, BELL_ROWS, 5 /* WallStone */, true);
    const carve = (x0, y0, x1, y1, t = 6 /* FloorStone */) => {
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) m.setTile(x, y, t, false);
      }
    };
    carve(3, 8, 48, 12);
    carve(3, 8, 10, 33);
    carve(41, 8, 48, 33);
    carve(3, 33, 48, 39);
    carve(3, 29, 19, 39);
    carve(15, 17, 36, 30, 9 /* WoodFloor */);
    carve(11, 23, 14, 24);
    carve(24, 13, 26, 16);
    carve(37, 2, 49, 6);
    carve(42, 7, 43, 7, 9 /* WoodFloor */);
    for (const [gx, gy] of BELL_GATE_TILES) m.setTile(gx, gy, 9 /* WoodFloor */, true);
    const pillars = [
      [5, 16],
      [8, 20],
      [5, 25],
      [8, 29],
      [18, 10],
      [30, 10],
      [36, 10],
      [43, 17],
      [46, 22],
      [43, 27],
      [24, 35],
      [40, 35],
      [46, 35]
    ];
    for (const [px2, py] of pillars) m.setTile(px2, py, 5 /* WallStone */, true);
    return m;
  }
  var CH2_ENTRANCE_WALL = {
    x0: 48,
    x1: 320,
    capTopY: 614,
    faceTopY: 626,
    baseY: 672,
    /** 나무 빗장문 중심 x 와 아치 개구부 반폭 */
    doorCx: 168,
    doorHalfW: 22,
    doorTopY: 626
  };

  // client/src/world/localObjects.ts
  var VILLAGE_NPCS = [
    // 경비실 동쪽 벽 옆, 무너진 경비 생존자 토마스 — 이마와 팔에 붉은 붕대
    { id: "thomas", name: "\uD1A0\uB9C8\uC2A4", x: 776, y: 300, sprite: "npc_thomas", talkable: true },
    // 예배당 계단 앞 수도너/노파 아그네스 — 회색 베일과 갈색 숄
    { id: "agnes", name: "\uC544\uADF8\uB124\uC2A4", x: 88, y: 382, sprite: "npc_agnes", talkable: true },
    // 우물 동쪽에 바짝 붙어 물만 내려다보는 주민(침묵) — 통행로(y≈296~300)를 막지 않게 우물 옆에 붙여 둔다
    { id: "wellVillager", name: "\uC6B0\uBB3C\uAC00 \uC8FC\uBBFC", x: 360, y: 286, sprite: "npc_well_villager", talkable: false },
    // 집 처마 아래 젖은 망토를 뒤집어쓰고 앉은 주민(침묵)
    // 남문 성벽을 51px로 높이면서 b_houseC 남쪽 앞 여유가 사라져(476..482) 남쪽 처마는 벽 윗단에 덮인다
    // → 같은 집 서쪽 처마 그늘(서쪽 골목, 집 서벽 x228 바로 옆)으로 옮겼다. (217, 440) — 골목 통로 입구(396..432)는 비워 두고 그 아래 붙여 동선 막음 0
    { id: "eavesDweller", name: "\uCC98\uB9C8 \uC544\uB798 \uC8FC\uBBFC", x: 217, y: 440, sprite: "npc_eaves_dweller", talkable: false }
  ];
  var VILLAGE_NPC_SOLIDS = {
    thomas: { x: 768, y: 292, w: 16, h: 9 },
    agnes: { x: 80, y: 374, w: 16, h: 9 },
    wellVillager: { x: 352, y: 278, w: 16, h: 9 },
    eavesDweller: { x: 209, y: 432, w: 16, h: 9 }
  };
  var VILLAGE_TRACES = [
    // 남문 성벽 정면 돌면 안쪽 — 녹슨 쇠못으로 박아 둔, 오른쪽/하단 귀퉁이가 거칠게 찢어진 누런 경고장 + 찢긴 가장자리에 작은 말라붙은 핏자국 (v13: 22×26)
    // 바랜 양피지(#c4b28d/#a3916e/#7c6b4d · 접힘 그늘 #564a35) · 상단 쇠못 1개 · 굵은 제목 막대 먹줄 2px + 본문 먹줄 4줄 · 말라붙은 피(#4d1b1a/#692422/극소 #822d29)는 찢긴 가장자리에만 1px
    // 성벽 앞면이 489..540(51px)로 높아진 만큼 난간(489) 아래·바닥(540) 위 여백을 반반(위 12px / 아래 13px)으로 맞춘 정중앙에 건다
    // y 501..527 (중심 514) · 하단 527(바닥 540 위 13px) · 난간 아래 12px · 좌우 버팀기둥(226·304) 사이 벽면 중앙 · 상호작용점 traceClaw (270, 514)
    { id: "clawMarks", propId: "p_trace_claw", x: 259, y: 501, w: 22, h: 26, slot: "obj_trace_claw", interactId: "traceClaw" },
    // 경비실 돌계단 앞 젖은 돌바닥 — 고여 번진 짙은 피 웅덩이 (응고혈 · 선혈 · 돌 틈 갈래 · 젖은 반사)
    // v7: 경비실 확대(×4/3)에 맞춰 계단 앞 중심을 같은 비율로 옮기고 63×29 → 84×39 로 확대
    { id: "dragTrail", propId: "p_trace_drag", x: 660, y: 293, w: 84, h: 39, slot: "obj_trace_drag", interactId: "traceDrag" },
    // 경비실 정면 돌벽(문 왼쪽) — 못으로 박힌 찢어진 양피지 순찰 일지 (v7: 확대된 벽면의 같은 상대 위치)
    { id: "tornLog", propId: "p_trace_log", x: 596, y: 188, w: 24, h: 29, slot: "obj_trace_log", interactId: "traceLog" },
    // 서쪽 골목 남쪽 그늘(예배당 남쪽 · 무너진 집 처마 서편) — 옆으로 툭 쓰러져 나뒹군 중세 기사의 철투구 17×15 (v8: 사람 머리 크기 유지)
    // 공간이 트인 음산한 골목 끝 돌바닥(수레·담장·NPC·은신처와 겹치지 않음)에 굴러 있다 — 중심 (196.5, 449.5) 유지
    { id: "crushedHelmet", propId: "p_trace_helmet", x: 188, y: 442, w: 17, h: 15, slot: "obj_trace_helmet", interactId: "traceHelmet" }
  ];
  var VILLAGE_LAMP_POSITIONS = [
    { cx: 536, baseY: 240 },
    { cx: 600, baseY: 256 },
    { cx: 280, baseY: 272 },
    { cx: 392, baseY: 432 },
    { cx: 520, baseY: 432 },
    { cx: 360, baseY: 464 },
    { cx: 552, baseY: 480 }
  ];
  var VILLAGE_TREES = [
    { x: 40, y: 140 },
    { x: 500, y: 112 },
    { x: 806, y: 220 },
    { x: 112, y: 236 },
    { x: 660, y: 430 },
    { x: 300, y: 548 },
    // 822,440 → 430: 남문 성벽 윗단(470)에 밑동이 걸리지 않게 10px 북쪽으로
    { x: 822, y: 430 },
    { x: 120, y: 80 },
    { x: 676, y: 100 }
  ];
  function createVillageScene() {
    const buildings = [
      // v7 비율 확대 — 주인공(34px)을 성인 키 기준으로 삼아 건물/출입문이 사람보다 훨씬 크고 웅장하게 보이도록
      // 빵집: bakery.png 182×166(×1.41 · 문 개구부 중심 x≈72.5×1.4 → 월드 240 유지) · 문 높이 38px > 주인공 34px
      { id: "b_marta", kind: "marta", x: 150, y: 118, w: 158, h: 90, door: { x: 240, y: 208 } },
      // 경비실(성): 정면 직각 guardhouse.png 202×120(×4/3 · 내용 200×118) — 문·계단·마커·트리거·좌우 벽 중심 x=672.0 그대로.
      // 충돌 박스 571..773 (w 202) 이 스프라이트 외곽과 일치, 밑동 290.
      { id: "b_guardhouse", kind: "guardhouse", x: 571, y: 181, w: 202, h: 107, door: { x: 672, y: 288 } },
      // 종루: ×1.25 (설계 128×112 → 160×140) · 아치문 밑동 144 유지
      { id: "b_belltower", kind: "belltower", x: 368, y: 4, w: 160, h: 140, door: { x: 448, y: 144 }, scale: 1.25 },
      // 예배당: ×1.25 (128×80 → 160×100) · 문 밑동 370 유지
      { id: "b_chapel", kind: "chapel", x: 48, y: 268, w: 160, h: 100, door: { x: 128, y: 368 }, scale: 1.25 },
      // 민가 A: ×1.25 (96×64 → 120×80) · 확대된 종루(→528)와 겹치지 않게 중심을 오른쪽으로 14px 이동
      { id: "b_houseA", kind: "houseA", x: 530, y: 64, w: 120, h: 80, scale: 1.25 },
      // 민가 B(2층): ×1.25 (112×80 → 140×100) · 확대된 경비실·토마스·피 웅덩이와 겹치지 않게 38px 아래로
      { id: "b_houseB", kind: "houseB", x: 690, y: 338, w: 140, h: 100, scale: 1.25 },
      // 폐허 민가 C: ×1.25 (96×64 → 120×80) · 처마 아래 주민 위치 유지
      { id: "b_houseC", kind: "houseC", x: 228, y: 396, w: 120, h: 80, scale: 1.25 }
    ];
    const props = [];
    props.push({
      id: "p_notice",
      kind: "noticeboard",
      x: 338,
      y: 518,
      w: 20,
      h: 30,
      solid: { x: 342, y: 544, w: 12, h: 5 }
    });
    props.push({
      id: "p_cart",
      kind: "cart",
      x: 97,
      y: 385,
      w: 62,
      h: 47,
      solid: { x: 99, y: 409, w: 58, h: 21 },
      designW: 48,
      designH: 36
    });
    props.push({
      id: "p_well",
      kind: "well",
      x: 300,
      y: 231,
      w: 56,
      h: 57,
      solid: { x: 309, y: 263, w: 38, h: 23 },
      designW: 42,
      designH: 44
    });
    VILLAGE_LAMP_POSITIONS.forEach((p, i) => {
      props.push({
        id: `p_lamp_${i}`,
        kind: "lamp",
        x: p.cx - 8,
        y: p.baseY - 42,
        w: 16,
        h: 42,
        solid: { x: p.cx - 4, y: p.baseY - 45, w: 8, h: 7 },
        designW: 12,
        designH: 32
      });
    });
    props.push({
      id: "p_confessional",
      kind: "confessional",
      x: 212,
      y: 306,
      w: 46,
      h: 56,
      solid: { x: 214, y: 330, w: 42, h: 32 }
    });
    props.push({
      id: "p_ruinedwall",
      kind: "ruinedWall",
      x: 560,
      y: 428,
      w: 72,
      h: 42,
      solid: { x: 560, y: 444, w: 72, h: 26 }
    });
    const crates = [
      [312, 194, 14, 14],
      // 빵집 오른쪽 벽 옆 마대 자루 · 밑동 208
      [329, 212, 12, 12],
      // 그 아래 참나무통 · 밑동 224
      [800, 290, 14, 14]
      // 경비실 오른쪽 벽 옆 · 밑동 304
    ];
    crates.forEach(([x, y, w, h], i) => {
      props.push({
        id: `p_crate_${i}`,
        kind: "crate",
        x,
        y,
        w,
        h,
        solid: { x: x + 1, y: y + h * 0.45, w: w - 2, h: h * 0.55 }
      });
    });
    const barrels = [
      [81, 399],
      // 타일(5,17) 밑동 416
      [800, 271]
      // 경비실 오른쪽 벽 옆 · 밑동 288 — 아래 상자와 수직으로 쌓인 모양
    ];
    barrels.forEach(([x, y], i) => {
      props.push({
        id: `p_barrel_${i}`,
        kind: "barrel",
        x,
        y,
        w: 14,
        h: 17,
        solid: { x: x + 1, y: y + 8, w: 12, h: 9 }
      });
    });
    for (const t of VILLAGE_TRACES) {
      props.push({ id: t.propId, kind: "trace", x: t.x, y: t.y, w: t.w, h: t.h, traceId: t.id });
    }
    VILLAGE_TREES.forEach((p, i) => {
      props.push({
        id: `p_tree_${i}`,
        kind: "tree",
        x: p.x,
        y: p.y,
        w: 24,
        h: 40,
        solid: { x: p.x + 8, y: p.y + 33, w: 8, h: 6 },
        variant: i % 3
      });
    });
    const lights = [
      // 성문 위로 드리우는 차가운 달빛 — 아치(밑동 540, 높이 94)가 어둠에 묻히지 않을 만큼만 은은하게
      { id: "l_gate_moon", x: 448, y: 502, radius: 38, color: "#5f7188", flicker: 0.05 },
      // 남문 좌우 성벽을 따라 흐르는 차가운 달빛 — 높아진 앞면(489..540) 중턱을 따라 윗면·접합부·버팀기둥이 어둠 속에서도 이어진다
      { id: "l_wall_moon_l", x: 358, y: 506, radius: 46, color: "#5f7188", flicker: 0.05 },
      { id: "l_wall_moon_r", x: 538, y: 506, radius: 46, color: "#5f7188", flicker: 0.05 },
      { id: "l_marta_window", x: 265, y: 171, radius: 60, color: "#e8a64a", flicker: 0.16 },
      { id: "l_guard_lantern", x: 672, y: 253, radius: 44, color: "#b8513a", flicker: 0.14 },
      { id: "l_bell_slit", x: 448, y: 79, radius: 38, color: "#6f86c0", flicker: 0.08 },
      { id: "l_puddle", x: 512, y: 272, radius: 46, color: "#5b88ad", flicker: 0.05 },
      { id: "l_chapel_rose", x: 128, y: 303, radius: 40, color: "#7a6db0", flicker: 0.07 },
      // 제1장 v5 — 아그네스가 손에 든 랜턴의 작은 따뜻한 점광원(발밑 왼쪽, 은은하게 흔들림)
      { id: "l_agnes_lantern", x: 80, y: 369, radius: 22, color: "#e8a64a", flicker: 0.2 },
      // 제1장 v6 — 서쪽 골목 끝(예배당 남쪽 그늘) 철투구 위로 드리우는 엷은 달빛(음산한 골목 끝을 살짝 드러낸다)
      { id: "l_helmet_moon", x: 196, y: 450, radius: 30, color: "#5f7188", flicker: 0.05 }
    ];
    VILLAGE_LAMP_POSITIONS.forEach((p, i) => {
      lights.push({ id: `l_lamp_${i}`, x: p.cx, y: p.baseY - 62, radius: 46, color: "#e8a64a", flicker: 0.24 });
    });
    const hideSpots = [
      {
        id: "hide_cart",
        label: "\uC218\uB808 \uB4A4 \uADF8\uB298",
        interact: { x: 94, y: 428 },
        radius: 22,
        hide: { x: 94, y: 426 },
        exit: { x: 82, y: 446 }
      },
      {
        id: "hide_confession",
        label: "\uACE0\uD574\uC18C",
        // 리모델링된 고해소(212..258 × 306..362) 문 앞 — 상호작용 26 반경, 안쪽 중심 (232,342), 나오면 문 앞 (234,376)
        interact: { x: 234, y: 370 },
        radius: 26,
        hide: { x: 232, y: 342 },
        exit: { x: 234, y: 376 }
      },
      {
        id: "hide_shadow",
        label: "\uB2F4\uBCBC\uB77D \uADF8\uB9BC\uC790",
        // 성벽 충돌 상단이 504 → 482로 올라와 성벽 안쪽 띠(478..482)로 올린다 — 은신/나오기 지점 모두 충돌 밖의 맨발자리
        interact: { x: 552, y: 478 },
        radius: 22,
        hide: { x: 552, y: 478 },
        exit: { x: 546, y: 480 }
      }
    ];
    const interactPoints = [
      { id: "notice", x: 348, y: 556, radius: 36 },
      // 남문 광장 물웅덩이 — 짧게 살펴보기, 길게 눌러도 기록 불가(고개 젓는 흔들림만, 무자막)
      { id: "puddle", x: 512, y: 274, radius: 30 },
      // 마르타는 (254, 214) 에 서 있다 — 상호작용 판정을 NPC 몸통 중심으로 넓게 잡는다
      { id: "marta", x: 254, y: 222, radius: 40 },
      { id: "guardDoor", x: 672, y: 296, radius: 38 },
      { id: "bellStair", x: 448, y: 156, radius: 38 },
      // 예배당 문 — 잠긴 문 전용 피드백 토스트를 위한 상호작용 지점
      { id: "chapelDoor", x: 128, y: 372, radius: 40 },
      // 제1장 v4 — 대화 가능 NPC 2명 + 침묵 NPC 2명 (넉넉한 상호작용 반경 38~40px)
      { id: "thomas", x: 776, y: 300, radius: 40 },
      { id: "agnes", x: 88, y: 382, radius: 40 },
      { id: "wellVillager", x: 360, y: 286, radius: 38 },
      { id: "eavesDweller", x: 217, y: 440, radius: 38 },
      // 제1장 v4 — 조사 가능한 흔적 4곳
      // 벽면 중앙(270, 514) · 반경 48 유지 — 성벽 앞면이 489..540으로 높아져 안쪽 정면 접근은 막혔지만,
      // 바깥(남쪽) 성벽 밑(270, 548)에서 바로 보이고 34px 거리로 프롬프트가 뜬다(게시판과 같은 바깥 동선)
      { id: "traceClaw", x: 270, y: 514, radius: 48 },
      { id: "traceDrag", x: 702, y: 313, radius: 46 },
      { id: "traceLog", x: 608, y: 250, radius: 50 },
      { id: "traceHelmet", x: 196, y: 458, radius: 38 },
      // 선택 조사 오브젝트(단서 B·C) — 읽지 않아도 진행 가능, 읽으면 단서 B·C로 기록된다
      { id: "clueCart", x: 164, y: 422, radius: 24 },
      { id: "cluePrescription", x: 206, y: 214, radius: 24 }
    ];
    return {
      mapId: "village",
      buildings,
      props,
      lights,
      hideSpots,
      interactPoints,
      puddle: { x: 480, y: 256, w: 64, h: 32 },
      // 마르타 NPC 몸통 충돌 박스 — 겹쳐 서기·통과 금지 (발밑 214, 몸폭 16)
      // + 제1장 v4 신규 NPC 4명 몸통 충돌 박스 (겹쳐 서기 금지)
      extraSolids: [{ x: 246, y: 206, w: 16, h: 9 }, ...VILLAGE_NPCS.map((n) => VILLAGE_NPC_SOLIDS[n.id])]
    };
  }
  function createGuardhouseScene() {
    const props = [
      // 3레버 — 북쪽 벽 (방 전체가 320px 폭 한 화면에 들어온다)
      { id: "p_lever_0", kind: "lever", x: 48, y: 1, w: 16, h: 26, leverIndex: 0 },
      { id: "p_lever_1", kind: "lever", x: 144, y: 1, w: 16, h: 26, leverIndex: 1 },
      { id: "p_lever_2", kind: "lever", x: 240, y: 1, w: 16, h: 26, leverIndex: 2 },
      { id: "p_roster", kind: "roster", x: 86, y: 3, w: 18, h: 22 },
      { id: "p_frame", kind: "frame", x: 194, y: 2, w: 24, h: 26 },
      { id: "p_desk", kind: "desk", x: 116, y: 38, w: 66, h: 28, solid: { x: 118, y: 44, w: 62, h: 20 } },
      { id: "p_shelf", kind: "shelf", x: 16, y: 4, w: 28, h: 24 },
      {
        // 2026-12-25: 철제 캐비닛 22×42 → 28×53 (주인공 32×34 셀보다 확실히 큰 은신함 — 몸이 들어갈 크기)
        // 그려진 사각형 20..48 × 115..168 (서쪽 벽 16 쪽에 밀착), 밑동 충돌 136..168
        id: "p_cabinet",
        kind: "cabinet",
        x: 20,
        y: 115,
        w: 28,
        h: 53,
        solid: { x: 21, y: 136, w: 26, h: 32 }
      },
      { id: "p_crate_in", kind: "crate", x: 256, y: 160, w: 16, h: 16, solid: { x: 257, y: 168, w: 14, h: 8 } },
      { id: "p_barrel_in", kind: "barrel", x: 273, y: 127, w: 14, h: 17, solid: { x: 274, y: 135, w: 12, h: 9 } },
      { id: "p_exitdoor", kind: "doorInterior", x: 144, y: 174, w: 32, h: 18 },
      // 2026-12-25 Part 1 — 경비실 실내 소품 밀도 보강(모두 충돌 없음 · 기존 이동 동선·캐비닛 은신·3러버 퍼즐을 막지 않는다)
      // 낡은 카펫 러너(바닥 레이어) — 출입문(144..176) 앞에서 책상(116..182 × 38..66) 앞까지 이어지는 세로 러너
      { id: "p_ch1_gh_carpet", kind: "ch1Deco", x: 145, y: 68, w: 30, h: 104, variant: 0 },
      // 흩어진 서류/양피지 뭉치(바닥 데칼) — 책상 오른쪽 앞 · 캐비닛 옆
      { id: "p_ch1_gh_papers_0", kind: "ch1Deco", x: 194, y: 78, w: 24, h: 20, variant: 1 },
      { id: "p_ch1_gh_papers_1", kind: "ch1Deco", x: 54, y: 104, w: 24, h: 20, variant: 1 },
      // 나무 의자 — 책상 오른쪽 끝 옆(이동 경로 (150,40)→(206,44) 아래 · 통행 막지 않음)
      { id: "p_ch1_gh_chair", kind: "ch1Deco", x: 188, y: 52, w: 20, h: 24, variant: 2 },
      // 벽면 낡은 구역 지도 게시판 — 북쪽 벽 근무표(86..104)와 레버 I(144..160) 사이, 책상 위
      { id: "p_ch1_gh_map", kind: "ch1Deco", x: 106, y: 3, w: 36, h: 24, variant: 3 },
      // 벽면 철제 촛대 — 레버0·근무표 사이 / 액자·레버2 사이 / 서쪽 벽 캐비닛 위
      { id: "p_ch1_gh_sconce_0", kind: "ch1Deco", x: 66, y: 4, w: 12, h: 20, variant: 4 },
      { id: "p_ch1_gh_sconce_1", kind: "ch1Deco", x: 220, y: 4, w: 12, h: 20, variant: 4 },
      { id: "p_ch1_gh_sconce_2", kind: "ch1Deco", x: 2, y: 84, w: 12, h: 20, variant: 4 }
    ];
    const lights = [
      { id: "l_guard_room", x: 160, y: 64, radius: 66, color: "#d9963f", flicker: 0.18 },
      { id: "l_guard_lever_l", x: 56, y: 36, radius: 50, color: "#d9963f", flicker: 0.22 },
      { id: "l_guard_room2", x: 48, y: 118, radius: 34, color: "#4f6b8f", flicker: 0.06 },
      // 2026-12-25 Part 1 — 벽면 촛대의 은은한 따뜻한 명암(책상 주변·캐비닛 주변)
      { id: "l_gh_sconce_0", x: 72, y: 14, radius: 30, color: "#d9963f", flicker: 0.22 },
      { id: "l_gh_sconce_1", x: 226, y: 14, radius: 30, color: "#d9963f", flicker: 0.22 },
      { id: "l_gh_sconce_2", x: 10, y: 96, radius: 28, color: "#d9963f", flicker: 0.24 }
    ];
    const hideSpots = [
      {
        id: "hide_cabinet",
        label: "\uCCA0\uC81C \uCE90\uBE44\uB2DB",
        interact: { x: 52, y: 158 },
        radius: 24,
        hide: { x: 34, y: 150 },
        exit: { x: 54, y: 164 }
      }
    ];
    const interactPoints = [
      { id: "lever1", x: 56, y: 26, radius: 26 },
      { id: "lever2", x: 152, y: 26, radius: 26 },
      { id: "lever3", x: 248, y: 26, radius: 26 },
      { id: "roster", x: 95, y: 32, radius: 24 },
      { id: "frame", x: 206, y: 34, radius: 24 },
      { id: "hintWall", x: 290, y: 82, radius: 30 },
      { id: "guardExit", x: 160, y: 182, radius: 20 }
    ];
    return {
      mapId: "guardhouse",
      buildings: [],
      props,
      lights,
      hideSpots,
      interactPoints,
      hintWall: { x: 304, y: 36, w: 16, h: 76 }
    };
  }
  var CH2_PILLAR_TILES = [
    [5, 16],
    [8, 20],
    [5, 25],
    [8, 29],
    [18, 10],
    [30, 10],
    [36, 10],
    [43, 17],
    [46, 22],
    [43, 27],
    [24, 35],
    [40, 35],
    [46, 35]
  ];
  var CH2_PILLAR_VARIANTS = [3, 1, 2, 4, 2, 3, 4, 0, 2, 3, 0, 1, 4];
  function createBelltowerScene() {
    const props = [];
    CH2_PILLAR_TILES.forEach(([tx, ty], i) => {
      props.push({ id: `p_ch2_pillar_${i}`, kind: "pillar", x: tx * 16, y: ty * 16 - 14, w: 16, h: 30, variant: CH2_PILLAR_VARIANTS[i] ?? 0 });
    });
    props.push({ id: "p_ch2_bardoor", kind: "barDoor", x: 146, y: 642, w: 44, h: 30 });
    props.push({ id: "p_ch2_marta_note", kind: "clueSheet", x: 208, y: 446, w: 18, h: 18, variant: 3 });
    props.push({
      id: "p_ch2_confessional",
      kind: "confessional",
      x: 48,
      y: 308,
      w: 46,
      h: 56,
      solid: { x: 50, y: 332, w: 42, h: 32 }
    });
    props.push({ id: "p_ch2_crate_a", kind: "crate", x: 48, y: 211, w: 50, h: 45, solid: { x: 50, y: 232, w: 46, h: 24 } });
    props.push({ id: "p_ch2_crate_b", kind: "crate", x: 48, y: 272, w: 28, h: 25, solid: { x: 50, y: 283, w: 24, h: 14 } });
    props.push({ id: "p_ch2_clue_d", kind: "clueSheet", x: 418, y: 111, w: 28, h: 20, variant: 0 });
    props.push({ id: "p_ch2_bell", kind: "bell", x: 348, y: 228, w: 104, h: 132 });
    props.push({ id: "p_ch2_rope", kind: "bellRope", x: 396, y: 318, w: 8, h: 62 });
    props.push({ id: "p_ch2_lever_0", kind: "ch2Lever", x: 276, y: 244, w: 16, h: 26, leverIndex: 0 });
    props.push({ id: "p_ch2_lever_1", kind: "ch2Lever", x: 332, y: 244, w: 16, h: 26, leverIndex: 1 });
    props.push({ id: "p_ch2_lever_2", kind: "ch2Lever", x: 452, y: 244, w: 16, h: 26, leverIndex: 2 });
    props.push({ id: "p_ch2_pillar_in0", kind: "pillar", x: 314, y: 314, w: 16, h: 30, variant: 0 });
    props.push({ id: "p_ch2_pillar_in1", kind: "pillar", x: 476, y: 314, w: 16, h: 30, variant: 1 });
    props.push({ id: "p_ch2_clue_e", kind: "clueSheet", x: 520, y: 426, w: 20, h: 14, variant: 1 });
    props.push({ id: "p_ch2_deco_seal", kind: "ch2Deco", x: 328, y: 310, w: 144, h: 60, variant: 7 });
    props.push({ id: "p_ch2_deco_crack0", kind: "ch2Deco", x: 504, y: 300, w: 48, h: 26, variant: 8 });
    props.push({ id: "p_ch2_deco_sconce0", kind: "ch2Deco", x: 304, y: 234, w: 12, h: 20, variant: 0 });
    props.push({ id: "p_ch2_deco_sconce1", kind: "ch2Deco", x: 480, y: 234, w: 12, h: 20, variant: 0 });
    props.push({ id: "p_ch2_deco_stain0", kind: "ch2Deco", x: 250, y: 214, w: 40, h: 26, variant: 5 });
    props.push({ id: "p_ch2_deco_stain1", kind: "ch2Deco", x: 494, y: 214, w: 40, h: 26, variant: 5 });
    props.push({ id: "p_ch2_deco_stain2", kind: "ch2Deco", x: 540, y: 196, w: 26, h: 34, variant: 6 });
    props.push({ id: "p_ch2_deco_wax0", kind: "ch2Deco", x: 294, y: 280, w: 24, h: 12, variant: 2 });
    props.push({ id: "p_ch2_deco_wax1", kind: "ch2Deco", x: 482, y: 282, w: 24, h: 12, variant: 2 });
    props.push({ id: "p_ch2_deco_rope", kind: "ch2Deco", x: 508, y: 332, w: 26, h: 14, variant: 1 });
    props.push({ id: "p_ch2_deco_brazier", kind: "ch2Deco", x: 262, y: 300, w: 20, h: 26, variant: 3 });
    props.push({ id: "p_ch2_deco_crate", kind: "ch2Deco", x: 528, y: 282, w: 26, h: 22, variant: 4 });
    props.push({ id: "p_ch2_ringer_relic", kind: "ringerRelic", x: 540, y: 232, w: 22, h: 28 });
    props.push({ id: "p_ch2_cor_sconce_l0", kind: "ch2Deco", x: 32, y: 286, w: 12, h: 20, variant: 0 });
    props.push({ id: "p_ch2_cor_sconce_l1", kind: "ch2Deco", x: 32, y: 372, w: 12, h: 20, variant: 0 });
    props.push({ id: "p_ch2_cor_sconce_r0", kind: "ch2Deco", x: 222, y: 332, w: 12, h: 20, variant: 0 });
    props.push({ id: "p_ch2_cor_stain_l0", kind: "ch2Deco", x: 6, y: 318, w: 40, h: 26, variant: 5 });
    props.push({ id: "p_ch2_cor_stain_l1", kind: "ch2Deco", x: 16, y: 250, w: 26, h: 34, variant: 6 });
    props.push({ id: "p_ch2_cor_stain_r0", kind: "ch2Deco", x: 182, y: 256, w: 40, h: 26, variant: 5 });
    props.push({ id: "p_ch2_cor_stain_r1", kind: "ch2Deco", x: 196, y: 326, w: 26, h: 34, variant: 6 });
    props.push({ id: "p_ch2_cor_wax0", kind: "ch2Deco", x: 146, y: 364, w: 24, h: 12, variant: 2 });
    props.push({ id: "p_ch2_cor_rope0", kind: "ch2Deco", x: 148, y: 344, w: 26, h: 14, variant: 1 });
    props.push({ id: "p_ch2_cor_brazier0", kind: "ch2Deco", x: 150, y: 292, w: 20, h: 26, variant: 3 });
    props.push({
      id: "p_ch2_cor_crate0",
      kind: "ch2Deco",
      x: 136,
      y: 376,
      w: 26,
      h: 22,
      variant: 4,
      solid: { x: 138, y: 384, w: 22, h: 12 }
    });
    props.push({ id: "p_ch2_cor_crack0", kind: "ch2Deco", x: 88, y: 352, w: 48, h: 26, variant: 8 });
    props.push({ id: "p_ch2_cor_crack1", kind: "ch2Deco", x: 66, y: 268, w: 48, h: 26, variant: 8 });
    props.push({ id: "p_ch2_cor_sconce_t0", kind: "ch2Deco", x: 196, y: 106, w: 12, h: 20, variant: 0 });
    props.push({ id: "p_ch2_cor_stain_t0", kind: "ch2Deco", x: 140, y: 80, w: 40, h: 26, variant: 5 });
    props.push({ id: "p_ch2_cor_stain_t1", kind: "ch2Deco", x: 470, y: 108, w: 26, h: 34, variant: 6 });
    props.push({ id: "p_ch2_cor_wax_t0", kind: "ch2Deco", x: 330, y: 192, w: 24, h: 12, variant: 2 });
    props.push({ id: "p_ch2_cor_crack_t0", kind: "ch2Deco", x: 384, y: 158, w: 48, h: 26, variant: 8 });
    props.push({ id: "p_ch2_cor_sconce_r0b", kind: "ch2Deco", x: 786, y: 300, w: 12, h: 20, variant: 0 });
    props.push({ id: "p_ch2_cor_rope_r0", kind: "ch2Deco", x: 762, y: 420, w: 26, h: 14, variant: 1 });
    props.push({ id: "p_ch2_cor_wax_r0", kind: "ch2Deco", x: 764, y: 250, w: 24, h: 12, variant: 2 });
    props.push({ id: "p_ch2_cor_brazier_r0", kind: "ch2Deco", x: 760, y: 340, w: 20, h: 26, variant: 3 });
    props.push({
      id: "p_ch2_cor_crate_r0",
      kind: "ch2Deco",
      x: 754,
      y: 470,
      w: 26,
      h: 22,
      variant: 4,
      solid: { x: 756, y: 478, w: 22, h: 12 }
    });
    props.push({ id: "p_ch2_cor_crack_r0", kind: "ch2Deco", x: 700, y: 420, w: 48, h: 26, variant: 8 });
    props.push({ id: "p_ch2_cor_sconce_b0", kind: "ch2Deco", x: 300, y: 624, w: 12, h: 20, variant: 0 });
    props.push({ id: "p_ch2_cor_stain_b0", kind: "ch2Deco", x: 380, y: 634, w: 40, h: 26, variant: 5 });
    props.push({ id: "p_ch2_cor_rope_b0", kind: "ch2Deco", x: 470, y: 606, w: 26, h: 14, variant: 1 });
    props.push({ id: "p_ch2_cor_wax_b0", kind: "ch2Deco", x: 536, y: 562, w: 24, h: 12, variant: 2 });
    props.push({ id: "p_ch2_cor_crack_b0", kind: "ch2Deco", x: 570, y: 604, w: 48, h: 26, variant: 8 });
    props.push({ id: "p_ch2_cor_brazier_b0", kind: "ch2Deco", x: 690, y: 548, w: 20, h: 26, variant: 3 });
    props.push({ id: "p_ch2_ent_sconce0", kind: "ch2Deco", x: 108, y: 640, w: 12, h: 20, variant: 0 });
    props.push({ id: "p_ch2_ent_sconce1", kind: "ch2Deco", x: 236, y: 640, w: 12, h: 20, variant: 0 });
    props.push({ id: "p_ch2_ent_stain0", kind: "ch2Deco", x: 64, y: 640, w: 40, h: 26, variant: 5 });
    props.push({ id: "p_ch2_ent_stain1", kind: "ch2Deco", x: 270, y: 636, w: 26, h: 34, variant: 6 });
    props.push({ id: "p_ch2_ent_wax0", kind: "ch2Deco", x: 196, y: 598, w: 24, h: 12, variant: 2 });
    props.push({ id: "p_ch2_ent_rope0", kind: "ch2Deco", x: 258, y: 580, w: 26, h: 14, variant: 1 });
    props.push({
      id: "p_ch2_ent_crate0",
      kind: "ch2Deco",
      x: 54,
      y: 584,
      w: 26,
      h: 22,
      variant: 4,
      solid: { x: 56, y: 592, w: 22, h: 12 }
    });
    props.push({ id: "p_ch2_ent_brazier0", kind: "ch2Deco", x: 294, y: 560, w: 20, h: 26, variant: 3 });
    props.push({ id: "p_ch2_ent_crack0", kind: "ch2Deco", x: 232, y: 552, w: 48, h: 26, variant: 8 });
    props.push({ id: "p_ch2_ent_crack1", kind: "ch2Deco", x: 88, y: 510, w: 48, h: 26, variant: 8 });
    props.push({ id: "p_ch2_top_rope0", kind: "ch2Deco", x: 606, y: 92, w: 26, h: 14, variant: 1 });
    props.push({ id: "p_ch2_top_wax0", kind: "ch2Deco", x: 676, y: 84, w: 24, h: 12, variant: 2 });
    props.push({ id: "p_ch2_top_crack0", kind: "ch2Deco", x: 690, y: 60, w: 48, h: 26, variant: 8 });
    props.push({ id: "p_ch2_floor_carpet0", kind: "ch2Deco", x: 180, y: 372, w: 144, h: 26, variant: 9 });
    props.push({ id: "p_ch2_floor_carpet1", kind: "ch2Deco", x: 244, y: 328, w: 30, h: 40, variant: 10 });
    props.push({ id: "p_ch2_floor_grate0", kind: "ch2Deco", x: 148, y: 248, w: 24, h: 22, variant: 11 });
    props.push({ id: "p_ch2_floor_grate1", kind: "ch2Deco", x: 172, y: 548, w: 24, h: 22, variant: 11 });
    props.push({ id: "p_ch2_floor_rubble0", kind: "ch2Deco", x: 100, y: 398, w: 52, h: 26, variant: 12 });
    props.push({ id: "p_ch2_floor_rubble1", kind: "ch2Deco", x: 308, y: 162, w: 52, h: 26, variant: 12 });
    props.push({ id: "p_ch2_floor_rubble2", kind: "ch2Deco", x: 596, y: 160, w: 52, h: 26, variant: 12 });
    props.push({ id: "p_ch2_floor_rubble3", kind: "ch2Deco", x: 712, y: 392, w: 52, h: 26, variant: 12 });
    props.push({ id: "p_ch2_floor_rubble4", kind: "ch2Deco", x: 240, y: 272, w: 34, h: 28, variant: 13 });
    props.push({ id: "p_ch2_floor_rubble5", kind: "ch2Deco", x: 100, y: 206, w: 34, h: 28, variant: 13 });
    props.push({ id: "p_ch2_floor_rubble6", kind: "ch2Deco", x: 500, y: 156, w: 34, h: 28, variant: 13 });
    props.push({ id: "p_ch2_gate", kind: "gate", x: 670, y: 98, w: 36, h: 30 });
    props.push({ id: "p_ch2_clue_f", kind: "clueSheet", x: 646, y: 82, w: 20, h: 14, variant: 2 });
    props.push({ id: "p_ch2_keybundle", kind: "keyBundle", x: 762, y: 58, w: 20, h: 26, solid: { x: 764, y: 76, w: 16, h: 8 } });
    props.push({ id: "p_ch2_exitdoor", kind: "exitDoor", x: 738, y: 22, w: 34, h: 30 });
    const signs = [
      [248, 446, 26, 18],
      [210, 298, 26, 22],
      [506, 500, 28, 20],
      [150, 110, 26, 18],
      [252, 250, 24, 18],
      [618, 14, 26, 18]
    ];
    signs.forEach(([x, y, w, h], i) => {
      props.push({ id: `p_ch2_sign_${i}`, kind: "reliefSign", x, y, w, h, variant: i });
    });
    const lights = [
      { id: "l_ch2_entrance", x: 184, y: 524, radius: 54, color: "#d9963f", flicker: 0.16 },
      { id: "l_ch2_corridor1", x: 112, y: 300, radius: 44, color: "#c98a3e", flicker: 0.2 },
      { id: "l_ch2_corridor2", x: 360, y: 172, radius: 42, color: "#c98a3e", flicker: 0.18 },
      { id: "l_ch2_corridor3", x: 712, y: 360, radius: 42, color: "#b9803a", flicker: 0.2 },
      { id: "l_ch2_corridor4", x: 560, y: 592, radius: 46, color: "#c98a3e", flicker: 0.16 },
      { id: "l_ch2_chamber", x: 400, y: 300, radius: 64, color: "#e0a04a", flicker: 0.14 },
      { id: "l_ch2_chamber2", x: 292, y: 446, radius: 40, color: "#6f86c0", flicker: 0.08 },
      { id: "l_ch2_lookout", x: 700, y: 72, radius: 50, color: "#d7a45a", flicker: 0.14 }
    ];
    const hideSpots = [
      {
        id: "hide_ch2_confession",
        label: "\uACE0\uD574\uC18C",
        // 리모델링 고해소(48..94 × 308..364) 문 앞 — 상호작용 26 반경, 안쪽 (70,344), 나오기 (72,377)
        interact: { x: 72, y: 372 },
        radius: 26,
        hide: { x: 70, y: 344 },
        exit: { x: 72, y: 377 }
      },
      {
        id: "hide_ch2_crates",
        label: "\uBAA9\uC7AC \uBCF4\uAD00\uD568",
        // 큰 상자 더미(50..96 × 215..256) 앞 — 기둥 타일(80..96 × 256..272) 서쪽 빈 floor(70,268)에서 상호작용
        interact: { x: 70, y: 268 },
        radius: 26,
        hide: { x: 72, y: 238 },
        exit: { x: 72, y: 270 }
      },
      {
        id: "hide_ch2_pillar",
        label: "\uAE30\uB465 \uADF8\uB298",
        interact: { x: 116, y: 346 },
        radius: 24,
        hide: { x: 136, y: 342 },
        exit: { x: 114, y: 354 }
      }
    ];
    const interactPoints = [
      { id: "ch2MartaNote", x: 217, y: 484, radius: 28 },
      { id: "ch2ClueD", x: 432, y: 140, radius: 28 },
      { id: "ch2BellRope", x: 400, y: 344, radius: 42 },
      { id: "ch2Lever1", x: 284, y: 278, radius: 26 },
      { id: "ch2Lever2", x: 340, y: 278, radius: 26 },
      { id: "ch2Lever3", x: 460, y: 278, radius: 26 },
      { id: "ch2ClueE", x: 530, y: 440, radius: 28 },
      { id: "ch2ClueF", x: 656, y: 98, radius: 28 },
      { id: "ch2KeyBundle", x: 772, y: 86, radius: 28 },
      { id: "ch2Exit", x: 756, y: 60, radius: 30 },
      { id: "ch2RingerRelic", x: 550, y: 268, radius: 26 }
    ];
    return {
      mapId: "belltower",
      buildings: [],
      props,
      lights,
      hideSpots,
      interactPoints,
      puddles: [
        { x: 96, y: 544, w: 64, h: 32 },
        { x: 512, y: 544, w: 64, h: 32 },
        { x: 272, y: 448, w: 48, h: 32, glass: true },
        { x: 604, y: 76, w: 40, h: 28, glass: true }
      ],
      // 지하 입구 남쪽 석조 벽체 — 문이 벽에 박혀 보이도록 벽 앞면(614..672)을 통과하지 못하게 막는다
      // + 거대 종틀의 좌우 밑동 기둥 발치(348..382 · 418..452, y 342..356)만 정확히 막는다.
      //   가운데(382..418)는 비워 종줄 손잡이(396..404) 앞으로 걸어와 조작할 수 있고,
      //   레버 I·II(276..348) · 레버 III(452..468) · 단서 E · 종지기 잔재(550) 앞 동선은 막지 않는다.
      extraSolids: [
        {
          x: CH2_ENTRANCE_WALL.x0,
          y: CH2_ENTRANCE_WALL.capTopY,
          w: CH2_ENTRANCE_WALL.x1 - CH2_ENTRANCE_WALL.x0,
          h: CH2_ENTRANCE_WALL.baseY - CH2_ENTRANCE_WALL.capTopY
        },
        { x: 348, y: 342, w: 34, h: 14 },
        { x: 418, y: 342, w: 34, h: 14 }
      ]
    };
  }
  function applySceneSolids(map, scene) {
    for (const b of scene.buildings) map.addSolidRect({ x: b.x, y: b.y, w: b.w, h: b.h });
    for (const p of scene.props) if (p.solid) map.addSolidRect(p.solid);
    for (const r of scene.extraSolids ?? []) map.addSolidRect(r);
  }

  // client/src/entities/player.ts
  var HALF_W = 5;
  var BODY_UP = 6;
  var BODY_DOWN = 1;
  var _Player = class _Player {
    constructor() {
      /** 1장 성문 앞 남쪽 바닥(아치 밑동 540보다 남쪽) — 오프닝 도착 지점 */
      __publicField(this, "x", 448);
      __publicField(this, "y", 578);
      __publicField(this, "dir", "up");
      __publicField(this, "anim", "idle");
      __publicField(this, "animTime", 0);
      /** true 면 랜턴 셔터가 닫혀 불이 꺼진 상태(차폐) */
      __publicField(this, "shutterClosed", false);
      /** 랜턴 보유 여부. 야외(안개 광장, 남문)에서는 false(맨손), 실내에서만 true */
      __publicField(this, "hasLantern", false);
      /** 걷기 프레임: 0 = 정지, 1..4 = 접지·통과·반대 접지·통과 (거리 기반 사이클) */
      __publicField(this, "animFrame", 0);
      /** 걸음 위상 0..1 (한 걸음 거리 기준 발소리 박자) */
      __publicField(this, "stepPhase", 0);
      /** 걷기 사이클 위상 0..1 (4프레임 한 바퀴) — 검증·디버그용 */
      __publicField(this, "walkPhase", 0);
      /** 대각선 입력에서 방향 전환을 보류한 히스테리시스 시간(초) */
      __publicField(this, "dirPending", null);
      __publicField(this, "dirPendingTime", 0);
      /** 마지막으로 이동한 방향 — 멈춰 있어도 이 방향의 대기 자세를 유지한다 */
      __publicField(this, "lastMoveDir", "up");
      /** 시각 모션용: 망토 자락 좌우 흔들림(-1..1), 랜턴 스웨이(-1..1) */
      __publicField(this, "cloakSway", 0);
      __publicField(this, "lanternSway", 0);
      /** 이동 중 바운스(-1..0) */
      __publicField(this, "bobPx", 0);
      /**
       * 픽셀리아 식 한 박자 지연 2차 모션(Follow-through / Overlapping Action).
       * 몸의 실제 이동 속도를 2차 감쇠계로 한 박자(≈0.11초) 늦게 추종한 결과로,
       * 망토 끝자락(cloakLagX/Y)과 랜턴 팔·빛(lanternLagX/Y)이 몸보다 늦게 따라 움직이고
       * 이동을 멈춘 뒤 약 0.12~0.20초 동안 관성으로 잔동하다 안착한다.
       * 값은 반올림 전 픽셀 오프셋(±1.25)이며 렌더러가 Math.round 로 1px 픽셀 스냅한다.
       */
      __publicField(this, "cloakLagX", 0);
      __publicField(this, "cloakLagY", 0);
      __publicField(this, "lanternLagX", 0);
      __publicField(this, "lanternLagY", 0);
      /** 마지막으로 이동한 뒤 경과한 시간(초) — 정지 관성 잔동 계측용 */
      __publicField(this, "settleTime", 0);
      /** 지연 추종 2차 감쇠계 내부 상태 (y = 지연 속도, yv = y의 시간미분) */
      __publicField(this, "lagVx", 0);
      __publicField(this, "lagVy", 0);
      __publicField(this, "lagYvx", 0);
      __publicField(this, "lagYvy", 0);
      __publicField(this, "lanternVx", 0);
      __publicField(this, "lanternVy", 0);
      __publicField(this, "lanternYvx", 0);
      __publicField(this, "lanternYvy", 0);
      /** 모서리 슬라이딩 보정이 적용된 횟수(검증용) */
      __publicField(this, "cornerSlides", 0);
      __publicField(this, "hidden", false);
      __publicField(this, "hideSpotId", null);
      __publicField(this, "speed", 66);
      /** 현재 달리는 중인지(Shift + 이동) */
      __publicField(this, "running", false);
      __publicField(this, "cloakStage", 1);
      __publicField(this, "appearance", { cloakTear: 0, waistGear: 0, handShadow: 0, reflectionWarp: 0 });
      /** 한 걸음(접지) 간격을 속도에 비례해 누적하는 거리(px) */
      __publicField(this, "stepDist", 0);
    }
    get lanternOn() {
      return this.hasLantern && !this.shutterClosed;
    }
    /** 지금 프레임의 실제 이동 속도(px/s) — 검증/디버그용 */
    get speedNow() {
      return this.speed * (this.running ? _Player.RUN_MULT : 1);
    }
    /** 바라보는 방향의 각도(radian). 0 = 오른쪽(+x), π/2 = 아래(+y) */
    get facingAngle() {
      switch (this.dir) {
        case "right":
          return 0;
        case "left":
          return Math.PI;
        case "down":
          return Math.PI / 2;
        case "up":
        default:
          return -Math.PI / 2;
      }
    }
    resetTo(x, y, dir = "up") {
      this.x = x;
      this.y = y;
      this.dir = dir;
      this.anim = "idle";
      this.animTime = 0;
      this.running = false;
      this.hidden = false;
      this.hideSpotId = null;
      this.shutterClosed = false;
      this.animFrame = 0;
      this.stepPhase = 0;
      this.walkPhase = 0;
      this.cloakSway = 0;
      this.lanternSway = 0;
      this.bobPx = 0;
      this.stepDist = 0;
      this.dirPending = null;
      this.dirPendingTime = 0;
      this.lastMoveDir = dir;
      this.resetFollowThrough();
    }
    /** 2차 지연 추종 상태를 모두 0으로 되돌린다(텔레포트·은신·컷신 전환). */
    resetFollowThrough() {
      this.cloakLagX = 0;
      this.cloakLagY = 0;
      this.lanternLagX = 0;
      this.lanternLagY = 0;
      this.settleTime = 0;
      this.lagVx = 0;
      this.lagVy = 0;
      this.lagYvx = 0;
      this.lagYvy = 0;
      this.lanternVx = 0;
      this.lanternVy = 0;
      this.lanternYvx = 0;
      this.lanternYvy = 0;
    }
    /**
     * 한 박자 지연 추종(Follow-through) 적분.
     *  - 몸의 실제 이동 속도(vx, vy px/s)를 입력으로 받아 2차 감쇠계(y'' + 2ζω y' + ω² y = ω² v)를
     *    적분한다. ω=12 rad/s·ζ=0.6 이면 계단 응답의 지연이 ≈0.11초(걷기 1프레임 ≈0.136초)에 가깝고,
     *    정지 후 0.12~0.20초 동안 남은 관성이 식으며 1px 잔동이 안착한다.
     *  - 추종 속도가 몸보다 뒤처지면 그 반대 방향으로 오프셋이 생긴다: 오른쪽으로 걸으면 망토 끝이
     *    왼쪽(뒤)으로 1px 끌리고, 멈추면 한 박자 늦게 제자리로 돌아온다.
     */
    applyFollowThrough(dt, vx, vy, moving) {
      if (dt <= 0) return;
      const step = (y, yv, target, wn, zeta) => {
        const acc = wn * wn * (target - y) - 2 * zeta * wn * yv;
        const nv = yv + acc * dt;
        return [y + nv * dt, nv];
      };
      const WN_CLOAK = 12;
      const Z_CLOAK = 0.6;
      [this.lagVx, this.lagYvx] = step(this.lagVx, this.lagYvx, vx, WN_CLOAK, Z_CLOAK);
      [this.lagVy, this.lagYvy] = step(this.lagVy, this.lagYvy, vy, WN_CLOAK, Z_CLOAK);
      const WN_LANTERN = 9.5;
      const Z_LANTERN = 0.55;
      [this.lanternVx, this.lanternYvx] = step(this.lanternVx, this.lanternYvx, vx, WN_LANTERN, Z_LANTERN);
      [this.lanternVy, this.lanternYvy] = step(this.lanternVy, this.lanternYvy, vy, WN_LANTERN, Z_LANTERN);
      const vref = Math.max(40, this.speed * (this.running ? _Player.RUN_MULT : 1));
      const clampLag = (v) => Math.max(-1.25, Math.min(1.25, v));
      const norm = (v, scale) => clampLag(-v / vref * scale);
      this.cloakLagX = norm(this.lagVx, 1.1);
      this.cloakLagY = norm(this.lagVy, 1);
      this.lanternLagX = norm(this.lanternVx, 1.15);
      this.lanternLagY = norm(this.lanternVy, 1);
      this.settleTime = moving ? 0 : Math.min(1, this.settleTime + dt);
      if (!moving) {
        const t = this.settleTime;
        const sgn = (v) => v > 0 ? 1 : v < 0 ? -1 : 0;
        if (t >= 0.1 && t < 0.17) {
          const env = Math.sin(Math.PI * (t - 0.1) / 0.07);
          this.cloakLagX = clampLag(this.cloakLagX - sgn(this.cloakLagX) * 0.85 * env);
          this.cloakLagY = clampLag(this.cloakLagY - sgn(this.cloakLagY) * 0.7 * env);
        }
        if (t >= 0.11 && t < 0.19) {
          const env = Math.sin(Math.PI * (t - 0.11) / 0.08);
          this.lanternLagX = clampLag(this.lanternLagX - sgn(this.lanternLagX) * 1.02 * env);
          this.lanternLagY = clampLag(this.lanternLagY - sgn(this.lanternLagY) * 0.7 * env);
        }
      }
    }
    /** 지도(야외/실내)에 맞춰 랜턴 보유 상태를 맞춘다. 야외에서는 셔터도 열어 둔다. */
    setLanternForMap(hasLantern) {
      this.hasLantern = hasLantern;
      if (!hasLantern) this.shutterClosed = false;
    }
    toggleShutter() {
      if (!this.hasLantern) return false;
      this.shutterClosed = !this.shutterClosed;
      return this.shutterClosed;
    }
    enterHide(spotId, hideX, hideY) {
      this.hidden = true;
      this.hideSpotId = spotId;
      this.x = hideX;
      this.y = hideY;
      this.anim = "hide";
      this.animTime = 0;
      this.resetFollowThrough();
    }
    leaveHide(exitX, exitY) {
      this.hidden = false;
      this.hideSpotId = null;
      this.x = exitX;
      this.y = exitY;
      this.anim = "idle";
      this.animTime = 0;
      this.resetFollowThrough();
    }
    update(dt, input, map, canControl, run = false) {
      this.animTime += dt;
      if (this.hidden || !canControl) {
        this.running = false;
        this.anim = this.hidden ? "hide" : "idle";
        this.animFrame = 0;
        this.stepPhase = 0;
        this.walkPhase = 0;
        this.cloakSway = 0;
        this.lanternSway = 0;
        this.bobPx = 0;
        this.stepDist = 0;
        this.dirPending = null;
        this.resetFollowThrough();
        return { moved: false, stepped: false };
      }
      let dx = 0;
      let dy = 0;
      if (input.left) dx -= 1;
      if (input.right) dx += 1;
      if (input.up) dy -= 1;
      if (input.down) dy += 1;
      if (dx === 0 && dy === 0) {
        this.running = false;
        this.anim = "idle";
        this.animFrame = 0;
        this.stepPhase = 0;
        this.walkPhase = 0;
        this.cloakSway = 0;
        this.lanternSway = 0;
        this.bobPx = 0;
        this.stepDist = 0;
        this.dirPending = null;
        this.dirPendingTime = 0;
        this.animTime = Math.min(this.animTime, 0.5);
        this.applyFollowThrough(dt, 0, 0, false);
        return { moved: false, stepped: false };
      }
      this.running = run;
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      const adx = Math.abs(dx);
      const ady = Math.abs(dy);
      const diagonal = adx > 1e-3 && ady > 1e-3;
      let want;
      if (!diagonal) {
        want = adx > ady ? dx < 0 ? "left" : "right" : dy < 0 ? "up" : "down";
        this.dirPending = null;
        this.dirPendingTime = 0;
      } else if (adx > ady + 1e-3) {
        want = dx < 0 ? "left" : "right";
      } else if (ady > adx + 1e-3) {
        want = dy < 0 ? "up" : "down";
      } else {
        want = this.dir === "left" || this.dir === "right" ? dx < 0 ? "left" : "right" : dy < 0 ? "up" : "down";
      }
      if (diagonal && want !== this.dir) {
        if (this.dirPending === want) this.dirPendingTime += dt;
        else {
          this.dirPending = want;
          this.dirPendingTime = dt;
        }
        if (this.dirPendingTime >= _Player.DIAG_SWITCH_DELAY) {
          this.dir = want;
          this.dirPending = null;
          this.dirPendingTime = 0;
        }
      } else {
        this.dir = want;
        this.dirPending = null;
        this.dirPendingTime = 0;
      }
      this.lastMoveDir = this.dir;
      const dist = this.speed * (this.running ? _Player.RUN_MULT : 1) * dt;
      let movedX = 0;
      let movedY = 0;
      if (dx !== 0 && this.canStandAt(map, this.x + dx * dist, this.y)) {
        this.x += dx * dist;
        movedX = dx * dist;
      }
      if (dy !== 0 && this.canStandAt(map, this.x, this.y + dy * dist)) {
        this.y += dy * dist;
        movedY = dy * dist;
      }
      if (movedX === 0 && dx !== 0) {
        const nudgeY = this.cornerNudge(map, "x", dx, dist, dy !== 0 ? Math.sign(dy) : 0);
        if (nudgeY !== 0) {
          movedY += nudgeY;
          if (this.canStandAt(map, this.x + dx * dist, this.y)) {
            this.x += dx * dist;
            movedX += dx * dist;
          }
        }
      }
      if (movedY === 0 && dy !== 0) {
        const nudgeX = this.cornerNudge(map, "y", dy, dist, dx !== 0 ? Math.sign(dx) : 0);
        if (nudgeX !== 0) {
          movedX += nudgeX;
          if (this.canStandAt(map, this.x, this.y + dy * dist)) {
            this.y += dy * dist;
            movedY += dy * dist;
          }
        }
      }
      const movedDist = Math.hypot(movedX, movedY);
      const moved = movedDist > 0.05;
      this.anim = moved ? "walk" : "idle";
      if (!moved) this.running = false;
      this.applyFollowThrough(dt, dt > 0 ? movedX / dt : 0, dt > 0 ? movedY / dt : 0, moved);
      let stepped = false;
      if (moved) {
        const CYCLE = _Player.STRIDE_CYCLE;
        const STEP = CYCLE / 2;
        const prev = this.stepDist;
        this.stepDist = (this.stepDist + movedDist) % CYCLE;
        if (Math.floor(prev / STEP) !== Math.floor((prev + movedDist) / STEP) || prev + movedDist >= CYCLE) stepped = true;
        this.stepPhase = this.stepDist % STEP / STEP;
        this.walkPhase = this.stepDist / CYCLE;
        const f = Math.min(4, Math.floor(this.walkPhase * 4) + 1);
        this.animFrame = f;
        const wave = Math.sin(this.walkPhase * Math.PI * 2);
        this.cloakSway = wave;
        this.lanternSway = this.hasLantern ? wave : 0;
        this.bobPx = f === 2 || f === 4 ? -1 : 0;
      } else {
        this.animFrame = 0;
        this.stepPhase = 0;
        this.walkPhase = 0;
        this.cloakSway = 0;
        this.lanternSway = 0;
        this.bobPx = 0;
        this.stepDist = 0;
      }
      return { moved, stepped };
    }
    /**
     * 모서리 슬라이딩: blockedAxis('x'|'y') 방향 이동이 막혔을 때 수직 축으로 1..6px
     * 열린 통로를 찾아 부드럽게 비켜 준다. 실제로 비킨 수직 거리를 반환한다.
     */
    cornerNudge(map, blockedAxis, axisDir, dist, preferSign) {
      const signs = preferSign !== 0 ? [preferSign, -preferSign] : [1, -1];
      for (let off = 1; off <= 6; off++) {
        for (const sg of signs) {
          const probe = sg * off;
          if (blockedAxis === "x") {
            const ny = this.y + probe;
            if (!this.canStandAt(map, this.x, ny)) continue;
            if (!this.canStandAt(map, this.x + axisDir * dist, ny)) continue;
            const step = sg * Math.min(off, Math.max(0.8, dist + 0.5));
            if (this.canStandAt(map, this.x, this.y + step)) {
              this.y += step;
              this.cornerSlides++;
              return step;
            }
          } else {
            const nx = this.x + probe;
            if (!this.canStandAt(map, nx, this.y)) continue;
            if (!this.canStandAt(map, nx, this.y + axisDir * dist)) continue;
            const step = sg * Math.min(off, Math.max(0.8, dist + 0.5));
            if (this.canStandAt(map, this.x + step, this.y)) {
              this.x += step;
              this.cornerSlides++;
              return step;
            }
          }
        }
      }
      return 0;
    }
    canStandAt(map, x, y) {
      const x0 = x - HALF_W;
      const x1 = x + HALF_W;
      const y0 = y - BODY_UP;
      const y1 = y + BODY_DOWN;
      if (map.isSolidPixel(x0, y0) || map.isSolidPixel(x1, y0) || map.isSolidPixel(x0, y1) || map.isSolidPixel(x1, y1)) {
        return false;
      }
      const cx = Math.floor((x0 + x1) / 2);
      const cy = Math.floor((y0 + y1) / 2);
      return !map.isSolidPixel(cx, cy);
    }
  };
  /** Shift 달리기 배수(걷기 = 1.0, 달리기 = 1.45) — 발소리·청각 감지 반경도 커진다 */
  __publicField(_Player, "RUN_MULT", 1.45);
  /** 4프레임 걷기 한 사이클(접지 2 + 통과 2)이 진행되는 이동 거리(px) — 속도에 비례한 전환 주기 */
  __publicField(_Player, "STRIDE_CYCLE", 36);
  /** 대각선 입력에서 우세 축이 바뀔 때 방향을 즉시 바꾸지 않고 기다리는 시간(초) */
  __publicField(_Player, "DIAG_SWITCH_DELAY", 0.1);
  var Player = _Player;

  // client/src/entities/localMonster.ts
  function hearingRadius(shutterClosed, running) {
    if (running) return shutterClosed ? 46 : 88;
    return shutterClosed ? 24 : 46;
  }
  var PATROL_SPEED = 30;
  var SUSPICIOUS_SPEED = 52;
  var CHASE_SPEED = 82;
  var SEARCH_SPEED = 70;
  var COOLDOWN_SPEED = 32;
  var IDLE_HALF_ANGLE = 0.72;
  var CHASE_HALF_ANGLE = 1.05;
  var _LocalMonster = class _LocalMonster {
    constructor() {
      __publicField(this, "active", false);
      __publicField(this, "state", "dormant");
      __publicField(this, "x", 192);
      __publicField(this, "y", 150);
      __publicField(this, "dir", "down");
      __publicField(this, "stateTime", 0);
      __publicField(this, "alertLevel", 0);
      // 0..1 — HUD 경계 게이지
      __publicField(this, "lastKnown", { x: 0, y: 0 });
      __publicField(this, "waypoints", []);
      __publicField(this, "wpIndex", 0);
      __publicField(this, "exitPoint", { x: 192, y: 168 });
      __publicField(this, "facing", Math.PI / 2);
      __publicField(this, "trail", []);
      __publicField(this, "lostTimer", 0);
      __publicField(this, "catchTimer", 0);
      __publicField(this, "lookTimer", 0);
      __publicField(this, "lookDir", 1);
      __publicField(this, "chasedThisActivation", false);
      __publicField(this, "evadedNotified", false);
      __publicField(this, "trailTimer", 0);
      __publicField(this, "stepTimer", 0);
      __publicField(this, "moveDist", 0);
      /** 걷기 4프레임 사이클(1..4) — 이동 거리에 비례해 전환된다(정지 중에는 0) */
      __publicField(this, "walkFrame", 0);
      __publicField(this, "animDist", 0);
      /**
       * 한 박자 지연 2차 모션(Follow-through) — 거대한 몸이 멈춘 뒤에도 망토·팔 자락이
       * 약 0.12~0.20초 늦게 따라 흔들리며 안착한다. 값은 반올림 전 픽셀 오프셋(±1.25).
       */
      __publicField(this, "cloakLagX", 0);
      __publicField(this, "cloakLagY", 0);
      /** 마지막 이동 후 경과(초) — 정지 관성 잔동 계측용 */
      __publicField(this, "settleTime", 0);
      __publicField(this, "lagVx", 0);
      __publicField(this, "lagVy", 0);
      __publicField(this, "lagYvx", 0);
      __publicField(this, "lagYvy", 0);
      /** 마지막 프레임에 적용된 발소리 감지 반경(검증/디버그용) — 소음 은폐 중에는 0 */
      __publicField(this, "lastHearRadius", 0);
      /** 마지막 프레임에 소음이 종소리에 묻혔는지(제2장 종소리 2.0초) */
      __publicField(this, "lastNoiseMasked", false);
      /** 출현 직후 포효하며 멈춰 서는 유예 시간(초) — 플레이어가 숨을 곳을 찾을 틈을 준다 */
      __publicField(this, "graceTime", 0);
      /* ── A* 경로 탐색 + 벽 슬라이딩 + 끼임 탈출 ── */
      __publicField(this, "path", []);
      __publicField(this, "pathIndex", 0);
      __publicField(this, "pathRepathIn", 0);
      __publicField(this, "pathGoal", null);
      /** 끼임 감지용 — 일정 간격으로 이동량을 재어 제자리면 옆으로 비키거나 뒤로 물러난다 */
      __publicField(this, "stuckCheckTimer", 0);
      __publicField(this, "stuckCheckPos", { x: 0, y: 0 });
      __publicField(this, "stuckCount", 0);
      __publicField(this, "sideStepTime", 0);
      __publicField(this, "sideStepDir", { x: 0, y: 0 });
      __publicField(this, "wantMove", false);
      /** 검증용: 끼임 탈출 작동 횟수 · A* 재계획 횟수 */
      __publicField(this, "stuckEvents", 0);
      __publicField(this, "repathCount", 0);
    }
    activate(spawn, waypoints, exitPoint, initialKnown) {
      this.active = true;
      this.x = spawn.x;
      this.y = spawn.y;
      this.state = "dormant";
      this.stateTime = 0;
      this.alertLevel = 0;
      this.lostTimer = 0;
      this.catchTimer = 0;
      this.waypoints = waypoints.map((w) => ({ ...w }));
      this.wpIndex = 0;
      this.exitPoint = { ...exitPoint };
      this.chasedThisActivation = false;
      this.evadedNotified = false;
      this.trail = [];
      this.trailTimer = 0;
      this.facing = Math.PI / 2;
      this.dir = "down";
      this.path = [];
      this.pathIndex = 0;
      this.pathGoal = null;
      this.pathRepathIn = 0;
      this.stuckCheckTimer = 0;
      this.stuckCount = 0;
      this.sideStepTime = 0;
      this.stuckCheckPos = { x: spawn.x, y: spawn.y };
      this.animDist = 0;
      this.walkFrame = 0;
      this.resetFollowThrough();
      if (initialKnown) {
        this.lastKnown = { ...initialKnown };
        this.lookAt(initialKnown.x, initialKnown.y);
        this.setState("suspicious");
        this.alertLevel = 0.45;
        this.graceTime = 1.25;
      } else {
        this.graceTime = 0;
        this.setState("patrol");
      }
    }
    deactivate() {
      this.active = false;
      this.state = "dormant";
      this.alertLevel = 0;
      this.catchTimer = 0;
      this.resetFollowThrough();
    }
    resetFollowThrough() {
      this.cloakLagX = 0;
      this.cloakLagY = 0;
      this.settleTime = 0;
      this.lagVx = 0;
      this.lagVy = 0;
      this.lagYvx = 0;
      this.lagYvy = 0;
    }
    /**
     * 한 박자 지연 추종 적분 — 플레이어와 같은 2차 감쇠계(ω=12 rad/s · ζ=0.6).
     * 경비 껍질은 몸집이 무거워 기준 속도(vref 40)로 정규화해 순찰·의심·추격 모두 1px 지연을 유지한다.
     */
    applyFollowThrough(dt, vx, vy, moving) {
      if (dt <= 0) return;
      const WN = 12;
      const ZETA = 0.6;
      const step = (y, yv, target) => {
        const acc = WN * WN * (target - y) - 2 * ZETA * WN * yv;
        const nv = yv + acc * dt;
        return [y + nv * dt, nv];
      };
      [this.lagVx, this.lagYvx] = step(this.lagVx, this.lagYvx, vx);
      [this.lagVy, this.lagYvy] = step(this.lagVy, this.lagYvy, vy);
      const vref = 40;
      const clampLag = (v) => Math.max(-1.25, Math.min(1.25, v));
      this.cloakLagX = clampLag(-this.lagVx / vref);
      this.cloakLagY = clampLag(-this.lagVy / vref);
      this.settleTime = moving ? 0 : Math.min(1, this.settleTime + dt);
      if (!moving) {
        const t = this.settleTime;
        const sgn = (v) => v > 0 ? 1 : v < 0 ? -1 : 0;
        if (t >= 0.1 && t < 0.17) {
          const env = Math.sin(Math.PI * (t - 0.1) / 0.07);
          this.cloakLagX = clampLag(this.cloakLagX - sgn(this.cloakLagX) * 0.85 * env);
          this.cloakLagY = clampLag(this.cloakLagY - sgn(this.cloakLagY) * 0.7 * env);
        }
      }
    }
    /** 붙잡힌 뒤 안전 지점으로 강제 복귀(챕터 1은 목숨을 잃지 않고 재시도). */
    resetAfterCatch() {
      if (!this.active) return;
      this.catchTimer = 0;
      this.lostTimer = 0;
      this.alertLevel = 0.4;
      this.setState("cooldown");
      this.stateTime = 1;
    }
    get moving() {
      return this.moveDist > 0.01;
    }
    setState(next, ev) {
      if (this.state === next) return;
      const prev = this.state;
      this.state = next;
      this.stateTime = 0;
      if (next === "chase") {
        this.chasedThisActivation = true;
        this.lostTimer = 0;
        this.alertLevel = 1;
      } else if (next === "suspicious") {
        this.alertLevel = Math.max(this.alertLevel, 0.35);
      } else if (next === "search") {
        this.alertLevel = Math.max(this.alertLevel, 0.7);
        this.lookTimer = 0;
      } else if (next === "cooldown") {
        this.alertLevel = Math.max(this.alertLevel, 0.3);
        this.lostTimer = 0;
        this.catchTimer = 0;
      } else if (next === "patrol") {
        this.alertLevel = 0;
        this.catchTimer = 0;
      }
      if (prev === "suspicious" && next === "chase") ev?.onSpotted?.();
      ev?.onStateChange?.(prev, next);
    }
    canSee(target, map) {
      if (target.hidden) return false;
      const dx = target.x - this.x;
      const dy = target.y - 4 - this.y;
      const dist = Math.hypot(dx, dy);
      let range;
      let halfAngle;
      if (this.state === "chase") {
        range = target.shutterClosed ? 46 : 150;
        halfAngle = CHASE_HALF_ANGLE;
      } else if (this.state === "suspicious" || this.state === "search") {
        range = target.shutterClosed ? 22 : 108;
        halfAngle = IDLE_HALF_ANGLE + 0.16;
      } else {
        range = target.shutterClosed ? 20 : 92;
        halfAngle = IDLE_HALF_ANGLE;
      }
      if (dist > range) return false;
      if (this.state !== "chase") {
        const ang = Math.atan2(dy, dx);
        let diff = ang - this.facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        if (Math.abs(diff) > halfAngle && dist > 18) return false;
      }
      return map.lineOfSight(this.x, this.y, target.x, target.y - 3);
    }
    canHear(target) {
      if (target.hidden || !target.moving) return false;
      if (target.noiseMasked) return false;
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);
      const radius = hearingRadius(target.shutterClosed, !!target.running);
      return dist <= radius;
    }
    /** 현재 상태에서 괴물의 시야 거리(px) — 필터 OFF 시야 원뿔 렌더와 같은 규칙 */
    visionRange(shutterClosed) {
      if (this.state === "chase") return shutterClosed ? 46 : 150;
      if (this.state === "suspicious" || this.state === "search") return shutterClosed ? 22 : 108;
      return shutterClosed ? 20 : 92;
    }
    /** 현재 상태에서 괴물 시야 원뿔의 반각(rad) */
    visionHalfAngle() {
      if (this.state === "chase") return CHASE_HALF_ANGLE;
      if (this.state === "suspicious" || this.state === "search") return IDLE_HALF_ANGLE + 0.16;
      return IDLE_HALF_ANGLE;
    }
    /** 검증용: 괴물을 지정한 위치·방향의 순찰 상태로 배치한다. */
    debugPlace(x, y, facing) {
      this.active = true;
      this.x = x;
      this.y = y;
      this.facing = facing;
      this.dir = Math.abs(Math.cos(facing)) > Math.abs(Math.sin(facing)) ? Math.cos(facing) < 0 ? "left" : "right" : Math.sin(facing) < 0 ? "up" : "down";
      this.state = "patrol";
      this.stateTime = 0;
      this.alertLevel = 0;
      this.lostTimer = 0;
      this.catchTimer = 0;
      this.graceTime = 0;
      this.trail = [];
      this.moveDist = 0;
      this.animDist = 0;
      this.walkFrame = 0;
      this.resetFollowThrough();
      this.waypoints = [];
    }
    lookAt(tx, ty) {
      const dx = tx - this.x;
      const dy = ty - this.y;
      this.facing = Math.atan2(dy, dx);
      if (Math.abs(dx) > Math.abs(dy)) this.dir = dx < 0 ? "left" : "right";
      else this.dir = dy < 0 ? "up" : "down";
    }
    /**
     * 장애물을 돌아가는 A* 경로 탐색(그리드 16px, 4방향 + 두 축이 모두 빈 경우만 대각선).
     * 반환한 점 목록은 몬스터 몸통 중심이 지날 월드 좌표들이다. 목표가 막힌 셀이면 가까운 자유 셀을 쓴다.
     */
    findPath(sx, sy, tx, ty, map) {
      const W = map.cols;
      const H = map.rows;
      const sc = { x: Math.floor(sx / TILE), y: Math.floor(sy / TILE) };
      let gc = { x: Math.floor(tx / TILE), y: Math.floor(ty / TILE) };
      const blocked = (cx, cy) => cx < 0 || cy < 0 || cx >= W || cy >= H || !this.canStand(map, cx * TILE + TILE / 2, cy * TILE + TILE / 2);
      if (blocked(gc.x, gc.y)) {
        let best = null;
        for (let r = 1; r <= 5 && !best; r++) {
          for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
              const cx = gc.x + dx;
              const cy = gc.y + dy;
              if (blocked(cx, cy)) continue;
              const d = Math.hypot(cx * TILE + TILE / 2 - tx, cy * TILE + TILE / 2 - ty);
              if (!best || d < best.d) best = { x: cx, y: cy, d };
            }
          }
        }
        if (best) gc = { x: best.x, y: best.y };
      }
      const key = (x, y) => y * W + x;
      const startK = key(sc.x, sc.y);
      const goalK = key(gc.x, gc.y);
      if (startK === goalK) {
        return this.canStand(map, tx, ty) ? [{ x: tx, y: ty }] : [];
      }
      const gScore = /* @__PURE__ */ new Map();
      const fScore = /* @__PURE__ */ new Map();
      const came = /* @__PURE__ */ new Map();
      const closed = /* @__PURE__ */ new Set();
      const open = [startK];
      gScore.set(startK, 0);
      fScore.set(startK, Math.hypot(gc.x - sc.x, gc.y - sc.y));
      let guard = 0;
      let found = false;
      while (open.length > 0 && guard++ < 5e3) {
        let bi = 0;
        for (let i = 1; i < open.length; i++) {
          if ((fScore.get(open[i]) ?? 1e9) < (fScore.get(open[bi]) ?? 1e9)) bi = i;
        }
        const cur = open.splice(bi, 1)[0];
        if (cur === goalK) {
          found = true;
          break;
        }
        closed.add(cur);
        const cx = cur % W;
        const cy = Math.floor(cur / W);
        const nbrs = [
          [cx + 1, cy, 1],
          [cx - 1, cy, 1],
          [cx, cy + 1, 1],
          [cx, cy - 1, 1]
        ];
        for (const [dx, dy] of [
          [1, 1],
          [1, -1],
          [-1, 1],
          [-1, -1]
        ]) {
          if (!blocked(cx + dx, cy) && !blocked(cx, cy + dy)) nbrs.push([cx + dx, cy + dy, 1.42]);
        }
        for (const [nx, ny, cost] of nbrs) {
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const nk = key(nx, ny);
          if (closed.has(nk) || blocked(nx, ny)) continue;
          const tentative = (gScore.get(cur) ?? 1e9) + cost;
          if (tentative < (gScore.get(nk) ?? 1e9)) {
            came.set(nk, cur);
            gScore.set(nk, tentative);
            fScore.set(nk, tentative + Math.hypot(gc.x - nx, gc.y - ny));
            if (!open.includes(nk)) open.push(nk);
          }
        }
      }
      if (!found) return [];
      const cells = [];
      let ck = goalK;
      while (ck !== startK) {
        cells.push({ x: ck % W * TILE + TILE / 2, y: Math.floor(ck / W) * TILE + TILE / 2 });
        const pr = came.get(ck);
        if (pr === void 0) break;
        ck = pr;
      }
      cells.reverse();
      if (cells.length > 0 && Math.floor(tx / TILE) === gc.x && Math.floor(ty / TILE) === gc.y && this.canStand(map, tx, ty)) {
        cells[cells.length - 1] = { x: tx, y: ty };
      }
      return cells;
    }
    /** A* 경로를 따라 목표로 이동한다. 목표가 바뀌거나 주기(0.3초)가 지나면 경로를 다시 계획한다. */
    navigateTo(tx, ty, speed, dt, map) {
      const goalMoved = !this.pathGoal || Math.hypot(this.pathGoal.x - tx, this.pathGoal.y - ty) > 9;
      this.pathRepathIn -= dt;
      if (goalMoved || this.pathRepathIn <= 0 || this.pathIndex >= this.path.length) {
        this.path = this.findPath(this.x, this.y, tx, ty, map);
        this.pathIndex = 0;
        this.pathGoal = { x: tx, y: ty };
        this.pathRepathIn = 0.3;
        this.repathCount++;
      }
      let wx = tx;
      let wy = ty;
      while (this.pathIndex < this.path.length) {
        const wp = this.path[this.pathIndex];
        if (Math.hypot(wp.x - this.x, wp.y - this.y) < 3.5) {
          this.pathIndex++;
          continue;
        }
        wx = wp.x;
        wy = wp.y;
        break;
      }
      this.wantMove = true;
      this.stepToward(wx, wy, speed, dt, map);
    }
    /**
     * 끼임 감지 — 0.32초마다 이동을 시도했는데도 거의 못 움직였으면 경로를 버리고
     * 옆으로 비키거나(2회 연속이면) 뒤로 물러나 재접근한다. 제자리 떨림 방지.
     */
    trackStuck(dt, map) {
      if (this.sideStepTime > 0) {
        this.sideStepTime -= dt;
        const step = 58 * dt;
        const nx = this.x + this.sideStepDir.x * step;
        const ny = this.y + this.sideStepDir.y * step;
        if (this.canStand(map, nx, this.y)) this.x = nx;
        if (this.canStand(map, this.x, ny)) this.y = ny;
        this.moveDist = Math.max(this.moveDist, 0.5);
        return;
      }
      this.stuckCheckTimer += dt;
      if (this.stuckCheckTimer >= 0.32) {
        const moved = Math.hypot(this.x - this.stuckCheckPos.x, this.y - this.stuckCheckPos.y);
        if (this.wantMove && moved < 1.2) {
          this.stuckCount++;
          this.stuckEvents++;
          this.path = [];
          this.pathIndex = 0;
          this.pathGoal = null;
          this.pathRepathIn = 0;
          const c = Math.cos(this.facing);
          const s = Math.sin(this.facing);
          const sign = this.stuckCount % 2 === 0 ? 1 : -1;
          if (this.stuckCount >= 2) {
            this.sideStepDir = { x: -c, y: -s };
            this.sideStepTime = 0.32;
            this.stuckCount = 0;
          } else {
            this.sideStepDir = { x: -s * sign, y: c * sign };
            this.sideStepTime = 0.44;
          }
        } else if (moved >= 1.2) {
          this.stuckCount = 0;
        }
        this.stuckCheckTimer = 0;
        this.stuckCheckPos = { x: this.x, y: this.y };
      }
    }
    stepToward(tx, ty, speed, dt, map) {
      const dx = tx - this.x;
      const dy = ty - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1.5) {
        this.moveDist = 0;
        return;
      }
      this.wantMove = true;
      const step = Math.min(dist, speed * dt);
      const nx = dx / dist * step;
      const ny = dy / dist * step;
      let moved = 0;
      if (this.canStand(map, this.x + nx, this.y)) {
        this.x += nx;
        moved += Math.abs(nx);
      }
      if (this.canStand(map, this.x, this.y + ny)) {
        this.y += ny;
        moved += Math.abs(ny);
      }
      if (moved < step * 0.6 && dist > 4) {
        const perpX = -dy / dist * step;
        const perpY = dx / dist * step;
        if (!this.canStand(map, this.x + nx, this.y) && this.canStand(map, this.x + perpX, this.y)) {
          this.x += perpX * 0.9;
          moved += Math.abs(perpX) * 0.9;
        } else if (!this.canStand(map, this.x, this.y + ny) && this.canStand(map, this.x, this.y + perpY)) {
          this.y += perpY * 0.9;
          moved += Math.abs(perpY) * 0.9;
        }
      }
      this.moveDist = moved;
      if (moved > 0.01) this.lookAt(tx, ty);
    }
    canStand(map, x, y) {
      const r = 5;
      return !map.isSolidPixel(x - r, y - r) && !map.isSolidPixel(x + r, y - r) && !map.isSolidPixel(x - r, y + r) && !map.isSolidPixel(x + r, y + r);
    }
    update(dt, target, map, ev = {}) {
      if (!this.active) return;
      this.stateTime += dt;
      this.moveDist = 0;
      this.wantMove = false;
      const prevX = this.x;
      const prevY = this.y;
      this.trailTimer += dt;
      if (this.trailTimer >= 0.08) {
        this.trailTimer = 0;
        this.trail.push({ x: this.x, y: this.y });
        if (this.trail.length > 6) this.trail.shift();
      }
      const sees = this.canSee(target, map);
      const hears = this.canHear(target);
      this.lastNoiseMasked = !!target.noiseMasked;
      this.lastHearRadius = !target.hidden && target.moving && !target.noiseMasked ? hearingRadius(target.shutterClosed, !!target.running) : 0;
      if (this.graceTime > 0) {
        this.graceTime -= dt;
        this.stateTime = 0;
        this.alertLevel = Math.max(this.alertLevel, 0.5);
        this.applyFollowThrough(dt, 0, 0, false);
        return;
      }
      if (sees) {
        this.lastKnown = { x: target.x, y: target.y };
        if (this.state === "patrol" || this.state === "cooldown") this.lookAt(target.x, target.y);
      }
      switch (this.state) {
        case "dormant": {
          this.setState("patrol", ev);
          break;
        }
        case "patrol": {
          if (sees) {
            this.setState("suspicious", ev);
            break;
          }
          if (hears) {
            this.lastKnown = { x: target.x, y: target.y };
            this.lookAt(target.x, target.y);
            this.setState("suspicious", ev);
            break;
          }
          this.doPatrol(dt, map);
          this.alertLevel = Math.max(0, this.alertLevel - dt * 0.8);
          break;
        }
        case "suspicious": {
          this.alertLevel = Math.min(0.95, this.alertLevel + dt * 1.2);
          if (sees) {
            this.lookAt(target.x, target.y);
            if (this.stateTime > 0.35) this.setState("chase", ev);
          } else {
            this.navigateTo(this.lastKnown.x, this.lastKnown.y, SUSPICIOUS_SPEED, dt, map);
            const reach = Math.hypot(this.lastKnown.x - this.x, this.lastKnown.y - this.y);
            if (reach < 8) {
              this.lookTimer += dt;
              if (this.lookTimer > 0.55) {
                this.lookTimer = 0;
                this.lookDir *= -1;
                this.facing += this.lookDir * 1.15;
              }
            }
            if (this.stateTime > 2.4) this.setState("search", ev);
          }
          break;
        }
        case "chase": {
          this.alertLevel = 1;
          const dist = Math.hypot(target.x - this.x, target.y - this.y);
          if (sees) {
            this.navigateTo(target.x, target.y, CHASE_SPEED, dt, map);
            this.lostTimer = 0;
          } else {
            this.lostTimer += dt;
            this.navigateTo(this.lastKnown.x, this.lastKnown.y, CHASE_SPEED * 0.95, dt, map);
            const reach = Math.hypot(this.lastKnown.x - this.x, this.lastKnown.y - this.y);
            if (reach < 6 && this.lostTimer > 0.35 || this.lostTimer > 3.4) {
              this.setState("search", ev);
              break;
            }
          }
          if (!target.hidden && dist < 11) {
            this.catchTimer += dt;
            if (this.catchTimer >= 0.5) {
              this.catchTimer = 0;
              ev.onCaught?.();
            }
          } else {
            this.catchTimer = Math.max(0, this.catchTimer - dt * 0.7);
          }
          break;
        }
        case "search": {
          this.alertLevel = Math.min(0.9, this.alertLevel + dt * 0.4);
          if (sees) {
            this.lookAt(target.x, target.y);
            this.setState("chase", ev);
            break;
          }
          const reach = Math.hypot(this.lastKnown.x - this.x, this.lastKnown.y - this.y);
          if (reach > 6) {
            this.navigateTo(this.lastKnown.x, this.lastKnown.y, SEARCH_SPEED, dt, map);
          } else {
            this.lookTimer += dt;
            if (this.lookTimer > 0.55) {
              this.lookTimer = 0;
              this.lookDir *= -1;
              this.facing += this.lookDir * 1.4;
            }
            if (this.stateTime > 1.3 && this.stateTime < 3.6) {
              const wobble = Math.sin(this.stateTime * 2.1) * 22;
              this.navigateTo(
                this.lastKnown.x + Math.cos(this.stateTime * 0.7) * Math.abs(wobble),
                this.lastKnown.y + Math.sin(this.stateTime * 0.9) * 12,
                SEARCH_SPEED * 0.6,
                dt,
                map
              );
            }
          }
          if (this.stateTime > 4.2) this.setState("cooldown", ev);
          break;
        }
        case "cooldown": {
          this.alertLevel = Math.max(0, this.alertLevel - dt * 0.35);
          if (this.stateTime > 1) {
            this.navigateTo(this.exitPoint.x, this.exitPoint.y, COOLDOWN_SPEED, dt, map);
            const reach = Math.hypot(this.exitPoint.x - this.x, this.exitPoint.y - this.y);
            if (reach < 8 && this.stateTime > 1.6 || this.stateTime > 5.5) {
              if (!this.evadedNotified) {
                this.evadedNotified = true;
                ev.onEvaded?.();
              }
              this.deactivate();
            }
          }
          break;
        }
      }
      this.trackStuck(dt, map);
      if (this.moveDist > 0.01) {
        this.stepTimer += dt;
        this.animDist = (this.animDist + this.moveDist) % _LocalMonster.WALK_CYCLE;
        this.walkFrame = Math.min(3, Math.floor(this.animDist / _LocalMonster.WALK_CYCLE * 4)) + 1;
      } else {
        this.stepTimer = 0;
        this.walkFrame = 0;
      }
      const mdt = dt > 0 ? dt : 1 / 60;
      const moving = this.moveDist > 0.01;
      this.applyFollowThrough(mdt, moving ? (this.x - prevX) / mdt : 0, moving ? (this.y - prevY) / mdt : 0, moving);
    }
    doPatrol(dt, map) {
      if (this.waypoints.length === 0) return;
      let wp = this.waypoints[this.wpIndex];
      let dist = Math.hypot(wp.x - this.x, wp.y - this.y);
      if (dist < 5) {
        this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
        wp = this.waypoints[this.wpIndex];
        dist = Math.hypot(wp.x - this.x, wp.y - this.y);
      }
      this.navigateTo(wp.x, wp.y, PATROL_SPEED, dt, map);
      if (this.moveDist === 0) {
        this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
      }
    }
    /**
     * 제2장 「종소리 중 거꾸로 기록」 — 거꾸로 기록하면 울음꾼이 순찰 경로를 따라 플레이어 쪽으로
     * 한 구역(웨이포인트 한 칸) 다가온다. 추격·의심 상태로 바꾸지 않고, 안전 거리(safeDist) 안으로는
     * 들어오지 않으며, 도착한 뒤에는 이동 방향을 바라보게 해서 플레이어를 바로 정면에 두지 않는다.
     * 순찰(patrol) 상태일 때만 동작한다.
     */
    advanceAlongPatrolToward(tx, ty, safeDist = 96) {
      const r1 = (v) => Math.round(v * 10) / 10;
      const from = { x: r1(this.x), y: r1(this.y) };
      const distBefore = Math.hypot(tx - this.x, ty - this.y);
      const none = { moved: false, from, to: { ...from }, distBefore: r1(distBefore), distAfter: r1(distBefore), wpIndex: this.wpIndex };
      if (!this.active || this.waypoints.length === 0) return none;
      if (this.state !== "patrol" && this.state !== "dormant") return none;
      const n = this.waypoints.length;
      let cur = this.wpIndex % n;
      let bestD = Infinity;
      for (let i = 0; i < n; i++) {
        const d = Math.hypot(this.waypoints[i].x - this.x, this.waypoints[i].y - this.y);
        if (d < bestD) {
          bestD = d;
          cur = i;
        }
      }
      const cands = [];
      for (const dir of [1, -1]) {
        for (let step = 1; step < n; step++) {
          const ci = (cur + dir * step + n) % n;
          if (Math.hypot(this.waypoints[ci].x - this.x, this.waypoints[ci].y - this.y) > 12) {
            cands.push(ci);
            break;
          }
        }
      }
      let pick = -1;
      let pickDist = Infinity;
      for (const ci of cands) {
        const d = Math.hypot(tx - this.waypoints[ci].x, ty - this.waypoints[ci].y);
        if (d < distBefore - 8 && d < pickDist) {
          pick = ci;
          pickDist = d;
        }
      }
      if (pick < 0) return none;
      if (pickDist < safeDist) return none;
      const wp = this.waypoints[pick];
      this.x = wp.x;
      this.y = wp.y;
      this.wpIndex = (pick + 1) % n;
      this.path = [];
      this.pathIndex = 0;
      this.pathGoal = null;
      this.pathRepathIn = 0;
      this.trail = [];
      this.moveDist = 0;
      this.stateTime = 0;
      this.resetFollowThrough();
      const dx = wp.x - from.x;
      const dy = wp.y - from.y;
      this.lookAt(wp.x + dx, wp.y + dy);
      return { moved: true, from, to: { x: r1(wp.x), y: r1(wp.y) }, distBefore: r1(distBefore), distAfter: r1(pickDist), wpIndex: this.wpIndex };
    }
    /** 디버그·테스트용 요약 */
    debugSnapshot() {
      return {
        active: this.active,
        state: this.state,
        x: Math.round(this.x * 10) / 10,
        y: Math.round(this.y * 10) / 10,
        alertLevel: Math.round(this.alertLevel * 100) / 100,
        stateTime: Math.round(this.stateTime * 100) / 100,
        hearingRadius: this.lastHearRadius,
        noiseMasked: this.lastNoiseMasked,
        facing: Math.round(this.facing * 100) / 100,
        walkFrame: this.walkFrame,
        cloakLagX: Math.round(this.cloakLagX * 100) / 100,
        cloakLagY: Math.round(this.cloakLagY * 100) / 100,
        settleTime: Math.round(this.settleTime * 1e3) / 1e3,
        stuckEvents: this.stuckEvents,
        repathCount: this.repathCount,
        pathLen: this.path.length
      };
    }
  };
  /** 4프레임 한 사이클에 해당하는 이동 거리(px) — 속도가 다르면 프레임 전환 주기도 비례해 바뀐다 */
  __publicField(_LocalMonster, "WALK_CYCLE", 28);
  var LocalMonster = _LocalMonster;

  // client/src/story/chapter2.ts
  var CHAPTER2_DATA_URL = "./assets/data/chapters/chapter2.json";
  var CHAPTER2_HOOKS_URL = "./assets/data/chapters/chapter2_hooks.json";
  var CH2_ZONE = "ch2_belltower";
  var CH2_LEVER_ORDER = [1, 2, 0];
  var CH2_PERIODIC_BELL_SECONDS = 9;
  var CH2_LEDGER_CHOICE_LINES = {
    close: "\uB36E\uC5B4 \uB454 \uC7A5\uBD80\uAC00 \uD488\uC18D\uC5D0\uC11C \uBB34\uAC81\uAC8C \uC2DD\uB294\uB2E4.",
    open: "\uD3BC\uCCD0 \uB454 \uC7A5\uBD80 \uB05D\uC774 \uC816\uB294\uB2E4. \uB0B4 \uD544\uCCB4\uAC00 \uC544\uB2CC \uC774\uB984\uC774 \uC11E\uC5EC \uC788\uB2E4."
  };
  var CH2_LEDGER_ECHO_GAIN = 0.42;
  var CH2_LEDGER_OPEN_EARLY_MS = 9e4;
  var CH2_START = { x: 200, y: 588 };
  var CH2_MONSTER_SPAWN = { x: 112, y: 320 };
  var CH2_MONSTER_WAYPOINTS = [
    { x: 112, y: 320 },
    { x: 112, y: 176 },
    { x: 200, y: 184 },
    { x: 360, y: 184 },
    { x: 520, y: 184 },
    { x: 712, y: 184 },
    { x: 712, y: 320 },
    { x: 712, y: 480 },
    { x: 712, y: 592 },
    { x: 600, y: 592 },
    { x: 480, y: 592 },
    { x: 360, y: 592 },
    { x: 480, y: 592 },
    { x: 600, y: 592 },
    { x: 712, y: 592 },
    { x: 712, y: 480 },
    { x: 712, y: 320 },
    { x: 712, y: 184 },
    { x: 520, y: 184 },
    { x: 360, y: 184 },
    { x: 200, y: 184 },
    { x: 112, y: 176 },
    { x: 112, y: 320 }
  ];
  var CH2_AREA = {
    entrance: { x: 48, y: 464, w: 272, h: 176 },
    bellChamber: { x: 240, y: 272, w: 352, h: 224 },
    lookout: { x: 592, y: 32, w: 208, h: 80 }
  };
  var CH2_RINGER_HOOKS_FALLBACK = {
    chapter: 2,
    ringer_relic: {
      lines: [
        "\uBABB\uC5D0 \uC190\uB54C\uAC00 \uBC34 \uC791\uC740 \uC190\uC885\uC774 \uAC78\uB824 \uC788\uB2E4. \uC885\uC9C0\uAE30\uAC00 \uB298 \uB2EC\uACE0 \uB2E4\uB2C8\uB358 \uBB3C\uAC74\uC774\uB2E4. \uC1E0\uAC00 \uC544\uC9C1 \uBBF8\uC9C0\uADFC\uD558\uB2E4.",
        "\uC1E0\uAC00 \uCC28\uAC11\uC9C0 \uC54A\uB2E4\uB294 \uAC74 \uBC29\uAE08\uAE4C\uC9C0 \uB204\uAC00 \uB4E4\uACE0 \uC788\uC5C8\uB2E4\uB294 \uB73B\uC774\uB2E4. \uC885\uC9C0\uAE30\uB294 \uC9C0\uAE08 \uC774 \uC790\uB9AC\uC5D0 \uC5C6\uB2E4."
      ],
      seen_line: "\uC190\uC885\uB3C4 \uAE30\uB85D\uD310\uB3C4 \uADF8\uB300\uB85C\uB2E4. \uD68D\uC740 \uB2E4\uC12F \uAC1C\uC5D0\uC11C \uB298\uC9C0 \uC54A\uC558\uB2E4."
    }
  };
  function validateChapter2HooksData(raw) {
    if (!raw || typeof raw !== "object") throw new Error("chapter2_hooks.json: object expected");
    const d = raw;
    if (d.chapter !== 2) throw new Error("chapter2_hooks.json: chapter must be 2");
    const rg = d.ringer_relic;
    if (!rg || !Array.isArray(rg.lines) || rg.lines.length !== 2 || rg.lines.some((l) => typeof l !== "string") || typeof rg.seen_line !== "string") {
      throw new Error("chapter2_hooks.json: ringer_relic invalid");
    }
    return d;
  }
  async function loadChapter2Hooks(url = CHAPTER2_HOOKS_URL) {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`chapter2_hooks.json load failed: HTTP ${res.status}`);
    const raw = await res.json();
    return validateChapter2HooksData(raw);
  }
  var REQUIRED_MONOLOGUES = [
    "enter_tower",
    "filter_drop_first",
    "filter_drop_repeat",
    "sprint_warning",
    "exit_to_ch3"
  ];
  var REQUIRED_CLUES = ["clue_d_schedule", "clue_e_warden_log", "clue_f_key_ledger"];
  var REQUIRED_PUZZLE = ["pull_bell_hint", "lever_wrong", "lever_progress", "lever_solved"];
  function validateChapter2Data(raw) {
    if (!raw || typeof raw !== "object") throw new Error("chapter2.json: object expected");
    const d = raw;
    if (d.chapter !== 2) throw new Error("chapter2.json: chapter must be 2");
    if (d.title !== "\uC7A0\uAE34 \uC885\uB8E8") throw new Error("chapter2.json: title mismatch");
    if (d.zoneId !== CH2_ZONE) throw new Error("chapter2.json: zoneId must be ch2_belltower");
    if (typeof d.filterDropSeconds !== "number" || Math.abs(d.filterDropSeconds - 2) > 1e-9) {
      throw new Error("chapter2.json: filterDropSeconds must be 2.0");
    }
    if (!d.monologues) throw new Error("chapter2.json: monologues missing");
    for (const k of REQUIRED_MONOLOGUES) {
      const lines = d.monologues[k];
      if (!Array.isArray(lines) || lines.length === 0 || lines.some((l) => typeof l !== "string")) {
        throw new Error(`chapter2.json: monologues.${k} invalid`);
      }
    }
    if (!d.clues) throw new Error("chapter2.json: clues missing");
    for (const k of REQUIRED_CLUES) {
      const c = d.clues[k];
      if (!c || typeof c.title !== "string" || !Array.isArray(c.lines) || c.lines.length === 0) {
        throw new Error(`chapter2.json: clues.${k} invalid`);
      }
    }
    if (!d.puzzle) throw new Error("chapter2.json: puzzle missing");
    for (const k of REQUIRED_PUZZLE) {
      if (typeof d.puzzle[k] !== "string" || !d.puzzle[k]) throw new Error(`chapter2.json: puzzle.${k} invalid`);
    }
    const m = d.marta_note_or_encounter;
    if (!m || typeof m.speaker !== "string" || !Array.isArray(m.lines) || m.lines.length === 0) {
      throw new Error("chapter2.json: marta_note_or_encounter invalid");
    }
    return d;
  }
  async function loadChapter2Data(url = CHAPTER2_DATA_URL) {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) throw new Error(`chapter2.json load failed: HTTP ${res.status}`);
    const raw = await res.json();
    return validateChapter2Data(raw);
  }
  function createChapter2State(ch1, now) {
    const appearance = {
      cloakTear: Math.max(1, ch1.appearance.cloakTear),
      waistGear: Math.max(2, ch1.appearance.waistGear),
      handShadow: Math.max(1, ch1.appearance.handShadow),
      reflectionWarp: Math.max(1, ch1.appearance.reflectionWarp)
    };
    return {
      ...ch1,
      chapter: 2,
      mode: "explore",
      stage: "ch2_entrance",
      clues: { ...ch1.clues, D: false, E: false, F: false },
      keys: { ...ch1.keys, bellKeyBundle: false },
      leverPuzzleSolved: false,
      checkpointRecorded: false,
      martaStage: "initial",
      martaTalkCount: ch1.martaTalkCount,
      chaseTriggered: false,
      chaseEvaded: false,
      caughtCount: 0,
      hideSuccesses: 0,
      puddleSeen: false,
      endingHookArmed: false,
      levers: [1, 0, 1],
      wallHintRevealed: false,
      hintsRead: { roster: false, frame: false, wall: false },
      appearance,
      cloakStage: ch1.cloakStage,
      startedAt: now,
      playMs: 0,
      ch2: {
        filterRemaining: 0,
        filterDrops: 0,
        lastFilterDropSource: null,
        bellCount: 0,
        nextPeriodicIn: CH2_PERIODIC_BELL_SECONDS,
        ropeCooldown: 0,
        leverProgress: 0,
        leverStates: [1, 1, 1],
        leverWrongCount: 0,
        leverSolved: false,
        topSealOpen: false,
        puzzleMessage: "",
        martaNoteRead: false,
        keyBundleTaken: false,
        exitReached: false,
        tutorialPuddleTriggered: false,
        enterMonologueShown: false,
        filterFirstShown: false,
        filterRepeatShown: false,
        sprintWarned: false,
        waistGearStart: appearance.waistGear,
        reflectionWarpStart: appearance.reflectionWarp,
        noiseMasked: false,
        ledgerEchoPlayed: false,
        // 제2장 「종소리 중 거꾸로 기록」 — 새 실행은 빈 목록/0에서 시작한다.
        reversedClues: [],
        confirmedClues: [],
        reversedRecordCount: 0,
        monsterPulls: 0,
        doorKnockSeen: false,
        doorKnockCount: 0,
        ringerRelicSeen: false
      }
    };
  }
  var CH2_NOTEBOOK_CLUE_IDS = ["clueD", "clueE", "clueF"];
  var CH2_RECORDABLE_POINTS = {
    ch2ClueD: { clueId: "clueD", letter: "D", effect: "ch2ClueD" },
    ch2ClueE: { clueId: "clueE", letter: "E", effect: "ch2ClueE" },
    ch2ClueF: { clueId: "clueF", letter: "F", effect: "ch2ClueF" }
  };
  function isCh2NotebookClueId(v) {
    return typeof v === "string" && CH2_NOTEBOOK_CLUE_IDS.includes(v);
  }
  function reversedCluesOf(state) {
    const raw = state.ch2?.reversedClues;
    if (!Array.isArray(raw)) return [];
    return raw.filter(isCh2NotebookClueId);
  }
  function confirmedCluesOf(state) {
    const raw = state.ch2?.confirmedClues;
    if (!Array.isArray(raw)) return [];
    return raw.filter(isCh2NotebookClueId);
  }
  function isCh2ClueReversed(state, clueId) {
    return CH2_NOTEBOOK_CLUE_IDS.includes(clueId) && reversedCluesOf(state).includes(clueId);
  }
  function recordCh2Clue(state, clueId, filterOff) {
    const ch2 = state.ch2;
    const reversed = Array.isArray(ch2.reversedClues) ? ch2.reversedClues.filter(isCh2NotebookClueId) : [];
    const confirmed = Array.isArray(ch2.confirmedClues) ? ch2.confirmedClues.filter(isCh2NotebookClueId) : [];
    const isRev = reversed.includes(clueId);
    const wasConfirmed = confirmed.includes(clueId);
    if (filterOff) {
      if (isRev) {
        ch2.reversedClues = reversed;
        ch2.confirmedClues = confirmed;
        return { changed: false, reversed: true, fixed: false, shadowRaised: false, already: false, pullMonster: false };
      }
      reversed.push(clueId);
      ch2.reversedClues = reversed;
      ch2.confirmedClues = confirmed;
      ch2.reversedRecordCount = (typeof ch2.reversedRecordCount === "number" && Number.isFinite(ch2.reversedRecordCount) ? ch2.reversedRecordCount : 0) + 1;
      return { changed: true, reversed: true, fixed: false, shadowRaised: false, already: false, pullMonster: true };
    }
    if (isRev) {
      ch2.reversedClues = reversed.filter((id) => id !== clueId);
      ch2.confirmedClues = confirmed;
      let shadowRaised = false;
      if (!wasConfirmed) {
        confirmed.push(clueId);
        ch2.confirmedClues = confirmed;
        state.shadowDepth = (typeof state.shadowDepth === "number" && Number.isFinite(state.shadowDepth) && state.shadowDepth > 0 ? Math.floor(state.shadowDepth) : 0) + 1;
        shadowRaised = true;
      }
      return { changed: true, reversed: false, fixed: true, shadowRaised, already: false, pullMonster: false };
    }
    if (wasConfirmed) {
      ch2.reversedClues = reversed;
      ch2.confirmedClues = confirmed;
      return { changed: false, reversed: false, fixed: false, shadowRaised: false, already: true, pullMonster: false };
    }
    confirmed.push(clueId);
    ch2.reversedClues = reversed;
    ch2.confirmedClues = confirmed;
    state.shadowDepth = (typeof state.shadowDepth === "number" && Number.isFinite(state.shadowDepth) && state.shadowDepth > 0 ? Math.floor(state.shadowDepth) : 0) + 1;
    return { changed: true, reversed: false, fixed: false, shadowRaised: true, already: false, pullMonster: false };
  }
  function applyCh2Effect(state, effect) {
    switch (effect) {
      case "ch2ClueD":
        state.clues.D = true;
        if (state.stage === "ch2_entrance") state.stage = "ch2_corridor";
        break;
      case "ch2ClueE":
        state.clues.E = true;
        break;
      case "ch2ClueF":
        state.clues.F = true;
        break;
      case "ch2MartaNote":
        state.ch2.martaNoteRead = true;
        break;
      case "ch2KeyBundle":
        state.keys.bellKeyBundle = true;
        state.ch2.keyBundleTaken = true;
        state.appearance.waistGear = Math.max(state.appearance.waistGear, state.ch2.waistGearStart + 1);
        state.appearance.reflectionWarp = Math.max(
          state.appearance.reflectionWarp,
          state.ch2.reflectionWarpStart + 1
        );
        break;
      case "ch2LeverSolved":
        state.ch2.leverSolved = true;
        state.ch2.leverProgress = 3;
        state.ch2.topSealOpen = true;
        break;
      case "ch2Exit":
        state.ch2.exitReached = true;
        break;
      case "ch2Caught":
        state.caughtCount++;
        break;
      default:
        break;
    }
  }
  function finalizeChapter2(state) {
    state.appearance.cloakTear = Math.max(1, state.appearance.cloakTear);
    state.appearance.handShadow = Math.max(1, state.appearance.handShadow);
    state.appearance.reflectionWarp = Math.max(1, state.appearance.reflectionWarp);
    state.cloakStage = Math.min(state.cloakStage, 1);
    state.mode = "settlement";
    state.stage = "ch2_settlement";
  }
  function ch2CluesCollected(state) {
    return (state.clues.D ? 1 : 0) + (state.clues.E ? 1 : 0) + (state.clues.F ? 1 : 0);
  }
  function krParticle(word, withBatchim, withoutBatchim) {
    const code = word.charCodeAt(word.length - 1);
    if (Number.isNaN(code) || code < 44032 || code > 55203) return withoutBatchim;
    return (code - 44032) % 28 !== 0 ? withBatchim : withoutBatchim;
  }
  function ch2MissingLedgerLine(state) {
    const parts = [];
    if (!state.clues.D) parts.push("\uC885\uC18C\uB9AC \uD1B5\uC81C\uD45C");
    if (!state.clues.E) parts.push("\uCC22\uC5B4\uC9C4 \uC885\uC9C0\uAE30 \uC77C\uC9C0");
    if (!state.clues.F) parts.push("\uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8 \uAE30\uB85D");
    if (!state.keys.bellKeyBundle) parts.push("\uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8");
    if (parts.length === 0) return "";
    if (parts.length === 1) return `\uC544\uC9C1 ${parts[0]}${krParticle(parts[0], "\uC774", "\uAC00")} \uBE44\uC5B4 \uC788\uB2E4.`;
    if (parts.length === 2) {
      return `\uC544\uC9C1 ${parts[0]}${krParticle(parts[0], "\uACFC", "\uC640")} ${parts[1]}${krParticle(parts[1], "\uC774", "\uAC00")} \uBE44\uC5B4 \uC788\uB2E4.`;
    }
    const head = parts.slice(0, -1).join(", ");
    const last = parts[parts.length - 1];
    return `\uC544\uC9C1 ${head}, ${last}${krParticle(last, "\uC774", "\uAC00")} \uBE44\uC5B4 \uC788\uB2E4.`;
  }
  function buildCh2Settlement(state) {
    const c = ch2CluesCollected(state);
    const k = state.keys.bellKeyBundle ? 1 : 0;
    const totalSec = Math.max(0, Math.round(state.playMs / 1e3));
    const mm = Math.floor(totalSec / 60);
    const ss = totalSec % 60;
    const elapsedText = `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
    let ledgerLine;
    if (c === 3 && k === 1 && state.caughtCount === 0) {
      ledgerLine = "\uC885\uC18C\uB9AC\uC758 \uBC15\uC790\uB97C \uC77D\uACE0 \uBD09\uC778\uC744 \uD480\uC5C8\uB2E4. \uAE30\uB85D\uC5D4 \uC774\uC0C1 \uC5C6\uC74C.";
    } else if (c === 3 && k === 1) {
      ledgerLine = "\uAE30\uB85D\uC740 \uBAA8\uB450 \uBAA8\uC558\uC9C0\uB9CC, \uC885\uC9C0\uAE30\uC758 \uC190\uC774 \uB9DD\uD1A0\uB97C \uC2A4\uCCE4\uB2E4.";
    } else {
      ledgerLine = ch2MissingLedgerLine(state);
    }
    return {
      chapter: 2,
      clueCount: c,
      clueTotal: 3,
      keyCount: k,
      keyTotal: 1,
      hideSuccesses: state.hideSuccesses,
      caughtCount: state.caughtCount,
      elapsedText,
      martaStage: "initial",
      appearance: { ...state.appearance },
      cloakStage: state.cloakStage,
      ledgerLine
    };
  }
  function getCh2Objective(state, data, area) {
    if (state.mode === "settlement" || state.stage === "ch2_settlement") return "\uC885\uB8E8 \uAE30\uB85D\uC744 \uB36E\uB294\uB2E4";
    const inEntrance = area ? area === "entrance" : state.stage === "ch2_entrance";
    if (inEntrance) {
      if (!state.ch2.martaNoteRead) return "\uBE57\uC7A5\uBB38 \uC548\uCABD\uC758 \uCABD\uC9C0\uC640 \uBB3C\uC6C5\uB369\uC774\uB97C \uC0B4\uD540\uB2E4";
      return "\uC678\uACFD \uD68C\uB791\uC73C\uB85C \uC62C\uB77C\uAC04\uB2E4";
    }
    const fTitle = data?.clues.clue_f_key_ledger.title ?? "\uBD09\uC778\uB41C \uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8 \uAE30\uB85D";
    const lookoutTask = () => {
      if (!state.clues.F) return `\uC885\uB8E8 \uC0C1\uB2E8 \uC804\uB9DD\uBB38\uC5D0\uC11C ${fTitle}\uC744 \uC0B4\uD540\uB2E4`;
      if (!state.ch2.keyBundleTaken) return "\uC885\uB8E8 \uC0C1\uB2E8, \uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8\uB97C \uCC59\uAE34\uB2E4";
      return "\uC885\uB8E8 \uC0C1\uB2E8 \uC804\uB9DD\uBB38\uC73C\uB85C \uB098\uAC04\uB2E4";
    };
    const atLookout = area ? area === "lookout" : state.stage === "ch2_top";
    const atBellRoom = area ? area === "bellchamber" : state.stage === "ch2_bellchamber";
    if (state.ch2.topSealOpen || atLookout) return lookoutTask();
    if (atBellRoom) {
      if (!state.ch2.leverSolved) {
        if (!state.clues.E) return "\uC911\uC559 \uC885\uC2E4\uC5D0\uC11C \uCC22\uC5B4\uC9C4 \uC885\uC9C0\uAE30 \uC77C\uC9C0\uB97C \uCC3E\uB294\uB2E4";
        return "\uC911\uC559 \uC885\uC2E4\uC758 \uC7A0\uAE08\uC1E0\uB97C \uD47C\uB2E4";
      }
      return lookoutTask();
    }
    if (!state.clues.D) return "\uC678\uACFD \uD68C\uB791\uC5D0\uC11C \uC885\uC18C\uB9AC \uD1B5\uC81C\uD45C\uB97C \uCC3E\uB294\uB2E4";
    if (!state.ch2.leverSolved) {
      if (!state.clues.E) return "\uC911\uC559 \uC885\uC2E4\uC5D0\uC11C \uCC22\uC5B4\uC9C4 \uC885\uC9C0\uAE30 \uC77C\uC9C0\uB97C \uCC3E\uB294\uB2E4";
      return "\uC911\uC559 \uC885\uC2E4\uC758 \uC7A0\uAE08\uC1E0\uB97C \uD47C\uB2E4";
    }
    if (!state.clues.E) return "\uC911\uC559 \uC885\uC2E4\uC5D0\uC11C \uCC22\uC5B4\uC9C4 \uC885\uC9C0\uAE30 \uC77C\uC9C0\uB97C \uCC59\uAE34\uB2E4";
    return lookoutTask();
  }
  function ch2AreaAt(x, y) {
    const inRect = (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    if (inRect(CH2_AREA.lookout)) return "lookout";
    if (inRect(CH2_AREA.bellChamber)) return "bellchamber";
    if (inRect(CH2_AREA.entrance)) return "entrance";
    return "corridor";
  }
  function ch2AreaLabel(area) {
    return {
      entrance: "\uC885\uB8E8 \uC9C0\uD558 \uC785\uAD6C",
      corridor: "\uC885\uB8E8 \uC678\uACFD \uD68C\uB791",
      bellchamber: "\uC885\uB8E8 \uC911\uC559 \uC885\uC2E4",
      lookout: "\uC885\uB8E8 \uC0C1\uB2E8 \uC804\uB9DD\uBB38"
    }[area];
  }
  var STAGE_RANK = {
    ch2_entrance: 0,
    ch2_corridor: 1,
    ch2_bellchamber: 2,
    ch2_top: 3
  };
  function advanceCh2Stage(state, x, y) {
    if (state.chapter !== 2 || state.mode === "settlement") return;
    const area = ch2AreaAt(x, y);
    let cand;
    if (area === "lookout" || state.ch2.topSealOpen && area === "corridor" && y < 200) cand = "ch2_top";
    else if (area === "bellchamber") cand = "ch2_bellchamber";
    else if (area === "corridor") cand = "ch2_corridor";
    else cand = "ch2_entrance";
    if ((STAGE_RANK[cand] ?? 0) >= (STAGE_RANK[state.stage] ?? 0)) state.stage = cand;
    if (state.ch2.topSealOpen && area === "lookout") state.stage = "ch2_top";
  }
  function simpleTree(node) {
    return { [node.id]: node };
  }
  function buildCh2EnterTree(data, choice) {
    const base = [...data.monologues.enter_tower];
    const lines = choice === "close" || choice === "open" ? [...base, CH2_LEDGER_CHOICE_LINES[choice]] : base;
    return simpleTree({
      id: "enter_tower",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      lines
    });
  }
  function buildCh2ClueTree(data, key, effect, letter, alreadySeen, reversed = false) {
    const clue = data.clues[key];
    const id = key;
    const bodyLines = reversed ? clue.lines.map((l) => Array.from(l).reverse().join("")) : [...clue.lines];
    const lines = alreadySeen ? [...bodyLines, `   [\uB2E8\uC11C ${letter}, ${clue.title}, \uC774\uBBF8 \uAE30\uB85D\uD568]`] : [...bodyLines, `   [\uB2E8\uC11C ${letter}, ${clue.title}]`];
    return simpleTree({
      id,
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      onEnter: alreadySeen ? void 0 : effect,
      lines,
      reversedLineIndices: reversed ? bodyLines.map((_, i) => i) : void 0
    });
  }
  function buildCh2MartaNoteTree(data, alreadySeen) {
    const note = data.marta_note_or_encounter;
    return simpleTree({
      id: "marta_note",
      speaker: note.speaker,
      portrait: "marta",
      martaStage: "initial",
      onEnter: alreadySeen ? void 0 : "ch2MartaNote",
      lines: alreadySeen ? ["\uCABD\uC9C0\uB294 \uADF8\uB300\uB85C\uB2E4. \uB9C8\uC9C0\uB9C9 \uC904\uB9CC \uC720\uB09C\uD788 \uB20C\uB7EC \uC4F4 \uC790\uAD6D\uC774 \uB0A8\uC544 \uC788\uB2E4."] : ["\uBE57\uC7A5\uBB38 \uC606 \uAE30\uB465\uC5D0 \uCABD\uC9C0\uAC00 \uB20C\uB7EC \uBD99\uC5B4 \uC788\uB2E4. \uB9C8\uB974\uD0C0\uC758 \uD544\uCCB4\uB2E4.", ...note.lines]
    });
  }
  function buildCh2ExitTree(data) {
    return simpleTree({
      id: "exit_to_ch3",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      onEnter: "ch2Exit",
      lines: [...data.monologues.exit_to_ch3]
    });
  }
  function buildCh2KeyBundleTree(alreadyTaken) {
    return simpleTree({
      id: "key_bundle",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      onEnter: alreadyTaken ? void 0 : "ch2KeyBundle",
      lines: alreadyTaken ? ["\uBE48 \uC5F4\uC1E0 \uAC78\uC774\uB9CC \uB0A8\uC544 \uC788\uB2E4. \uC774\uBBF8 \uAFB8\uB7EC\uBBF8\uB97C \uCC59\uACBC\uB2E4."] : [
        "\uBD09\uC778\uB41C \uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8\uB2E4. \uB179\uC2A8 \uCD08\uC18C \uC5F4\uC1E0\uC640 \uAC19\uC740 \uAC01\uC778\uC778\uB370, \uBC1C\uAE09 \uBC88\uD638\uB9CC \uAE01\uD600 \uC788\uB2E4.",
        "\uD5C8\uB9AC \uACE0\uB9AC\uC5D0 \uCC28 \uBCF4\uB2C8 \uBB35\uC9C1\uD558\uB2E4. \uC774 \uC5F4\uC1E0\uB85C \uC704\uCABD \uC804\uB9DD\uBB38\uC744 \uC5F4 \uC218 \uC788\uC744 \uAC70\uB2E4.",
        "   [\uC5F4\uC1E0, \uC885\uB8E8 \uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8]"
      ]
    });
  }
  function buildCh2ExitLockedTree() {
    return simpleTree({
      id: "exit_locked",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      lines: ["\uC804\uB9DD\uBB38\uC5D0 \uC190\uC744 \uB300\uC790, \uC544\uB798\uCABD \uC885\uC18C\uB9AC\uAC00 \uD55C \uBC15\uC790 \uB2A6\uAC8C \uB530\uB77C\uC628\uB2E4.", "\uC544\uC9C1 \uB098\uAC08 \uC218 \uC5C6\uB2E4. \uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8\uBD80\uD130 \uCC59\uACA8\uC57C \uD55C\uB2E4."]
    });
  }
  function buildCh2SolvedTree(data) {
    return simpleTree({
      id: "lever_solved",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      lines: [data.puzzle.lever_solved]
    });
  }
  function buildCh2RingerRelicTree(hooks, alreadySeen) {
    const rg = hooks.ringer_relic;
    return simpleTree({
      id: "ringer_relic",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      lines: alreadySeen ? [rg.seen_line] : [...rg.lines]
    });
  }
  function ch2LeverRoman(idx) {
    return ["I", "II", "III"][idx] ?? "?";
  }
  function ch2LeverToast(idx, up) {
    return `\uC885\uB8E8 \uB808\uBC84 ${ch2LeverRoman(idx)}, ${up ? "\uC62C\uB9BC" : "\uB0B4\uB9BC"}`;
  }

  // client/src/render/pixelArt.ts
  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }
  function hash2(x, y, seed = 0) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2147483647);
    h = Math.imul(h ^ h >>> 13, 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) % 1e5 / 1e5;
  }
  var PAL = {
    ink: "#0d0e14",
    stone: "#31343e",
    stoneHi: "#474c5a",
    stoneLo: "#1b1e26",
    stoneMid: "#3a3d48",
    wood: "#3a2a20",
    woodHi: "#5a4130",
    woodLo: "#201612",
    plaster: "#413d36",
    plasterLo: "#2e2b27",
    roof: "#28303e",
    roofHi: "#3b475c",
    roofLo: "#171d28",
    moss: "#2c3b32",
    plague: "#7a2428",
    plagueHi: "#b53a3a",
    plagueLo: "#4d181c",
    brass: "#c9923f",
    brassHi: "#e8b45c",
    brassLo: "#7a5a28",
    amber: "#e8a64a",
    amberHi: "#ffd27a",
    amberPale: "#fff0b0",
    glassOff: "#3a2c1a",
    paper: "#c9bfa6",
    paperLo: "#8f8672",
    ghost: "#9cc6e6",
    ghostDeep: "#5d7fa3",
    ghostViolet: "#b59bff",
    water: "#14212c",
    waterHi: "#3a607a"
  };
  function noisePixels(c, count, seed, colors, w = 16, h = 16) {
    for (let i = 0; i < count; i++) {
      const x = Math.floor(hash2(i, seed, 11) * w);
      const y = Math.floor(hash2(i, seed, 29) * h);
      const col = colors[Math.floor(hash2(i, seed, 47) * colors.length)];
      px(c, x, y, 1, 1, col);
    }
  }
  var VARIANTS = 4;
  var TileAtlas = class {
    constructor() {
      __publicField(this, "tiles");
      this.tiles = [];
      for (let t = 0; t <= 9 /* WoodFloor */; t++) {
        const row = [];
        for (let v = 0; v < VARIANTS; v++) {
          const cv = makeCanvas(16, 16);
          const c = cv.getContext("2d");
          c.imageSmoothingEnabled = false;
          this.paintTile(c, t, v);
          row.push(cv);
        }
        this.tiles.push(row);
      }
    }
    draw(ctx, tile, x, y, tx, ty) {
      const row = this.tiles[tile];
      if (!row) return;
      const v = Math.floor(hash2(tx, ty, 101) * VARIANTS) % VARIANTS;
      ctx.drawImage(row[v], Math.round(x), Math.round(y));
    }
    paintTile(c, tile, v) {
      const s = v + 1;
      switch (tile) {
        case 0 /* Grass */: {
          px(c, 0, 0, 16, 16, "#232f29");
          noisePixels(c, 30, s * 3, ["#2b3a32", "#32433b", "#1b2621", "#27352f"]);
          for (let i = 0; i < 3; i++) {
            const gx = Math.floor(hash2(i, s, 7) * 13) + 1;
            const gy = Math.floor(hash2(i, s, 19) * 12) + 2;
            px(c, gx, gy, 1, 3, "#3c5044");
            px(c, gx + 1, gy + 1, 1, 2, "#486050");
          }
          if (hash2(s, 9, 5) > 0.55) px(c, 4 + v * 2, 6 + v % 3 * 3, 2, 1, "#4a3a32");
          break;
        }
        case 1 /* Cobble */: {
          px(c, 0, 0, 16, 16, "#14161e");
          for (let i = 0; i < 4; i++) {
            const gx = i % 2 * 8 + 1 + Math.floor(hash2(i, s, 3) * 2);
            const gy = Math.floor(i / 2) * 8 + 1 + Math.floor(hash2(i, s, 5) * 2);
            const w = 5 + Math.floor(hash2(i, s, 7) * 2);
            const h = 4 + Math.floor(hash2(i, s, 11) * 2);
            px(c, gx, gy, w, h, "#3a3f4d");
            px(c, gx, gy, w, 1, "#5a6176");
            px(c, gx, gy + h - 1, w, 1, "#282c38");
            if (hash2(i, s, 13) > 0.6) px(c, gx + 1, gy + 1, 2, 1, "#727b92");
          }
          noisePixels(c, 8, s * 5, ["#2e3340", "#4c5366"]);
          break;
        }
        case 2 /* Road */: {
          px(c, 0, 0, 16, 16, "#3e3732");
          noisePixels(c, 26, s * 7, ["#4a423c", "#342e2a", "#514840", "#2f2a27"]);
          for (let i = 0; i < 4; i++) {
            const rx = Math.floor(hash2(i, s, 17) * 12) + 1;
            const ry = Math.floor(hash2(i, s, 23) * 12) + 1;
            px(c, rx, ry, 2, 1, "#5f564e");
            px(c, rx, ry + 1, 2, 1, "#282320");
          }
          if (v % 2 === 0) {
            px(c, 3, 0, 2, 16, "#342e2a");
            px(c, 12, 0, 2, 16, "#342e2a");
          }
          break;
        }
        case 3 /* Mud */: {
          px(c, 0, 0, 16, 16, "#302624");
          noisePixels(c, 22, s * 11, ["#241c1a", "#3c2e2b", "#352825", "#291f1d"]);
          for (let i = 0; i < 2; i++) {
            const bx = Math.floor(hash2(i, s, 31) * 12) + 2;
            const by = Math.floor(hash2(i, s, 37) * 12) + 2;
            px(c, bx, by, 1, 2, "#5c2024");
            px(c, bx + 1, by + 1, 1, 1, "#8e2b2f");
          }
          break;
        }
        case 4 /* Puddle */: {
          px(c, 0, 0, 16, 16, "#172938");
          px(c, 0, 0, 16, 1, "#101d2a");
          for (let i = 0; i < 3; i++) {
            const rx = Math.floor(hash2(i, s, 41) * 9) + 2;
            const ry = Math.floor(hash2(i, s, 43) * 12) + 2;
            px(c, rx, ry, 4 + i % 2, 1, "#3b6380");
            px(c, rx + 1, ry + 1, 2, 1, "#5c8dab");
          }
          noisePixels(c, 6, s * 13, ["#223d52", "#12212e"]);
          break;
        }
        case 5 /* WallStone */: {
          px(c, 0, 0, 16, 16, "#3a3e4b");
          for (let r = 0; r < 4; r++) {
            const yy = r * 4;
            px(c, 0, yy, 16, 1, "#5b6278");
            px(c, 0, yy + 3, 16, 1, "#1c1f29");
            const off = r % 2 === 0 ? 0 : 8;
            px(c, off, yy, 1, 4, "#181a21");
            if (off === 0) px(c, 8, yy, 1, 4, "#181a21");
            else px(c, 0, yy, 1, 4, "#181a21");
          }
          if (hash2(s, 3, 71) > 0.45) px(c, 3 + v, 11, 4, 2, "#2c3b32");
          if (hash2(s, 5, 73) > 0.6) px(c, 10, 5 + v, 1, 4, "#20232b");
          break;
        }
        case 6 /* FloorStone */: {
          px(c, 0, 0, 16, 16, "#404450");
          px(c, 0, 0, 16, 1, "#606779");
          px(c, 0, 15, 16, 1, "#1e222c");
          px(c, 0, 0, 1, 16, "#4e5465");
          px(c, 15, 0, 1, 16, "#242832");
          noisePixels(c, 10, s * 17, ["#4b505e", "#353a46", "#576072"]);
          if (hash2(s, 9, 79) > 0.6) {
            const cx0 = 4 + Math.floor(hash2(s, 3, 81) * 6);
            px(c, cx0, 5, 1, 3, "#2a2e39");
            px(c, cx0 + 1, 8, 1, 2, "#2a2e39");
          }
          break;
        }
        case 7 /* Dirt */: {
          px(c, 0, 0, 16, 16, "#3a332e");
          noisePixels(c, 24, s * 19, ["#463e38", "#302a26", "#4c433c", "#352e29"]);
          break;
        }
        case 8 /* Moss */: {
          px(c, 0, 0, 16, 16, "#25362e");
          noisePixels(c, 28, s * 23, ["#2c4136", "#385242", "#1c2a23", "#3e5949"]);
          break;
        }
        case 9 /* WoodFloor */: {
          px(c, 0, 0, 16, 16, "#392a21");
          for (let i = 0; i < 4; i++) {
            px(c, 0, i * 4, 16, 1, "#201510");
            px(c, 0, i * 4 + 1, 16, 1, "#4c382a");
            const off = i % 2 * 7 + 2;
            px(c, off, i * 4, 1, 4, "#201510");
          }
          noisePixels(c, 6, s * 29, ["#4f3a2d", "#2e211a"]);
          break;
        }
      }
    }
  };
  function stoneWall(c, x, y, w, h, base = "#343741", hi = "#484d5c", lo = "#1c1f28", rowH = 8, seed = 1) {
    px(c, x, y, w, h, base);
    for (let r = 0; r * rowH < h; r++) {
      const yy = y + r * rowH;
      px(c, x, yy, w, 1, hi);
      px(c, x, yy + rowH - 1, w, 1, lo);
      const off = r % 2 * 8;
      for (let xx = x + off; xx < x + w; xx += 16) {
        if (xx > x) px(c, xx, yy + 1, 1, rowH - 2, lo);
      }
      for (let xx = x + off; xx < x + w; xx += 16) {
        if (hash2(xx, yy, seed) > 0.64) {
          px(c, xx + 2, yy + 2, 5, rowH - 5, "rgba(255,255,255,0.035)");
        }
        if (hash2(xx, yy, seed + 5) > 0.72) {
          px(c, xx + 2, yy + 2, 4, rowH - 5, "rgba(0,0,0,0.14)");
        }
      }
    }
  }
  function roofRows(c, x, y, w, h, topInset, base = PAL.roof, hi = PAL.roofHi, lo = PAL.roofLo) {
    for (let r = 0; r < h; r++) {
      const inset = Math.round(topInset * (1 - r / h));
      const rx = x + inset;
      const rw = w - inset * 2;
      px(c, rx, y + r, rw, 1, base);
      const shingle = r % 4;
      if (shingle === 1) {
        px(c, rx, y + r, rw, 1, hi);
        for (let sx = rx + 2; sx < rx + rw; sx += 6) px(c, sx, y + r, 3, 1, hi);
      } else if (shingle === 3) {
        px(c, rx, y + r, rw, 1, lo);
      }
      for (let sx = rx + r % 2 * 3; sx < rx + rw; sx += 6) {
        px(c, sx, y + r, 1, 1, lo);
      }
    }
  }
  function timberFrame(c, x, y, w, h, posts) {
    const dark = "#231915";
    const lite = "#3a2a20";
    px(c, x, y, w, 4, dark);
    px(c, x, y, w, 1, lite);
    px(c, x, y, 4, h, dark);
    px(c, x, y, 1, h, lite);
    px(c, x + w - 4, y, 4, h, dark);
    px(c, x + w - 4, y, 1, h, "#2f221a");
    for (const p of posts) {
      px(c, x + p, y, 3, h, dark);
      px(c, x + p, y, 1, h, "#30231b");
    }
  }
  function drawMartaShop(c, b) {
    const { x, y, w, h } = b;
    px(c, x + 86, y - 16, 14, 26, "#3b2a27");
    px(c, x + 86, y - 16, 14, 1, "#573b35");
    for (let r = 0; r < 5; r++) px(c, x + 86, y - 12 + r * 5, 14, 1, "#2a1c1a");
    px(c, x + 83, y - 20, 20, 5, "#23252e");
    px(c, x + 85, y - 21, 16, 2, "#3a3e4b");
    roofRows(c, x, y, w, 22, 9);
    px(c, x - 3, y + 21, w + 6, 4, "#231913");
    px(c, x - 3, y + 21, w + 6, 1, "#3d2b20");
    px(c, x + 2, y + 24, w - 4, 3, "#1a1210");
    px(c, x + 2, y + 26, w - 4, h - 26, PAL.plaster);
    noisePixels(c, 40, 5, ["#474239", "#38342e", "#3d3932"], w, h);
    timberFrame(c, x + 2, y + 26, w - 4, h - 30, [26, 52, 78]);
    for (let i = 0; i < 5; i++) {
      px(c, x + 6 + i, y + 30 + i, 2, 2, "#231915");
      px(c, x + w - 8 - i, y + 30 + i, 2, 2, "#231915");
    }
    px(c, x + 86, y + 34, 1, 5, "#2a2622");
    px(c, x + 87, y + 39, 1, 3, "#2a2622");
    px(c, x + 2, y + h - 5, w - 4, 5, "#2b2d36");
    px(c, x + 2, y + h - 5, w - 4, 1, "#3f4451");
    for (let sx = x + 12; sx < x + w - 6; sx += 12) px(c, sx, y + h - 4, 1, 4, "#1a1c24");
    px(c, x + 43, y + 35, 26, 29, "#4a4e5a");
    px(c, x + 46, y + 37, 20, 2, "#4a4e5a");
    px(c, x + 46, y + 39, 20, 24, "#33241d");
    px(c, x + 48, y + 37, 16, 2, "#241812");
    for (let i = 0; i < 5; i++) px(c, x + 49 + i * 4, y + 38, 1, 25, "#221611");
    px(c, x + 51, y + 39, 1, 24, "#44301f");
    px(c, x + 60, y + 52, 2, 3, PAL.brass);
    px(c, x + 59, y + 51, 4, 1, PAL.brassLo);
    px(c, x + 42, y + 63, 28, 2, "#3f4350");
    px(c, x + 13, y + 31, 24, 20, "#231915");
    px(c, x + 15, y + 29, 20, 2, "#231915");
    px(c, x + 15, y + 33, 20, 15, PAL.amber);
    px(c, x + 16, y + 34, 8, 4, PAL.amberHi);
    px(c, x + 17, y + 35, 3, 2, PAL.amberPale);
    px(c, x + 15, y + 43, 20, 1, "#5a3a1c");
    px(c, x + 18, y + 41, 4, 2, "#8a5a2c");
    px(c, x + 24, y + 40, 3, 3, "#7a4f28");
    px(c, x + 29, y + 41, 4, 2, "#8a5a2c");
    px(c, x + 24, y + 33, 2, 15, "#231915");
    px(c, x + 15, y + 40, 20, 2, "#231915");
    for (let i = 0; i < 7; i++) {
      px(c, x + 10 + i * 4, y + 27, 4, 4, i % 2 === 0 ? "#5a2f2a" : "#8a7a5a");
      px(c, x + 10 + i * 4, y + 31, 4, 1, i % 2 === 0 ? "#3f1f1c" : "#5f5440");
    }
    px(c, x + 71, y + 31, 24, 20, "#231915");
    px(c, x + 73, y + 29, 20, 2, "#231915");
    px(c, x + 73, y + 33, 20, 15, "#5a4a34");
    px(c, x + 74, y + 34, 6, 5, "#6e5a3e");
    px(c, x + 73, y + 43, 20, 1, "#2a1d18");
    px(c, x + 76, y + 39, 3, 4, "#4a5a44");
    px(c, x + 82, y + 40, 3, 3, "#5a6850");
    px(c, x + 87, y + 38, 3, 5, "#3f4a5a");
    px(c, x + 83, y + 33, 2, 15, "#231915");
    px(c, x + 73, y + 40, 20, 2, "#231915");
    px(c, x + 30, y + 26, 16, 2, "#231915");
    px(c, x + 36, y + 28, 1, 4, "#5a5a62");
    px(c, x + 27, y + 32, 22, 12, "#3a2a20");
    px(c, x + 27, y + 32, 22, 1, "#5a4130");
    px(c, x + 27, y + 43, 22, 1, "#1c1412");
    px(c, x + 31, y + 36, 7, 4, "#d9a75a");
    px(c, x + 32, y + 35, 5, 1, "#e8c07a");
    px(c, x + 33, y + 36, 1, 3, "#b9863f");
    px(c, x + 36, y + 36, 1, 3, "#b9863f");
    px(c, x + 40, y + 36, 4, 1, "#c9bfa6");
    px(c, x + 40, y + 38, 5, 1, "#8f8672");
    for (let i = 0; i < 8; i++) px(c, x + 4 + i % 3, y + 52 + i * 1.5, 2, 2, "#2c3b32");
    px(c, x + w - 10, y + 58, 6, 4, "#2c3b32");
  }
  function drawGuardhouse(c, b) {
    const { x, y, w, h } = b;
    for (let i = 0; i < 6; i++) {
      const mx = x + 2 + i * 22;
      px(c, mx, y, 15, 10, "#3a3e49");
      px(c, mx, y, 15, 1, "#525868");
      px(c, mx, y, 1, 10, "#4a4f5d");
      px(c, mx + 12, y, 3, 10, "rgba(0,0,0,0.25)");
    }
    stoneWall(c, x, y + 9, w, h - 9, "#333640", "#4a4f5e", "#1b1e27", 8, 3);
    for (let r = 0; r < 9; r++) {
      px(c, x, y + 10 + r * 8, 6, 6, r % 2 === 0 ? "#454a59" : "#3c414e");
      px(c, x + w - 6, y + 10 + r * 8, 6, 6, r % 2 === 0 ? "#3c414e" : "#454a59");
    }
    px(c, x + 58, y + 18, 12, 13, "#241c1c");
    px(c, x + 59, y + 19, 10, 11, "#7a2a2a");
    px(c, x + 61, y + 21, 6, 1, PAL.paperLo);
    px(c, x + 64, y + 20, 1, 9, PAL.paperLo);
    px(c, x + 61, y + 25, 3, 1, PAL.paperLo);
    px(c, x + 66, y + 25, 3, 1, PAL.paperLo);
    px(c, x + 48, y + 36, 32, 44, "#4a4e5a");
    px(c, x + 51, y + 33, 26, 3, "#4a4e5a");
    px(c, x + 54, y + 31, 20, 2, "#434857");
    px(c, x + 52, y + 39, 24, 41, "#222632");
    px(c, x + 55, y + 36, 18, 3, "#222632");
    for (let i = 0; i < 6; i++) px(c, x + 54 + i * 4, y + 38, 1, 42, "#151821");
    for (const by of [46, 62]) {
      px(c, x + 52, y + by, 24, 3, "#4a4f5c");
      px(c, x + 52, y + by, 24, 1, "#646b7b");
      for (let i = 0; i < 6; i++) px(c, x + 54 + i * 4, y + by + 1, 1, 1, "#9aa1b0");
    }
    px(c, x + 60, y + 53, 8, 10, "#8a6a2f");
    px(c, x + 61, y + 54, 6, 2, "#c9923f");
    px(c, x + 63, y + 58, 2, 3, "#1a1410");
    px(c, x + 12, y + 32, 26, 20, "#4a4e5a");
    px(c, x + 14, y + 34, 22, 16, "#0c0e14");
    for (let i = 0; i < 4; i++) px(c, x + 17 + i * 5, y + 34, 2, 16, "#565c6b");
    px(c, x + 14, y + 41, 22, 2, "#4a4f5d");
    px(c, x + 92, y + 34, 8, 2, "#23252e");
    for (let i = 0; i < 4; i++) {
      px(c, x + 94, y + 37 + i * 5, 2, 4, i % 2 === 0 ? "#6a6f7c" : "#4d5260");
      px(c, x + 96, y + 39 + i * 5, 2, 1, "#6a6f7c");
    }
    px(c, x + 91, y + 56, 7, 5, "#565c6b");
    px(c, x + 93, y + 58, 3, 2, "#0c0e14");
    px(c, x + 8, y + 2, 2, 30, "#231915");
    px(c, x + 10, y + 4, 14, 22, "#5a2226");
    px(c, x + 10, y + 4, 14, 2, "#7a2f33");
    px(c, x + 10, y + 24, 4, 3, "#5a2226");
    px(c, x + 16, y + 24, 3, 2, "#5a2226");
    px(c, x + 22, y + 24, 2, 3, "#5a2226");
    px(c, x + 15, y + 10, 4, 4, "#c9bfa6");
    px(c, x + 16, y + 11, 2, 2, "#5a2226");
    px(c, x + 84, y + 34, 8, 2, "#23252e");
    px(c, x + 88, y + 36, 2, 4, "#23252e");
    px(c, x + 85, y + 40, 8, 10, PAL.brassLo);
    px(c, x + 87, y + 42, 4, 6, "#b8513a");
    px(c, x + 88, y + 43, 2, 3, "#e07a4a");
    for (let i = 0; i < 5; i++) px(c, x + 6 + i * 24, y + h - 5 + i % 2, 8, 4, "#2c3b32");
    px(c, x + 44, y + 70, 2, 8, "#5c1e22");
    px(c, x + 82, y + 66, 2, 10, "#5c1e22");
    px(c, x + 104, y + 44, 1, 8, "#20232b");
  }
  function archSpanAt(y, topY, archCy, halfW) {
    if (y < topY) return null;
    if (y >= archCy) return [-halfW, halfW];
    const rr = archCy - topY;
    const dy = archCy - (y + 0.5);
    if (dy > rr) return null;
    const hw = Math.round(halfW * Math.sqrt(Math.max(0, 1 - dy * dy / (rr * rr))));
    if (hw <= 0) return null;
    return [-hw, hw];
  }
  function drawRecessedArch(c, cx, topY, bottomY, archCy, halfW, opts) {
    for (let y = topY - opts.frameW; y < bottomY; y++) {
      const outer = archSpanAt(y, topY - opts.frameW, archCy, halfW + opts.frameW);
      const inner = archSpanAt(y, topY, archCy, halfW);
      if (!outer) continue;
      px(c, cx + outer[0], y, outer[1] - outer[0], 1, opts.frame);
      px(c, cx + outer[0], y, 1, 1, opts.frameHi);
      px(c, cx + outer[1] - 1, y, 1, 1, opts.frameLo);
      if (inner) {
        px(c, cx + inner[0] - 1, y, 1, 1, opts.frameLo);
        px(c, cx + inner[1], y, 1, 1, opts.frameHi);
      }
    }
    const topOuter = archSpanAt(topY - opts.frameW, topY - opts.frameW, archCy, halfW + opts.frameW);
    if (topOuter) px(c, cx + topOuter[0] + 2, topY - opts.frameW, topOuter[1] - topOuter[0] - 4, 1, opts.frameHi);
    for (let y = topY; y < bottomY; y++) {
      const sp = archSpanAt(y, topY, archCy, halfW);
      if (!sp) continue;
      const x0 = cx + sp[0];
      const x1 = cx + sp[1];
      const wd = x1 - x0;
      px(c, x0, y, wd, 1, opts.fill);
      const d = Math.min(opts.depth, Math.floor(wd / 2));
      px(c, x0, y, d, 1, opts.reveal);
      px(c, x1 - Math.max(1, d - 1), y, Math.max(1, d - 1), 1, opts.lip);
      if (y < archCy) px(c, x0, y, wd, 1, opts.reveal);
      px(c, x0 + d, y, 1, 1, opts.reveal);
    }
  }
  function roofTopPlane(c, x, y, w, h, opts) {
    px(c, x, y, w, h, opts.base);
    px(c, x, y, w, 1, opts.hi);
    px(c, x, y + 1, w, 1, opts.far);
    px(c, x, y + 2, w, 1, opts.lo);
    const rowH = Math.max(2, Math.floor((h - 2) / 3));
    for (let r = 0; r < 3; r++) {
      const yy = y + 2 + r * rowH;
      if (yy >= y + h) break;
      px(c, x, yy, w, 1, opts.lo);
      const off = r % 2 * 6 + 2;
      for (let vx = x + off; vx < x + w; vx += 11) {
        px(c, vx, yy + 1, 1, Math.min(rowH - 1, y + h - yy - 1), opts.lo);
        px(c, vx + 1, yy + 1, 1, 1, opts.hi);
      }
      for (let sx = x + off + 1; sx < x + w - 2; sx += 11) {
        if (hash2(sx, yy, opts.seed ?? 7) > 0.55) {
          px(c, sx + 1, yy + 1, Math.min(9, x + w - sx - 1), 1, opts.far);
        }
      }
    }
    px(c, x, y, 1, h, opts.lo);
    px(c, x + w - 1, y, 1, h, opts.lo);
  }
  function drawChimney3d(c, x, y, w, h, body = "#3a2a27") {
    px(c, x + w, y + 4, 4, h - 2, "rgba(4,6,12,0.42)");
    px(c, x + 2, y + h, w, 2, "rgba(4,6,12,0.45)");
    const lw = Math.max(2, Math.round(w * 0.62));
    px(c, x, y + 3, lw, h - 3, body);
    px(c, x + lw, y + 3, w - lw, h - 3, "#241815");
    for (let r = 0; r < 5; r++) {
      const yy = y + 6 + r * 5;
      if (yy >= y + h) break;
      px(c, x, yy, w, 1, "#1a1110");
      px(c, x + 1, yy + 1, Math.max(1, lw - 2), 1, "#4e3631");
    }
    px(c, x, y + 3, 1, h - 3, "#5a4038");
    px(c, x + w - 1, y + 3, 1, h - 3, "#120c0b");
    px(c, x - 2, y, w + 4, 3, "#2a2c36");
    px(c, x - 2, y, w + 4, 1, "#4c5264");
    px(c, x, y + 1, w, 1, "#090a0f");
    px(c, x + 1, y + 1, w - 2, 1, "#05060a");
  }
  function drawBelltower(c, b) {
    const { x, y, w, h } = b;
    const cx = x + 64;
    roofTopPlane(c, x + 2, y, w - 4, 12, {
      base: "#232832",
      far: "#343d4b",
      hi: "#5b6a82",
      lo: "#0f1218",
      seed: 31
    });
    for (let i = 0; i < 6; i++) {
      const mx = x + 3 + i * 21;
      px(c, mx + 13, y + 6, 5, 6, "rgba(3,5,10,0.5)");
      px(c, mx, y + 2, 13, 2, "#6a788c");
      px(c, mx, y + 2, 13, 1, "#8b9bb2");
      px(c, mx + 13, y + 2, 2, 2, "#2a313d");
      px(c, mx, y + 4, 13, 9, "#3b4150");
      px(c, mx, y + 4, 1, 9, "#5a667c");
      px(c, mx + 11, y + 4, 2, 9, "#222833");
      px(c, mx, y + 12, 13, 1, "#151922");
      px(c, mx + 5, y + 6, 1, 5, "#262c38");
      if (i % 2 === 0) px(c, mx + 2, y + 10, 5, 2, PAL.moss);
    }
    stoneWall(c, x + 6, y + 13, w - 12, h - 13, "#30343f", "#484e5d", "#171a22", 8, 7);
    px(c, x, y + 12, 9, h - 12, "#3b414e");
    px(c, x, y + 12, 2, h - 12, "#5a657b");
    px(c, x + 7, y + 12, 2, h - 12, "#1b1f28");
    px(c, x + 9, y + 13, 3, h - 13, "rgba(4,6,12,0.45)");
    for (let r = 0; r < 14; r++) px(c, x, y + 15 + r * 8, 9, 1, "#20242e");
    px(c, x + 1, y + 12, 7, 2, "#6a768c");
    px(c, x + w - 10, y + 13, 10, h - 13, "#1f232d");
    px(c, x + w - 10, y + 13, 1, h - 13, "#3a4150");
    for (let r = 0; r < 14; r++) {
      px(c, x + w - 10, y + 17 + r * 8, 10, 1, "#12151c");
      px(c, x + w - 4, y + 15 + r * 8, 4, 5, r % 2 === 0 ? "#2c313d" : "#252a35");
    }
    px(c, x + w - 1, y + 13, 1, h - 13, "#0e1016");
    for (let r = 0; r < 12; r++) {
      px(c, x + 9, y + 15 + r * 8, 4, 5, r % 2 === 0 ? "#434a59" : "#374050");
      px(c, x + 9, y + 15 + r * 8, 4, 1, "#5c6880");
    }
    drawRecessedArch(c, cx, y + 18, y + 50, y + 30, 17, {
      fill: "#0b0d14",
      reveal: "#05060a",
      lip: "#1a2130",
      frame: "#4b5163",
      frameHi: "#748097",
      frameLo: "#222734",
      frameW: 4,
      depth: 4
    });
    px(c, cx - 4, y + 23, 8, 2, "#5a4c28");
    px(c, cx - 6, y + 25, 12, 13, "#6f5f33");
    px(c, cx - 8, y + 38, 16, 3, "#80703a");
    px(c, cx - 8, y + 38, 16, 1, "#a58c4b");
    px(c, cx - 2, y + 41, 2, 3, "#332a1c");
    px(c, cx - 4, y + 26, 2, 9, "#8e7a42");
    px(c, cx + 2, y + 26, 2, 9, "#4e4224");
    px(c, cx + 5, y + 26, 1, 24, "#55462d");
    px(c, cx - 12, y + 18, 24, 2, "rgba(3,4,8,0.75)");
    px(c, cx - 10, y + 20, 20, 2, "rgba(3,4,8,0.4)");
    px(c, cx - 18, y + 49, 36, 2, "#1c212c");
    px(c, x + 54, y + 56, 20, 28, "#454c5c");
    px(c, x + 54, y + 56, 20, 2, "#6c7991");
    px(c, x + 54, y + 82, 22, 2, "#1b1f29");
    px(c, x + 57, y + 59, 14, 23, "#0b0e15");
    px(c, x + 57, y + 59, 3, 23, "#05070b");
    px(c, x + 59, y + 62, 2, 18, "#3b4d72");
    px(c, x + 60, y + 64, 1, 13, "#6f86c0");
    px(c, x + 69, y + 59, 2, 23, "#141a26");
    px(c, x + 57, y + 59, 14, 2, "#05070b");
    px(c, x + 57, y + 67, 14, 1, "#3d4354");
    px(c, x + 57, y + 76, 14, 1, "#3d4354");
    drawRecessedArch(c, cx, y + 80, y + 110, y + 90, 17, {
      fill: "#1c1410",
      reveal: "#0c0806",
      lip: "#33241b",
      frame: "#494f60",
      frameHi: "#748097",
      frameLo: "#1d222d",
      frameW: 4,
      depth: 4
    });
    for (let yy = y + 84; yy < y + 110; yy++) {
      const sp = archSpanAt(yy, y + 80, y + 90, 17);
      if (!sp) continue;
      const x0 = x + 64 + sp[0] + 3;
      const x1 = x + 64 + sp[1] - 3;
      px(c, x0, yy, x1 - x0, 1, "#2c1f17");
    }
    for (let i = 0; i < 5; i++) px(c, x + 53 + i * 5, y + 86, 1, 23, "#150e0b");
    px(c, x + 56, y + 88, 1, 21, "#3d2a1c");
    for (const by of [y + 92, y + 102]) {
      px(c, x + 51, by, 26, 3, "#3d4250");
      px(c, x + 51, by, 26, 1, "#5d6577");
      for (let i = 0; i < 5; i++) px(c, x + 52 + i * 5, by + 1, 1, 1, "#8a93a6");
    }
    px(c, x + 59, y + 96, 10, 7, PAL.brassLo);
    px(c, x + 60, y + 97, 8, 2, PAL.brass);
    px(c, x + 63, y + 100, 2, 2, "#14100c");
    px(c, x + 40, y + 108, 48, 4, "#4d5464");
    px(c, x + 40, y + 108, 48, 1, "#7f8a9f");
    px(c, x + 40, y + 111, 48, 1, "#14171f");
    px(c, x + 36, y + h - 2, 56, 2, "#343b49");
    px(c, x + 36, y + h - 2, 56, 1, "#5c677a");
    px(c, x + 36, y + h - 1, 56, 1, "#11141b");
    px(c, x + 35, y + h, 58, 1, "rgba(3,4,8,0.55)");
    px(c, x + 6, y + h - 5, w - 12, 5, "#2a2e38");
    px(c, x + 6, y + h - 5, w - 12, 1, "#4c5566");
    for (let sx = x + 16; sx < x + w - 8; sx += 14) px(c, sx, y + h - 4, 1, 4, "#151820");
    for (let i = 0; i < 14; i++) {
      px(c, x + 8 + i % 4 * 2, y + h - 2 - i * 4, 2, 4, i % 2 === 0 ? "#2a3a30" : "#33463a");
    }
    for (let i = 0; i < 5; i++) {
      const bx = x + 10 + Math.floor(hash2(i, 3, 5) * 30);
      const by = y + h - 6 - Math.floor(hash2(i, 7, 9) * 16);
      px(c, bx, by, 2, 2, PAL.plague);
      px(c, bx, by, 1, 1, PAL.plagueHi);
    }
  }
  function drawChapel(c, b) {
    const { x, y, w, h } = b;
    const cx = x + 64;
    const apex = y + 1;
    const eaveY = y + 36;
    for (let r = 0; r < 36; r++) {
      const half = Math.round((r + 1) / 36 * 64);
      const rx = x + 64 - half;
      const rw = half * 2;
      const t = r / 35;
      const base = t < 0.18 ? "#344057" : t < 0.45 ? "#2b3547" : PAL.roof;
      px(c, rx, y + r, rw, 1, base);
      if (r % 4 === 1) px(c, rx, y + r, rw, 1, t < 0.3 ? "#506388" : PAL.roofHi);
      if (r % 4 === 3) px(c, rx, y + r, rw, 1, PAL.roofLo);
      for (let sx = rx + r % 2 * 4; sx < rx + rw; sx += 8) px(c, sx, y + r, 1, 1, PAL.roofLo);
      if (r > 1) {
        px(c, rx, y + r, 2, 1, "#1a1416");
        px(c, rx + 2, y + r, 1, 1, "#4a3a30");
        px(c, rx + rw - 2, y + r, 2, 1, "#1a1416");
        px(c, rx + rw - 3, y + r, 1, 1, "#3a2c24");
      }
    }
    px(c, cx - 1, apex, 2, 5, "#5b6c8a");
    px(c, cx - 3, apex + 4, 6, 2, "#44536c");
    px(c, cx - 1, apex - 1, 2, 1, "#93a4c0");
    px(c, cx - 1, y - 8, 2, 8, "#3a3f4c");
    px(c, cx - 4, y - 5, 8, 2, "#4a5162");
    px(c, cx - 4, y - 5, 8, 1, "#77839a");
    px(c, cx - 1, y - 1, 2, 1, "#8f9bb2");
    drawChimney3d(c, x + 86, y + 8, 12, 26, "#3a3034");
    px(c, x + 2, eaveY, w - 4, 3, "#17141c");
    px(c, x + 2, eaveY, w - 4, 1, "#4a3a30");
    px(c, x + 4, eaveY + 3, w - 8, 2, "rgba(4,6,11,0.6)");
    stoneWall(c, x + 6, y + 40, w - 12, h - 40, "#30343e", "#474d5c", "#191c25", 8, 13);
    px(c, x, y + 38, 9, h - 38, "#3a404d");
    px(c, x, y + 38, 2, h - 38, "#5b677d");
    px(c, x + 7, y + 38, 2, h - 38, "#1a1e27");
    px(c, x + 9, y + 40, 3, h - 40, "rgba(4,6,12,0.42)");
    for (let r = 0; r < 6; r++) px(c, x, y + 44 + r * 8, 9, 1, "#1f232d");
    px(c, x + 1, y + 38, 7, 2, "#6a768c");
    px(c, x + w - 10, y + 40, 10, h - 40, "#1e222c");
    px(c, x + w - 10, y + 40, 1, h - 40, "#3a4150");
    for (let r = 0; r < 6; r++) {
      px(c, x + w - 10, y + 44 + r * 8, 10, 1, "#12151c");
      px(c, x + w - 4, y + 42 + r * 8, 4, 5, r % 2 === 0 ? "#2c313d" : "#252a35");
    }
    px(c, x + w - 1, y + 40, 1, h - 40, "#0e1016");
    for (let r = 0; r < 5; r++) {
      px(c, x + 9, y + 42 + r * 8, 4, 5, r % 2 === 0 ? "#434a59" : "#364050");
      px(c, x + 9, y + 42 + r * 8, 4, 1, "#5c6880");
      px(c, x + w - 13, y + 42 + r * 8, 4, 5, r % 2 === 0 ? "#343a47" : "#2b313c");
    }
    const wy = y + 50;
    const rings = [12, 10, 6, 3];
    const cols = ["#565d70", "#0c0f16", "#5a4f86", "#7a6db0"];
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      for (let yy = -r; yy <= r; yy++) {
        const half = Math.floor(Math.sqrt(Math.max(0, r * r - yy * yy)));
        px(c, cx - half, wy + yy, half * 2 + 1, 1, cols[i]);
      }
    }
    for (let yy = -12; yy <= 12; yy++) {
      const half = Math.floor(Math.sqrt(Math.max(0, 144 - yy * yy)));
      px(c, cx - half, wy + yy, 1, 1, yy < 0 ? "#8b98b0" : "#20242f");
      px(c, cx + half, wy + yy, 1, 1, yy < 0 ? "#4a5162" : "#454c5e");
    }
    for (let yy = -10; yy <= 10; yy++) {
      const half = Math.floor(Math.sqrt(Math.max(0, 100 - yy * yy)));
      px(c, cx - half, wy + yy, 2, 1, "#07090e");
      px(c, cx + half - 1, wy + yy, 1, 1, "#1b2029");
    }
    px(c, cx - 1, wy - 2, 3, 5, "#b9a8e0");
    px(c, cx - 5, wy - 1, 3, 3, "#8f82c4");
    px(c, cx + 3, wy - 1, 3, 3, "#8f82c4");
    px(c, cx - 1, wy - 8, 3, 3, "#8f82c4");
    px(c, cx - 1, wy + 6, 3, 3, "#8f82c4");
    px(c, cx - 1, wy - 10, 3, 20, "#343846");
    px(c, cx - 10, wy - 1, 20, 3, "#343846");
    px(c, cx - 1, wy - 1, 3, 3, "#d8ccf2");
    px(c, cx - 10, wy + 13, 20, 2, "#6f7a90");
    px(c, cx - 10, wy + 15, 20, 1, "#14171f");
    for (const wx of [x + 24, x + 90]) {
      px(c, wx - 3, y + 44, 14, 28, "#4a5060");
      px(c, wx - 3, y + 44, 14, 2, "#6c7991");
      px(c, wx - 3, y + 70, 14, 2, "#1b1f29");
      px(c, wx, y + 47, 8, 22, "#0b0d14");
      px(c, wx, y + 47, 2, 22, "#05070b");
      px(c, wx + 1, y + 49, 4, 13, "#4b3f78");
      px(c, wx + 2, y + 50, 2, 4, "#7a6db0");
      px(c, wx + 6, y + 47, 2, 22, "#1b2029");
      px(c, wx + 3, y + 47, 1, 22, "#4a5060");
      px(c, wx + 3, y + 57, 5, 1, "#3d4250");
      px(c, wx - 4, y + 72, 16, 1, "rgba(4,6,11,0.7)");
    }
    drawRecessedArch(c, cx, y + 56, y + 78, y + 64, 13, {
      fill: "#1e1511",
      reveal: "#0a0705",
      lip: "#33241b",
      frame: "#4a5061",
      frameHi: "#758198",
      frameLo: "#1e232e",
      frameW: 4,
      depth: 3
    });
    for (let yy = y + 60; yy < y + 78; yy++) {
      const sp = archSpanAt(yy, y + 56, y + 64, 13);
      if (!sp) continue;
      px(c, cx + sp[0] + 2, yy, sp[1] - sp[0] - 4, 1, "#2c201b");
    }
    for (let i = 0; i < 4; i++) px(c, cx - 7 + i * 5, y + 60, 1, 18, "#170f0c");
    px(c, cx - 5, y + 62, 1, 15, "#44301f");
    px(c, cx - 1, y + 70, 2, 2, PAL.brass);
    px(c, cx - 17, y + 77, 34, 3, "#4d5464");
    px(c, cx - 17, y + 77, 34, 1, "#808ba0");
    px(c, cx - 17, y + 79, 34, 1, "#13161d");
    px(c, cx - 21, y + h - 1, 42, 1, "#30374433");
    px(c, x + 6, y + h - 4, w - 12, 4, "#292d37");
    px(c, x + 6, y + h - 4, w - 12, 1, "#4b5465");
    for (let sx = x + 16; sx < x + w - 8; sx += 14) px(c, sx, y + h - 3, 1, 3, "#14171f");
    for (let i = 0; i < 10; i++) px(c, x + 10 + i % 3 * 2, y + 50 + i * 3, 2, 3, "#2a3a30");
    px(c, x + 14, y + 74, 3, 3, PAL.plague);
    px(c, x + 110, y + 68, 3, 3, PAL.plagueHi);
    px(c, x + 112, y + 72, 2, 2, PAL.plague);
  }
  function drawHouse(c, b, style) {
    const { x, y, w, h } = b;
    drawChimney3d(c, x + w - 28, y - 12, 11, 24, "#3a2a27");
    if (style === 1) {
      roofTopPlane(c, x + 2, y, w - 4, 8, { base: "#2e384a", far: "#3c4a61", hi: "#607594", lo: "#141924", seed: 51 });
      roofRows(c, x, y + 6, w, 20, 10);
      px(c, x - 2, y + 23, w + 4, 3, "#231913");
      px(c, x - 2, y + 23, w + 4, 1, "#4a3728");
      px(c, x + 2, y + 26, w - 4, 2, "rgba(4,6,11,0.65)");
      px(c, x + 2, y + 26, w - 4, 26, "#3e3a34");
      timberFrame(c, x + 2, y + 26, w - 4, 24, [22, 48, 74]);
      for (const wx of [x + 12, x + 62]) {
        px(c, wx - 2, y + 30, 22, 16, "#231915");
        px(c, wx - 2, y + 30, 22, 1, "#463327");
        px(c, wx, y + 32, 18, 13, "#0c0e14");
        px(c, wx, y + 32, 2, 13, "#05070b");
        px(c, wx + 3, y + 35, 3, 4, "#3c4a66");
        px(c, wx + 10, y + 33, 2, 11, "#231915");
        px(c, wx, y + 39, 18, 1, "#231915");
        px(c, wx + 15, y + 33, 2, 11, "#1c1512");
        px(c, wx - 2, y + 45, 22, 1, "rgba(4,6,11,0.7)");
      }
      px(c, x + 2, y + 50, w - 4, 4, "#231915");
      px(c, x + 2, y + 50, w - 4, 1, "#4a3728");
      px(c, x + 2, y + 53, w - 4, 2, "rgba(4,6,11,0.55)");
      px(c, x + 2, y + 54, w - 4, h - 54, "#39352f");
      timberFrame(c, x + 2, y + 54, w - 4, h - 58, [28, 58, 82]);
      px(c, x + 68, y + 60, 20, 20, "#2c201b");
      px(c, x + 68, y + 60, 20, 1, "#4a3728");
      px(c, x + 70, y + 62, 16, 18, "#0a0705");
      px(c, x + 72, y + 64, 12, 16, "#241a15");
      px(c, x + 72, y + 64, 2, 16, "#0f0a08");
      px(c, x + 77, y + 65, 1, 15, "#17110e");
      px(c, x + 82, y + 72, 2, 2, PAL.brassLo);
      px(c, x + 68, y + 80, 20, 1, "#15171e");
      px(c, x + 12, y + 58, 26, 18, "#231915");
      px(c, x + 12, y + 58, 26, 1, "#463327");
      px(c, x + 14, y + 60, 22, 14, "#0b0d13");
      px(c, x + 14, y + 60, 2, 14, "#05070b");
      px(c, x + 18, y + 62, 5, 4, "#4a3a2a");
      px(c, x + 25, y + 61, 2, 12, "#231915");
      px(c, x + 14, y + 67, 22, 1, "#231915");
      px(c, x + 12, y + 76, 26, 1, "rgba(4,6,11,0.7)");
      px(c, x + w - 4, y + 26, 4, h - 26, "rgba(4,6,12,0.55)");
      px(c, x + w - 1, y + 26, 1, h - 26, "#12151c");
    } else {
      roofTopPlane(c, x + 8, y, w - 16, 5, { base: "#2c3647", far: "#3a4860", hi: "#5e7392", lo: "#131824", seed: 61 + style });
      for (let r = 0; r < 22; r++) {
        const inset = Math.round(8 * (1 - r / 22)) + (style === 2 ? Math.floor(r / 6) : 0);
        const rx = x + inset;
        const rw = w - inset * 2;
        const t = r / 21;
        px(c, rx, y + r, rw, 1, t < 0.25 ? "#2f3a4e" : PAL.roof);
        if (r % 4 === 1) px(c, rx, y + r, rw, 1, t < 0.3 ? "#4a5c7c" : PAL.roofHi);
        if (r % 4 === 3) px(c, rx, y + r, rw, 1, PAL.roofLo);
        for (let sx = rx + r % 2 * 4; sx < rx + rw; sx += 8) px(c, sx, y + r, 1, 1, PAL.roofLo);
        if (r > 0) {
          px(c, rx, y + r, 1, 1, "#454f63");
          px(c, rx + rw - 1, y + r, 1, 1, "#141822");
        }
      }
      px(c, x - 2, y + 21, w + 4, 3, "#231913");
      px(c, x - 2, y + 21, w + 4, 1, "#4a3728");
      px(c, x + 2, y + 24, w - 4, 2, "rgba(4,6,11,0.65)");
      px(c, x + 2, y + 24, w - 4, h - 24, style === 2 ? "#38342f" : "#3c3832");
      timberFrame(c, x + 2, y + 24, w - 4, h - 28, [24, 46, 68]);
      const wx = x + 12;
      px(c, wx - 2, y + 32, 26, 19, "#231915");
      px(c, wx - 2, y + 32, 26, 1, "#463327");
      px(c, wx, y + 34, 22, 15, "#0a0c12");
      px(c, wx, y + 34, 2, 15, "#05070b");
      px(c, wx + 3, y + 36, 18, 11, "#14161d");
      if (style === 0) {
        px(c, wx + 5, y + 37, 4, 5, "#4c5a78");
        px(c, wx + 5, y + 43, 4, 3, "#3c4a66");
      }
      px(c, wx + 10, y + 35, 2, 13, "#231915");
      px(c, wx + 3, y + 41, 18, 2, "#231915");
      px(c, wx + 19, y + 35, 2, 13, "#1c1512");
      px(c, wx - 2, y + 50, 26, 2, "rgba(4,6,11,0.75)");
      px(c, x + 42, y + 33, 24, 17, "#231915");
      px(c, x + 42, y + 33, 24, 1, "#463327");
      px(c, x + 44, y + 35, 20, 13, "#0b0d13");
      px(c, x + 44, y + 35, 2, 13, "#05070b");
      px(c, x + 45, y + 37, 19, 2, "#4a3a2a");
      px(c, x + 46, y + 41, 18, 2, "#3f3124");
      px(c, x + 45, y + 45, 19, 2, "#4a3a2a");
      px(c, x + 42, y + 49, 24, 1, "rgba(4,6,11,0.7)");
      const dx = x + w - 36;
      px(c, dx, y + h - 32, 22, 28, "#2c231d");
      px(c, dx, y + h - 32, 22, 1, "#463327");
      px(c, dx + 1, y + h - 31, 20, 27, "#0a0705");
      px(c, dx + 3, y + h - 28, 16, 26, "#2c201b");
      px(c, dx + 3, y + h - 28, 2, 26, "#140d0a");
      px(c, dx + 10, y + h - 26, 1, 24, "#18110e");
      px(c, dx + 15, y + h - 14, 2, 2, PAL.brassLo);
      px(c, dx - 2, y + h - 1, 26, 2, "#4a5162");
      px(c, dx - 2, y + h - 1, 26, 1, "#7a8598");
      px(c, x + 2, y + h - 4, w - 4, 4, "#292b33");
      px(c, x + 2, y + h - 4, w - 4, 1, "#485062");
      px(c, x + w - 4, y + 24, 4, h - 24, "rgba(4,6,12,0.55)");
      px(c, x + w - 1, y + 24, 1, h - 24, "#12151c");
    }
    px(c, x + 6, y + h - 6, 8, 3, "#2c3b32");
    px(c, x + w - 16, y + h - 8, 7, 4, "#2c3b32");
    px(c, x + 30, y + h - 16, 1, 6, "#22202a");
    px(c, x + 52, y + h - 12, 2, 2, PAL.plague);
  }
  function drawBuilding(ctx, b) {
    switch (b.kind) {
      case "marta":
        drawMartaShop(ctx, b);
        break;
      case "guardhouse":
        drawGuardhouse(ctx, b);
        break;
      case "belltower":
        drawBelltower(ctx, b);
        break;
      case "chapel":
        drawChapel(ctx, b);
        break;
      case "houseA":
        drawHouse(ctx, b, 0);
        break;
      case "houseB":
        drawHouse(ctx, b, 1);
        break;
      case "houseC":
        drawHouse(ctx, b, 2);
        break;
    }
  }
  function drawProp(ctx, p, rs) {
    const { x, y, w, h } = p;
    switch (p.kind) {
      case "noticeboard": {
        px(ctx, x + 2, y + 8, 3, h - 8, "#2a1d17");
        px(ctx, x + 2, y + 8, 1, h - 8, "#3d2b20");
        px(ctx, x + 15, y + 8, 3, h - 8, "#2a1d17");
        px(ctx, x + 15, y + 8, 1, h - 8, "#3d2b20");
        px(ctx, x, y, w, 17, "#1c1412");
        px(ctx, x + 1, y + 1, w - 2, 15, "#3a2a20");
        px(ctx, x + 1, y + 1, w - 2, 1, "#5a4130");
        px(ctx, x + 3, y + 3, 14, 11, PAL.paperLo);
        px(ctx, x + 4, y + 4, 12, 9, PAL.paper);
        px(ctx, x + 5, y + 5, 8, 1, "#5a4a3c");
        px(ctx, x + 5, y + 7, 9, 1, "#5a4a3c");
        px(ctx, x + 4, y + 10, 10, 1, PAL.plagueHi);
        px(ctx, x + 5, y + 11, 9, 1, PAL.plague);
        px(ctx, x + 14, y + 10, 3, 3, "#8e2b2f");
        px(ctx, x + 15, y + 11, 1, 1, "#c95a4a");
        break;
      }
      case "cart": {
        px(ctx, x + 2, y + 32, w - 2, 3, "rgba(0,0,0,0.35)");
        for (const wx of [x + 8, x + 36]) {
          for (let yy = -8; yy <= 8; yy++) {
            const half = Math.floor(Math.sqrt(Math.max(0, 64 - yy * yy)));
            px(ctx, wx - half, y + 26 + yy, half * 2 + 1, 1, "#221611");
          }
          px(ctx, wx - 5, y + 26 - 5, 10, 10, "#33241a");
          px(ctx, wx - 1, y + 18, 2, 16, "#5a4130");
          px(ctx, wx - 7, y + 25, 14, 2, "#5a4130");
          px(ctx, wx - 1, y + 25, 2, 2, "#8a6a2f");
        }
        px(ctx, x + 2, y + 14, w - 4, 12, "#3a2a20");
        px(ctx, x + 2, y + 14, w - 4, 1, "#5a4130");
        px(ctx, x + 2, y + 25, w - 4, 2, "#1d1410");
        for (let i = 0; i < 6; i++) px(ctx, x + 6 + i * 7, y + 15, 1, 10, "#241812");
        px(ctx, x + 4, y + 8, w - 10, 8, "#5a2327");
        px(ctx, x + 6, y + 6, w - 14, 3, "#6e2a2e");
        px(ctx, x + 8, y + 10, 10, 1, "#7a2f33");
        px(ctx, x + 14, y + 16, 2, 8, "#7a2428");
        px(ctx, x + 24, y + 16, 1, 6, "#5c1e22");
        px(ctx, x + 31, y + 16, 2, 9, "#7a2428");
        px(ctx, x + 28, y + 9, 7, 5, "#1c1412");
        px(ctx, x + 29, y + 10, 5, 3, PAL.paper);
        px(ctx, x + 30, y + 11, 3, 1, "#7a2428");
        px(ctx, x + 14, y + 10, 6, 4, "#4a3a2a");
        px(ctx, x + 15, y + 9, 4, 1, "#5f4a34");
        px(ctx, x + 20, y + 11, 2, 2, PAL.plagueHi);
        px(ctx, x - 4, y + 18, 8, 2, "#33241a");
        px(ctx, x - 4, y + 18, 8, 1, "#4d3726");
        break;
      }
      case "well": {
        px(ctx, x + 2, y + 40, w - 4, 3, "rgba(0,0,0,0.35)");
        px(ctx, x + 5, y + 12, 3, 26, "#2a1d17");
        px(ctx, x + w - 8, y + 12, 3, 26, "#2a1d17");
        px(ctx, x + 1, y + 2, w - 2, 4, "#243042");
        px(ctx, x + 3, y + 0, w - 6, 3, "#2c3a4e");
        px(ctx, x + 2, y + 5, w - 4, 2, "#171d28");
        px(ctx, x + 4, y + 9, w - 8, 2, "#3a2a20");
        px(ctx, x + 20, y + 11, 1, 12, "#6a5a3a");
        px(ctx, x + 17, y + 22, 7, 5, "#4a3a2a");
        px(ctx, x + 17, y + 22, 7, 1, "#6a543a");
        for (let yy = 0; yy < 16; yy++) {
          const half = Math.round(6 + Math.sqrt(Math.max(0, 1 - Math.pow((yy - 8) / 8, 2))) * 14);
          px(ctx, x + 21 - half, y + 28 + yy, half * 2, 1, "#333640");
          if (yy % 4 === 1) px(ctx, x + 21 - half, y + 28 + yy, half * 2, 1, "#4a4f5e");
          if (yy % 4 === 3) px(ctx, x + 21 - half, y + 28 + yy, half * 2, 1, "#1b1e26");
        }
        for (let yy = 0; yy < 6; yy++) {
          const half = Math.round(12 - Math.abs(yy - 3) * 1.2);
          px(ctx, x + 21 - half, y + 29 + yy, half * 2, 1, yy < 2 ? "#0d1016" : "#0a0e14");
        }
        px(ctx, x + 17, y + 30, 4, 1, PAL.waterHi);
        px(ctx, x + 8, y + 38, 6, 3, "#2c3b32");
        px(ctx, x + 28, y + 40, 5, 2, "#2c3b32");
        break;
      }
      case "lamp": {
        const out = p.id === "p_lamp_3" ? Math.max(0, Math.min(1, rs.lampOut ?? 0)) : 0;
        px(ctx, x + 4, y + h - 2, 6, 2, "rgba(0,0,0,0.4)");
        px(ctx, x + 5, y + 8, 2, h - 8, "#23252e");
        px(ctx, x + 5, y + 8, 1, h - 8, "#3d4250");
        px(ctx, x + 3, y + h - 4, 6, 3, "#1c1e27");
        px(ctx, x + 4, y + 8, 7, 2, "#23252e");
        px(ctx, x + 3, y + 0, 6, 2, "#8a6a2f");
        px(ctx, x + 2, y + 2, 8, 9, "#7a5a28");
        px(ctx, x + 3, y + 3, 6, 7, out > 0.35 ? "#2e2218" : "#ffcf6e");
        px(ctx, x + 4, y + 4, 3, 3, out > 0.35 ? "#3b2c1d" : "#fff0b0");
        px(ctx, x + 5, y + 2, 2, 1, "#231915");
        px(ctx, x + 2, y + 11, 8, 1, "#5a4220");
        break;
      }
      case "cabinet": {
        px(ctx, x + 1, y + h - 2, w - 2, 2, "rgba(0,0,0,0.4)");
        px(ctx, x, y, w, h, "#1b1e26");
        px(ctx, x + 1, y + 1, w - 2, h - 2, "#2c303b");
        px(ctx, x + 1, y + 1, w - 2, 1, "#4a5060");
        px(ctx, x + 1, y + 1, 1, h - 2, "#3d4352");
        for (let i = 0; i < 3; i++) px(ctx, x + 4, y + 6 + i * 3, 12, 1, "#14161d");
        px(ctx, x + w - 5, y + 22, 2, 5, PAL.brassLo);
        px(ctx, x + w - 5, y + 22, 2, 1, PAL.brass);
        px(ctx, x + 1, y + 19, w - 2, 1, "#14161d");
        px(ctx, x + 3, y + 30, 3, 4, "#4a2f2a");
        px(ctx, x + 14, y + 12, 2, 2, "#4a2f2a");
        break;
      }
      case "confessional": {
        px(ctx, x + 1, y + h - 2, w - 2, 2, "rgba(0,0,0,0.4)");
        for (let r = 0; r < 6; r++) {
          const inset = 6 - r;
          px(ctx, x + inset, y + r, w - inset * 2, 1, r === 0 ? "#3a2a36" : "#241820");
        }
        px(ctx, x + 9, y - 2, 2, 3, PAL.brassLo);
        px(ctx, x + 8, y - 1, 4, 1, PAL.brass);
        px(ctx, x, y + 6, w, h - 6, "#1a120f");
        px(ctx, x + 1, y + 7, w - 2, h - 8, "#2e211b");
        px(ctx, x + 1, y + 7, w - 2, 1, "#45301f");
        px(ctx, x + 3, y + 10, w - 6, 12, "#120e14");
        for (let i = 0; i < 4; i++) px(ctx, x + 3 + i * 4, y + 10, 1, 12, "#3a2a20");
        px(ctx, x + 3, y + 15, w - 6, 1, "#3a2a20");
        px(ctx, x + 5, y + 11, 3, 10, "#3a2a36");
        px(ctx, x + 12, y + 11, 3, 10, "#33242f");
        px(ctx, x + 3, y + 24, w - 6, 1, "#1a120f");
        px(ctx, x + 3, y + 27, w - 6, 1, "#1a120f");
        px(ctx, x + 9, y + 29, 2, 4, PAL.brassLo);
        break;
      }
      case "crate": {
        px(ctx, x, y, w, h, "#201612");
        px(ctx, x + 1, y + 1, w - 2, h - 2, "#3a2a20");
        px(ctx, x + 1, y + 1, w - 2, 1, "#5a4130");
        px(ctx, x + 1, y + 1, 3, 1, "#8a6a2f");
        for (let i = 0; i < Math.min(w, h) - 3; i++) {
          px(ctx, x + 3 + i, y + 3 + i, 2, 2, "#2a1d17");
        }
        px(ctx, x + w - 4, y + 2, 2, h - 4, "#241812");
        break;
      }
      case "barrel": {
        px(ctx, x + 1, y + h - 2, w - 2, 2, "rgba(0,0,0,0.35)");
        px(ctx, x, y + 1, w, h - 2, "#1a120f");
        px(ctx, x + 1, y + 2, w - 2, h - 4, "#3a2a20");
        for (let i = 0; i < 3; i++) px(ctx, x + 3 + i * 4, y + 2, 1, h - 4, "#241812");
        px(ctx, x + 1, y + 4, w - 2, 2, "#565c6b");
        px(ctx, x + 1, y + h - 6, w - 2, 2, "#565c6b");
        px(ctx, x + 2, y + 1, w - 4, 1, "#4d3726");
        break;
      }
      case "tree": {
        const tr = "#171a20";
        const trH = "#262c35";
        px(ctx, x + 10, y + 14, 4, h - 14, tr);
        px(ctx, x + 10, y + 16, 1, h - 16, trH);
        const branches = [
          [10, 22, 7, 22, 2],
          [10, 26, 7, 26, -2],
          [10, 16, 6, 16, -3],
          [10, 30, 7, 30, 3],
          [13, 20, 14, 20, 2],
          [13, 25, 6, 25, -2],
          [13, 14, 5, 14, -2]
        ];
        for (const [bx, by, len, _u, dy] of branches) {
          for (let i = 0; i < len; i++) {
            px(ctx, bx + (i % 2 === 0 ? 0 : 0), by + Math.round(dy * i / len), 1, 1, tr);
          }
        }
        px(ctx, x + 5, y + 12, 7, 2, tr);
        px(ctx, x + 2, y + 8, 6, 2, tr);
        px(ctx, x + 1, y + 5, 1, 4, tr);
        px(ctx, x + 12, y + 10, 8, 2, tr);
        px(ctx, x + 18, y + 5, 2, 6, tr);
        px(ctx, x + 15, y + 17, 6, 1, tr);
        px(ctx, x + 20, y + 13, 1, 5, tr);
        px(ctx, x + 7, y + 20, 1, 3, tr);
        px(ctx, x + 9, y + 5, 1, 5, tr);
        px(ctx, x + 4, y + 13, 2, 1, PAL.plague);
        px(ctx, x + 19, y + 18, 2, 1, PAL.plagueHi);
        px(ctx, x + 14, y + 6, 1, 2, "#2c3b32");
        px(ctx, x + 7, y + h - 3, 4, 2, tr);
        px(ctx, x + 14, y + h - 3, 4, 2, tr);
        break;
      }
      case "ruinedWall": {
        for (let i = 0; i < w; i += 8) {
          const bh = Math.round(h * (0.4 + hash2(i, 7, 3) * 0.52));
          px(ctx, x + i, y + h - bh, 8, bh, "#333640");
          px(ctx, x + i, y + h - bh, 8, 1, "#4a4f5e");
          px(ctx, x + i, y + h - bh, 1, bh, "#40444f");
          px(ctx, x + i + 7, y + h - bh, 1, bh, "#1c1f28");
        }
        const rows = Math.max(1, Math.floor((h - 6) / 7));
        for (let r = 0; r < rows; r++) px(ctx, x, y + h - 6 - r * 7, w, 1, "#1a1d25");
        for (let i = 0; i < 7; i++) {
          const gx = 4 + Math.floor(hash2(i, 11, 5) * (w - 8));
          px(ctx, x + gx, y + h - 10 - Math.floor(hash2(i, 13, 7) * (h - 18)), 2, 2, PAL.plague);
          if (i % 2 === 0) px(ctx, x + gx + 6, y + h - 4, 5, 3, "#2c3b32");
        }
        px(ctx, x + w - 14, y + 2, 12, Math.round(h * 0.55), "#2f323c");
        px(ctx, x + w - 14, y + 2, 12, 1, "#4a4f5e");
        break;
      }
      case "lever": {
        const idx = p.leverIndex ?? 0;
        const up = rs.levers[idx] === 1;
        px(ctx, x, y + 2, 16, 24, "#0e1016");
        px(ctx, x + 1, y + 3, 14, 22, "#3f4452");
        px(ctx, x + 1, y + 3, 14, 1, "#727a90");
        px(ctx, x + 1, y + 3, 1, 22, "#5c6478");
        px(ctx, x + 14, y + 3, 1, 22, "#2a2e3a");
        px(ctx, x + 1, y + 24, 14, 1, "#20232d");
        px(ctx, x + 7, y + 6, 2, 15, "#12141b");
        px(ctx, x + 6, y + 5, 4, 1, "#12141b");
        px(ctx, x + 6, y + 21, 4, 1, "#12141b");
        if (up) {
          px(ctx, x + 7, y + 4, 2, 10, "#a9b2c6");
          px(ctx, x + 6, y + 1, 4, 4, PAL.brass);
          px(ctx, x + 7, y + 1, 2, 1, PAL.brassHi);
          px(ctx, x + 6, y + 4, 4, 1, PAL.brassLo);
        } else {
          px(ctx, x + 7, y + 13, 2, 9, "#a9b2c6");
          px(ctx, x + 6, y + 20, 4, 4, PAL.brass);
          px(ctx, x + 7, y + 20, 2, 1, PAL.brassHi);
          px(ctx, x + 6, y + 23, 4, 1, PAL.brassLo);
        }
        px(ctx, x + 6, y + 12, 4, 3, "#23262f");
        px(ctx, x + 7, y + 13, 2, 1, "#cfd6e2");
        const marks = [1, 2, 3];
        for (let i = 0; i < marks[idx]; i++) px(ctx, x + 8 - Math.floor(marks[idx] / 2) + i * 2, y + 22, 1, 1, PAL.brassHi);
        if (rs.leverPuzzleSolved) px(ctx, x + 12, y + 4, 2, 2, "#6fbf7a");
        break;
      }
      case "roster": {
        px(ctx, x + 1, y + 1, w - 2, h - 2, "#1a1410");
        px(ctx, x + 2, y + 2, w - 4, h - 4, PAL.paperLo);
        px(ctx, x + 3, y + 3, w - 6, h - 6, PAL.paper);
        px(ctx, x + 4, y + 4, w - 8, 2, "#5a4a3c");
        for (let r = 0; r < 5; r++) {
          px(ctx, x + 4, y + 8 + r * 2, w - 8, 1, "#5a4a3c");
          if (r % 2 === 1) px(ctx, x + 5, y + 8 + r * 2, 5, 1, PAL.plague);
        }
        px(ctx, x + 3, y + 3, 1, 1, "#8e2b2f");
        px(ctx, x + w - 4, y + 3, 1, 1, "#8e2b2f");
        break;
      }
      case "frame": {
        px(ctx, x, y, w, h, "#1c1412");
        px(ctx, x + 1, y + 1, w - 2, h - 2, PAL.brassLo);
        px(ctx, x + 2, y + 2, w - 4, h - 4, PAL.brass);
        px(ctx, x + 3, y + 3, w - 6, h - 6, "#1b1720");
        px(ctx, x + 3, y + 3, w - 6, 1, "#3a2a20");
        px(ctx, x + 7, y + 8, 1, 2, "#c9bfa6");
        px(ctx, x + 11, y + 12, 1, 3, "#c9bfa6");
        px(ctx, x + 15, y + 9, 1, 2, "#c9bfa6");
        px(ctx, x + 8, y + 16, 3, 1, "#2c2836");
        px(ctx, x + 14, y + 17, 3, 1, "#2c2836");
        break;
      }
      case "desk": {
        px(ctx, x + 2, y + 10, w - 4, 4, "#1c1410");
        px(ctx, x + 2, y + 10, w - 4, 1, "#5a4130");
        px(ctx, x + 2, y + 12, w - 4, 14, "#33241d");
        px(ctx, x + 2, y + 12, 2, 14, "#4a3424");
        px(ctx, x + w - 4, y + 12, 2, 14, "#241812");
        px(ctx, x + 10, y + 15, 12, 6, "#241812");
        px(ctx, x + 11, y + 16, 10, 4, "#3a2a1e");
        px(ctx, x + 16, y + 18, 2, 1, PAL.brassLo);
        const bx = x + 26;
        const by = y + 2;
        px(ctx, bx - 1, by - 1, 22, 12, "#14161d");
        if (rs.leverPuzzleSolved) {
          px(ctx, bx, by + 5, 20, 6, "#4a4f5c");
          px(ctx, bx + 2, by + 6, 16, 4, "#ffcf6e");
          px(ctx, bx + 4, by + 7, 12, 2, PAL.amberPale);
          px(ctx, bx, by - 3, 20, 3, "#5a6070");
          px(ctx, bx + 2, by + 3, 2, 2, PAL.brassHi);
          px(ctx, bx + 8, by + 4, 4, 1, "#e8c060");
        } else {
          px(ctx, bx, by, 20, 9, "#2c303b");
          px(ctx, bx, by, 20, 1, "#4a5060");
          px(ctx, bx + 2, by + 2, 16, 1, "#171a22");
          px(ctx, bx + 8, by + 4, 4, 4, PAL.brassLo);
          px(ctx, bx + 9, by + 5, 2, 2, PAL.brass);
        }
        px(ctx, x + 5, y + 6, 4, 4, "#1c2130");
        px(ctx, x + 6, y + 4, 1, 3, PAL.paperLo);
        break;
      }
      case "shelf": {
        px(ctx, x, y, w, h, "#1a120f");
        px(ctx, x + 1, y + 1, w - 2, h - 2, "#3a2a20");
        px(ctx, x + 1, y + 1, w - 2, 1, "#5a4130");
        for (let r = 0; r < 2; r++) {
          px(ctx, x + 1, y + 12 + r * 12, w - 2, 1, "#1a120f");
          for (let i = 0; i < 5; i++) {
            const cols = ["#4a5a44", "#5a4a34", "#3f4a5a", "#5c2a2e", "#6a5a3e"];
            px(ctx, x + 3 + i * 6, y + 5 + r * 12, 4, 7, cols[(i + r) % cols.length]);
            px(ctx, x + 4 + i * 6, y + 4 + r * 12, 2, 1, "#2a1d17");
          }
        }
        break;
      }
      case "doorInterior": {
        px(ctx, x, y, w, h, "#1c1412");
        px(ctx, x + 2, y + 1, w - 4, h - 1, "#33241d");
        px(ctx, x + w / 2 - 1, y + 1, 2, h - 1, "#1c1410");
        px(ctx, x + 6, y + 2, 1, h - 2, "#1c1410");
        px(ctx, x + w - 7, y + 2, 1, h - 2, "#1c1410");
        px(ctx, x + 2, y + 6, w - 4, 2, "#4a4f5c");
        px(ctx, x + w / 2 - 4, y + 9, 2, 2, PAL.brassLo);
        px(ctx, x + w / 2 + 2, y + 9, 2, 2, PAL.brassLo);
        break;
      }
      /* ────────────────────── 제2장 「잠긴 종루」 소품 ────────────────────── */
      case "pillar": {
        px(ctx, x, y + h - 3, w, 3, "rgba(0,0,0,0.42)");
        px(ctx, x + 1, y + 4, w - 2, h - 6, "#3a3f4d");
        px(ctx, x + 2, y + 4, 3, h - 6, "#565d70");
        px(ctx, x + w - 4, y + 4, 2, h - 6, "#22252f");
        for (let k = 0; k < 3; k++) px(ctx, x + 5 + k * 3, y + 7, 1, h - 12, "#2a2e3a");
        px(ctx, x, y, w, 5, "#333844");
        px(ctx, x, y, w, 1, "#6a7288");
        px(ctx, x + 1, y + 1, w - 2, 2, "#4a5060");
        px(ctx, x, y + h - 5, w, 5, "#2c303c");
        px(ctx, x, y + h - 5, w, 1, "#565d70");
        px(ctx, x + 2, y + h - 9, 3, 3, "#2c3b32");
        px(ctx, x + w - 5, y + 10, 1, 2, "#1c1f28");
        break;
      }
      case "reliefSign": {
        if (rs.filterOff) {
          px(ctx, x, y, w, h, "#170506");
          px(ctx, x + 1, y + 1, w - 2, h - 2, "#2e0b0c");
          ctx.strokeStyle = "#7a2622";
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
          const fh = Math.max(2, Math.floor(h * 0.16));
          px(ctx, x + 2, y + 2, w - 4, 1, "#8e332b");
          px(ctx, x + 2, y + h - 3, w - 4, 1, "#8e332b");
          const cx = x + Math.floor(w * 0.38);
          const hy = y + Math.floor(h * 0.32);
          px(ctx, cx - 2, hy - 2, 5, 4, "#74261f");
          px(ctx, cx - 1, hy - 1, 3, 2, "#a67a70");
          px(ctx, cx - 4, hy + 3, 9, 4, "#6a211c");
          px(ctx, cx - 3, hy + 7, 7, Math.max(2, h - (hy - y) - 9), "#571a16");
          px(ctx, cx - 4, hy + 3, 1, 5, "#8a3a32");
          const ax = x + Math.floor(w * 0.84);
          px(ctx, ax, y + 4, 1, h - 9, "#6e2622");
          px(ctx, ax - 2, y + h - 7, 5, 1, "#6e2622");
          px(ctx, ax - 1, y + h - 6, 3, 1, "#6e2622");
          px(ctx, ax - 2, y + 3, 2, 1, "#8e5a54");
          px(ctx, ax + 1, y + 3, 2, 1, "#8e5a54");
          px(ctx, ax - 2, y + h - 5, 2, 1, "#8e5a54");
          px(ctx, ax + 1, y + h - 5, 2, 1, "#8e5a54");
          px(ctx, x + Math.floor(w * 0.62), y + 5, 2, 2, "#96655c");
        } else {
          px(ctx, x, y, w, h, "#16221e");
          px(ctx, x + 1, y + 1, w - 2, h - 2, "#8fa89a");
          px(ctx, x + 1, y + 1, w - 2, 2, "#c4d8c8");
          px(ctx, x + 1, y + h - 3, w - 2, 1, "#5e7a6c");
          px(ctx, x + 4, y + 5, 5, Math.max(4, h - 10), "#3f5a4e");
          px(ctx, x + 4, y + 5, 1, Math.max(4, h - 10), "#dbe8dc");
          px(ctx, x + 11, y + Math.floor(h / 2) - 1, Math.max(4, w - 16), 1, "#26433a");
          px(ctx, x + Math.max(5, w - 6), y + Math.floor(h / 2) - 3, 2, 5, "#26433a");
          px(ctx, x + 12, y + 4, w - 17, 1, "#5d7c6d");
          px(ctx, x + 12, y + h - 5, w - 20, 1, "#5d7c6d");
        }
        break;
      }
      case "bell": {
        const cx = x + Math.floor(w / 2);
        px(ctx, x, y + 2, w, 4, "#3a2a20");
        px(ctx, x, y + 2, w, 1, "#5a4130");
        px(ctx, x + 2, y + 6, 3, h - 8, "#2a1d17");
        px(ctx, x + w - 5, y + 6, 3, h - 8, "#2a1d17");
        const top = y + 7;
        const bot = y + h - 4;
        for (let yy = top; yy < bot; yy++) {
          const u = (yy - top) / Math.max(1, bot - top);
          const half = Math.round(4 + w * 0.11 * Math.sin(u * Math.PI) + w * 0.3 * Math.pow(u, 3));
          const col = u < 0.18 ? "#c9923f" : u < 0.55 ? "#a8742e" : u < 0.82 ? "#8a5c26" : "#6d4620";
          px(ctx, cx - half, yy, half * 2, 1, col);
          px(ctx, cx - half + 1, yy, 2, 1, "#e8b25a");
          px(ctx, cx + half - 3, yy, 2, 1, "#4a3018");
          if (yy % 4 === 0) px(ctx, cx - Math.floor(half * 0.55), yy, Math.max(1, half), 1, "rgba(255,220,150,0.2)");
        }
        px(ctx, cx - 2, y + 4, 4, 4, "#c9923f");
        px(ctx, cx - 1, y + 5, 2, 2, "#2a1d17");
        px(ctx, cx - Math.round(w * 0.32), bot - 1, Math.round(w * 0.64), 3, "#c99a45");
        px(ctx, cx - Math.round(w * 0.28), bot + 1, Math.round(w * 0.56), 2, "#2a1a0e");
        px(ctx, cx - 1, bot + 2, 2, 4, "#5a4220");
        break;
      }
      case "bellRope": {
        const cx = x + Math.floor(w / 2);
        for (let yy = 0; yy < h - 8; yy++) {
          const sway = Math.round(Math.sin((yy + p.x) * 0.11) * 1);
          px(ctx, cx - 1 + sway, y + yy, 2, 1, yy % 6 < 3 ? "#a8864a" : "#7a6034");
        }
        px(ctx, cx - 2, y + h - 12, 4, 3, "#6a4f2a");
        px(ctx, cx - 3, y + h - 9, 6, 8, "#c9923f");
        px(ctx, cx - 2, y + h - 8, 2, 6, "#ffd27a");
        px(ctx, cx - 3, y + h - 3, 6, 2, "#7a5a28");
        break;
      }
      case "ch2Lever": {
        const idx = p.leverIndex ?? 0;
        const up = (rs.ch2Levers ?? [1, 1, 1])[idx] === 1;
        px(ctx, x, y + 2, 16, 24, "#0e1016");
        px(ctx, x + 1, y + 3, 14, 22, "#3f4452");
        px(ctx, x + 1, y + 3, 14, 1, "#727a90");
        px(ctx, x + 1, y + 3, 1, 22, "#5c6478");
        px(ctx, x + 14, y + 3, 1, 22, "#2a2e3a");
        px(ctx, x + 7, y + 6, 2, 15, "#12141b");
        px(ctx, x + 6, y + 5, 4, 1, "#12141b");
        px(ctx, x + 6, y + 21, 4, 1, "#12141b");
        if (up) {
          px(ctx, x + 7, y + 4, 2, 10, "#a9b2c6");
          px(ctx, x + 6, y + 1, 4, 4, "#c9923f");
          px(ctx, x + 7, y + 1, 2, 1, "#ffd27a");
          px(ctx, x + 6, y + 4, 4, 1, "#7a5a28");
        } else {
          px(ctx, x + 7, y + 13, 2, 9, "#a9b2c6");
          px(ctx, x + 6, y + 20, 4, 4, "#c9923f");
          px(ctx, x + 7, y + 20, 2, 1, "#ffd27a");
          px(ctx, x + 6, y + 23, 4, 1, "#7a5a28");
        }
        px(ctx, x + 6, y + 12, 4, 3, "#23262f");
        px(ctx, x + 7, y + 13, 2, 1, "#cfd6e2");
        const marks = [1, 2, 3];
        for (let i = 0; i < marks[idx]; i++) px(ctx, x + 8 - Math.floor(marks[idx] / 2) + i * 2, y + 22, 1, 1, "#ffd27a");
        if (rs.ch2LeverSolved) px(ctx, x + 12, y + 4, 2, 2, "#6fbf7a");
        break;
      }
      case "gate": {
        if (rs.gateOpen) {
          px(ctx, x, y, w, h, "#141820");
          px(ctx, x + 4, y + 4, w - 8, h - 4, "#0c1018");
          px(ctx, x + 8, y + 8, w - 16, h - 12, "#1c2634");
          px(ctx, x + 10, y + 12, w - 20, 2, "#3d5570");
          px(ctx, x + 12, y + 18, w - 24, 1, "#2a3c52");
          px(ctx, x, y + 2, 5, h - 2, "#2a2e38");
          px(ctx, x + w - 5, y + 2, 5, h - 2, "#2a2e38");
          px(ctx, x + 2, y + 4, 1, h - 6, "#4a5264");
          px(ctx, x + w - 3, y + 4, 1, h - 6, "#4a5264");
        } else {
          px(ctx, x, y, w, h, "#151820");
          px(ctx, x + 2, y + 2, w - 4, h - 2, "#2c3140");
          px(ctx, x + 2, y + 2, w - 4, 2, "#565f76");
          for (let i = 0; i < 4; i++) px(ctx, x + 6 + i * 7, y + 5, 1, h - 7, "#1a1e2a");
          px(ctx, x + 3, y + 9, w - 6, 3, "#4a4f5c");
          px(ctx, x + 3, y + 20, w - 6, 3, "#4a4f5c");
          for (let i = 0; i < 3; i++) px(ctx, x + 8 + i * 8, y + 13, 3, 4, "#c9923f");
          px(ctx, x + 16, y + 11, 4, 4, "#8e2b2f");
          px(ctx, x + 17, y + 12, 2, 2, "#e0604e");
        }
        break;
      }
      case "clueSheet": {
        const v = p.variant ?? 0;
        if (v === 0) {
          px(ctx, x, y, w, h, "#1a1410");
          px(ctx, x + 1, y + 1, w - 2, h - 2, "#3a2a20");
          px(ctx, x + 3, y + 3, w - 6, h - 6, "#d8ccb0");
          for (let r = 0; r < 3; r++) {
            px(ctx, x + 4, y + 6 + r * 4, w - 8, 1, "#5a4a3c");
            px(ctx, x + 4 + r * 5, y + 4, 1, h - 8, "rgba(90,74,60,0.5)");
          }
          px(ctx, x + 5, y + 11, 5, 1, "#8e2b2f");
          px(ctx, x + 14, y + 15, 6, 1, "#8e2b2f");
          px(ctx, x + 2, y + 2, 1, 1, "#c9923f");
          px(ctx, x + w - 3, y + 2, 1, 1, "#c9923f");
        } else if (v === 1) {
          px(ctx, x, y, w, h, "#1a1410");
          px(ctx, x + 1, y + 1, w - 3, h - 2, "#cfc3a6");
          for (let i = 0; i < 3; i++) px(ctx, x + w - 1 - i * 2, y + 1 + i * 3, 2, 3, "rgba(10,10,14,0)");
          px(ctx, x + 2, y + 1, w - 5, 1, "#e6dcc2");
          for (let r = 0; r < 3; r++) px(ctx, x + 3, y + 4 + r * 3, w - 8 - r % 2 * 3, 1, "#6a5a48");
          px(ctx, x + 5, y + 10, 4, 1, "#8e2b2f");
        } else if (v === 2) {
          px(ctx, x, y, w, h, "#120e0c");
          px(ctx, x + 1, y + 1, w - 2, h - 2, "#3f2f24");
          px(ctx, x + 3, y + 2, w - 6, h - 4, "#d8ccb0");
          px(ctx, x + 4, y + 4, w - 8, 1, "#5a4a3c");
          px(ctx, x + 4, y + 7, w - 9, 1, "#5a4a3c");
          px(ctx, x + w - 8, y + 5, 4, 1, "#c9923f");
          px(ctx, x + w - 7, y + 6, 2, 2, "#c9923f");
        } else {
          px(ctx, x + 1, y + 1, w - 2, h - 2, "#17110d");
          px(ctx, x + 2, y + 2, w - 4, h - 4, "#ddd2b6");
          px(ctx, x + 3, y + 5, w - 7, 1, "#5a4a3c");
          px(ctx, x + 3, y + 8, w - 9, 1, "#5a4a3c");
          px(ctx, x + 3, y + 11, w - 8, 1, "#7a2f33");
          px(ctx, x + Math.floor(w / 2) - 1, y + 2, 2, 2, "#8e2b2f");
        }
        break;
      }
      case "keyBundle": {
        px(ctx, x, y + h - 3, w, 3, "rgba(0,0,0,0.4)");
        px(ctx, x + 1, y + 6, w - 2, h - 6, "#242833");
        px(ctx, x + 1, y + 6, w - 2, 1, "#4a5060");
        px(ctx, x + 2, y + h - 6, w - 4, 2, "#14161d");
        if (!rs.keyTaken) {
          px(ctx, x + Math.floor(w / 2) - 4, y + 1, 8, 2, "#8a6a35");
          px(ctx, x + Math.floor(w / 2) - 3, y + 3, 6, 1, "#c9923f");
          for (let i = 0; i < 3; i++) {
            const kx = x + 3 + i * 5;
            px(ctx, kx, y + 4, 1, 8, "#c9b98a");
            px(ctx, kx, y + 4, 2, 2, "#8a6a35");
            px(ctx, kx, y + 11, 2, 1, "#c9b98a");
          }
          px(ctx, x + Math.floor(w / 2) - 2, y + 12, 4, 3, "#ffcf6e");
        } else {
          px(ctx, x + Math.floor(w / 2) - 4, y + 1, 8, 2, "#4a3a24");
          px(ctx, x + Math.floor(w / 2) - 1, y + 3, 2, 4, "#3a3226");
        }
        break;
      }
      case "barDoor": {
        px(ctx, x, y, w, h, "#17110d");
        px(ctx, x + 2, y + 2, w - 4, h - 2, "#3a2a20");
        px(ctx, x + Math.floor(w / 2) - 1, y + 2, 2, h - 2, "#1c1410");
        for (let i = 0; i < 4; i++) px(ctx, x + 6 + i * 5, y + 4, 1, h - 6, "#241812");
        px(ctx, x + 1, y + 8, w - 2, 3, "#4a4f5c");
        px(ctx, x + 1, y + 20, w - 2, 3, "#3d4250");
        px(ctx, x + 2, y + 9, 2, 1, "#8a929e");
        px(ctx, x + w - 4, y + 21, 2, 1, "#8a929e");
        px(ctx, x + Math.floor(w / 2) - 4, y + 14, 8, 5, "#c9923f");
        px(ctx, x + Math.floor(w / 2) - 2, y + 15, 4, 3, "#7a5a28");
        break;
      }
      case "exitDoor": {
        px(ctx, x, y, w, h, "#14171f");
        px(ctx, x + 2, y + 2, w - 4, h - 2, "#2c303b");
        px(ctx, x + 2, y + 2, w - 4, 1, "#565f76");
        px(ctx, x + Math.floor(w / 2) - 1, y + 2, 2, h - 2, "#0e1016");
        px(ctx, x + 5, y + 4, w - 10, 5, "#2a3548");
        px(ctx, x + 6, y + 5, w - 12, 3, "#5d7fa3");
        px(ctx, x + 7, y + 5, w - 14, 1, "#9cc6e6");
        px(ctx, x + Math.floor(w / 2) - 4, y + 16, 2, 3, "#c9923f");
        px(ctx, x + Math.floor(w / 2) + 2, y + 16, 2, 3, "#c9923f");
        px(ctx, x + 8, y + h - 5, w - 16, 1, "#3d4250");
        px(ctx, x + 10, y + h - 3, w - 20, 1, "#3d4250");
        break;
      }
      default:
        break;
    }
  }
  function drawGroundDecals(ctx, time, mapId) {
    if (mapId !== "village") return;
    const buds = [
      [120, 420, 0],
      [132, 438, 1.3],
      [98, 446, 2.1],
      [188, 372, 0.7],
      [240, 346, 1.8],
      [320, 300, 0.4],
      [356, 342, 2.6],
      [560, 470, 1.1],
      [604, 498, 0.2],
      [470, 180, 1.7],
      [548, 168, 2.4]
    ];
    for (const [bx, by, ph] of buds) {
      const pulse = 0.6 + 0.4 * Math.sin(time * 1.8 + ph);
      px(ctx, bx, by, 2, 2, `rgba(142,43,47,${0.45 + pulse * 0.4})`);
      px(ctx, bx, by, 1, 1, `rgba(200,90,80,${0.35 + pulse * 0.35})`);
      px(ctx, bx - 1, by + 3, 4, 1, "rgba(20,12,16,0.5)");
    }
  }
  function outlineInPlace(cv, color = "#090a10") {
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const w = cv.width;
    const h = cv.height;
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const solid = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) solid[i] = d[i * 4 + 3] > 40 ? 1 : 0;
    const hx = color.replace("#", "");
    const n = parseInt(hx, 16);
    const cr = n >> 16 & 255;
    const cg = n >> 8 & 255;
    const cb = n & 255;
    const marks = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (solid[i]) continue;
        let near = false;
        if (x > 0 && solid[i - 1]) near = true;
        else if (x < w - 1 && solid[i + 1]) near = true;
        else if (y > 0 && solid[i - w]) near = true;
        else if (y < h - 1 && solid[i + w]) near = true;
        if (near) marks.push(i);
      }
    }
    for (const i of marks) {
      d[i * 4] = cr;
      d[i * 4 + 1] = cg;
      d[i * 4 + 2] = cb;
      d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  var BUILDING_PAD = { l: 8, t: 28, r: 8, b: 6 };
  var buildingCanvasCache = /* @__PURE__ */ new Map();
  function drawBuildingOutlined(ctx, b) {
    const k = b.scale ?? 1;
    let entry = buildingCanvasCache.get(b.id);
    if (!entry) {
      const dw = b.w / k;
      const dh = b.h / k;
      const d = { ...b, x: 0, y: 0, w: dw, h: dh, scale: void 0 };
      const nativeW = Math.round(dw + BUILDING_PAD.l + BUILDING_PAD.r);
      const nativeH = Math.round(dh + BUILDING_PAD.t + BUILDING_PAD.b);
      const tmp = makeCanvas(nativeW, nativeH);
      const c = tmp.getContext("2d");
      c.imageSmoothingEnabled = false;
      c.save();
      c.translate(BUILDING_PAD.l, BUILDING_PAD.t);
      drawBuilding(c, d);
      c.restore();
      c.save();
      c.globalCompositeOperation = "source-atop";
      c.translate(BUILDING_PAD.l, BUILDING_PAD.t);
      if (d.kind !== "belltower" && d.kind !== "chapel") {
        const side = c.createLinearGradient(d.x + d.w * 0.52, 0, d.x + d.w, 0);
        side.addColorStop(0, "rgba(4,6,12,0)");
        side.addColorStop(1, "rgba(4,6,12,0.4)");
        c.fillStyle = side;
        c.fillRect(d.x, d.y, d.w, d.h);
        const bottom = c.createLinearGradient(0, d.y + d.h * 0.56, 0, d.y + d.h);
        bottom.addColorStop(0, "rgba(4,6,10,0)");
        bottom.addColorStop(1, "rgba(4,6,10,0.34)");
        c.fillStyle = bottom;
        c.fillRect(d.x, d.y + d.h * 0.54, d.w, d.h * 0.46);
        const eaveY = d.y + 21;
        const eave = c.createLinearGradient(0, eaveY, 0, eaveY + 9);
        eave.addColorStop(0, "rgba(3,5,10,0.5)");
        eave.addColorStop(1, "rgba(3,5,10,0)");
        c.fillStyle = eave;
        c.fillRect(d.x, eaveY, d.w, 9);
        c.fillStyle = "rgba(126,134,154,0.24)";
        c.fillRect(d.x + 3, d.y + d.h - 5, d.w - 6, 1);
        c.fillStyle = "rgba(3,4,8,0.5)";
        c.fillRect(d.x + 3, d.y + d.h - 4, d.w - 6, 4);
      } else if (d.kind === "chapel") {
        const side = c.createLinearGradient(d.x + d.w * 0.55, 0, d.x + d.w, 0);
        side.addColorStop(0, "rgba(4,6,12,0)");
        side.addColorStop(1, "rgba(4,6,12,0.45)");
        c.fillStyle = side;
        c.fillRect(d.x, d.y, d.w, d.h);
        const eave = c.createLinearGradient(0, d.y + 36, 0, d.y + 50);
        eave.addColorStop(0, "rgba(3,5,10,0.55)");
        eave.addColorStop(1, "rgba(3,5,10,0)");
        c.fillStyle = eave;
        c.fillRect(d.x, d.y + 36, d.w, 14);
        c.fillStyle = "rgba(126,134,154,0.22)";
        c.fillRect(d.x + 6, d.y + d.h - 5, d.w - 12, 1);
        c.fillStyle = "rgba(3,4,8,0.5)";
        c.fillRect(d.x + 6, d.y + d.h - 4, d.w - 12, 4);
      } else {
        const side = c.createLinearGradient(d.x + d.w * 0.6, 0, d.x + d.w, 0);
        side.addColorStop(0, "rgba(4,6,12,0)");
        side.addColorStop(1, "rgba(4,6,12,0.4)");
        c.fillStyle = side;
        c.fillRect(d.x, d.y, d.w, d.h);
        const moon = c.createLinearGradient(d.x, 0, d.x + d.w * 0.35, 0);
        moon.addColorStop(0, "rgba(130,150,186,0.16)");
        moon.addColorStop(1, "rgba(130,150,186,0)");
        c.fillStyle = moon;
        c.fillRect(d.x, d.y, d.w * 0.35, d.h);
        c.fillStyle = "rgba(3,4,8,0.5)";
        c.fillRect(d.x, d.y + d.h - 4, d.w, 4);
      }
      c.restore();
      outlineInPlace(tmp);
      let cv = tmp;
      let ax = BUILDING_PAD.l;
      let ay = BUILDING_PAD.t;
      if (k !== 1) {
        cv = makeCanvas(Math.round(nativeW * k), Math.round(nativeH * k));
        const cc = cv.getContext("2d");
        cc.imageSmoothingEnabled = false;
        cc.drawImage(tmp, 0, 0, nativeW, nativeH, 0, 0, cv.width, cv.height);
        ax = BUILDING_PAD.l * cv.width / nativeW;
        ay = BUILDING_PAD.t * cv.height / nativeH;
      }
      entry = { cv, ax, ay };
      buildingCanvasCache.set(b.id, entry);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(entry.cv, Math.round(b.x - entry.ax), Math.round(b.y - entry.ay));
  }
  var PROP_PAD = 6;
  var propCanvasCache = /* @__PURE__ */ new Map();
  function drawPropOutlined(ctx, p, rs) {
    const stateKey = p.kind === "lever" ? String(rs.levers[p.leverIndex ?? 0]) : p.kind === "desk" ? rs.leverPuzzleSolved ? "1" : "0" : p.kind === "reliefSign" ? rs.filterOff ? "off" : "on" : p.kind === "ch2Lever" ? `${(rs.ch2Levers ?? [1, 1, 1])[p.leverIndex ?? 0]}|${rs.ch2LeverSolved ? "1" : "0"}` : p.kind === "gate" ? rs.gateOpen ? "open" : "closed" : p.kind === "keyBundle" ? rs.keyTaken ? "taken" : "full" : "";
    const key = `${p.id}|${p.kind}|${stateKey}`;
    let entry = propCanvasCache.get(key);
    if (!entry) {
      const sw = p.designW ?? p.w;
      const sh = p.designH ?? p.h;
      const scaled = sw !== p.w || sh !== p.h;
      const design = scaled ? { ...p, x: 0, y: 0, w: sw, h: sh, designW: void 0, designH: void 0 } : p;
      const nativeW = Math.round(sw + PROP_PAD * 2);
      const nativeH = Math.round(sh + PROP_PAD * 2);
      const tmp = makeCanvas(nativeW, nativeH);
      const c = tmp.getContext("2d");
      c.imageSmoothingEnabled = false;
      c.save();
      c.translate(PROP_PAD - design.x, PROP_PAD - design.y);
      drawProp(c, design, rs);
      c.restore();
      outlineInPlace(tmp);
      let cv = tmp;
      let ax = PROP_PAD;
      let ay = PROP_PAD;
      if (scaled) {
        const kx = p.w / sw;
        const ky = p.h / sh;
        cv = makeCanvas(Math.round(nativeW * kx), Math.round(nativeH * ky));
        const cc = cv.getContext("2d");
        cc.imageSmoothingEnabled = false;
        cc.drawImage(tmp, 0, 0, nativeW, nativeH, 0, 0, cv.width, cv.height);
        ax = PROP_PAD * cv.width / nativeW;
        ay = PROP_PAD * cv.height / nativeH;
      }
      entry = { cv, ax, ay };
      propCanvasCache.set(key, entry);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(entry.cv, Math.round(p.x - entry.ax), Math.round(p.y - entry.ay));
  }

  // client/src/render/characters.ts
  var INSP_CONTENT_W = 16;
  var INSP_CONTENT_H = 24;
  var INSP_W = 18;
  var INSP_H = 26;
  var INSP_MONSTER_W = 18;
  var INSP_MONSTER_H = 30;
  var MARTA_CONTENT_W = 14;
  var MARTA_CONTENT_H = 22;
  var MARTA_W = 16;
  var MARTA_H = 24;
  var MON_CONTENT_W = 18;
  var MON_CONTENT_H = 28;
  var MON_W = 20;
  var MON_H = 30;
  var OUTLINE = "#090a10";
  var INSP_PAL = {
    H: "#242a3b",
    h: "#3f4860",
    l: "#69748f",
    b: "#c9923f",
    B: "#edc675",
    f: "#cfad8c",
    F: "#a1836a",
    e: "#15151d",
    C: "#262b3c",
    L: "#434b61",
    M: "#69748f",
    c: "#1c2030",
    w: "#36251c",
    W: "#5c4130",
    d: "#1b1b25",
    D: "#3a3a48",
    p: "#dcd3ba",
    k: "#7a4a2f",
    K: "#4a2a1c",
    s: "#8f96a3"
  };
  var INSP_DOWN_ROWS = [
    "......HhhH......",
    "....HHhhhhHH....",
    "...HhhhHHhhhH...",
    "..HhhHHHHHHhhH..",
    ".HHHHHHbBHHHHHH.",
    ".cHHHHHHHHHHHHc.",
    "....FffffffF....",
    "....feffffef....",
    "....FfFffFfF....",
    ".....FFffFF.....",
    "...cLLMMMLLcc...",
    "..cLLLMMMLLLCc..",
    "..cLLLMMMLLLCc..",
    "..cLLLMMMLLLCc..",
    "..cLLLMMMLLLCc..",
    "..cwWwwwwwwWwc..",
    ".cLLLLMMMMMLLLc.",
    ".cLLLLMMMMMLLLc.",
    ".cLLLMMMMMMLLLc.",
    ".cLLLMMMMMMLLLc.",
    ".cLLLMMMMMMLLcc."
  ];
  var INSP_UP_ROWS = [
    "......HhhH......",
    "....HHhhhhHH....",
    "...HhhhHHhhhH...",
    "..HhhHHHHHHhhH..",
    ".HHHHHHHHHHHHHH.",
    ".cHHHHHHHHHHHHc.",
    "....cHHHHHHc....",
    "....cHHHHHHc....",
    "....cHHHHHHc....",
    ".....cHHHHc.....",
    "...cLLMMMLLcc...",
    "..cLLLMMMLLLCc..",
    "..cLLLMMMLLLCc..",
    "..cLLLMMMLLLCc..",
    "..cLLLMMMLLLCc..",
    "..cwWwwwwwwWwc..",
    ".cLLLLMMMMMLLLc.",
    ".cLLLLMMMMMLLLc.",
    ".cLLLMMMMMMLLLc.",
    ".cLLLMMMMMMLLLc.",
    ".cLLLMMMMMMLLcc."
  ];
  var INSP_RIGHT_ROWS = [
    ".....HhhhhH.....",
    "...HHhhhhhhHH...",
    "..HhhhHHHHhhhH..",
    "..HhhHHHHHHHhhH.",
    ".HHHHHHHHHHHHHH.",
    ".cHHHHHHHHHHHHc.",
    "...cHHFffffF....",
    "...cHHfeffFf....",
    "...cHHfFFfFf....",
    "....cHHFFfF.....",
    "...cLLMMLLLCc...",
    "..cLLLMMMLLLCc..",
    "..cLLLMMMLLLCc..",
    "..cLLLMMMLLLCc..",
    "..cLLLMMMLLLCc..",
    "..cLLwWwwwwWc...",
    ".cLLLLMMMMMLLc..",
    ".cLLLLMMMMMLLLc.",
    ".cLLLMMMMMMLLLc.",
    ".cLLLMMMMMMLLLc.",
    "..cLLMMMMMMLLc.."
  ];
  var MARTA_PAL = {
    W: "#f2eee2",
    w: "#ded7c6",
    g: "#a9a393",
    f: "#d0ae8d",
    F: "#a7876c",
    e: "#1c1512",
    h: "#b8b4ab",
    s: "#6e6862",
    S: "#8c857d",
    d: "#48433f",
    a: "#cabfa8",
    A: "#e3d9c3",
    k: "#3a3532",
    c: "#5a4130",
    l: "#d8c9a9"
  };
  var MARTA_ROWS = [
    "....WWWWww....",
    "...WWwwwwww...",
    "..gWwwwwwwwg..",
    "..gwwwwwwwwg..",
    "..gwfffhffwg..",
    "..gffeffefwg..",
    "..gffEffEffg..",
    "..ggfFFFFFgg..",
    "..gggfFFfggg..",
    "..gssSSSSSsg..",
    ".gssSSSSSSSsg.",
    ".dssSAAAAASsd.",
    ".dssAaaaaaAsd.",
    ".ddsAaaaaaAsd.",
    ".ddsaAaaaAasd.",
    ".ddsaAaaaAasd.",
    "..dsaaaaaasd..",
    "..dsddaaddsd..",
    "..kkkkkkkkkk..",
    ".kkkkkkkkkkkk.",
    ".kkkkkkkkkkkk.",
    "..kkkkkkkkkk.."
  ];
  var MON_PAL = {
    h: "#6a5847",
    H: "#463730",
    d: "#241c19",
    e: "#0d0b0e",
    r: "#c8322f",
    R: "#ff6a52",
    M: "#8c4340",
    m: "#5e2c2e",
    L: "#343b50",
    l: "#4a5470",
    t: "#232838",
    w: "#2a1c18",
    W: "#8a6a2f",
    f: "#8a6e57",
    F: "#5f4a3c",
    s: "#a3aab8",
    S: "#d3d9e2",
    b: "#8e2b2f",
    c: "#5a606c",
    p: "#d8ccb8"
  };
  var MON_DOWN_ROWS = [
    "......hhhhhh......",
    "....hhHHHHHHhh....",
    "...hHHHHHHHHHHh...",
    "..hHHHdHHHHdHHHh..",
    "..HHHHHHHHHHHHHH..",
    "..HHHHddddddddHH..",
    "..HHHHHHHHHHHHHH..",
    "..hhHHHHHHHHHHhh..",
    "...hhHHHHHHHHhh...",
    "....hhddddddhh....",
    "..mmMMLLLLLLMMmm..",
    ".mMMMLLlLLLLLLmmm.",
    ".mMMMLlLLrrLLLmmm.",
    ".mmMMLllLLrrLLLmm.",
    "..mMMMLLLLrLLLLm..",
    "..mmMMLttlltLLmm..",
    "...mMMLttttLLmm...",
    "....mmwwWWwwmm....",
    "....llllLtttll....",
    "....lllLtttlll....",
    ".....lllttlll....."
  ];
  var MON_RIGHT_ROWS = [
    ".....hhhhhh.......",
    "...hhHHHHHHhh.....",
    "..hHHHHHHHHHHh....",
    ".hHHHHHHHHHHHHh...",
    ".HHHHHHHHHHHHHHH..",
    ".HHHHHHddddddddH..",
    ".HHHHHHHHHHHHHHH..",
    ".hhHHHHHHHHHHHhh..",
    "..hhHHHHHHHHHhh...",
    "...hhdddddddhh....",
    "....mmMMLLLLLLl...",
    "....mMMLLlLLLLLl..",
    "...mmMMLLlLLLLLLl.",
    "..mmMMMLLlLLrrLLl.",
    "..mMMMLLLLLrrLLl..",
    "...mmMLLLLttttLLl.",
    "....mmLLttttLLl...",
    "....mmwwWWwwmm....",
    "....lllLtttLll....",
    "....lllLtttLll....",
    ".....llLttLll....."
  ];
  function addOutline(src, color = OUTLINE) {
    const w = src.width;
    const h = src.height;
    const out = makeCanvas(w + 2, h + 2);
    const octx = out.getContext("2d");
    octx.imageSmoothingEnabled = false;
    octx.drawImage(src, 1, 1);
    const img = octx.getImageData(0, 0, w + 2, h + 2);
    const d = img.data;
    const W = w + 2;
    const H = h + 2;
    const [cr, cg, cb] = hexRgb(color);
    const solid = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) solid[i] = d[i * 4 + 3] > 12 ? 1 : 0;
    const outPixels = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (solid[i]) continue;
        let near = false;
        if (x > 0 && solid[i - 1]) near = true;
        else if (x < W - 1 && solid[i + 1]) near = true;
        else if (y > 0 && solid[i - W]) near = true;
        else if (y < H - 1 && solid[i + W]) near = true;
        if (near) outPixels.push(i);
      }
    }
    for (const i of outPixels) {
      d[i * 4] = cr;
      d[i * 4 + 1] = cg;
      d[i * 4 + 2] = cb;
      d[i * 4 + 3] = 255;
    }
    octx.putImageData(img, 0, 0);
    return out;
  }
  function hexRgb(hex) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function drawRows(c, rows, pal, ox = 0, oy = 0) {
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === ".") continue;
        const col = pal[ch];
        if (!col) continue;
        px(c, ox + x, oy + y, 1, 1, col);
      }
    }
  }
  var inspCache = /* @__PURE__ */ new Map();
  function drawLanternIcon(c, x, y, on) {
    px(c, x + 2, y, 1, 1, PAL.brass);
    px(c, x, y + 1, 5, 2, PAL.brassLo);
    px(c, x + 1, y + 1, 3, 1, PAL.brass);
    px(c, x + 1, y + 1, 1, 1, PAL.brassHi);
    px(c, x, y + 3, 5, 4, "#3a2c1a");
    px(c, x + 1, y + 3, 3, 3, on ? "#ffcf6e" : "#463520");
    if (on) {
      px(c, x + 2, y + 4, 1, 2, "#fff3c0");
      px(c, x + 1, y + 5, 1, 1, "#ffe08a");
    }
    px(c, x, y + 3, 1, 4, PAL.brassLo);
    px(c, x + 4, y + 3, 1, 4, PAL.brassLo);
    px(c, x, y + 7, 5, 1, PAL.brassLo);
    px(c, x + 1, y + 7, 3, 1, PAL.brass);
  }
  function drawBookIcon(c, x, y) {
    px(c, x, y, 4, 5, "#4a2a1c");
    px(c, x + 1, y + 1, 3, 3, "#d9d0b8");
    px(c, x + 1, y, 2, 1, "#8a5a3a");
    px(c, x + 2, y + 2, 1, 1, "#6a5a48");
  }
  function drawKeysIcon(c, x, y) {
    px(c, x, y, 1, 1, PAL.brassHi);
    px(c, x, y + 1, 1, 3, PAL.brass);
    px(c, x - 1, y + 3, 1, 1, PAL.brassHi);
    px(c, x + 1, y + 2, 1, 1, PAL.brassLo);
    px(c, x + 1, y + 3, 1, 2, PAL.brass);
  }
  function drawLegs(c, dir, frame) {
    const boot2 = "#1b1b25";
    const bootHi = "#3d3e4f";
    const leg = "#2a2d3d";
    const legHi = "#3c4258";
    if (dir === "right" || dir === "left") {
      if (frame === 1) {
        px(c, 9, 21, 3, 2, leg);
        px(c, 9, 21, 2, 1, legHi);
        px(c, 11, 22, 3, 2, boot2);
        px(c, 11, 22, 2, 1, bootHi);
        px(c, 4, 21, 3, 2, leg);
        px(c, 2, 22, 3, 2, boot2);
      } else if (frame === 2) {
        px(c, 5, 21, 3, 2, leg);
        px(c, 5, 21, 2, 1, legHi);
        px(c, 3, 22, 3, 2, boot2);
        px(c, 3, 22, 2, 1, bootHi);
        px(c, 9, 21, 3, 2, leg);
        px(c, 9, 22, 4, 2, boot2);
      } else {
        px(c, 5, 21, 3, 2, leg);
        px(c, 4, 23, 4, 1, boot2);
        px(c, 9, 21, 3, 2, leg);
        px(c, 9, 23, 4, 1, boot2);
        px(c, 9, 21, 2, 1, bootHi);
      }
      return;
    }
    if (frame === 1) {
      px(c, 4, 21, 3, 2, leg);
      px(c, 4, 21, 2, 1, legHi);
      px(c, 3, 22, 4, 2, boot2);
      px(c, 3, 22, 3, 1, bootHi);
      px(c, 9, 21, 3, 1, leg);
      px(c, 9, 22, 3, 1, boot2);
    } else if (frame === 2) {
      px(c, 4, 21, 3, 1, leg);
      px(c, 4, 22, 3, 1, boot2);
      px(c, 9, 21, 3, 2, leg);
      px(c, 9, 21, 2, 1, legHi);
      px(c, 10, 22, 4, 2, boot2);
      px(c, 10, 22, 3, 1, bootHi);
    } else {
      px(c, 4, 21, 3, 2, leg);
      px(c, 4, 22, 3, 2, boot2);
      px(c, 4, 22, 2, 1, bootHi);
      px(c, 9, 21, 3, 2, leg);
      px(c, 9, 22, 3, 2, boot2);
    }
  }
  function buildInspectorContent(dir, frame, look) {
    const cv = makeCanvas(INSP_CONTENT_W, INSP_CONTENT_H);
    const c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    const a = look.appearance;
    const handCol = a.handShadow >= 1 ? "#1a1522" : "#cfad8c";
    if (dir === "left") {
      const right = buildInspectorContent("right", frame, look);
      c.save();
      c.translate(INSP_CONTENT_W, 0);
      c.scale(-1, 1);
      c.drawImage(right, 0, 0);
      c.restore();
      return cv;
    }
    if (dir === "right") {
      drawRows(c, INSP_RIGHT_ROWS, INSP_PAL);
      drawLegs(c, "right", frame);
      px(c, 2, 12, 2, 5, "#1c2030");
      px(c, 1, 16, 3, 3, "#262b3c");
      px(c, 0, 19, 2, 2, "#3a4258");
      px(c, 2, 18, 1, 2, "#1c2030");
      px(c, 8, 11, 3, 5, "#4a536b");
      px(c, 10, 15, 2, 2, handCol);
      if (a.waistGear >= 1) drawKeysIcon(c, 4, 17);
      if (a.waistGear >= 2) {
        px(c, 0, 13, 1, 6, "#5a606c");
        px(c, 0, 12, 2, 1, "#8f96a3");
      }
      drawBookIcon(c, 1, 14);
      if (!look.noLantern) {
        const lsw = frame === 1 ? -1 : frame === 2 ? 1 : 0;
        px(c, 11 + lsw, 15, 2, 1, handCol);
        px(c, 12 + lsw, 14, 1, 1, "#3a2c1a");
        drawLanternIcon(c, 11 + lsw, 16, look.lanternOn);
      }
      if (a.cloakTear >= 1) {
        c.clearRect(2, 20, 2, 1);
        c.clearRect(6, 20, 2, 1);
        c.clearRect(10, 20, 2, 1);
        px(c, 1, 20, 1, 2, "#262b3c");
        px(c, 4, 20, 1, 1, "#434b61");
        px(c, 8, 20, 1, 2, "#1c2030");
        px(c, 12, 20, 1, 1, "#434b61");
      }
      if (a.handShadow >= 1) {
        px(c, 10, 17, 1, 1, "#1a1522");
        px(c, 9, 16, 1, 1, "#241a2c");
      }
      return cv;
    }
    if (dir === "up" && !look.noLantern) {
      drawLanternIcon(c, 0, 16, look.lanternOn);
    }
    drawRows(c, dir === "up" ? INSP_UP_ROWS : INSP_DOWN_ROWS, INSP_PAL);
    {
      const sway = frame === 1 ? 1 : frame === 2 ? -1 : 0;
      if (sway !== 0) {
        px(c, 1 + (sway > 0 ? 1 : 0), 18, 2, 3, "#262b3c");
        px(c, 13 + (sway < 0 ? -1 : 0), 18, 2, 3, "#262b3c");
        px(c, 6 + sway, 0, 4, 1, "#3f4860");
        px(c, 5 + sway, 1, 2, 1, "#69748f");
      }
    }
    drawLegs(c, dir, frame);
    px(c, 0, 11, 2, 5, "#4a536b");
    px(c, 14, 11, 2, 5, "#4a536b");
    px(c, 0, 16, 2, 2, handCol);
    px(c, 14, 15, 2, 2, handCol);
    if (a.handShadow >= 1) {
      px(c, 0, 18, 1, 1, "#1a1522");
      px(c, 15, 17, 1, 2, "#1a1522");
    }
    if (dir === "down") {
      if (a.waistGear >= 1) drawKeysIcon(c, 2, 16);
      if (a.waistGear >= 2) {
        px(c, 14, 17, 1, 3, "#5a606c");
        px(c, 13, 16, 2, 1, "#8f96a3");
      }
      drawBookIcon(c, 12, 17);
    } else {
      if (a.waistGear >= 1) drawKeysIcon(c, 12, 16);
      if (a.waistGear >= 2) px(c, 1, 12, 1, 5, "#5a606c");
    }
    if (a.cloakTear >= 1) {
      c.clearRect(3, 20, 2, 1);
      c.clearRect(7, 20, 2, 1);
      c.clearRect(11, 20, 2, 1);
      px(c, 2, 20, 1, 2, "#262b3c");
      px(c, 5, 20, 1, 1, "#262b3c");
      px(c, 9, 20, 1, 2, "#1c2030");
      px(c, 13, 20, 1, 1, "#434b61");
    }
    if (dir === "down" && !look.noLantern) {
      const lsw = frame === 1 ? 1 : frame === 2 ? -1 : 0;
      px(c, 14 + lsw, 14, 2, 1, handCol);
      px(c, 12 + lsw, 15, 1, 1, "#3a2c1a");
      drawLanternIcon(c, 12 + lsw, 16, look.lanternOn);
    }
    return cv;
  }
  function getInspectorSprite(dir, frame, look) {
    if (look.cloakStage >= 6) return getInspectorMonsterSprite(dir, frame, look);
    const key = `insp|${dir}|${frame}|${look.appearance.cloakTear}|${look.appearance.waistGear}|${look.appearance.handShadow}|${look.lanternOn | 0}|${look.noLantern | 0}`;
    const cached = inspCache.get(key);
    if (cached) return cached;
    const content = buildInspectorContent(dir, frame, look);
    const outlined = addOutline(content);
    inspCache.set(key, outlined);
    return outlined;
  }
  function getInspectorMonsterSprite(dir, frame, look) {
    const key = `inspMon|${dir}|${frame}|${look.lanternOn | 0}`;
    const cached = inspCache.get(key);
    if (cached) return cached;
    const cw = 16;
    const ch = 28;
    const c = makeCanvas(cw, ch);
    const g = c.getContext("2d");
    const R = (x, y, w, h, col) => px(g, x, y, w, h, col);
    const dark = "#1d1828";
    const mid = "#2c2438";
    const hi = "#40365a";
    const off = frame === 1 ? 1 : frame === 2 ? -1 : 0;
    R(4, 22, 3, 4, dark);
    R(9, 22, 3, 4, dark);
    R(3 + off, 26, 4, 2, "#3a2c4c");
    R(9 - off, 26, 4, 2, "#3a2c4c");
    R(3 + off, 27, 1, 1, "#d9c8ff");
    R(6 + off, 27, 1, 1, "#d9c8ff");
    R(9 - off, 27, 1, 1, "#d9c8ff");
    R(12 - off, 27, 1, 1, "#d9c8ff");
    R(4, 9, 8, 4, mid);
    R(2, 12, 12, 6, mid);
    R(2, 12, 2, 7, hi);
    R(12, 13, 2, 5, dark);
    R(1, 18, 2, 4, mid);
    R(4, 18, 2, 2, mid);
    R(6, 18, 3, 5, dark);
    R(9, 18, 2, 3, mid);
    R(11, 18, 3, 4, dark);
    R(14, 19, 1, 2, mid);
    R(0, 13, 2, 7, mid);
    R(14, 12, 2, 8, mid);
    R(0, 20, 2, 3, "#4a3a60");
    R(14, 20, 2, 3, "#4a3a60");
    R(0, 22, 1, 2, "#d9c8ff");
    R(1, 23, 1, 1, "#d9c8ff");
    R(15, 22, 1, 2, "#d9c8ff");
    R(14, 23, 1, 1, "#d9c8ff");
    R(4, 1, 8, 2, mid);
    R(3, 3, 10, 6, mid);
    R(4, 2, 3, 2, hi);
    R(5, 6, 6, 4, "#0b0910");
    if (dir === "up") {
      R(4, 4, 8, 5, mid);
      R(5, 3, 3, 2, hi);
    } else {
      R(6, 7, 2, 2, "#d9c8ff");
      R(9, 7, 2, 2, "#d9c8ff");
      R(6, 7, 1, 1, "#ffffff");
      R(9, 7, 1, 1, "#ffffff");
    }
    R(10, 10, 2, 2, PAL.plagueHi);
    R(11, 11, 1, 1, "#ff9a7a");
    void look;
    const outlined = addOutline(c);
    inspCache.set(key, outlined);
    return outlined;
  }
  function drawInspector(ctx, cx, feetY, dir, frame, look) {
    const cv = getInspectorSprite(dir, frame, look);
    const isMon = look.cloakStage >= 6;
    const w = isMon ? INSP_MONSTER_W : INSP_W;
    const h = isMon ? INSP_MONSTER_H : INSP_H;
    ctx.drawImage(cv, Math.round(cx - w / 2), Math.round(feetY - h));
  }
  var martaCache = /* @__PURE__ */ new Map();
  function getMartaSprite(stage) {
    const cached = martaCache.get(stage);
    if (cached) return cached;
    const c = makeCanvas(MARTA_CONTENT_W, MARTA_CONTENT_H);
    const g = c.getContext("2d");
    drawRows(g, MARTA_ROWS, MARTA_PAL);
    px(g, 12, 10, 1, 12, MARTA_PAL.c);
    px(g, 11, 9, 2, 1, "#4d3726");
    px(g, 12, 9, 1, 1, "#7a5a40");
    px(g, 10, 13, 2, 2, "#d0ae8d");
    if (stage === "cracked") {
      px(g, 9, 3, 1, 2, "#2a2028");
      px(g, 9, 5, 1, 2, "#2a2028");
      px(g, 10, 7, 1, 1, "#2a2028");
      px(g, 10, 8, 1, 1, "#2a2028");
      px(g, 4, 5, 2, 1, "#e2ded4");
      px(g, 4, 5, 1, 1, "#8a94a0");
      px(g, 5, 7, 1, 2, "#2a2028");
    } else if (stage === "fused") {
      px(g, 8, 9, 5, 11, "#5c3528");
      for (let r = 0; r < 3; r++) {
        px(g, 8, 11 + r * 3, 5, 1, "#2e1c18");
        px(g, r % 2 === 0 ? 10 : 12, 9 + r * 3, 1, 3, "#2e1c18");
      }
      px(g, 9, 10, 2, 2, "#ff9a3c");
      px(g, 10, 10, 1, 1, "#ffd27a");
      px(g, 11, 14, 2, 1, "#ff9a3c");
      px(g, 8, 17, 2, 2, "#ffb04a");
      px(g, 8, 17, 1, 1, "#ffe0a0");
      px(g, 10, 4, 2, 2, "#5c3528");
      px(g, 10, 4, 1, 1, "#ff9a3c");
      px(g, 4, 5, 2, 1, "#e8e2d4");
      px(g, 9, 5, 2, 1, "#2a130e");
      px(g, 10, 5, 1, 1, "#ff8a3a");
      px(g, 6, 1, 1, 1, "#ffb04a");
    }
    const outlined = addOutline(c);
    martaCache.set(stage, outlined);
    return outlined;
  }
  function drawMartaNpc(ctx, cx, feetY, time, stage) {
    const cv = getMartaSprite(stage);
    const bob = Math.sin(time * 1.8) > 0.55 ? 1 : 0;
    ctx.drawImage(cv, Math.round(cx - MARTA_W / 2), Math.round(feetY - MARTA_H) + bob);
  }
  var monCache = /* @__PURE__ */ new Map();
  function drawMonsterLegs(c, dir, frame) {
    const off = frame === 1 ? 1 : frame === 2 ? -1 : 0;
    const f = MON_PAL.f;
    const F = MON_PAL.F;
    const p = MON_PAL.p;
    const t = MON_PAL.t;
    if (dir === "right" || dir === "left") {
      px(c, 5 + off, 21, 4, 4, t);
      px(c, 9 - off, 21, 4, 4, t);
      px(c, 4 + off, 25, 5, 2, F);
      px(c, 8 - off, 25, 5, 2, F);
      px(c, 5 + off, 24, 2, 1, f);
      px(c, 9 - off, 24, 2, 1, f);
      px(c, 4 + off, 27, 1, 1, p);
      px(c, 6 + off, 27, 1, 1, p);
      px(c, 8 - off, 27, 1, 1, p);
      px(c, 10 - off, 27, 1, 1, p);
      return;
    }
    px(c, 4 + off, 21, 4, 4, t);
    px(c, 10 - off, 21, 4, 4, t);
    px(c, 3 + off, 25, 5, 3, F);
    px(c, 10 - off, 25, 5, 3, F);
    px(c, 4 + off, 24, 2, 1, f);
    px(c, 11 - off, 24, 2, 1, f);
    px(c, 3 + off, 27, 1, 1, p);
    px(c, 5 + off, 27, 1, 1, p);
    px(c, 7 + off, 27, 1, 1, p);
    px(c, 10 - off, 27, 1, 1, p);
    px(c, 12 - off, 27, 1, 1, p);
    px(c, 14 - off, 27, 1, 1, p);
  }
  function buildMonsterContent(dir, frame, alert) {
    const cv = makeCanvas(MON_CONTENT_W, MON_CONTENT_H);
    const c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    if (dir === "left") {
      const right = buildMonsterContent("right", frame, alert);
      c.save();
      c.translate(MON_CONTENT_W, 0);
      c.scale(-1, 1);
      c.drawImage(right, 0, 0);
      c.restore();
      return cv;
    }
    const eyeCol = alert > 0.65 ? "#ff5a44" : "#c8322f";
    const eyeHi = alert > 0.65 ? "#ffb0a0" : "#e06a52";
    if (dir === "right") {
      drawRows(c, MON_RIGHT_ROWS, MON_PAL);
      drawMonsterLegs(c, "right", frame);
      px(c, 4, 8, 5, 5, "#7a3a3a");
      px(c, 5, 7, 4, 2, "#935048");
      px(c, 6, 10, 3, 3, PAL.plagueHi);
      px(c, 7, 11, 1, 1, "#ff8a6a");
      px(c, 12, 12, 4, 3, "#5f4a3c");
      px(c, 13, 13, 2, 1, "#8a6e57");
      px(c, 15, 11, 2, 12, "#1a1d25");
      px(c, 15, 11, 2, 11, "#8f96a3");
      px(c, 15, 11, 2, 1, "#d3d9e2");
      px(c, 16, 11, 1, 8, "#c2c8d2");
      px(c, 15, 21, 2, 2, "#5a606c");
      px(c, 16, 15, 1, 2, PAL.plague);
      px(c, 13, 5, 1, 1, eyeCol);
      px(c, 14, 6, 1, 1, eyeHi);
      px(c, 8, 8, 4, 2, "#5a2c2e");
    } else {
      drawRows(c, MON_DOWN_ROWS, MON_PAL);
      drawMonsterLegs(c, dir, frame);
      px(c, 11, 6, 6, 7, "#7a3a3a");
      px(c, 12, 5, 4, 2, "#935048");
      px(c, 13, 8, 3, 3, PAL.plagueHi);
      px(c, 14, 9, 1, 1, "#ff8a6a");
      px(c, 12, 11, 1, 1, PAL.plague);
      px(c, 1, 11, 3, 8, "#5f4a3c");
      px(c, 1, 11, 2, 4, "#8a6e57");
      px(c, 0, 18, 5, 8, "#1a1d25");
      px(c, 0, 18, 5, 7, "#8f96a3");
      px(c, 0, 18, 5, 1, "#c2c8d2");
      px(c, 0, 24, 5, 1, "#5a606c");
      px(c, 1, 21, 3, 2, PAL.plague);
      px(c, 0, 21, 1, 1, "#5a606c");
      px(c, 15, 11, 3, 7, "#7a3a3a");
      px(c, 15, 18, 3, 3, "#5f4a3c");
      px(c, 15, 21, 1, 2, "#d8ccb8");
      px(c, 17, 21, 1, 2, "#d8ccb8");
      if (dir !== "up") {
        px(c, 7, 5, 1, 1, eyeCol);
        px(c, 10, 5, 1, 1, eyeCol);
        px(c, 8, 5, 1, 1, eyeCol);
        px(c, 7, 4, 1, 1, eyeHi);
        px(c, 10, 4, 1, 1, eyeHi);
      }
      px(c, 7, 9, 4, 1, "#5a2c2e");
    }
    return cv;
  }
  function getMonsterSprite(dir, frame, alert) {
    const alertBucket = alert > 0.65 ? 1 : 0;
    const key = `mon|${dir}|${frame}|${alertBucket}`;
    const cached = monCache.get(key);
    if (cached) return cached;
    const outlined = addOutline(buildMonsterContent(dir, frame, alert));
    monCache.set(key, outlined);
    return outlined;
  }
  function drawMonster(ctx, cx, feetY, dir, frame, time, alert) {
    const cv = getMonsterSprite(dir, frame, alert);
    ctx.drawImage(cv, Math.round(cx - MON_W / 2), Math.round(feetY - MON_H));
    if (alert > 0.65) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 9);
      ctx.fillStyle = `rgba(255,110,90,${0.35 + pulse * 0.4})`;
      ctx.fillRect(Math.round(cx) - 8, Math.round(feetY) - 37, 2, 2);
    }
  }
  var silhouetteCache = /* @__PURE__ */ new Map();
  function getGhostSilhouette(kind, dir, frame, cloakStage, color) {
    const key = `${kind}|${dir}|${frame}|${cloakStage}|${color}`;
    const cached = silhouetteCache.get(key);
    if (cached) return cached;
    let src;
    if (kind === "monster") {
      src = getMonsterSprite(dir, frame, 0);
    } else {
      src = getInspectorSprite(dir, frame, {
        cloakStage: cloakStage >= 6 ? 6 : Math.max(1, Math.min(5, cloakStage)),
        appearance: {
          cloakTear: cloakStage >= 3 ? 1 : 0,
          waistGear: cloakStage >= 2 ? 1 : 0,
          handShadow: cloakStage >= 4 ? 1 : 0,
          reflectionWarp: 0
        },
        lanternOn: false,
        noLantern: true
      });
    }
    const out = makeCanvas(src.width, src.height);
    const c = out.getContext("2d");
    c.imageSmoothingEnabled = false;
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = "source-in";
    c.fillStyle = color;
    c.fillRect(0, 0, out.width, out.height);
    c.globalCompositeOperation = "source-over";
    silhouetteCache.set(key, out);
    return out;
  }
  var portraitCache = /* @__PURE__ */ new Map();
  function portraitBase(bg, bgLo, bgHi) {
    const cv = makeCanvas(24, 24);
    const c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    px(c, 0, 0, 24, 24, bg);
    px(c, 0, 0, 24, 2, bgLo);
    px(c, 0, 0, 2, 24, bgLo);
    px(c, 22, 0, 2, 24, bgLo);
    px(c, 0, 22, 24, 2, bgLo);
    px(c, 4, 2, 16, 14, bgHi);
    px(c, 6, 1, 12, 16, bgHi);
    px(c, 2, 4, 20, 10, bgHi);
    const p = (x, y, w, h, col) => px(c, x, y, w, h, col);
    return { cv, c, p };
  }
  function renderMartaPortrait(stage) {
    const key = `marta_${stage}`;
    const cached = portraitCache.get(key);
    if (cached) return cached;
    const bg = stage === "fused" ? "#2b201c" : stage === "cracked" ? "#2d2428" : "#33241d";
    const { cv, p } = portraitBase(bg, "#191210", "#3d2c22");
    p(2, 16, 20, 8, "#5f5a55");
    p(3, 16, 18, 2, "#736d66");
    p(2, 21, 6, 3, "#46423f");
    p(16, 21, 6, 3, "#46423f");
    p(4, 17, 2, 6, "#6b6560");
    p(18, 17, 2, 5, "#4c4844");
    p(9, 17, 6, 2, "#d8d2c2");
    p(11, 19, 2, 2, "#c2bba9");
    p(8, 20, 8, 4, "#c2b79f");
    p(9, 20, 2, 4, "#d8cdb4");
    p(14, 21, 2, 3, "#a59b84");
    p(5, 2, 14, 3, "#ddd7c7");
    p(3, 5, 18, 6, "#ded8c8");
    p(4, 11, 4, 5, "#c9c3b3");
    p(16, 11, 4, 5, "#b4ae9e");
    p(6, 2, 5, 2, "#f2eee2");
    p(4, 5, 4, 3, "#efebe0");
    p(17, 5, 3, 5, "#aaa494");
    p(16, 11, 4, 5, "#aaa494");
    p(7, 3, 1, 2, "#b9b3a3");
    p(13, 3, 1, 2, "#c5bfaf");
    p(7, 7, 10, 9, "#c9a98a");
    p(8, 6, 8, 1, "#b8967a");
    p(7, 15, 10, 1, "#9a7c63");
    p(7, 7, 1, 8, "#b8967a");
    p(16, 8, 1, 7, "#a5866b");
    p(9, 8, 6, 1, "#a8896e");
    p(10, 9, 4, 1, "#b39478");
    p(8, 10, 3, 1, "#8a8378");
    p(13, 10, 3, 1, "#8a8378");
    p(9, 11, 2, 1, "#3a2c24");
    p(14, 11, 2, 1, "#3a2c24");
    p(10, 11, 1, 1, "#1a1210");
    p(14, 11, 1, 1, "#1a1210");
    p(8, 12, 1, 1, "#a5866b");
    p(16, 12, 1, 1, "#a5866b");
    p(8, 13, 2, 1, "#b39478");
    p(14, 13, 2, 1, "#b39478");
    p(12, 11, 1, 3, "#a5866b");
    p(12, 14, 2, 1, "#9a7c63");
    p(10, 15, 4, 1, "#6e4a44");
    p(9, 15, 1, 1, "#8a6a5a");
    p(14, 15, 1, 1, "#8a6a5a");
    p(7, 6, 10, 2, "#b8b4ab");
    p(7, 7, 2, 2, "#9a968d");
    p(15, 6, 2, 3, "#8f8b82");
    p(10, 6, 1, 1, "#d8d4cb");
    p(13, 6, 1, 1, "#8f8b82");
    p(7, 8, 1, 6, "#e0b784");
    p(5, 3, 1, 3, "#f0e2c4");
    if (stage === "cracked") {
      p(15, 4, 1, 3, "#241b22");
      p(14, 7, 1, 2, "#241b22");
      p(15, 9, 1, 3, "#241b22");
      p(14, 12, 1, 2, "#241b22");
      p(13, 14, 1, 1, "#241b22");
      p(16, 7, 2, 1, "#241b22");
      p(17, 8, 1, 1, "#241b22");
      p(8, 11, 4, 2, "#d9d5cc");
      p(9, 11, 2, 1, "#8a94a0");
      p(9, 12, 1, 1, "#c4c8cc");
      p(9, 16, 4, 1, "#6e4a44");
      p(13, 15, 1, 1, "#6e4a44");
      p(2, 2, 2, 3, "#3a3340");
      p(20, 3, 2, 4, "#3a3340");
    } else if (stage === "fused") {
      p(13, 4, 8, 13, "#5c3528");
      for (let r = 0; r < 4; r++) p(13, 6 + r * 3, 8, 1, "#2e1c18");
      for (let r = 0; r < 4; r++) p(r % 2 === 0 ? 16 : 19, 4 + r * 3, 1, 3, "#2e1c18");
      p(13, 8, 1, 3, "#ff9a3c");
      p(14, 10, 2, 1, "#ffd27a");
      p(15, 11, 1, 2, "#ff9a3c");
      p(17, 7, 2, 1, "#ff9a3c");
      p(14, 15, 3, 1, "#ffd27a");
      p(17, 14, 1, 2, "#ff9a3c");
      p(8, 11, 4, 2, "#e8e2d4");
      p(9, 11, 2, 1, "#8a94a0");
      p(9, 12, 1, 1, "#c4c8cc");
      p(15, 11, 3, 2, "#2a130e");
      p(16, 11, 1, 2, "#ff8a3a");
      p(16, 11, 1, 1, "#ffd27a");
      p(11, 15, 3, 1, "#6e4a44");
      p(14, 15, 2, 1, "#ff9a3c");
      p(15, 18, 6, 5, "#2e1c18");
      p(16, 19, 4, 4, "#ff9a3c");
      p(17, 20, 2, 3, "#ffd27a");
      p(16, 20, 1, 2, "#2e1c18");
      p(4, 3, 1, 1, "#ffb04a");
      p(19, 1, 1, 1, "#ffb04a");
      p(2, 10, 1, 1, "#ff8a3a");
    }
    portraitCache.set(key, cv);
    return cv;
  }
  function renderInspectorPortrait(variant) {
    const key = `inspector_${variant}`;
    const cached = portraitCache.get(key);
    if (cached) return cached;
    const bg = variant === "monster" ? "#1c1424" : variant === "damaged" ? "#1b202c" : "#1e2534";
    const { cv, p } = portraitBase(bg, "#10131c", "#283249");
    if (variant === "monster") {
      p(2, 17, 20, 7, "#1d1828");
      p(4, 15, 16, 4, "#2c2438");
      p(8, 14, 8, 2, "#3d3350");
      p(5, 3, 14, 4, "#2c2438");
      p(3, 6, 18, 9, "#2c2438");
      p(7, 7, 10, 8, "#0c0a12");
      p(8, 4, 8, 2, "#1d1828");
      p(6, 3, 3, 2, "#3d3350");
      p(9, 21, 6, 3, "#17131f");
      p(9, 9, 2, 2, "#d9c8ff");
      p(13, 9, 2, 2, "#d9c8ff");
      p(9, 9, 1, 1, "#ffffff");
      p(13, 9, 1, 1, "#ffffff");
      p(9, 12, 6, 1, "#0c0a12");
      p(10, 13, 1, 2, "#c9b6ff");
      p(13, 13, 1, 2, "#c9b6ff");
      p(15, 15, 3, 4, "#1d1828");
      p(14, 18, 3, 3, "#3d3350");
      p(14, 14, 2, 2, PAL.plagueHi);
      p(15, 15, 1, 1, "#ff8a6a");
      p(3, 18, 3, 4, "#1d1828");
      p(3, 21, 1, 2, "#c9b6ff");
      p(17, 17, 4, 5, "#3a1a1c");
      p(18, 18, 2, 3, "#b53a3a");
      p(18, 19, 1, 1, "#ffb0a0");
      portraitCache.set(key, cv);
      return cv;
    }
    p(2, 17, 20, 7, "#3d4250");
    p(4, 15, 16, 4, "#4b5060");
    p(5, 15, 4, 5, "#697186");
    p(16, 17, 4, 5, "#2f3340");
    p(5, 2, 14, 4, "#2b2f3e");
    p(3, 4, 18, 2, "#343a4c");
    p(1, 5, 22, 2, "#2b2f3e");
    p(2, 5, 20, 1, "#4b5266");
    p(1, 7, 22, 1, "#181c28");
    p(3, 8, 4, 9, "#2b2f3e");
    p(17, 8, 4, 9, "#262b3a");
    p(6, 3, 4, 2, "#4b5266");
    p(5, 4, 3, 2, "#5a6380");
    p(7, 8, 10, 9, "#c9b39b");
    p(7, 8, 2, 9, "#8a7663");
    p(15, 9, 2, 8, "#937d68");
    p(9, 8, 8, 1, "#665648");
    p(8, 10, 3, 2, "#241c1c");
    p(13, 10, 3, 2, "#241c1c");
    p(9, 10, 1, 1, "#dcd4c4");
    p(14, 10, 1, 1, "#dcd4c4");
    p(11, 11, 2, 3, "#a58a72");
    p(11, 14, 2, 1, "#8a705c");
    p(10, 15, 4, 1, "#6e5044");
    p(11, 16, 2, 1, "#6e5044");
    p(10, 17, 4, 2, "#2a1d18");
    p(11, 18, 2, 1, PAL.brass);
    p(2, 16, 5, 7, PAL.brassLo);
    p(3, 17, 3, 5, PAL.amber);
    p(4, 18, 1, 2, PAL.amberPale);
    p(2, 16, 5, 1, PAL.brass);
    p(3, 15, 3, 1, PAL.brassLo);
    p(17, 18, 5, 5, "#5a3f2e");
    p(18, 19, 4, 4, PAL.paper);
    p(19, 20, 1, 2, "#5a4a3c");
    p(17, 18, 5, 1, "#8a6a4f");
    if (variant === "damaged") {
      p(2, 21, 3, 3, "#3d4250");
      p(7, 22, 2, 2, "#2f3340");
      p(13, 22, 2, 2, "#3d4250");
      p(18, 21, 3, 3, "#2f3340");
      p(15, 16, 1, 4, PAL.brass);
      p(16, 17, 1, 2, PAL.brassHi);
      p(14, 15, 1, 5, "#3d4352");
      p(1, 19, 2, 3, "#17141d");
      p(20, 20, 2, 2, "#17141d");
      p(8, 4, 1, 3, "#171a24");
      p(14, 12, 1, 2, "#6e5044");
      p(4, 12, 1, 3, "#3a3340");
    }
    portraitCache.set(key, cv);
    return cv;
  }

  // client/src/render/assetAtlas.ts
  var SHEET_KEYS = ["tiles", "inspector", "marta", "monster", "ghost_user", "ghost_monster"];
  var SLOT_KEYS = [
    "inspector_ch1",
    "inspector_damaged",
    "inspector_monster",
    "marta_stand",
    "guard_shell",
    "portrait_marta_initial",
    "portrait_marta_cracked",
    "portrait_marta_fused",
    "portrait_inspector_hood",
    "portrait_inspector_ch1",
    "tile_cobble",
    "tile_dirt",
    "tile_wood_floor",
    "tile_wall_stone",
    "tile_bookshelf",
    "tile_floor_stone",
    "tile_grass",
    "obj_bakery",
    "obj_guardhouse",
    "obj_gate_arch",
    "obj_cart",
    "obj_cabinet",
    "obj_puddle",
    "obj_desk",
    "obj_desk_open",
    "obj_lever_up",
    "obj_lever_down",
    "obj_frame",
    "obj_roster",
    "obj_relief_sign",
    "obj_relief_sign_inverted",
    "obj_bell_tower_bell",
    "obj_bell_rope",
    "obj_bar_door",
    "inspector_ch1_nolantern",
    "obj_ch2_confessional",
    "obj_ch2_storage",
    "obj_ch2_storage_small",
    "obj_ch2_pillar",
    "obj_ch2_pillar_b",
    "obj_ch2_pillar_c",
    "obj_ch2_pillar_d",
    "obj_ch2_pillar_e",
    "obj_ch2_clue_d",
    "obj_ch2_clue_e",
    "obj_ch2_clue_f",
    "obj_ch2_marta_note",
    "obj_ch2_gate_closed",
    "obj_ch2_gate_open",
    "obj_ch2_floor_seal",
    "obj_ch2_floor_crack",
    "obj_ch2_sconce",
    "obj_ch2_rope_coil",
    "obj_ch2_wax_drips",
    "obj_ch2_brazier",
    "obj_ch2_cracked_crate",
    "obj_ch2_wall_stain",
    "obj_ch2_wall_stain_b",
    "obj_ch2_ringer_relic",
    "obj_ch1_ruined_wall",
    "obj_ch1_guard_carpet",
    "obj_ch1_guard_papers",
    "obj_ch1_guard_chair",
    "obj_ch1_guard_map",
    "obj_ch1_guard_sconce",
    "obj_ch2_floor_carpet",
    "obj_ch2_floor_carpet_b",
    "obj_ch2_floor_grate",
    "obj_ch2_floor_rubble_a",
    "obj_ch2_floor_rubble_b",
    "walk_inspector_ch1",
    "walk_inspector_ch1_nolantern",
    "walk_inspector_damaged",
    "walk_guard_shell",
    "npc_thomas",
    "npc_agnes",
    "npc_well_villager",
    "npc_eaves_dweller",
    "portrait_thomas",
    "portrait_agnes",
    "obj_trace_claw",
    "obj_trace_drag",
    "obj_trace_log",
    "obj_trace_helmet",
    "obj_prop_sack",
    "obj_prop_cask",
    "bg_title_ch1"
  ];
  var ATLAS_KEYS = [...SLOT_KEYS, ...SHEET_KEYS];
  var DEFAULT_SLOT_IMAGES = {
    inspector_ch1: "characters/inspector_ch1.png",
    inspector_damaged: "characters/inspector_damaged.png",
    inspector_monster: "characters/inspector_monster.png",
    marta_stand: "characters/marta_stand.png",
    guard_shell: "characters/guard_shell.png",
    portrait_marta_initial: "portraits/marta_initial.png",
    portrait_marta_cracked: "portraits/marta_cracked.png",
    portrait_marta_fused: "portraits/marta_fused.png",
    portrait_inspector_hood: "portraits/inspector_hood.png",
    portrait_inspector_ch1: "portraits/inspector_ch1.png",
    tile_cobble: "tiles/cobble.png",
    tile_dirt: "tiles/dirt.png",
    tile_wood_floor: "tiles/wood_floor.png",
    tile_wall_stone: "tiles/wall_stone.png",
    tile_bookshelf: "tiles/bookshelf.png",
    tile_floor_stone: "tiles/floor_stone.png",
    tile_grass: "tiles/grass.png",
    obj_bakery: "objects/bakery.png",
    obj_guardhouse: "objects/guardhouse.png",
    obj_gate_arch: "objects/gate_arch.png",
    obj_cart: "objects/cart.png",
    obj_cabinet: "objects/cabinet.png",
    obj_puddle: "objects/puddle.png",
    obj_desk: "objects/desk.png",
    obj_desk_open: "objects/desk_open.png",
    obj_lever_up: "objects/lever_up.png",
    obj_lever_down: "objects/lever_down.png",
    obj_frame: "objects/frame.png",
    obj_roster: "objects/roster.png",
    obj_relief_sign: "objects/relief_sign.png",
    obj_relief_sign_inverted: "objects/relief_sign_inverted.png",
    obj_bell_tower_bell: "objects/bell_tower_bell.png",
    obj_bell_rope: "objects/bell_rope.png",
    obj_bar_door: "objects/bar_door.png",
    inspector_ch1_nolantern: "characters/inspector_ch1_nolantern.png",
    obj_ch2_confessional: "objects/ch2_confessional.png",
    obj_ch2_storage: "objects/ch2_storage.png",
    obj_ch2_storage_small: "objects/ch2_storage_small.png",
    obj_ch2_pillar: "objects/ch2_pillar.png",
    obj_ch2_pillar_b: "objects/ch2_pillar_b.png",
    obj_ch2_pillar_c: "objects/ch2_pillar_c.png",
    obj_ch2_pillar_d: "objects/ch2_pillar_d.png",
    obj_ch2_pillar_e: "objects/ch2_pillar_e.png",
    obj_ch2_clue_d: "objects/ch2_clue_d.png",
    obj_ch2_clue_e: "objects/ch2_clue_e.png",
    obj_ch2_clue_f: "objects/ch2_clue_f.png",
    obj_ch2_marta_note: "objects/ch2_marta_note.png",
    obj_ch2_gate_closed: "objects/ch2_gate_closed.png",
    obj_ch2_gate_open: "objects/ch2_gate_open.png",
    obj_ch2_floor_seal: "objects/ch2_floor_seal.png",
    obj_ch2_floor_crack: "objects/ch2_floor_crack.png",
    obj_ch2_sconce: "objects/ch2_sconce.png",
    obj_ch2_rope_coil: "objects/ch2_rope_coil.png",
    obj_ch2_wax_drips: "objects/ch2_wax_drips.png",
    obj_ch2_brazier: "objects/ch2_brazier.png",
    obj_ch2_cracked_crate: "objects/ch2_cracked_crate.png",
    obj_ch2_wall_stain: "objects/ch2_wall_stain.png",
    obj_ch2_wall_stain_b: "objects/ch2_wall_stain_b.png",
    obj_ch2_ringer_relic: "objects/ch2_ringer_relic.png",
    obj_ch1_ruined_wall: "objects/ch1_ruined_wall.png",
    obj_ch1_guard_carpet: "objects/ch1_guard_carpet.png",
    obj_ch1_guard_papers: "objects/ch1_guard_papers.png",
    obj_ch1_guard_chair: "objects/ch1_guard_chair.png",
    obj_ch1_guard_map: "objects/ch1_guard_map.png",
    obj_ch1_guard_sconce: "objects/ch1_guard_sconce.png",
    obj_ch2_floor_carpet: "objects/ch2_floor_carpet.png",
    obj_ch2_floor_carpet_b: "objects/ch2_floor_carpet_b.png",
    obj_ch2_floor_grate: "objects/ch2_floor_grate.png",
    obj_ch2_floor_rubble_a: "objects/ch2_floor_rubble_a.png",
    obj_ch2_floor_rubble_b: "objects/ch2_floor_rubble_b.png",
    walk_inspector_ch1: "characters/walk_inspector_ch1.png",
    walk_inspector_ch1_nolantern: "characters/walk_inspector_ch1_nolantern.png",
    walk_inspector_damaged: "characters/walk_inspector_damaged.png",
    walk_guard_shell: "characters/walk_guard_shell.png",
    npc_thomas: "characters/npc_thomas.png",
    npc_agnes: "characters/npc_agnes.png",
    npc_well_villager: "characters/npc_well_villager.png",
    npc_eaves_dweller: "characters/npc_eaves_dweller.png",
    portrait_thomas: "portraits/thomas.png",
    portrait_agnes: "portraits/agnes.png",
    obj_trace_claw: "objects/obj_trace_claw.png",
    obj_trace_drag: "objects/obj_trace_drag.png",
    obj_trace_log: "objects/obj_trace_log.png",
    obj_trace_helmet: "objects/obj_trace_helmet.png",
    obj_prop_sack: "objects/prop_sack.png",
    obj_prop_cask: "objects/prop_cask.png",
    bg_title_ch1: "bg/title_ch1.png"
  };
  var DEFAULT_SHEET_IMAGES = {
    tiles: "tiles.png",
    inspector: "inspector.png",
    marta: "marta.png",
    monster: "monster.png",
    ghost_user: "ghost_user.png",
    ghost_monster: "ghost_monster.png"
  };
  function parseHexColor(hex) {
    const h = hex.replace("#", "");
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(full, 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function loadImage(url) {
    return new Promise((resolve) => {
      try {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      } catch {
        resolve(null);
      }
    });
  }
  function emptyStatus() {
    const st = {};
    for (const k of ATLAS_KEYS) st[k] = "builtin";
    return st;
  }
  var CRISP_CHARACTER_KEYS = /* @__PURE__ */ new Set([
    "inspector_ch1",
    "inspector_ch1_nolantern",
    "inspector_damaged",
    "inspector_monster",
    "marta_stand",
    "guard_shell"
  ]);
  function crispDownscaleToCanvas(img, dw, dh) {
    const base = downscaleToCanvas(img, dw, dh);
    const c = base.getContext("2d");
    const srcImg = c.getImageData(0, 0, base.width, base.height);
    const s = srcImg.data;
    const out = new Uint8ClampedArray(s);
    const W = base.width;
    const H = base.height;
    const alphaAt = (x, y) => x < 0 || y < 0 || x >= W || y >= H ? 0 : s[(y * W + x) * 4 + 3];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const a = s[i + 3];
        const a2 = a >= 136 ? 255 : a >= 86 ? 200 : 0;
        if (a2 === 0) {
          out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0;
          continue;
        }
        let br = 0, bg = 0, bb = 0, bw = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const ax = x + ox, ay = y + oy;
            if (ax < 0 || ay < 0 || ax >= W || ay >= H) continue;
            const j = (ay * W + ax) * 4;
            const wa = alphaAt(ax, ay) > 0 ? ox === 0 && oy === 0 ? 4 : ox === 0 || oy === 0 ? 2 : 1 : 0;
            br += s[j] * wa;
            bg += s[j + 1] * wa;
            bb += s[j + 2] * wa;
            bw += wa;
          }
        }
        if (bw === 0) {
          out[i + 3] = 0;
          continue;
        }
        br /= bw;
        bg /= bw;
        bb /= bw;
        let r = s[i], g = s[i + 1], b = s[i + 2];
        r += (r - br) * 1.35;
        g += (g - bg) * 1.35;
        b += (b - bb) * 1.35;
        r = (r - 128) * 1.13 + 128;
        g = (g - 128) * 1.13 + 128;
        b = (b - 128) * 1.13 + 128;
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        r = lum + (r - lum) * 1.14;
        g = lum + (g - lum) * 1.14;
        b = lum + (b - lum) * 1.14;
        out[i] = Math.max(0, Math.min(255, Math.round(r)));
        out[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
        out[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
        out[i + 3] = a2;
      }
    }
    const outCv = document.createElement("canvas");
    outCv.width = W;
    outCv.height = H;
    outCv.getContext("2d").putImageData(new ImageData(out, W, H), 0, 0);
    return outCv;
  }
  function downscaleToCanvas(img, dw, dh, crop) {
    const w = Math.max(1, Math.round(dw));
    const h = Math.max(1, Math.round(dh));
    const u0 = crop?.u0 ?? 0;
    const v0 = crop?.v0 ?? 0;
    const u1 = crop?.u1 ?? 1;
    const v1 = crop?.v1 ?? 1;
    const sx = u0 * img.naturalWidth;
    const sy = v0 * img.naturalHeight;
    const sw = Math.max(1, (u1 - u0) * img.naturalWidth);
    const sh = Math.max(1, (v1 - v0) * img.naturalHeight);
    let curW = Math.min(Math.max(w, Math.round(sw)), Math.max(w * 4, w));
    let curH = Math.min(Math.max(h, Math.round(sh)), Math.max(h * 4, h));
    if (curW < w) curW = w;
    if (curH < h) curH = h;
    let cur = document.createElement("canvas");
    cur.width = curW;
    cur.height = curH;
    let c = cur.getContext("2d");
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(img, sx, sy, sw, sh, 0, 0, curW, curH);
    while (cur.width / 2 >= w && cur.height / 2 >= h) {
      const nw = Math.max(w, Math.round(cur.width / 2));
      const nh = Math.max(h, Math.round(cur.height / 2));
      const nxt = document.createElement("canvas");
      nxt.width = nw;
      nxt.height = nh;
      const nc = nxt.getContext("2d");
      nc.imageSmoothingEnabled = true;
      nc.imageSmoothingQuality = "high";
      nc.drawImage(cur, 0, 0, cur.width, cur.height, 0, 0, nw, nh);
      cur = nxt;
    }
    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const oc = out.getContext("2d");
    oc.imageSmoothingEnabled = true;
    oc.imageSmoothingQuality = "high";
    oc.drawImage(cur, 0, 0, cur.width, cur.height, 0, 0, w, h);
    return out;
  }
  var AssetAtlas = class {
    constructor() {
      __publicField(this, "images", /* @__PURE__ */ new Map());
      __publicField(this, "status", emptyStatus());
      __publicField(this, "resizedCache", /* @__PURE__ */ new Map());
      __publicField(this, "variantCache", /* @__PURE__ */ new Map());
      /** 로드 완료 때마다 증가 — 렌더러의 파생 텍스처 캐시 무효화용 */
      __publicField(this, "revision", 0);
      __publicField(this, "report", { manifestFound: false, loaded: [], missing: [], source: "builtin", notes: [] });
    }
    /** 매니페스트(JSON) + 개별 PNG 슬롯을 비동기 로드. 실패/부재는 전부 조용히 무시하고 내장 드로잉 유지. */
    async loadExternal(manifestUrl = "./assets/manifest.json", defaultBaseUrl = "./assets") {
      const report = { manifestFound: false, loaded: [], missing: [], source: "builtin", notes: [] };
      let manifest = {};
      try {
        const res = await fetch(manifestUrl, { cache: "no-store" });
        if (res.ok) {
          const ct = res.headers.get("content-type") ?? "";
          if (ct.includes("json") || manifestUrl.endsWith(".json")) {
            const text = await res.text();
            try {
              const json = JSON.parse(text);
              if (json && typeof json === "object") {
                manifest = json;
                report.manifestFound = true;
              }
            } catch {
            }
          }
        }
      } catch {
      }
      report.notes.push(report.manifestFound ? `manifest: ${manifestUrl}` : "manifest \uC5C6\uC74C, \uB0B4\uC7A5 \uB4DC\uB85C\uC789 \uC0AC\uC6A9");
      const baseUrl = manifest.baseUrl ?? defaultBaseUrl;
      const declared = manifest.images ?? {};
      const declaredSlots = SLOT_KEYS.filter((k) => !!declared[k]);
      const declaredSheets = SHEET_KEYS.filter((k) => !!declared[k]);
      const legacyMode = report.manifestFound && declaredSheets.length > 0 && declaredSlots.length === 0 && !manifest.slots;
      const requested = [];
      if (!report.manifestFound) {
      } else if (legacyMode) {
        for (const k of SHEET_KEYS) requested.push({ key: k, file: declared[k] ?? DEFAULT_SHEET_IMAGES[k] });
      } else {
        for (const k of SLOT_KEYS) requested.push({ key: k, file: declared[k] ?? DEFAULT_SLOT_IMAGES[k] });
        for (const k of declaredSheets) requested.push({ key: k, file: declared[k] });
      }
      report.notes.push(legacyMode ? "v1 \uC2DC\uD2B8 \uBAA8\uB4DC" : `\uAC1C\uBCC4 PNG \uC2AC\uB86F \uBAA8\uB4DC (${requested.length}\uAC1C)`);
      const manifestAbs = new URL(manifestUrl, document.baseURI);
      const resolvedBase = new URL(baseUrl.endsWith("/") ? baseUrl : baseUrl + "/", manifestAbs).href;
      await Promise.all(
        requested.map(async ({ key, file }) => {
          const url = new URL(file, resolvedBase).href;
          const img = await loadImage(url);
          if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
            this.images.set(key, img);
            this.status[key] = "loaded";
            report.loaded.push(key);
          } else {
            this.status[key] = "missing";
            report.missing.push(key);
          }
        })
      );
      report.source = report.loaded.length === 0 ? "builtin" : report.missing.length === 0 ? "external" : "partial";
      this.report = report;
      this.revision += 1;
      return report;
    }
    /** 해당 슬롯/시트가 외부 PNG 로 로드됐는가 */
    has(key) {
      return this.images.has(key);
    }
    image(key) {
      return this.images.get(key) ?? null;
    }
    /** 월드 논리 픽셀 크기(w×h)로 고품질 축소한 캔버스(캐시). 없으면 null. */
    resized(key, w, h) {
      const img = this.images.get(key);
      if (!img) return null;
      const crisp = CRISP_CHARACTER_KEYS.has(key);
      const ck = `${crisp ? "crisp:" : ""}${key}@${w}x${h}`;
      let cv = this.resizedCache.get(ck);
      if (!cv) {
        cv = crisp ? crispDownscaleToCanvas(img, w, h) : downscaleToCanvas(img, w, h);
        this.resizedCache.set(ck, cv);
      }
      return cv;
    }
    /** 원본 텍스처의 일부(u0..u1, v0..v1 정규화)를 w×h 로 잘라 축소한 캔버스(캐시). */
    cropResized(key, w, h, u0, v0, u1, v1) {
      const img = this.images.get(key);
      if (!img) return null;
      const ck = `${key}#${w}x${h}@${u0.toFixed(3)},${v0.toFixed(3)},${u1.toFixed(3)},${v1.toFixed(3)}`;
      let cv = this.resizedCache.get(ck);
      if (!cv) {
        cv = downscaleToCanvas(img, w, h, { u0, v0, u1, v1 });
        this.resizedCache.set(ck, cv);
      }
      return cv;
    }
    /** 리사이즈 + 색조/음영 변형 캔버스(캐시). 예: 뒤돌아선 방향 어둡게, 길/흙길 색 변형. */
    variant(key, w, h, opts) {
      const base = this.resized(key, w, h);
      if (!base) return null;
      const ck = `${key}@${w}x${h}|${opts.tint ?? ""}|${opts.tintAlpha ?? 0}|${opts.shade ?? 0}`;
      let cv = this.variantCache.get(ck);
      if (!cv) {
        cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const c = cv.getContext("2d");
        c.imageSmoothingEnabled = false;
        c.drawImage(base, 0, 0);
        c.globalCompositeOperation = "source-atop";
        if (opts.tint && (opts.tintAlpha ?? 1) > 0) {
          c.globalAlpha = Math.min(1, opts.tintAlpha ?? 1);
          c.fillStyle = opts.tint;
          c.fillRect(0, 0, w, h);
          c.globalAlpha = 1;
        }
        if (opts.shade && opts.shade > 0) {
          c.globalAlpha = Math.min(1, opts.shade);
          c.fillStyle = "#05060b";
          c.fillRect(0, 0, w, h);
          c.globalAlpha = 1;
        }
        c.globalCompositeOperation = "source-over";
        this.variantCache.set(ck, cv);
      }
      return cv;
    }
    /**
     * 밝기·대비·음영·외곽선을 합성한 캐릭터/소품용 변형 캔버스(캐시).
     * 어두운 돌바닥·안개 속에서도 1px 외곽선과 밝기 대비로 실루엣이 또렷하게 읽히게 한다.
     */
    outlined(key, w, h, opts = {}) {
      const base = this.resized(key, w, h);
      if (!base) return null;
      const brighten = opts.brighten ?? 1;
      const contrast = opts.contrast ?? 1;
      const ck = `outline:${key}@${w}x${h}|${opts.tint ?? ""}|${opts.tintAlpha ?? 0}|${opts.shade ?? 0}|${brighten}|${contrast}`;
      let cv = this.variantCache.get(ck);
      if (!cv) {
        cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const c = cv.getContext("2d");
        c.imageSmoothingEnabled = false;
        const sil = this.silhouette(key, w, h, "#111014");
        if (sil) {
          for (const [ox, oy] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1]
          ]) {
            c.drawImage(sil, ox, oy);
          }
        }
        c.save();
        if (brighten !== 1 || contrast !== 1) {
          c.filter = `brightness(${brighten}) contrast(${contrast}) saturate(1.08)`;
        }
        c.drawImage(base, 0, 0);
        c.restore();
        c.globalCompositeOperation = "source-atop";
        if (opts.tint && (opts.tintAlpha ?? 1) > 0) {
          c.globalAlpha = Math.min(1, opts.tintAlpha ?? 1);
          c.fillStyle = opts.tint;
          c.fillRect(0, 0, w, h);
          c.globalAlpha = 1;
        }
        if (opts.shade && opts.shade > 0) {
          c.globalAlpha = Math.min(1, opts.shade);
          c.fillStyle = "#05060b";
          c.fillRect(0, 0, w, h);
          c.globalAlpha = 1;
        }
        c.globalCompositeOperation = "source-over";
        this.variantCache.set(ck, cv);
      }
      return cv;
    }
    /** 걷기 시트(5열×4행) — 방향·프레임별 네이티브 픽셀 셀 크기. 없으면 null. */
    walkCell(key) {
      const img = this.images.get(key);
      if (!img) return null;
      return { cw: Math.floor(img.naturalWidth / 5), ch: Math.floor(img.naturalHeight / 4) };
    }
    /** 걷기 시트의 (row, col) 셀을 (dx, dy) 에 1:1 로 그린다(리샘플 없음, 픽셀 선명 유지). */
    drawWalkCell(ctx, key, row, col, dx, dy) {
      const img = this.images.get(key);
      if (!img) return false;
      const cw = Math.floor(img.naturalWidth / 5);
      const ch = Math.floor(img.naturalHeight / 4);
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, col * cw, row * ch, cw, ch, Math.round(dx), Math.round(dy), cw, ch);
      ctx.imageSmoothingEnabled = prev;
      return true;
    }
    /** 단색 실루엣 캔버스(환영·물웅덩이 반사용, 캐시). */
    silhouette(key, w, h, color) {
      const base = this.resized(key, w, h);
      if (!base) return null;
      const ck = `${key}@${w}x${h}|sil:${color}`;
      let cv = this.variantCache.get(ck);
      if (!cv) {
        cv = document.createElement("canvas");
        cv.width = w;
        cv.height = h;
        const c = cv.getContext("2d");
        c.imageSmoothingEnabled = false;
        c.drawImage(base, 0, 0);
        c.globalCompositeOperation = "source-in";
        c.fillStyle = color;
        c.fillRect(0, 0, w, h);
        c.globalCompositeOperation = "source-over";
        this.variantCache.set(ck, cv);
      }
      return cv;
    }
    /**
     * 환영 실루엣 — 안티에일리어싱으로 뭉개진 외곽을 하드 픽셀 엣지로 굽고,
     * 원본 명암을 살려 망토·후드·랜턴 윤곽이 또렷하게 읽히는 얇은 림라이트를 입힌다.
     * 전체 투명도는 그리는 쪽(WorldRenderer)이 규격 alpha(유저 0.25~0.40 · 괴물 0.12~0.22)로 강제한다.
     */
    ghostSilhouette(key, w, h, opts) {
      const base = this.resized(key, w, h);
      if (!base) return null;
      const thr = opts.threshold ?? 110;
      const ck = `ghost:${key}@${w}x${h}|${opts.base}|${opts.dark}|${opts.rim}|${thr}`;
      let cv = this.variantCache.get(ck);
      if (!cv) {
        const src = base.getContext("2d").getImageData(0, 0, w, h).data;
        const [br, bg, bb] = parseHexColor(opts.base);
        const [dr, dg, db] = parseHexColor(opts.dark);
        const [rr, rg, rb] = parseHexColor(opts.rim);
        const out = document.createElement("canvas");
        out.width = w;
        out.height = h;
        const oc = out.getContext("2d");
        const img = oc.createImageData(w, h);
        const dst = img.data;
        const solid = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? true : src[(y * w + x) * 4 + 3] >= thr;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            if (src[i + 3] < thr) continue;
            const lum = (src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114) / 255;
            const t = Math.min(1, Math.max(0, (lum - 0.06) / 0.5));
            let cr = dr + (br - dr) * (0.28 + 0.72 * t);
            let cg = dg + (bg - dg) * (0.28 + 0.72 * t);
            let cb = db + (bb - db) * (0.28 + 0.72 * t);
            const topOrLeft = !solid(x, y - 1) || !solid(x - 1, y);
            const edge = topOrLeft || !solid(x + 1, y) || !solid(x, y + 1);
            if (edge) {
              const m = topOrLeft ? 0.92 : 0.68;
              cr += (rr - cr) * m;
              cg += (rg - cg) * m;
              cb += (rb - cb) * m;
            }
            dst[i] = Math.round(cr);
            dst[i + 1] = Math.round(cg);
            dst[i + 2] = Math.round(cb);
            dst[i + 3] = 255;
          }
        }
        oc.putImageData(img, 0, 0);
        cv = out;
        this.variantCache.set(ck, cv);
      }
      return cv;
    }
    /** 원본 이미지의 종횡비(가로/세로). 없으면 0. */
    aspect(key) {
      const img = this.images.get(key);
      return img ? img.naturalWidth / img.naturalHeight : 0;
    }
    /**
     * 구형 시트의 셀(col,row)을 (dx,dy) 에 그린다. 시트가 없으면 false 를 반환해 호출자가 내장 드로잉으로 폴백.
     */
    cell(ctx, key, col, row, cellW, cellH, dx, dy, dw = cellW, dh = cellH) {
      const img = this.images.get(key);
      if (!img) return false;
      const sx = col * cellW;
      const sy = row * cellH;
      if (sx + cellW > img.naturalWidth || sy + cellH > img.naturalHeight) return false;
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, sx, sy, cellW, cellH, Math.round(dx), Math.round(dy), dw, dh);
      ctx.imageSmoothingEnabled = prev;
      return true;
    }
    /** 로드 상태(디버그/검증 API) */
    debugInfo() {
      const slotStatus = {};
      for (const k of SLOT_KEYS) slotStatus[k] = this.status[k];
      const sheetStatus = {};
      for (const k of SHEET_KEYS) sheetStatus[k] = this.status[k];
      const sizes = {};
      for (const [k, img] of this.images) sizes[k] = [img.naturalWidth, img.naturalHeight];
      return {
        source: this.report.source,
        manifestFound: this.report.manifestFound,
        loaded: this.report.loaded,
        missing: this.report.missing,
        status: { ...this.status },
        slotStatus,
        sheetStatus,
        sizes,
        notes: this.report.notes
      };
    }
  };

  // client/src/render/worldRenderer.ts
  var TILE_TEX = {
    [0 /* Grass */]: { key: "tile_grass", master: 56, shade: 0.1 },
    [8 /* Moss */]: { key: "tile_grass", master: 56, shade: 0.26 },
    [1 /* Cobble */]: { key: "tile_cobble", master: 56 },
    [2 /* Road */]: { key: "tile_cobble", master: 56, tint: "#c99a62", tintAlpha: 0.16, shade: 0.05 },
    [4 /* Puddle */]: { key: "tile_cobble", master: 56, tint: "#2a3d50", tintAlpha: 0.3, shade: 0.3 },
    [7 /* Dirt */]: { key: "tile_dirt", master: 52, shade: 0.08 },
    [3 /* Mud */]: { key: "tile_dirt", master: 52, shade: 0.26 },
    [5 /* WallStone */]: { key: "tile_wall_stone", master: 64 },
    [6 /* FloorStone */]: { key: "tile_floor_stone", master: 48, shade: 0.06 },
    [9 /* WoodFloor */]: { key: "tile_wood_floor", master: 56, shade: 0.06 }
  };
  var TILE_OFFSETS = [
    [0, 0],
    [0.55, 0.2],
    [0.2, 0.55],
    [0.6, 0.6]
  ];
  var CHAR_H = {
    inspector: 34,
    inspectorMonster: 36,
    marta: 32,
    monster: 38
  };
  var GATE = {
    cx: 448,
    width: 79,
    /** 성벽 앞면 상향(51px)에 맞춰 아치 문틀도 세로로 키웠다(82 → 94) — 성벽 총안(470)보다 24px 높게 솟는다 */
    height: 94,
    /** 아치 밑동(문지방 상단) — 월드 y (불변) */
    bottom: 540,
    /** 홍예가 수직 기둥과 만나는 높이 — 키운 높이에 비례해 위로 */
    spring: 492,
    /** 개구부 홍예 꼭대기 */
    apex: 474,
    /** 개구부 반폭 (성문 충돌 개구부 435..461과 정확히 일치하도록 유지) */
    halfW: 13,
    /** 앞 돌턱의 바닥 경계 — 이 아래로 아치 연출(그림자·물안개)이 번지지 않는다 */
    thresholdBottom: 550
  };
  function applyTint(src, tint, tintAlpha = 1, shade = 0) {
    if (!tint && !shade) return src;
    const cv = makeCanvas(src.width, src.height);
    const c = cv.getContext("2d");
    c.imageSmoothingEnabled = false;
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = "source-atop";
    if (tint) {
      c.globalAlpha = Math.min(1, tintAlpha);
      c.fillStyle = tint;
      c.fillRect(0, 0, src.width, src.height);
      c.globalAlpha = 1;
    }
    if (shade > 0) {
      c.globalAlpha = Math.min(1, shade);
      c.fillStyle = "#05060b";
      c.fillRect(0, 0, src.width, src.height);
      c.globalAlpha = 1;
    }
    c.globalCompositeOperation = "source-over";
    return cv;
  }
  var DOOR_CUTSCENE = {
    ch1: {
      opening: { x: 146, y: 150, w: 28, h: 40 },
      jambW: 15,
      lintelH: 22,
      frameExtra: 5,
      focus: { x: 160, y: 150 }
    },
    ch2: {
      opening: { x: 672, y: 102, w: 32, h: 32 },
      jambW: 15,
      lintelH: 22,
      frameExtra: 5,
      focus: { x: 688, y: 112 }
    }
  };
  var DIR_INDEX = { down: 0, left: 1, right: 2, up: 3 };
  var MARTA_INDEX = { initial: 0, cracked: 1, fused: 2 };
  var WALK_ROW = { down: 0, left: 1, right: 2, up: 3 };
  var GUARD_VISOR_SLIT = {
    down: [
      [13, 18, 25],
      [13, 18, 25],
      [13, 18, 25],
      [13, 18, 25],
      [13, 19, 25]
    ],
    left: [
      [13, 18, 21],
      [13, 19, 22],
      [13, 18, 21],
      [13, 17, 22],
      [13, 18, 21]
    ],
    right: [
      [13, 26, 29],
      [13, 27, 29],
      [13, 26, 29],
      [13, 25, 30],
      [13, 27, 30]
    ]
  };
  var CHAR_SHEET_FOR = {
    inspector_ch1: "walk_inspector_ch1",
    inspector_ch1_nolantern: "walk_inspector_ch1_nolantern",
    inspector_damaged: "walk_inspector_damaged",
    guard_shell: "walk_guard_shell"
  };
  var LANTERN_ANCHOR = {
    down: { x: 0.24, y: 0.46 },
    left: { x: 0.26, y: 0.56 },
    right: { x: 0.74, y: 0.56 },
    up: { x: 0.78, y: 0.56 }
  };
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function hash1d(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }
  function noise1d(t, seed) {
    const i = Math.floor(t);
    const f = t - i;
    const a = hash1d(i + seed * 17.3);
    const b = hash1d(i + 1 + seed * 17.3);
    const u = f * f * f * (f * (f * 6 - 15) + 10);
    return (a + (b - a) * u) * 2 - 1;
  }
  function smoothFlickerWave(time, seed) {
    const t = time + seed * 3.17;
    const multi = 0.5 * Math.sin(t * 1.7) + 0.3 * Math.sin(t * 3.9) + 0.2 * Math.sin(t * 7.3);
    const drift = noise1d(t * 0.42, seed) * 0.62 + noise1d(t * 1.05, seed + 7.3) * 0.38;
    return clamp(multi * 0.72 + drift * 0.38, -1, 1);
  }
  function easeFlicker(time, seed, amount) {
    return 1 + smoothFlickerWave(time, seed) * 0.085 * amount;
  }
  var _WorldRenderer = class _WorldRenderer {
    constructor(canvas) {
      __publicField(this, "canvas");
      __publicField(this, "ctx");
      /** 플러그형 외부 PNG 아틀라스(없으면 내장 픽셀 시트로 폴백) */
      __publicField(this, "assets", new AssetAtlas());
      __publicField(this, "lightCanvas");
      __publicField(this, "lightCtx");
      __publicField(this, "atlas", new TileAtlas());
      __publicField(this, "cam", { x: 0, y: 0 });
      __publicField(this, "lagReflection", { x: 0, y: 0, init: false });
      /** 검증용 렌더 상태 — 벽면 힌트가 랜턴에 비쳐 보이는지 / 괴물 투구 슬릿 잔광이 발광 레이어에 그려지는지(뒷모습 up 이면 꺼짐) */
      __publicField(this, "hintWallLit", false);
      __publicField(this, "monsterEyesVisible", false);
      /** 2026-12-26 복구: 물웅덩이 반사상은 이전 버전의 또렷한 거울 반사(지연 0초)로 되돌렸다 — 호환용 필드 */
      __publicField(this, "puddleLagDelay", 0);
      /** 물웅덩이 반사상 검증 정보 — 이번 프레임에 거울 반사상이 그려졌는지 */
      __publicField(this, "puddleReflectionInfo", {
        active: false,
        lagSeconds: 0,
        sampleAge: 0,
        sampleX: 0,
        sampleY: 0,
        curX: 0,
        curY: 0,
        sampleDir: "down",
        curDir: "down",
        faceBlurred: false,
        historyCount: 0
      });
      /** 제2장 진입 첫 프레임 모자 그림자가 이번 프레임 그려졌는지 */
      __publicField(this, "ch2HatShadowActive", false);
      /** 제2장: 종소리 2초 필터 OFF 왜곡 오버레이가 이번 프레임에 그려졌는지 */
      __publicField(this, "filterFxActive", false);
      /** 검증용: 이번 프레임 물웅덩이 반사 왜곡 진폭(px) — 1장 '장부를 펼친다' 초반 소폭 상승 확인 */
      __publicField(this, "ledgerPuddleAmp", 0);
      /** 검증용: 이번 프레임 필터 왜곡 강조 배율 — 1장 '장부를 펼친다' 초반 1.15 */
      __publicField(this, "filterDistortionBoost", 1);
      /** 제2장: 스크립트 환영 제거됨 — 호환용 필드, 항상 false */
      __publicField(this, "ch2PhantomActive", false);
      /** 제1장 v4: 구역별 안개 톤(야외=차고 습한 푸른 안개 / 실내=답답한 따뜻한 먼지 기운) — 검증용 */
      __publicField(this, "fogTone", "outdoor_cold_blue");
      /** 제1장 v4: 이번 프레임에 그린 신규 NPC 스프라이트 상태(숨쉬기 idle 포함) — 검증용 */
      __publicField(this, "lastNpcSprites", []);
      /** 제1장 v4: 이번 프레임 랜턴 점멸 적용치(0..1) — 검증용 */
      __publicField(this, "lanternFlickerApplied", 0);
      /** 제1장 v4: 이번 프레임 어둠 실루엣/쾅 그림자 적용 여부 — 검증용 */
      __publicField(this, "scareSilActive", false);
      __publicField(this, "scareShadowActive", false);
      /** 검증용: 마지막으로 그린 감찰관 스프라이트 상태(방향·프레임·반전·바운스·스웨이) */
      __publicField(this, "lastPlayerSprite", null);
      /** 검증용: 마지막으로 그린 경비 껍질 스프라이트 상태(방향·프레임·바운스·지연) */
      __publicField(this, "lastMonsterSprite", null);
      /** 검증용: 이번 프레임에 그린 제2장 거대 종(종틀) 상태 — 박스·그려진 크기·흔들림 각도·먼지 수 */
      __publicField(this, "lastBell", null);
      /** 마을(제1장) 정적 디테일 레이어 — 습기·균열·이끼·젖은 자갈 광택·벽면/바닥 톤 분리(최초 1회 생성) */
      __publicField(this, "villageDetail", null);
      __publicField(this, "villageDetailBuilt", false);
      /** 남문 좌우 석조 성벽 정적 레이어(최초 1회 생성 후 캐시) */
      __publicField(this, "southWallCanvas", null);
      __publicField(this, "southWallCanvasW", -1);
      /** 제2장 지하 입구 남쪽 석조 벽체 정적 레이어(최초 1회 생성 후 캐시) */
      __publicField(this, "ch2EntranceWallCanvas", null);
      __publicField(this, "assetsRequestPromise", null);
      /** 타일 enum 별 16×16 텍스처 변형 4종 캐시(assets.revision 이 바뀌면 재생성) */
      __publicField(this, "tileTex", new Array(10).fill(null));
      __publicField(this, "tileTexRev", -1);
      /** 제2장 필터 OFF 반전 표지 캐시 — 원본 PNG는 그대로 두고, 발광 없는 말라붙은 암적색으로 눌러 구운 캔버스(assets.revision·크기별) */
      __publicField(this, "reliefSignTintCache", /* @__PURE__ */ new Map());
      /** 컷신 카메라 — 플레이어 대신 문 위치(focus)를 화면 중앙에 둔다. 컷신이 끝나면 updateCamera 가 부르듯 자연스럽게 복귀한다. */
      /** 카메라 추가 상승 오프셋(px) — 종줄 당김 순간 레버 벽이 보이도록 main 이 부드럽게 올렸다 내린다 */
      __publicField(this, "cameraPanY", 0);
      /** 이번 프레임 레버 벽 긁힘 자국 알파(검증용) — 흰 긁힘 자국 완전 제거로 항상 0 */
      __publicField(this, "ch2ScratchAlphaApplied", 0);
      /** 성문 아치 통과 중(플레이어가 아치 개구부 안) 여부 */
      __publicField(this, "gatePlayerInside", false);
      /** 보조 캐릭터 접지·반사용 캐시 */
      __publicField(this, "martaPixelCache", /* @__PURE__ */ new Map());
      /** 제1장 v4 신규 NPC 스프라이트 캐시(key = slot) */
      __publicField(this, "npcPixelCache", /* @__PURE__ */ new Map());
      __publicField(this, "reflectionScratch", null);
      /** 물웅덩이 표면 효과(잔물결·물빛 띠·광원 반사)를 PNG 알파 마스크 안쪽에만 합성하기 위한 임시 레이어 */
      __publicField(this, "puddleFxScratch", null);
      __publicField(this, "reflectionToneCache", /* @__PURE__ */ new Map());
      this.canvas = canvas;
      this.canvas.width = VIEW_W;
      this.canvas.height = VIEW_H;
      const ctx = canvas.getContext("2d", { alpha: false });
      if (!ctx) throw new Error("world 2d context unavailable");
      this.ctx = ctx;
      this.ctx.imageSmoothingEnabled = false;
      this.lightCanvas = makeCanvas(VIEW_W, VIEW_H);
      this.lightCtx = this.lightCanvas.getContext("2d");
      this.lightCtx.imageSmoothingEnabled = false;
    }
    /** 개별 PNG 슬롯/아틀라스 비동기 로드 시작(부재 시 내장 드로잉 유지, 에러 없음) */
    loadExternalAssets(manifestUrl = "./assets/manifest.json", baseUrl = "./assets") {
      if (!this.assetsRequestPromise) {
        this.assetsRequestPromise = this.assets.loadExternal(manifestUrl, baseUrl);
      }
      return this.assetsRequestPromise;
    }
    /** 기본 로드 완료를 기다리는 Promise(검증·디버그용) */
    whenAssetsReady() {
      return this.assetsRequestPromise ?? Promise.resolve(this.assets.report);
    }
    get camera() {
      return this.cam;
    }
    updateCutsceneCamera(dt, focus, map, snap = false) {
      const maxX = Math.max(0, map.widthPx - VIEW_W);
      const maxY = Math.max(0, map.heightPx - VIEW_H);
      const tx = clamp(focus.x - VIEW_W / 2, 0, maxX);
      const minY = map.id === "village" ? 0 : -40;
      const ty = clamp(focus.y - VIEW_H / 2 - 8, minY, maxY);
      if (snap) {
        this.cam.x = tx;
        this.cam.y = ty;
      } else {
        const k = 1 - Math.exp(-dt * 9);
        this.cam.x += (tx - this.cam.x) * k;
        this.cam.y += (ty - this.cam.y) * k;
      }
    }
    updateCamera(dt, player, map, snap = false) {
      const maxX = Math.max(0, map.widthPx - VIEW_W);
      const maxY = Math.max(0, map.heightPx - VIEW_H);
      const tx = clamp(player.x - VIEW_W / 2, 0, maxX);
      const minY = map.id === "village" ? 0 : -40;
      const ty = clamp(player.y - VIEW_H / 2 - 8 - this.cameraPanY, minY, maxY);
      if (snap) {
        this.cam.x = tx;
        this.cam.y = ty;
      } else {
        const k = 1 - Math.exp(-dt * 7.5);
        this.cam.x += (tx - this.cam.x) * k;
        this.cam.y += (ty - this.cam.y) * k;
      }
    }
    snapCamera(player, map) {
      this.updateCamera(0, player, map, true);
    }
    render(rs) {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = "#08090d";
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const camX = Math.round(this.cam.x) + Math.round(rs.shakeX ?? 0);
      const camY = Math.round(this.cam.y) + Math.round(rs.shakeY ?? 0);
      this.ch2PhantomActive = false;
      this.fogTone = rs.mapId === "village" ? "outdoor_cold_blue" : "indoor_warm_dust";
      this.lastNpcSprites = [];
      this.scareSilActive = false;
      this.scareShadowActive = false;
      this.ch2HatShadowActive = false;
      this.lanternFlickerApplied = clamp(rs.lanternFlicker ?? 0, 0, 1);
      this.ch2ScratchAlphaApplied = 0;
      this.gatePlayerInside = rs.mapId === "village" && rs.player.x > 420 && rs.player.x < 476 && rs.player.y > 462 && rs.player.y < 545;
      ctx.save();
      ctx.translate(-camX, -camY);
      this.drawGround(ctx, rs, camX, camY);
      drawGroundDecals(ctx, rs.time, rs.mapId);
      if (rs.mapId === "village") {
        this.ensureVillageDetail(rs.map);
        this.drawVillageGroundDetail(ctx, camX, camY);
        this.drawVillageWetGlints(ctx, rs, camX, camY);
        this.drawGateRecess(ctx, rs);
      }
      this.ledgerPuddleAmp = 0;
      if (rs.mapId === "village") this.drawPuddle(ctx, rs);
      else if (rs.mapId === "belltower" && rs.scene.puddles) {
        for (const pd of rs.scene.puddles) this.drawPuddleArea(ctx, rs, pd);
      }
      this.drawGroundShadows(ctx, rs);
      if (rs.mapId === "belltower" && rs.monster.active) this.drawMonsterTrail(ctx, rs);
      const drawables = [];
      if (rs.mapId === "village") {
        drawables.push({
          y: SOUTH_WALL.baseY,
          fn: () => this.drawSouthWall(ctx, rs)
        });
      }
      if (rs.mapId === "belltower") {
        drawables.push({
          y: CH2_ENTRANCE_WALL.baseY - 0.5,
          fn: () => this.drawCh2EntranceWall(ctx, rs)
        });
      }
      if (rs.mapId === "village" && this.assets.has("obj_gate_arch")) {
        drawables.push({
          y: GATE.bottom,
          fn: () => this.drawGateArch(ctx)
        });
      }
      if (rs.mapId === "village") {
        drawables.push({
          y: GATE.thresholdBottom,
          fn: () => this.drawGateThresholdFront(ctx, rs)
        });
      }
      for (const b of rs.scene.buildings) {
        const sortY = b.y + b.h;
        if (b.kind === "marta" && this.assets.has("obj_bakery")) {
          drawables.push({
            y: sortY,
            fn: () => {
              this.drawObject(ctx, "obj_bakery", b.x + b.w / 2, b.y + b.h + 2, 182);
              this.drawBuildingFrontOverlay(ctx, b);
            }
          });
        } else if (b.kind === "guardhouse" && this.assets.has("obj_guardhouse")) {
          drawables.push({
            y: sortY,
            fn: () => {
              this.drawObject(ctx, "obj_guardhouse", b.x + b.w / 2, b.y + b.h + 2, 202);
              this.drawBuildingFrontOverlay(ctx, b);
            }
          });
        } else {
          drawables.push({ y: sortY, fn: () => drawBuildingOutlined(ctx, b) });
        }
      }
      const propState = {
        levers: rs.story.levers,
        leverPuzzleSolved: rs.story.leverPuzzleSolved,
        hintRevealed: rs.story.wallHintRevealed,
        time: rs.time,
        filterOff: !!rs.filterOff,
        ch2Levers: rs.story.ch2.leverStates,
        ch2LeverSolved: rs.story.ch2.leverSolved,
        gateOpen: rs.story.ch2.topSealOpen,
        keyTaken: rs.story.ch2.keyBundleTaken,
        lampOut: rs.lampOut ?? 0,
        cutsceneCh2: !!(rs.doorCutscene && rs.doorCutscene.active && rs.doorCutscene.target === "ch2_top_seal"),
        // 제2장 거대 종 흔들림 — 종소리(필터 해제 2.0초)가 시작된 뒤 흘러간 시간(초). 없으면 정지
        bellElapsed: rs.mapId === "belltower" && rs.story.chapter === 2 && rs.story.ch2.filterRemaining > 0 ? Math.max(0, 2 - rs.story.ch2.filterRemaining) : null
      };
      for (const p of rs.scene.props) {
        let sortY = p.kind === "doorInterior" ? 60 : p.y + p.h;
        if (p.kind === "ch2Deco" && (p.variant ?? 0) >= 7) sortY = -40 + p.y * 1e-3;
        if (p.kind === "ch1Deco" && (p.variant ?? 0) <= 1) sortY = -40 + p.y * 1e-3;
        if (p.kind === "ch2Deco" && (p.variant ?? 0) < 7 && p.y >= 620) sortY = CH2_ENTRANCE_WALL.baseY + 0.2 + p.y * 1e-3;
        if (p.kind === "trace") {
          if (p.traceId === "clawMarks") sortY = SOUTH_WALL.baseY + 0.5;
          else if (p.traceId === "tornLog") sortY = 288.5;
          else if (p.traceId === "dragTrail") sortY = -20;
        }
        drawables.push({ y: sortY, fn: () => this.drawProp(ctx, p, propState) });
      }
      const rsDoorCut = rs.doorCutscene && rs.doorCutscene.active ? rs.doorCutscene : null;
      if (rs.mapId === "guardhouse") {
        const dcCh1 = rsDoorCut && rsDoorCut.target === "ch1_guard_exit" ? rsDoorCut : null;
        const persistent = rs.story.leverPuzzleSolved;
        if (dcCh1 || persistent) {
          const gateOpen = dcCh1 ? dcCh1.gateOpen : 1;
          const woodAngle = dcCh1 ? dcCh1.woodAngle : persistent ? 30 : 0;
          const dust = dcCh1 ? dcCh1.dust : 0;
          drawables.push({
            y: dcCh1 ? 196 : 60,
            fn: () => this.drawGuardExitDoorway(ctx, rs, gateOpen, woodAngle, dust)
          });
        }
      } else if (rs.mapId === "belltower" && rsDoorCut && rsDoorCut.target === "ch2_top_seal") {
        drawables.push({ y: 136, fn: () => this.drawCh2TopSealDoorway(ctx, rs, rsDoorCut.gateOpen, rsDoorCut.dust) });
      }
      if (rs.mapId === "village") {
        drawables.push({
          // 마르타는 건물 북쪽(밑부 214)에 서는 NPC — 플레이어보다 먼저 그려지지 않도록 y 정렬은 그대로 둔다
          y: 214,
          fn: () => {
            if (this.drawMartaPixel(ctx, 254, 214, rs.time, rs.story.martaStage)) return;
            const bob = Math.sin(rs.time * 1.8) > 0.55 ? 1 : 0;
            const stageIdx = MARTA_INDEX[rs.story.martaStage] ?? 0;
            if (!this.assets.cell(ctx, "marta", bob, stageIdx, 14, 22, 254 - 7, 214 - 22 + bob, 14, 22)) {
              drawMartaNpc(ctx, 254, 214, rs.time, rs.story.martaStage);
            }
          }
        });
        VILLAGE_NPCS.forEach((npc, i) => {
          drawables.push({
            y: npc.y,
            fn: () => this.drawNpcPixel(ctx, npc, rs.time, i)
          });
        });
      }
      if (!rs.hidden) {
        const p = rs.player;
        const frame = p.anim === "walk" ? p.animFrame || 1 : 0;
        const outdoorBare = !!rs.outdoorNoLantern || !p.hasLantern;
        const shakeK = clamp(rs.playerShake ?? 0, 0, 1);
        const shakeDx = shakeK > 1e-3 ? Math.round(Math.sin(rs.time * 46) * 1.5 * shakeK) : 0;
        drawables.push({
          // 실내(경비실·종루)는 북쪽 벽걸이 소품(레버·근무표·액자)보다 항상 앞에 그려져 벽에 붙어도 캐릭터가 가리지 않는다
          // 성문 아치 통과 중(gatePlayerInside)에는 아치(540) 바로 뒤에 문지방 앞 돌턱(550)보다 앞 순서로 캐릭터만 올려
          // 아치는 원래 모습 그대로 두고 캐릭터 실루엣만 개구부 앞에 보이게 한다.
          y: rs.mapId === "village" ? this.gatePlayerInside ? GATE.bottom + 0.25 : p.y : Math.max(p.y, 30),
          fn: () => {
            const look = {
              cloakStage: rs.story.cloakStage,
              appearance: rs.story.appearance,
              lanternOn: p.lanternOn && !p.shutterClosed,
              noLantern: outdoorBare
            };
            const variantIdx = look.cloakStage >= 6 ? 2 : look.appearance.cloakTear >= 1 || look.appearance.waistGear >= 1 ? 1 : 0;
            let key = variantIdx === 2 ? "inspector_monster" : variantIdx === 1 ? "inspector_damaged" : "inspector_ch1";
            if (outdoorBare && variantIdx === 0 && this.assets.has("inspector_ch1_nolantern")) {
              key = "inspector_ch1_nolantern";
            }
            const shade = p.dir === "up" ? 0.24 : p.dir === "down" ? 0 : 0.06;
            const sheetKey = CHAR_SHEET_FOR[key] && this.assets.has(CHAR_SHEET_FOR[key]) ? CHAR_SHEET_FOR[key] : null;
            let drawn = this.drawInspectorSheet(ctx, key, p.x + shakeDx, p.y, p.dir, frame, {
              hasLantern: !outdoorBare,
              lanternOn: look.lanternOn,
              sway: p.cloakSway,
              time: rs.time,
              bob: p.anim === "walk" ? p.bobPx : 0,
              lagX: p.cloakLagX,
              lagY: p.cloakLagY,
              lanternLagX: p.lanternLagX,
              lanternLagY: p.lanternLagY,
              shadowDepth: rs.story.shadowDepth ?? 0
            });
            if (!drawn) {
              const flipRight = p.dir === "right";
              drawn = this.drawAnimatedInspector(ctx, key, p.x + shakeDx, p.y, variantIdx === 2 ? CHAR_H.inspectorMonster : CHAR_H.inspector, {
                flip: flipRight,
                shade,
                frame,
                dir: p.dir,
                hasLantern: !outdoorBare,
                lanternOn: look.lanternOn
              });
              if (!drawn) {
                const row = variantIdx * 4 + DIR_INDEX[p.dir];
                if (!this.assets.cell(ctx, "inspector", frame, row, 16, 24, p.x - 8, p.y - 24, 16, 24)) {
                  drawInspector(ctx, p.x, p.y, p.dir, frame, look);
                }
              }
            }
            this.lastPlayerSprite = {
              key,
              frame,
              dir: p.dir,
              usingPng: drawn,
              flip: false,
              rimRemoved: true,
              bob: p.anim === "walk" ? p.bobPx : 0,
              cloakSway: Math.round(p.cloakSway * 100) / 100,
              lanternSway: !outdoorBare ? Math.round(p.lanternSway * 100) / 100 : 0,
              cloakLagX: Math.round(p.cloakLagX * 100) / 100,
              cloakLagY: Math.round(p.cloakLagY * 100) / 100,
              lanternLagX: Math.round(p.lanternLagX * 100) / 100,
              lanternLagY: Math.round(p.lanternLagY * 100) / 100,
              hemDx: Math.round(p.cloakLagX),
              hemDy: Math.round(p.cloakLagY),
              lanternGlowDx: !outdoorBare && look.lanternOn ? Math.round(p.lanternLagX) : 0,
              lanternGlowDy: !outdoorBare && look.lanternOn ? Math.round(p.lanternLagY) : 0,
              settleTime: Math.round(p.settleTime * 1e3) / 1e3,
              sheet: sheetKey,
              row: WALK_ROW[p.dir],
              col: frame,
              idleDir: p.lastMoveDir
            };
          }
        });
      } else if (rs.player.hideSpotId === "hide_cabinet") {
        drawables.push({
          y: 170,
          fn: () => {
            px(ctx, 28, 148, 8, 1, `rgba(232,166,74,${0.35 + 0.15 * Math.sin(rs.time * 5)})`);
            px(ctx, 29, 150, 6, 1, "rgba(232,166,74,0.18)");
          }
        });
      }
      if (rs.monster.active) {
        const m = rs.monster;
        const goff = m.alertLevel > 0.65 ? Math.floor(rs.time * 5) % 2 : 0;
        const frame = m.moving ? m.walkFrame || Math.floor(rs.time * 6) % 4 + 1 : 0;
        drawables.push({
          y: rs.mapId === "village" ? m.y : Math.max(m.y, 30),
          fn: () => {
            const mbob = m.moving && (frame === 2 || frame === 4) ? -1 : 0;
            const drawn = this.drawMonsterSheet(ctx, "guard_shell", m.x, m.y, m.dir, frame, {
              time: rs.time,
              alert: m.alertLevel,
              moving: m.moving,
              bob: mbob,
              lagX: m.cloakLagX,
              lagY: m.cloakLagY
            });
            this.lastMonsterSprite = {
              sheet: CHAR_SHEET_FOR.guard_shell && this.assets.has(CHAR_SHEET_FOR.guard_shell) ? CHAR_SHEET_FOR.guard_shell : null,
              row: WALK_ROW[m.dir],
              col: frame,
              bob: mbob,
              hemDx: Math.round(m.cloakLagX),
              hemDy: Math.round(m.cloakLagY),
              cloakLagX: Math.round(m.cloakLagX * 100) / 100,
              cloakLagY: Math.round(m.cloakLagY * 100) / 100,
              settleTime: Math.round(m.settleTime * 1e3) / 1e3,
              moving: m.moving
            };
            if (!drawn) {
              const row = DIR_INDEX[m.dir];
              const cellDrawn = this.drawCharSprite(ctx, "guard_shell", m.x, m.y, CHAR_H.monster, {
                flip: m.dir === "right",
                shade: m.dir === "up" ? 0.24 : m.dir === "down" ? 0.04 : 0.08,
                bob: m.moving ? Math.floor(rs.time * 9) % 2 : 0,
                tint: rs.story.chapter === 2 ? "#6a58b0" : void 0,
                tintAlpha: rs.story.chapter === 2 ? 0.26 : 0
              }) || this.assets.cell(ctx, "monster", frame, row, 18, 28, m.x - 9, m.y - 28, 18, 28);
              if (!cellDrawn) {
                drawMonster(ctx, m.x, m.y, m.dir, frame, rs.time, m.alertLevel);
              }
            }
            if (m.alertLevel > 0.3) {
              const gy = m.y - 43 + goff;
              const col = m.state === "chase" ? "#ff5a44" : "#e8c070";
              px(ctx, m.x - 4, gy, 2, 7, col);
              px(ctx, m.x + 2, gy, 2, 7, col);
              px(ctx, m.x - 4, gy + 7, 2, 2, col);
              px(ctx, m.x + 2, gy + 7, 2, 2, col);
              px(ctx, m.x - 1, gy + 1, 2, 3, col);
            }
          }
        });
      }
      drawables.sort((a, b) => a.y - b.y);
      for (const d of drawables) d.fn();
      if (rs.mapId === "village" && this.assets.has("obj_bakery")) this.drawBakerySmoke(ctx, rs.time);
      if (rs.mapId === "village" && rs.gateShadow && rs.gateShadow > 0.01) this.drawGateShadow(ctx, rs.gateShadow);
      if (rs.mapId === "belltower" && rs.ch2HatShadow && rs.ch2HatShadow.alpha > 0.01) {
        this.ch2HatShadowActive = true;
        this.drawCh2HatShadow(ctx, rs.ch2HatShadow.alpha, rs.time);
      }
      if (rs.mapId === "village") this.drawVillageMistLow(ctx, rs, camX, camY);
      ctx.restore();
      if (rs.mapId === "village") {
        this.drawFog(ctx, rs.time);
        this.drawColdFog(ctx, rs.time);
        this.drawRain(ctx, rs.time);
      } else {
        this.drawIndoorHaze(ctx, rs.time, rs.mapId);
        this.drawDust(ctx, rs.time);
      }
      this.drawLighting(ctx, rs, camX, camY);
      if (rs.mapId === "village") {
        this.drawFogLightShafts(ctx, rs, camX, camY);
        this.drawGateMistSpill(ctx, rs, camX, camY);
      }
      this.drawWarmGlow(ctx, rs, camX, camY);
      if (rs.mapId === "village") this.drawGateDepthShade(ctx, camX, camY, this.gatePlayerInside ? 0.32 : 1);
      if (rs.mapId === "village") this.drawRain(ctx, rs.time, true);
      ctx.save();
      ctx.translate(-camX, -camY);
      if (rs.mapId === "guardhouse" && rs.scene.hintWall) this.drawHintWall(ctx, rs);
      if (rs.mapId === "village" && rs.scareShadow && rs.scareShadow > 0.01) {
        this.scareShadowActive = true;
        this.drawScareShadow(ctx, rs.scareShadow);
      }
      this.drawMonsterEyes(ctx, rs);
      this.drawRecordStamp(ctx, rs);
      if (rs.scareSil && rs.scareSil.alpha > 0.01) {
        this.scareSilActive = true;
        this.drawScareSilhouette(ctx, rs.scareSil.x, rs.scareSil.y, rs.scareSil.alpha, rs.time);
      }
      this.drawInteractMarkers(ctx, rs);
      ctx.restore();
      this.drawVignette(ctx, rs);
      if (rs.recordInkFx) this.drawRecordInkEdge(ctx, rs, rs.recordInkFx, rs.time, camX, camY);
      if (rs.caughtGraceK != null) this.drawCaughtGraceEdge(ctx, rs.caughtGraceK, rs.time);
      if (rs.filterOff) this.drawFilterDistortion(ctx, rs);
      else {
        this.filterFxActive = false;
        this.filterDistortionBoost = 1;
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (rs.flash > 0.01) {
        ctx.fillStyle = `rgba(150,24,34,${Math.min(0.6, rs.flash * 0.55)})`;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
      if (rs.fade > 5e-3) {
        ctx.fillStyle = `rgba(4,5,9,${Math.min(1, rs.fade)})`;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
    }
    /* ─────────────────────────── PNG 슬롯 헬퍼 ─────────────────────────── */
    /** 타일 enum 별 16×16 텍스처 변형 4종을 미리 만들어 캐시한다(원본 텍스처의 서로 다른 영역을 잘라 사용). */
    ensureTileTex() {
      if (this.tileTexRev === this.assets.revision) return;
      this.tileTexRev = this.assets.revision;
      this.tileTex = new Array(10).fill(null);
      for (let t = 0; t < 10; t++) {
        const spec = TILE_TEX[t];
        if (!spec || !this.assets.has(spec.key)) continue;
        const master = this.assets.resized(spec.key, spec.master, spec.master);
        if (!master) continue;
        const maxOff = Math.max(0, spec.master - 16);
        const variants = [];
        for (const [fu, fv] of TILE_OFFSETS) {
          const ox = Math.round(fu * maxOff);
          const oy = Math.round(fv * maxOff);
          const raw = makeCanvas(16, 16);
          const rc = raw.getContext("2d");
          rc.imageSmoothingEnabled = false;
          rc.drawImage(master, ox, oy, 16, 16, 0, 0, 16, 16);
          variants.push(applyTint(raw, spec.tint, spec.tintAlpha ?? 1, spec.shade ?? 0));
        }
        if (variants.length > 0) this.tileTex[t] = variants;
      }
    }
    /**
     * 방향별 걷기 시트(5열×4행)로 감찰관을 그린다.
     *  행 = [down, left, right, up] · 열 = [0 대기, 1..4 걷기(접지·통과·반대 접지·통과)]
     *  네이티브 픽셀을 리샘플 없이 1:1 로 그린다 → 누끼 번짐·프린지 없음.
     */
    drawInspectorSheet(ctx, key, x, y, dir, frame, opts) {
      const sheet = CHAR_SHEET_FOR[key];
      if (!sheet || !this.assets.has(sheet)) return false;
      const cell = this.assets.walkCell(sheet);
      const img = this.assets.image(sheet);
      if (!cell || !img) return false;
      const { cw, ch } = cell;
      const row = WALK_ROW[dir];
      const col = Math.max(0, Math.min(4, frame));
      const bob = Math.round(opts.bob ?? 0);
      const dx = Math.round(x - cw / 2);
      const dy = Math.round(y - ch + 1) + bob;
      const hemDx = Math.round(opts.lagX ?? 0);
      const hemDy = Math.round(opts.lagY ?? 0);
      const glowDx = Math.round(opts.lanternLagX ?? 0);
      const glowDy = Math.round(opts.lanternLagY ?? 0);
      ctx.save();
      const glow = ctx.createRadialGradient(x, y - 2, 1, x, y - 2, 20);
      glow.addColorStop(0, "rgba(232,214,176,0.15)");
      glow.addColorStop(0.5, "rgba(206,190,160,0.07)");
      glow.addColorStop(1, "rgba(190,174,146,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(Math.round(x), Math.round(y) - 2, 20, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,0.46)";
      ctx.beginPath();
      ctx.ellipse(Math.round(x), Math.round(y) - 1, Math.max(4, Math.round(cw * 0.36)), Math.max(2, Math.round(cw * 0.13)), 0, 0, Math.PI * 2);
      ctx.fill();
      const sd = Math.max(0, Math.min(6, Math.round(opts.shadowDepth ?? 0)));
      if (sd > 0) {
        ctx.fillStyle = `rgba(0,0,0,${(0.16 + Math.min(0.2, sd * 0.035)).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(
          Math.round(x) + sd * 0.9,
          Math.round(y) - 0.4 + sd * 0.5,
          Math.max(4, Math.round(cw * 0.36)) + sd * 1.7,
          Math.max(2, Math.round(cw * 0.13)) + sd * 0.55,
          0.22,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.restore();
      this.assets.drawWalkCell(ctx, sheet, row, col, dx, dy);
      if (hemDx !== 0 || hemDy !== 0) {
        const hemTop = Math.round(ch * 0.62);
        const hemH = ch - hemTop;
        ctx.save();
        ctx.beginPath();
        ctx.rect(dx + 1, dy + hemTop - 2, cw - 2, hemH + 2);
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, col * cw, row * ch + hemTop, cw, hemH, dx + hemDx, dy + hemTop + hemDy, cw, hemH);
        ctx.restore();
      }
      if (col === 0 && Math.sin(opts.time * 1.55 + x * 0.03) > 0.6) {
        const topH = Math.round(ch * 0.55);
        ctx.save();
        ctx.beginPath();
        ctx.rect(dx + 1, dy - 1, cw - 2, topH + 1);
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, row * ch, cw, topH, dx, dy - 1, cw, topH);
        ctx.restore();
      }
      if (opts.hasLantern && opts.lanternOn) {
        const lp = LANTERN_ANCHOR[dir];
        const lx = dx + Math.round(cw * lp.x) + glowDx;
        const ly = dy + Math.round(ch * lp.y) + glowDy;
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const g = ctx.createRadialGradient(lx, ly, 0.6, lx, ly, 9);
        g.addColorStop(0, "rgba(255,206,110,0.4)");
        g.addColorStop(0.45, "rgba(255,170,80,0.15)");
        g.addColorStop(1, "rgba(255,170,80,0)");
        ctx.fillStyle = g;
        ctx.fillRect(lx - 9, ly - 9, 18, 18);
        ctx.fillStyle = "#ffe08a";
        ctx.fillRect(lx, ly, 1, 1);
        ctx.fillStyle = "#fff3c0";
        ctx.fillRect(lx, ly - 1, 1, 1);
        ctx.restore();
      }
      return true;
    }
    /** 경비 껍질 — 방향별 걷기 시트(guard_shell) 1:1 픽셀 블릿. 시트가 없으면 false. */
    drawMonsterSheet(ctx, key, x, y, dir, frame, opts) {
      const sheet = CHAR_SHEET_FOR[key];
      this.guardVisorAnchor = null;
      if (!sheet || !this.assets.has(sheet)) return false;
      const cell = this.assets.walkCell(sheet);
      const img = this.assets.image(sheet);
      if (!cell || !img) return false;
      const { cw, ch } = cell;
      const row = WALK_ROW[dir];
      const col = Math.max(0, Math.min(4, frame));
      const dx = Math.round(x - cw / 2);
      const dy = Math.round(y - ch + 1) + Math.round(opts.bob ?? 0);
      const hemDx = Math.round(opts.lagX ?? 0);
      const hemDy = Math.round(opts.lagY ?? 0);
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath();
      ctx.ellipse(Math.round(x), Math.round(y) - 1, Math.max(7, Math.round(cw * 0.42)), Math.max(3, Math.round(cw * 0.16)), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const jitter = opts.alert > 0.65 ? Math.floor(opts.time * 14) % 2 === 0 ? 1 : 0 : 0;
      this.assets.drawWalkCell(ctx, sheet, row, col, dx + jitter, dy);
      if (hemDx !== 0 || hemDy !== 0) {
        const hemTop = Math.round(ch * 0.66);
        const hemH = ch - hemTop;
        ctx.save();
        ctx.beginPath();
        ctx.rect(dx + jitter + 1, dy + hemTop - 2, cw - 2, hemH + 2);
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, col * cw, row * ch + hemTop, cw, hemH, dx + jitter + hemDx, dy + hemTop + hemDy, cw, hemH);
        ctx.restore();
      }
      const breathUp = !opts.moving && Math.sin(opts.time * 1.35 + x * 0.02) > 0.55;
      if (breathUp) {
        const topH = Math.round(ch * 0.6);
        ctx.save();
        ctx.beginPath();
        ctx.rect(dx + jitter + 1, dy - 1, cw - 2, topH + 1);
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, row * ch, cw, topH, dx + jitter, dy - 1, cw, topH);
        ctx.restore();
      }
      if (key === "guard_shell") {
        this.guardVisorAnchor = { dir, col, dx: dx + jitter, dy: dy - (breathUp ? 1 : 0) };
      }
      return true;
    }
    /** 마르타 — 네이티브 픽셀 스프라이트(marta_stand) 1:1 + 절제된 대기 숨쉬기. 단계별 색조는 캐시된 캔버스로. */
    drawMartaPixel(ctx, x, y, time, stage) {
      const img = this.assets.image("marta_stand");
      if (!img || img.naturalWidth > 96) return false;
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      const key = `marta:${stage}`;
      let src = this.martaPixelCache.get(key);
      if (!src) {
        const cv = makeCanvas(w, h);
        const c = cv.getContext("2d");
        c.imageSmoothingEnabled = false;
        c.drawImage(img, 0, 0);
        if (stage === "cracked" || stage === "fused") {
          c.globalCompositeOperation = "source-atop";
          c.globalAlpha = stage === "cracked" ? 0.18 : 0.16;
          c.fillStyle = stage === "cracked" ? "#8fa2bd" : "#ff8442";
          c.fillRect(0, 0, w, h);
          c.globalAlpha = 1;
          c.globalCompositeOperation = "source-over";
        }
        this.martaPixelCache.set(key, cv);
        src = cv;
      }
      const dx = Math.round(x - w / 2);
      const dy = Math.round(y - h + 1);
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.44)";
      ctx.beginPath();
      ctx.ellipse(Math.round(x), Math.round(y) - 1, Math.max(5, Math.round(w * 0.42)), 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, dx, dy);
      const breath = Math.sin(time * 1.9 + 0.4) > 0.45;
      if (breath) {
        const topH = Math.round(h * 0.58);
        ctx.save();
        ctx.beginPath();
        ctx.rect(dx + 1, dy - 1, w - 2, topH + 1);
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(src, 0, 0, w, topH, dx, dy - 1, w, topH);
        ctx.restore();
      }
      return true;
    }
    /**
     * 제1장 v4 NPC 스탠딩 PNG 를 네이티브 픽셀 1:1 로 그린다(리샘플 없음).
     * 발밑 접지 그림자 + 2.6초 주기 미세 대기 숨쉬기(상체 1px) — 마르타와 같은 픽셀 규칙.
     */
    drawNpcPixel(ctx, npc, time, seed) {
      const key = npc.sprite;
      const img = this.assets.image(key);
      if (!img || img.naturalWidth > 96 || img.naturalHeight === 0) {
        this.lastNpcSprites.push({ id: npc.id, sprite: npc.sprite, x: npc.x, y: npc.y, breath: 0, tremble: 0, png: false });
        return;
      }
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      let src = this.npcPixelCache.get(key);
      if (!src) {
        const cv = makeCanvas(w, h);
        const c = cv.getContext("2d");
        c.imageSmoothingEnabled = false;
        c.drawImage(img, 0, 0);
        this.npcPixelCache.set(key, cv);
        src = cv;
      }
      const dx0 = Math.round(npc.x - w / 2);
      const tremble = npc.id === "wellVillager" ? Math.sin(time * 28) > 0.72 ? 1 : Math.sin(time * 28) < -0.72 ? -1 : 0 : 0;
      const dx = dx0 + tremble;
      const dy = Math.round(npc.y - h + 1);
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.44)";
      ctx.beginPath();
      ctx.ellipse(Math.round(npc.x), Math.round(npc.y) - 1, Math.max(4, Math.round(w * 0.42)), 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, dx, dy);
      const breath = Math.sin(time * 1.9 + seed * 1.37 + 0.4) > 0.45 ? 1 : 0;
      if (breath) {
        const topH = Math.max(2, Math.round(h * 0.58));
        ctx.save();
        ctx.beginPath();
        ctx.rect(dx + 1, dy - 1, w - 2, topH + 1);
        ctx.clip();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(src, 0, 0, w, topH, dx, dy - 1, w, topH);
        ctx.restore();
      }
      this.lastNpcSprites.push({ id: npc.id, sprite: npc.sprite, x: npc.x, y: npc.y, breath, tremble, png: true });
    }
    /** 제1장 v4 — 철문 쾅 순간 성문 아치 틈을 스치는 짙은 그림자(짧고 절제된 연출) */
    drawScareShadow(ctx, k) {
      const x0 = 436;
      const y0 = 512;
      const slide = clamp(k, 0, 1);
      const alpha = Math.sin(Math.PI * slide) * 0.7;
      if (alpha <= 0.01) return;
      ctx.save();
      const cx = x0 + 4 + slide * 18;
      const g = ctx.createRadialGradient(cx, y0 - 16, 2, cx, y0 - 16, 20);
      g.addColorStop(0, `rgba(188,204,228,${0.3 * alpha})`);
      g.addColorStop(1, "rgba(188,204,228,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, y0 - 16, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = Math.min(1, alpha * 1.15);
      ctx.fillStyle = "#050508";
      ctx.beginPath();
      ctx.ellipse(cx, y0 - 16, 5.6, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx + 1.2, y0 - 32, 4, 4.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 7.2, y0 - 14, 3.6, 13);
      ctx.fillRect(cx + 3.6, y0 - 14, 3.6, 10);
      ctx.restore();
    }
    /** 제1장 v4 — 어둠 속 짧은 실루엣(예배당 앞 / 우물가). 스치는 환영처럼 0.9초 안에 사라진다 */
    drawScareSilhouette(ctx, x, y, alpha, time) {
      const a = clamp(alpha, 0, 1);
      if (a <= 0.01) return;
      ctx.save();
      const sway = Math.round(Math.sin(time * 5.2) * 1);
      ctx.fillStyle = `rgba(0,0,0,${0.34 * a})`;
      ctx.beginPath();
      ctx.ellipse(Math.round(x), Math.round(y) - 1, 7, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(9,8,13,${0.88 * a})`;
      const top = Math.round(y) - 31;
      ctx.fillRect(Math.round(x) - 5 + sway, top + 8, 11, 18);
      ctx.fillRect(Math.round(x) - 4 + sway, top + 3, 9, 6);
      ctx.fillRect(Math.round(x) - 3 + sway, top - 1, 7, 5);
      ctx.fillRect(Math.round(x) - 2 + sway, top - 3, 5, 3);
      ctx.fillRect(Math.round(x) - 6 + sway, top + 15, 3, 12);
      ctx.fillRect(Math.round(x) + 4 + sway, top + 15, 3, 12);
      ctx.fillRect(Math.round(x) - 4, top + 26, 3, 4);
      ctx.fillRect(Math.round(x) + 2, top + 26, 3, 4);
      const g = ctx.createRadialGradient(x + sway, y - 16, 2, x + sway, y - 16, 26);
      g.addColorStop(0, `rgba(180,196,220,${0.1 * a})`);
      g.addColorStop(1, "rgba(180,196,220,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x + sway, y - 16, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    /**
     * 개별 PNG 캐릭터 스프라이트를 발밑 중심(x, y)으로 그린다.
     * 월드 논리 높이 h 로 고품질 축소된 캐시를 1:1 로 그려 실루엣·밝기 대조를 살린다.
     */
    drawCharSprite(ctx, key, x, y, h, opts = {}) {
      const img = this.assets.image(key);
      if (!img) return false;
      const w = Math.max(1, Math.round(h * (img.naturalWidth / img.naturalHeight)));
      const { shade = 0, tint, tintAlpha = 0, flip = false, bob = 0 } = opts;
      const cv = this.assets.outlined(key, w, h, { tint, tintAlpha, shade, brighten: 1.2, contrast: 1.16 });
      if (!cv) return false;
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.beginPath();
      ctx.ellipse(Math.round(x), Math.round(y) - 1, Math.max(4, Math.round(w * 0.36)), Math.max(2, Math.round(w * 0.13)), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const dx = Math.round(x - w / 2);
      const dy = Math.round(y - h + bob);
      if (flip) {
        ctx.save();
        ctx.translate(dx + w, dy);
        ctx.scale(-1, 1);
        ctx.drawImage(cv, 0, 0);
        ctx.restore();
      } else {
        ctx.drawImage(cv, dx, dy);
      }
      return true;
    }
    /**
     * 감찰관 PNG 스프라이트를 4방향 x 3프레임(정지/왼발/오른발)으로 움직인다.
     * 상단 후드 밴드, 몸통, 하단 다리 밴드를 잘라 프레임별로 어긋나게 그려 발 교차·망토 흔들림·랜턴 스웨이를 만든다.
     */
    drawAnimatedInspector(ctx, key, x, y, h, opts) {
      const img = this.assets.image(key);
      if (!img) return false;
      const w = Math.max(1, Math.round(h * (img.naturalWidth / img.naturalHeight)));
      const { shade = 0, flip = false, frame, hasLantern } = opts;
      const cv = this.assets.outlined(key, w, h, { shade, brighten: 1.22, contrast: 1.18 });
      if (!cv) return false;
      ctx.save();
      const glow = ctx.createRadialGradient(x, y - 2, 1, x, y - 2, 20);
      glow.addColorStop(0, "rgba(232,214,176,0.16)");
      glow.addColorStop(0.5, "rgba(206,190,160,0.075)");
      glow.addColorStop(1, "rgba(190,174,146,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(Math.round(x), Math.round(y) - 2, 20, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.46)";
      ctx.beginPath();
      ctx.ellipse(Math.round(x), Math.round(y) - 1, Math.max(4, Math.round(w * 0.36)), Math.max(2, Math.round(w * 0.13)), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const dx = Math.round(x - w / 2);
      const dy = Math.round(y - h);
      const bob = frame === 1 ? -1 : 0;
      const stepSign = frame === 1 ? 1 : frame === 2 ? -1 : 0;
      const hoodH = Math.max(2, Math.round(h * 0.2));
      const legY = Math.max(hoodH + 1, Math.round(h * 0.78));
      const bandH = h - legY;
      const halfW = Math.round(w / 2);
      ctx.save();
      if (flip) {
        ctx.translate(dx + w, dy);
        ctx.scale(-1, 1);
      } else {
        ctx.translate(dx, dy);
      }
      if (frame === 0) {
        ctx.drawImage(cv, 0, 0);
      } else {
        ctx.drawImage(cv, 0, 0, w, hoodH, -stepSign, bob, w, hoodH);
        const torsoH = Math.max(1, legY - hoodH);
        ctx.drawImage(cv, 0, hoodH, w, torsoH, 0, hoodH + bob, w, torsoH);
        const fwd = stepSign;
        const lDx = frame === 1 ? -1 : 1;
        const lDy = frame === 1 ? 1 : 0;
        const rDx = frame === 1 ? 1 : -1;
        const rDy = frame === 1 ? 0 : 1;
        ctx.drawImage(cv, 0, legY, halfW, bandH, lDx + fwd * 0, legY + bob + lDy, halfW, bandH);
        ctx.drawImage(cv, halfW, legY, w - halfW, bandH, halfW + rDx - fwd * 0, legY + bob + rDy, w - halfW, bandH);
      }
      if (hasLantern) {
        const lsw = frame === 1 ? -1 : frame === 2 ? 1 : 0;
        const lx = Math.max(1, Math.round(w * 0.12)) + lsw;
        const ly = Math.round(h * 0.5) + bob + (frame === 0 ? Math.round(Math.sin(opts.frame + x) * 0) : 0);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const g = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, 6);
        g.addColorStop(0, opts.lanternOn ? "rgba(255,206,110,0.5)" : "rgba(255,170,80,0.12)");
        g.addColorStop(1, "rgba(255,190,90,0)");
        ctx.fillStyle = g;
        ctx.fillRect(lx - 6, ly - 6, 12, 12);
        ctx.restore();
        if (opts.lanternOn) {
          ctx.fillStyle = "#ffe08a";
          ctx.fillRect(lx, ly, 1, 2);
          ctx.fillStyle = "#fff3c0";
          ctx.fillRect(lx, ly, 1, 1);
        }
      }
      ctx.restore();
      return true;
    }
    /** 개별 PNG 건물/오브젝트를 가로 폭 width 로 그리고 발밑(bottom)에 맞춰 놓는다. */
    drawObject(ctx, key, cx, bottom, width) {
      const img = this.assets.image(key);
      if (!img) return false;
      if (img.naturalWidth <= 256) {
        const nw = img.naturalWidth;
        const nh = img.naturalHeight;
        const wantW = Math.round(width);
        ctx.imageSmoothingEnabled = false;
        if (Math.abs(wantW - nw) <= Math.max(1.5, nw * 0.03)) {
          ctx.drawImage(img, Math.round(cx - nw / 2), Math.round(bottom - nh), nw, nh);
          return true;
        }
        const wantH = Math.round(wantW * nh / nw);
        ctx.drawImage(img, Math.round(cx - wantW / 2), Math.round(bottom - wantH), wantW, wantH);
        return true;
      }
      const h = Math.max(1, Math.round(width * (img.naturalHeight / img.naturalWidth)));
      const cv = this.assets.resized(key, width, h);
      if (!cv) return false;
      ctx.drawImage(cv, Math.round(cx - width / 2), Math.round(bottom - h));
      return true;
    }
    /**
     * 제2장 거대 청동 종(종틀 포함) — 종소리가 울리면 상단 들보를 축으로 미세하게 흔들리고
     * 1.5초 동안 옛 먼지가 가늘게 떨어진다. 자막·UI 없음.
     */
    drawCh2Bell(ctx, p, elapsed, time) {
      const img = this.assets.image("obj_bell_tower_bell");
      if (!img) return false;
      const ar = img.naturalWidth / Math.max(1, img.naturalHeight);
      const bx = p.x - 4;
      const by = p.y - 16;
      const bw = p.w + 8;
      const bh = p.h + 16;
      let dw = bw;
      let dh = bw / ar;
      if (dh > bh) {
        dh = bh;
        dw = bh * ar;
      }
      const dx = Math.round(bx + (bw - dw) / 2);
      const dy = Math.round(by + bh - dh);
      const cv = this.assets.resized("obj_bell_tower_bell", Math.max(1, Math.round(dw)), Math.max(1, Math.round(dh)));
      if (!cv) return false;
      this.softShadowEllipse(ctx, dx + dw / 2, dy + dh - 2, dw * 0.46, 4.4, 0.44);
      let angle = 0;
      if (elapsed !== null) {
        angle = Math.exp(-elapsed * 2.35) * Math.sin(elapsed * Math.PI * 2 * 0.95) * 0.03;
      }
      if (Math.abs(angle) < 6e-4) {
        ctx.drawImage(cv, dx, dy);
      } else {
        const pvx = dx + dw / 2;
        const pvy = dy + dh * 0.1;
        ctx.save();
        ctx.translate(pvx, pvy);
        ctx.rotate(angle);
        ctx.drawImage(cv, dx - pvx, dy - pvy);
        ctx.restore();
      }
      let dust = 0;
      if (elapsed !== null && elapsed < 1.5) {
        const k = 1 - elapsed / 1.5;
        for (let i = 0; i < 10; i++) {
          const seed = i * 2.399;
          const sx = dx + 10 + i * 53 % Math.max(1, Math.round(dw - 20));
          const fall = (elapsed * (14 + i % 4 * 3) + i * 11 % 17) % 30;
          const sy = dy + dh * 0.06 + fall;
          const a = Math.max(0, k * (0.55 - i * 0.03)) * (0.55 + 0.45 * Math.sin(time * 30 + seed));
          if (a <= 0.02) continue;
          dust++;
          ctx.fillStyle = `rgba(176,158,128,${a.toFixed(3)})`;
          ctx.fillRect(Math.round(sx + Math.sin(seed + elapsed * 6) * 1.5), Math.round(sy), 1, 1);
        }
      }
      this.lastBell = {
        x: dx,
        y: dy,
        w: Math.round(dw),
        h: Math.round(dh),
        boxX: bx,
        boxY: by,
        boxW: bw,
        boxH: bh,
        angle: Math.round(angle * 1e4) / 1e4,
        dust,
        elapsed: elapsed === null ? null : Math.round(elapsed * 1e3) / 1e3
      };
      return true;
    }
    /** 소품 — 개별 PNG 슬롯(cart/cabinet/bookshelf)이 있으면 우선 그리고, 없으면 내장 도트로 폴백. */
    drawProp(ctx, p, state) {
      const kind = p.kind;
      if (kind === "trace") {
        const tdef = VILLAGE_TRACES.find((t) => t.id === p.traceId);
        const slot = tdef ? tdef.slot : "obj_trace_claw";
        if (this.drawObject(ctx, slot, p.x + p.w / 2, p.y + p.h, p.w)) return;
        this.drawTraceFallback(ctx, p);
        return;
      }
      if (kind === "cart" && this.drawObject(ctx, "obj_cart", p.x + p.w / 2, p.y + p.h, 78)) return;
      if (kind === "ruinedWall" && this.drawObjectExact(ctx, "obj_ch1_ruined_wall", p.x, p.y, p.w, p.h)) return;
      if (kind === "cabinet" && this.drawObject(ctx, "obj_cabinet", p.x + p.w / 2, p.y + p.h, 28)) return;
      if (kind === "confessional" && this.drawObjectExact(ctx, "obj_ch2_confessional", p.x, p.y, p.w, p.h)) return;
      if (kind === "crate" && p.id === "p_crate_0" && this.drawObject(ctx, "obj_prop_sack", p.x + p.w / 2 + 1, p.y + p.h + 1, 24)) return;
      if (kind === "crate" && p.id === "p_crate_1" && this.drawObject(ctx, "obj_prop_cask", p.x + p.w / 2, p.y + p.h + 1, 18)) return;
      if (kind === "crate" && p.id.startsWith("p_ch2_crate")) {
        const storageKey = p.id === "p_ch2_crate_b" ? "obj_ch2_storage_small" : "obj_ch2_storage";
        if (this.drawObjectExact(ctx, storageKey, p.x, p.y, p.w, p.h)) return;
      }
      if (kind === "pillar") {
        const pv = _WorldRenderer.CH2_PILLAR_SLOTS[p.variant ?? 0] ?? "obj_ch2_pillar";
        const pillarKey = this.assets.has(pv) ? pv : "obj_ch2_pillar";
        if (this.drawObjectContain(ctx, pillarKey, p.x - 4, p.y - 10, p.w + 8, p.h + 18)) return;
      }
      if (kind === "clueSheet") {
        const v = p.variant ?? 0;
        const clueKey = v === 0 ? "obj_ch2_clue_d" : v === 1 ? "obj_ch2_clue_e" : v === 2 ? "obj_ch2_clue_f" : "obj_ch2_marta_note";
        if (clueKey && this.assets.has(clueKey)) {
          if (this.drawObjectContain(ctx, clueKey, p.x - 2, p.y - 3, p.w + 4, p.h + 6)) return;
        }
      }
      if (kind === "gate") {
        if (state.cutsceneCh2) return;
        const gateKey = state.gateOpen ? "obj_ch2_gate_open" : "obj_ch2_gate_closed";
        if (this.assets.has(gateKey) && this.drawObjectContain(ctx, gateKey, p.x - 5, p.y - 8, p.w + 10, p.h + 14)) return;
      }
      if (kind === "desk") {
        const deskKey = state.leverPuzzleSolved && this.assets.has("obj_desk_open") ? "obj_desk_open" : "obj_desk";
        if (this.drawObjectExact(ctx, deskKey, p.x, p.y, p.w, p.h)) {
          this.drawDeskFlames(ctx, p, state.time);
          return;
        }
      }
      if (kind === "lever") {
        const up = state.levers[p.leverIndex ?? 0] === 1;
        const key = up ? "obj_lever_up" : "obj_lever_down";
        if (this.drawObjectExact(ctx, key, p.x, p.y, p.w, p.h)) {
          const idx = p.leverIndex ?? 0;
          const marks = [1, 2, 3];
          for (let i = 0; i < marks[idx]; i++) {
            px(ctx, p.x + 8 - Math.floor(marks[idx] / 2) + i * 2, p.y + 23, 1, 1, "#f0cd8a");
          }
          if (state.leverPuzzleSolved) px(ctx, p.x + 12, p.y + 4, 2, 2, "#6fbf7a");
          return;
        }
      }
      if (kind === "ch2Lever") {
        const idx = p.leverIndex ?? 0;
        const up = state.ch2Levers ? state.ch2Levers[idx] === 1 : true;
        this.drawCh2Lever(ctx, p.x, p.y, idx, up, !!state.ch2LeverSolved, state.time);
        return;
      }
      if (kind === "frame" && this.drawObjectExact(ctx, "obj_frame", p.x, p.y, p.w, p.h)) return;
      if (kind === "roster" && this.drawObjectExact(ctx, "obj_roster", p.x, p.y, p.w, p.h)) return;
      if (kind === "reliefSign") {
        if (state.filterOff) {
          if (this.drawReliefSignInverted(ctx, p)) return;
        } else if (this.drawObjectExact(ctx, "obj_relief_sign", p.x - 3, p.y - 2, p.w + 6, p.h + 4)) {
          return;
        }
      }
      if (kind === "bell" && this.drawCh2Bell(ctx, p, state.bellElapsed ?? null, state.time)) return;
      if (kind === "bellRope" && this.drawObjectContain(ctx, "obj_bell_rope", p.x - 3, p.y - 2, p.w + 6, p.h + 4)) return;
      if (kind === "ch2Deco") {
        const slot = _WorldRenderer.CH2_DECO_SLOTS[p.variant ?? 0];
        if (slot && this.drawObjectExact(ctx, slot, p.x, p.y, p.w, p.h)) return;
      }
      if (kind === "ch1Deco") {
        const slot = _WorldRenderer.CH1_DECO_SLOTS[p.variant ?? 0];
        if (slot && this.drawObjectExact(ctx, slot, p.x, p.y, p.w, p.h)) return;
        return;
      }
      if (kind === "ringerRelic" && this.drawObjectContain(ctx, "obj_ch2_ringer_relic", p.x - 2, p.y - 2, p.w + 4, p.h + 4)) return;
      if (kind === "barDoor" && this.drawObjectContain(ctx, "obj_bar_door", p.x - 4, p.y - 16, p.w + 8, p.h + 16)) return;
      if (kind === "shelf" && this.assets.has("tile_bookshelf")) {
        const cv = this.assets.cropResized("tile_bookshelf", p.w, p.h, 0.02, 0.02, 0.48, 0.48);
        if (cv) {
          ctx.drawImage(cv, p.x, p.y);
          ctx.strokeStyle = "#090a10";
          ctx.lineWidth = 1;
          ctx.strokeRect(p.x - 0.5, p.y - 0.5, p.w + 1, p.h + 1);
          return;
        }
      }
      if (kind === "doorInterior" && p.id === "p_exitdoor" && state.leverPuzzleSolved) return;
      drawPropOutlined(ctx, p, state);
      if (kind === "desk") {
        for (const [cxi, seed] of [
          [p.x + 22, 0.3],
          [p.x + 42, 1.7]
        ]) {
          const cy0 = p.y + 12;
          const fl = 0.72 + 0.28 * Math.sin(state.time * 9 + seed);
          px(ctx, cxi, cy0, 2, 2, "#8a6a35");
          px(ctx, cxi, cy0 - 4, 2, 4, "#e3d6b4");
          px(ctx, cxi, cy0 - 4, 2, 1, "#fff0cc");
          px(ctx, cxi, cy0 - 7, 2, 3, `rgba(255,166,64,${0.92 * fl})`);
          px(ctx, cxi, cy0 - 8, 1, 1, `rgba(255,232,164,${0.9 * fl})`);
          px(ctx, cxi, cy0 - 6, 1, 1, `rgba(255,244,206,${0.95 * fl})`);
        }
      }
    }
    /** 괴물 흔적 PNG 슬롯이 없을 때의 내장 도트 폴백 */
    drawTraceFallback(ctx, p) {
      if (p.traceId === "clawMarks") {
        for (let i = 0; i < 3; i++) px(ctx, p.x + 4 + i * 7, p.y + 2, 2, p.h - 4, "rgba(184,28,36,0.88)");
        for (let i = 0; i < 3; i++) px(ctx, p.x + 6 + i * 7, p.y + 1, 1, 3, "rgba(214,54,60,0.82)");
      } else if (p.traceId === "dragTrail") {
        px(ctx, p.x + 2, p.y + 6, p.w - 4, p.h - 9, "rgba(60,7,11,0.86)");
        px(ctx, p.x + 5, p.y + 8, p.w - 12, p.h - 13, "rgba(125,17,24,0.9)");
        px(ctx, p.x + 10, p.y + 10, p.w - 26, Math.max(2, p.h - 20), "rgba(184,28,36,0.86)");
        px(ctx, p.x + 14, p.y + 11, Math.max(2, Math.floor(p.w / 4)), 1, "rgba(214,54,60,0.9)");
        px(ctx, p.x + 8, p.y + p.h - 6, 2, 3, "rgba(125,17,24,0.85)");
      } else if (p.traceId === "tornLog") {
        px(ctx, p.x + 2, p.y + 1, 10, 12, "rgba(150,132,98,0.9)");
        px(ctx, p.x + 4, p.y + 3, 6, 1, "rgba(40,36,38,0.9)");
        px(ctx, p.x + 4, p.y + 6, 5, 1, "rgba(40,36,38,0.9)");
      } else {
        px(ctx, p.x + 3, p.y + 2, p.w - 6, p.h - 8, "rgba(96,100,110,0.95)");
        px(ctx, p.x + 4, p.y + 1, p.w - 8, 2, "rgba(144,148,158,0.9)");
        px(ctx, p.x + 2, p.y + p.h - 7, p.w - 4, 4, "rgba(72,76,86,0.95)");
        px(ctx, p.x + Math.floor(p.w / 2) - 2, p.y + 4, 2, p.h - 12, "rgba(22,20,27,0.95)");
        px(ctx, p.x + 5, p.y + Math.floor(p.h / 2) - 1, p.w - 10, 2, "rgba(22,20,27,0.95)");
        px(ctx, p.x + Math.floor(p.w / 2) + 2, p.y + 4, 3, 3, "rgba(22,20,27,0.95)");
        px(ctx, p.x + Math.floor(p.w / 2) + 1, p.y + Math.floor(p.h / 2), 2, p.h - Math.floor(p.h / 2) - 5, "rgba(125,17,24,0.92)");
        px(ctx, p.x + Math.floor(p.w / 2), p.y + Math.floor(p.h / 2) - 2, 2, 2, "rgba(184,28,36,0.95)");
        px(ctx, p.x + Math.floor(p.w / 2) + 3, p.y + 5, 2, 2, "rgba(214,54,60,0.9)");
      }
    }
    /* ────────────────── 장치 퍼즐 해결 컷신 — 문 열림 연출 (재질별 모션 분리) ────────────────── */
    /**
     * 철문/감옥문(철격자) — 아래에서 위로(bottom → top) 석조 상인방 슬롯 안으로 수직 슬라이드.
     * · 개구부(opening) 사각형으로 클리핑해 문이 올라가면 상인방 뒤로 깔끔하게 빨려 들어간다.
     * · 좌우 석조 문설주(jamb)와 상인방(lintel)은 drawStoneDoorFrame 이 문 앞에 그린다.
     * open: 0(닫힘) .. 1(상인방 슬롯 안으로 완전히 들어감)
     */
    drawGateIronVertical(ctx, op, open, time, variant) {
      const p = Math.max(0, Math.min(1, open));
      if (p >= 0.995) return;
      const { x, y, w, h } = op;
      const judder = p > 0.01 && p < 0.99 ? Math.floor(time * 24) % 2 === 0 ? 0 : 1 : 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      const rise = Math.round(p * (h + 8));
      const bottom = y + h - rise - judder;
      const top = bottom - (h + 12);
      if (bottom > y + 1) {
        const C0 = variant === "ch1" ? "#12141b" : "#0f1218";
        const C1 = variant === "ch1" ? "#252935" : "#20242f";
        const C2 = variant === "ch1" ? "#596173" : "#505a6d";
        const C3 = variant === "ch1" ? "#9aa4b8" : "#8b98ae";
        for (let bx = x + 2; bx < x + w - 1; bx += 6) {
          ctx.fillStyle = C0;
          ctx.fillRect(bx, top, 4, bottom - top);
          ctx.fillStyle = C1;
          ctx.fillRect(bx + 1, top, 3, bottom - top);
          ctx.fillStyle = C2;
          ctx.fillRect(bx + 1, top, 1, bottom - top);
          ctx.fillStyle = C3;
          ctx.fillRect(bx + 1, top, 1, 2);
          ctx.fillStyle = "rgba(110,104,70,0.55)";
          ctx.fillRect(bx + 2, top + 7 + bx * 7 % 11, 1, 3);
          ctx.fillStyle = "rgba(12,13,18,0.7)";
          ctx.fillRect(bx + 3, top + 13 + bx * 5 % 9, 1, 2);
          ctx.fillStyle = C0;
          ctx.fillRect(bx + 1, bottom - 1, 2, 2);
          ctx.fillRect(bx + 1, bottom + 1, 2, 1);
        }
        for (let by = bottom - 9; by > top; by -= 13) {
          ctx.fillStyle = C0;
          ctx.fillRect(x, by, w, 5);
          ctx.fillStyle = C1;
          ctx.fillRect(x, by + 1, w, 3);
          ctx.fillStyle = C2;
          ctx.fillRect(x, by + 1, w, 1);
          ctx.fillStyle = C3;
          for (let bx = x + 4; bx < x + w - 2; bx += 6) ctx.fillRect(bx, by + 2, 1, 1);
          ctx.fillStyle = "rgba(10,11,15,0.65)";
          ctx.fillRect(x, by + 4, w, 1);
        }
        ctx.fillStyle = "#0c0d12";
        ctx.fillRect(x, bottom - 5, w, 6);
        ctx.fillStyle = "#2c303c";
        ctx.fillRect(x, bottom - 4, w, 3);
        ctx.fillStyle = "#5e6678";
        ctx.fillRect(x, bottom - 4, w, 1);
        ctx.fillStyle = "#9aa4b8";
        for (let bx = x + 4; bx < x + w - 2; bx += 6) ctx.fillRect(bx, bottom - 3, 1, 1);
        const lx = x + Math.round(w / 2) - 5;
        const ly = bottom - 22;
        if (ly > y) {
          ctx.fillStyle = "#0e0f15";
          ctx.fillRect(lx, ly, 10, 12);
          ctx.fillStyle = "#2f3340";
          ctx.fillRect(lx + 1, ly + 1, 8, 10);
          ctx.fillStyle = "#5e6678";
          ctx.fillRect(lx + 1, ly + 1, 8, 1);
          ctx.fillStyle = "#8f6e2c";
          ctx.fillRect(lx + 2, ly + 4, 6, 5);
          ctx.fillStyle = "#e2bd6c";
          ctx.fillRect(lx + 2, ly + 4, 6, 1);
          ctx.fillStyle = "#2a1d0e";
          ctx.fillRect(lx + 4, ly + 6, 2, 3);
        }
        ctx.fillStyle = `rgba(0,0,0,${(0.4 + p * 0.3).toFixed(3)})`;
        ctx.fillRect(x, y, w, 3);
      }
      ctx.restore();
    }
    /**
     * 나무문 스윙 — 한쪽 경첩(왼쪽 모서리)을 축으로 약 30도까지 "벌컥" 열리기만 하는 모션.
     * · 원근 폭 압축(width × cos θ) + 안쪽으로 젖혀지는 사선 원근(먼 쪽 모서리가 위로 들림)
     * · 문 뒤 어두운 틈 노출 + 나무 플랭크·경첩 띠·황동 고리. angleDeg 0(닫힘) .. 30(반개방 유지).
     */
    drawDoorWoodSwing(ctx, op, angleDeg, time) {
      const deg = Math.max(0, Math.min(34, angleDeg));
      const rad = deg * Math.PI / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      const { x, y, w, h } = op;
      const leafW = Math.max(3, Math.round(w * c));
      const lift = Math.round(s * 7);
      const farTop = y + 1 - lift;
      const farBot = y + h - lift - Math.round(s * 2);
      if (deg > 1) {
        ctx.fillStyle = `rgba(0,0,0,${(0.34 * s).toFixed(3)})`;
        ctx.fillRect(x + leafW, y + h - 5 - lift, Math.max(1, w - leafW), 5);
      }
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, y + 1);
      ctx.lineTo(x + leafW, farTop);
      ctx.lineTo(x + leafW, farBot);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fillStyle = "#35220f";
      ctx.fill();
      ctx.clip();
      for (let bx = x + 2; bx < x + leafW + 3; bx += 5) {
        ctx.fillStyle = "#1a0f08";
        ctx.fillRect(bx, farTop - 2, 1, farBot - farTop + 8);
        ctx.fillStyle = "rgba(118,82,48,0.6)";
        ctx.fillRect(bx + 1, farTop - 2, 1, farBot - farTop + 8);
        ctx.fillStyle = "rgba(24,14,8,0.65)";
        ctx.fillRect(bx + 2, farTop - 2, 1, farBot - farTop + 8);
      }
      ctx.fillStyle = "#1e120b";
      ctx.fillRect(x, farTop - 2, leafW + 2, 4);
      ctx.fillStyle = "#5a3c24";
      ctx.fillRect(x, farTop + 2, leafW + 2, 1);
      ctx.fillStyle = "#160d08";
      ctx.fillRect(x, farBot - 5, leafW + 2, 7);
      ctx.fillStyle = "#4a3220";
      ctx.fillRect(x, farBot - 6, leafW + 2, 1);
      const midY = Math.round((farTop + farBot) / 2) - 1;
      ctx.fillStyle = "#20130b";
      ctx.fillRect(x, midY, leafW + 2, 3);
      ctx.fillStyle = "#583b24";
      ctx.fillRect(x, midY, leafW + 2, 1);
      const shake = deg > 0.5 && deg < 29.5 ? Math.floor(time * 30) % 2 : 0;
      for (const hy of [farTop + 8 + shake, farBot - 11 + shake]) {
        ctx.fillStyle = "#1c1f28";
        ctx.fillRect(x + 1, hy, Math.max(2, leafW - 1), 4);
        ctx.fillStyle = "#545c6c";
        ctx.fillRect(x + 1, hy, Math.max(2, leafW - 1), 1);
        ctx.fillStyle = "#8b96a8";
        ctx.fillRect(x + 3, hy + 1, 1, 1);
        if (leafW > 8) ctx.fillRect(x + Math.max(4, leafW - 4), hy + 1, 1, 1);
      }
      const hx = x + Math.max(1, leafW - 4);
      const hy2 = midY + 5;
      ctx.fillStyle = "#2a1d0e";
      ctx.fillRect(hx, hy2, 3, 4);
      ctx.fillStyle = "#b08a3e";
      ctx.fillRect(hx, hy2, 2, 3);
      ctx.fillStyle = "#e2bd6c";
      ctx.fillRect(hx, hy2, 2, 1);
      ctx.restore();
      ctx.fillStyle = "#6b4a30";
      ctx.fillRect(x + leafW, farTop, 1, farBot - farTop);
      ctx.fillStyle = "#120b07";
      ctx.fillRect(x + leafW + 1, farTop + 1, 1, farBot - farTop - 1);
      ctx.fillStyle = `rgba(8,7,10,${(0.42 * s).toFixed(3)})`;
      ctx.fillRect(x, y + 1, Math.min(leafW, 5), h - 1);
      if (w - leafW > 2) {
        ctx.fillStyle = "rgba(104,132,170,0.25)";
        ctx.fillRect(x + leafW + 1, y + 4, 1, h - 10);
        ctx.fillStyle = "rgba(10,12,18,0.55)";
        ctx.fillRect(x + leafW + 2, y + 2, Math.max(1, w - leafW - 2), h - 4);
      }
    }
    /**
     * 석조 문틀 — 좌우 문설주(jamb) + 위쪽 상인방(lintel) + 문이 빨려 들어가는 슬롯(홈).
     * 컷신으로 비춰지는 모든 문이 덩그러니 떠 있지 않도록 단단한 지지 벽돌과 돌 틈·그림자를 그린다.
     */
    drawStoneDoorFrame(ctx, op, jambW, lintelH, extra, variant) {
      const x0 = op.x, y0 = op.y, x1 = op.x + op.w, y1 = op.y + op.h;
      const baseY = y1 + 2;
      const jtop = y0 - 1;
      for (const side of [0, 1]) {
        const jx = side === 0 ? x0 - jambW : x1;
        const plinthOut = side === 0 ? 2 : 0;
        ctx.fillStyle = "#23242c";
        ctx.fillRect(jx, jtop, jambW, baseY - jtop);
        ctx.fillStyle = side === 0 ? "#3f414c" : "#30323b";
        ctx.fillRect(jx + 1, jtop, jambW - 1, baseY - jtop);
        ctx.fillStyle = side === 0 ? "#5e6270" : "#4b4e5b";
        ctx.fillRect(jx + (side === 0 ? 1 : 0), jtop, 2, baseY - jtop);
        ctx.fillStyle = "#111219";
        ctx.fillRect(side === 0 ? jx + jambW - 2 : jx, jtop, 2, baseY - jtop);
        const step = 9;
        for (let yy = jtop + step; yy < baseY - 3; yy += step) {
          ctx.fillStyle = "#13141b";
          ctx.fillRect(jx + 1, yy, jambW - 2, 1);
          ctx.fillStyle = "rgba(128,132,150,0.32)";
          ctx.fillRect(jx + 1, yy + 1, jambW - 3, 1);
        }
        for (let i = 0, yy = jtop; yy < baseY - step; yy += step, i++) {
          ctx.fillStyle = "rgba(14,15,21,0.7)";
          ctx.fillRect(jx + Math.round(jambW * 0.5) + (i % 2 === 0 ? 0 : side === 0 ? 2 : -2), yy + 1, 1, step - 2);
        }
        ctx.fillStyle = "#33353f";
        ctx.fillRect(jx - plinthOut, baseY - 6, jambW + 2, 6);
        ctx.fillStyle = "#6a6d7c";
        ctx.fillRect(jx - plinthOut, baseY - 6, jambW + 2, 1);
        ctx.fillStyle = "#7d8190";
        ctx.fillRect(jx - plinthOut + 1, baseY - 5, jambW, 1);
        ctx.fillStyle = "#14151b";
        ctx.fillRect(jx - plinthOut, baseY - 1, jambW + 2, 1);
        ctx.fillStyle = "#17181f";
        ctx.fillRect(jx + (side === 0 ? 2 : jambW - 5), jtop + step * 2, 3, 2);
        ctx.fillStyle = "rgba(96,112,78,0.55)";
        ctx.fillRect(jx + (side === 0 ? 3 : jambW - 7), baseY - 12, 3, 3);
        ctx.fillStyle = "rgba(126,52,38,0.42)";
        ctx.fillRect(side === 0 ? jx + jambW - 5 : jx + 2, jtop + step * 2 + 3, 2, 5);
        ctx.fillStyle = "rgba(150,154,172,0.32)";
        ctx.fillRect(jx + (side === 0 ? 3 : jambW - 5), jtop + 2, 1, 1);
      }
      const lx0 = x0 - jambW - extra;
      const lx1 = x1 + jambW + extra;
      const ly0 = y0 - lintelH;
      const ly1 = y0 + 1;
      const lh = ly1 - ly0;
      ctx.fillStyle = "#1e1f27";
      ctx.fillRect(lx0, ly0, lx1 - lx0, lh);
      ctx.fillStyle = "#70747f";
      ctx.fillRect(lx0 + 1, ly0, lx1 - lx0 - 2, 1);
      ctx.fillStyle = "#555966";
      ctx.fillRect(lx0 + 1, ly0 + 1, lx1 - lx0 - 2, 3);
      ctx.fillStyle = "#424552";
      ctx.fillRect(lx0 + 1, ly0 + 4, lx1 - lx0 - 2, 5);
      ctx.fillStyle = "#2f313b";
      ctx.fillRect(lx0 + 1, ly0 + 9, lx1 - lx0 - 2, lh - 12);
      ctx.fillStyle = "rgba(12,13,18,0.8)";
      ctx.fillRect(lx0 + 1, ly0 + 9, lx1 - lx0 - 2, 1);
      ctx.fillStyle = "rgba(120,124,140,0.28)";
      ctx.fillRect(lx0 + 1, ly0 + 10, lx1 - lx0 - 2, 1);
      const blockCols = [lx0 + Math.round((lx1 - lx0) * 0.22), lx0 + Math.round((lx1 - lx0) * 0.78)];
      for (const bx of blockCols) {
        ctx.fillStyle = "rgba(11,12,17,0.78)";
        ctx.fillRect(bx, ly0 + 1, 1, lh - 6);
        ctx.fillStyle = "rgba(120,124,140,0.22)";
        ctx.fillRect(bx + 1, ly0 + 1, 1, lh - 6);
      }
      ctx.fillStyle = "#101117";
      ctx.fillRect(lx0, ly0, 2, lh);
      ctx.fillRect(lx1 - 2, ly0, 2, lh);
      for (const ex of [lx0 - 2, lx1 - 2]) {
        ctx.fillStyle = "#3b3d48";
        ctx.fillRect(ex, ly0 + 4, 4, lh - 4);
        ctx.fillStyle = "#787c89";
        ctx.fillRect(ex, ly0 + 4, 4, 1);
        ctx.fillStyle = "#5b5f6c";
        ctx.fillRect(ex + 1, ly0 + 5, 2, 3);
        ctx.fillStyle = "#101117";
        ctx.fillRect(ex + 3, ly0 + 4, 1, lh - 4);
        ctx.fillRect(ex, ly1 - 1, 4, 1);
      }
      for (const rx of [lx0 + 6, lx1 - 8]) {
        ctx.fillStyle = "#9aa0b0";
        ctx.fillRect(rx, ly0 + 5, 2, 2);
        ctx.fillStyle = "#17181f";
        ctx.fillRect(rx, ly0 + 7, 2, 1);
      }
      const speck = [0.18, 0.42, 0.63, 0.85];
      for (let i = 0; i < speck.length; i++) {
        ctx.fillStyle = i % 2 ? "rgba(20,21,28,0.55)" : "rgba(128,132,148,0.3)";
        ctx.fillRect(lx0 + Math.round((lx1 - lx0 - 8) * speck[i]) + 2, ly0 + 12 + i * 3 % 6, 2 + i % 2, 1);
      }
      ctx.fillStyle = "rgba(96,112,78,0.42)";
      ctx.fillRect(lx0 + 3, ly1 - 4, 3, 2);
      ctx.fillStyle = "rgba(112,52,40,0.35)";
      ctx.fillRect(lx1 - 7, ly0 + 11, 2, 4);
      const slotX0 = x0 - 2;
      const slotX1 = x1 + 2;
      const slotY0 = y0 - 5;
      const slotY1 = y0 + 1;
      ctx.fillStyle = "#090a10";
      ctx.fillRect(slotX0, slotY0, slotX1 - slotX0, slotY1 - slotY0);
      ctx.fillStyle = "rgba(0,0,0,0.6)";
      ctx.fillRect(slotX0, slotY0, slotX1 - slotX0, 1);
      ctx.fillStyle = "#63687a";
      ctx.fillRect(slotX0 - 1, slotY1, slotX1 - slotX0 + 2, 1);
      ctx.fillStyle = "#15161d";
      ctx.fillRect(slotX0 - 1, slotY1 + 1, slotX1 - slotX0 + 2, 1);
      ctx.fillStyle = "rgba(10,11,16,0.9)";
      ctx.fillRect(slotX0 - 1, slotY0 + 1, 1, slotY1 - slotY0 - 1);
      ctx.fillRect(slotX1, slotY0 + 1, 1, slotY1 - slotY0 - 1);
      ctx.fillStyle = variant === "ch1" ? "rgba(4,4,8,0.55)" : "rgba(4,5,10,0.55)";
      ctx.fillRect(lx0 - 2, baseY, lx1 - lx0 + 4, 2);
    }
    /** 문 뒤 통로 — 어둠 속 깊이(2장은 위로 이어지는 돌계단 + 달빛 한 줄기) */
    drawDoorwayRecess(ctx, op, variant) {
      const { x, y, w, h } = op;
      ctx.fillStyle = variant === "ch1" ? "#07080e" : "#060912";
      ctx.fillRect(x, y, w, h);
      if (variant === "ch2") {
        for (let i = 0; i < 5; i++) {
          const sy = y + h - 5 - i * 5;
          const sw = w - 6 - i * 2;
          ctx.fillStyle = `rgba(104,116,142,${(0.34 - i * 0.05).toFixed(3)})`;
          ctx.fillRect(x + 3 + i, sy, sw, 1);
          ctx.fillStyle = `rgba(38,44,60,${(0.55 - i * 0.07).toFixed(3)})`;
          ctx.fillRect(x + 3 + i, sy + 1, sw, 2);
        }
        ctx.fillStyle = "rgba(120,150,190,0.16)";
        ctx.fillRect(x + Math.round(w / 2) - 4, y + 2, 8, h - 8);
      } else {
        ctx.fillStyle = "rgba(42,56,80,0.4)";
        ctx.fillRect(x + 4, y + h - 18, w - 8, 12);
        ctx.fillStyle = "rgba(72,96,130,0.22)";
        ctx.fillRect(x + 8, y + h - 22, w - 16, 6);
      }
    }
    /** 바닥 미세 먼지 연기 — 문지방에서 피어오르는 낮은 먼지 + 떠도는 입자 */
    drawDoorCutsceneDust(ctx, op, dust, time, variant) {
      if (dust <= 0.01) return;
      const baseY = op.y + op.h;
      const cx = op.x + op.w / 2;
      ctx.fillStyle = variant === "ch1" ? `rgba(176,166,144,${(0.3 * dust).toFixed(3)})` : `rgba(150,158,176,${(0.3 * dust).toFixed(3)})`;
      ctx.fillRect(op.x - 4, baseY - 5, op.w + 8, 5);
      ctx.fillStyle = variant === "ch1" ? `rgba(198,188,166,${(0.24 * dust).toFixed(3)})` : `rgba(170,178,196,${(0.24 * dust).toFixed(3)})`;
      ctx.fillRect(op.x, baseY - 8, op.w, 3);
      for (let i = 0; i < 26; i++) {
        const h1 = hash2(i * 7 + 3, i * 13 + 1);
        const h2 = hash2(i * 11 + 5, i * 3 + 7);
        const h3 = hash2(i * 5 + 9, i * 17 + 2);
        const ph = ((time * (0.55 + h1 * 0.55) + h2) % 1 + 1) % 1;
        const x = cx + (h1 * 2 - 1) * (op.w * 0.72) + Math.sin((time + h3 * 3) * 3 + i) * 2;
        const y = baseY - 2 - ph * (14 + h2 * 14);
        const a = dust * (1 - ph) * (0.45 + h3 * 0.45);
        const size = 1 + Math.floor(h2 * 2.6);
        ctx.fillStyle = variant === "ch1" ? `rgba(206,196,172,${a.toFixed(3)})` : `rgba(176,184,204,${a.toFixed(3)})`;
        ctx.fillRect(Math.round(x), Math.round(y), size, size);
      }
      ctx.fillStyle = `rgba(16,15,20,${(0.3 * dust).toFixed(3)})`;
      ctx.fillRect(op.x - 2, baseY - 1, op.w + 4, 1);
    }
    /** 제1장 경비실 출입문 — 석조 문틀 + 철격자(아래→위) + 나무문(경첩 30° 스윙, 완료 후 반개방 유지) */
    drawGuardExitDoorway(ctx, rs, gateOpen, woodAngle, dust) {
      const g = DOOR_CUTSCENE.ch1;
      this.drawDoorwayRecess(ctx, g.opening, "ch1");
      this.drawDoorWoodSwing(ctx, g.opening, woodAngle, rs.time);
      this.drawGateIronVertical(ctx, g.opening, gateOpen, rs.time, "ch1");
      this.drawStoneDoorFrame(ctx, g.opening, g.jambW, g.lintelH, g.frameExtra, "ch1");
      this.drawDoorCutsceneDust(ctx, g.opening, dust, rs.time, "ch1");
    }
    /** 제2장 종루 상단 봉인 철문 — 석조 문틀 + 철문이 상인방 슬롯 안으로 아래→위 수직 슬라이드 */
    drawCh2TopSealDoorway(ctx, rs, gateOpen, dust) {
      const g = DOOR_CUTSCENE.ch2;
      this.drawDoorwayRecess(ctx, g.opening, "ch2");
      this.drawGateIronVertical(ctx, g.opening, gateOpen, rs.time, "ch2");
      this.drawStoneDoorFrame(ctx, g.opening, g.jambW, g.lintelH, g.frameExtra, "ch2");
      this.drawDoorCutsceneDust(ctx, g.opening, dust, rs.time, "ch2");
    }
    /**
     * 제2장 중앙 종실 통제 레버 — 석조 벽면에 박힌 낡은 철제 레버.
     * 외곽선을 낮추고 녹·체인·석재 접합(줄눈/균열)·이끼로 벽면과 섞는다.
     * 하단 작은 점 각인(· / ·· / ···)은 은은한 황동 각인으로 유지하며, 빨간 네모/눈금 힌트는 그리지 않는다.
     */
    drawCh2Lever(ctx, x, y, idx, up, solved, time) {
      ctx.fillStyle = "rgba(6,8,12,0.5)";
      ctx.fillRect(x - 5, y + 6, 5, 1);
      ctx.fillRect(x + 16, y + 13, 5, 1);
      ctx.fillRect(x - 4, y + 21, 4, 1);
      ctx.fillRect(x + 16, y + 26, 5, 1);
      ctx.fillStyle = "rgba(150,166,190,0.10)";
      ctx.fillRect(x - 5, y + 7, 5, 1);
      ctx.fillRect(x + 16, y + 14, 5, 1);
      const slab = ctx.createLinearGradient(0, y - 1, 0, y + 29);
      slab.addColorStop(0, "rgba(54,52,50,0.94)");
      slab.addColorStop(0.45, "rgba(40,39,38,0.95)");
      slab.addColorStop(1, "rgba(26,26,27,0.97)");
      ctx.fillStyle = slab;
      ctx.beginPath();
      ctx.moveTo(x - 1, y - 1);
      ctx.lineTo(x + 15, y - 1);
      ctx.lineTo(x + 19, y + 2);
      ctx.lineTo(x + 19, y + 27);
      ctx.lineTo(x + 16, y + 29);
      ctx.lineTo(x - 3, y + 29);
      ctx.lineTo(x - 3, y + 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(160,158,150,0.16)";
      ctx.fillRect(x - 1, y - 1, 16, 1);
      ctx.fillRect(x - 3, y + 2, 1, 21);
      ctx.fillStyle = "rgba(4,6,10,0.55)";
      ctx.fillRect(x - 3, y + 28, 22, 1);
      ctx.fillRect(x + 18, y - 1, 1, 30);
      ctx.fillStyle = "rgba(8,10,14,0.45)";
      ctx.fillRect(x - 3, y + 13, 22, 1);
      ctx.fillRect(x + 10, y - 1, 1, 14);
      ctx.fillStyle = "rgba(140,158,184,0.10)";
      ctx.fillRect(x - 3, y + 14, 22, 1);
      ctx.fillStyle = "rgba(5,7,11,0.65)";
      ctx.fillRect(x + 19, y + 8, 1, 2);
      ctx.fillRect(x + 20, y + 10, 1, 2);
      ctx.fillRect(x + 21, y + 12, 2, 1);
      ctx.fillRect(x - 2, y + 22, 1, 2);
      ctx.fillRect(x - 3, y + 24, 1, 2);
      ctx.fillStyle = "rgba(150,166,190,0.10)";
      ctx.fillRect(x + 19, y + 9, 1, 1);
      ctx.fillRect(x - 2, y + 23, 1, 1);
      const frameG = ctx.createLinearGradient(0, y + 4, 0, y + 24);
      frameG.addColorStop(0, "#35322e");
      frameG.addColorStop(0.5, "#262422");
      frameG.addColorStop(1, "#171614");
      ctx.fillStyle = frameG;
      ctx.fillRect(x + 1, y + 4, 14, 20);
      ctx.fillStyle = "rgba(120,112,100,0.28)";
      ctx.fillRect(x + 1, y + 4, 14, 1);
      ctx.fillRect(x + 1, y + 4, 1, 20);
      ctx.fillStyle = "rgba(4,4,6,0.6)";
      ctx.fillRect(x + 14, y + 4, 1, 20);
      ctx.fillRect(x + 1, y + 23, 14, 1);
      ctx.fillStyle = "#2e2b28";
      ctx.fillRect(x + 3, y + 2, 10, 3);
      ctx.fillStyle = "rgba(130,120,104,0.26)";
      ctx.fillRect(x + 4, y + 2, 8, 1);
      const bolts = [[x + 3, y + 6], [x + 12, y + 6], [x + 3, y + 21], [x + 12, y + 21]];
      for (let i = 0; i < bolts.length; i++) {
        const [bx, by] = bolts[i];
        ctx.fillStyle = "#4d453c";
        ctx.fillRect(bx, by, 2, 2);
        ctx.fillStyle = "rgba(168,150,124,0.5)";
        ctx.fillRect(bx, by, 1, 1);
        const rustLen = 2 + (i * 3 + idx) % 4;
        ctx.fillStyle = `rgba(132,74,40,${0.34 + i % 2 * 0.12})`;
        ctx.fillRect(bx, by + 2, 1, rustLen);
        ctx.fillStyle = "rgba(88,48,28,0.28)";
        ctx.fillRect(bx + 1, by + 2, 1, Math.max(1, rustLen - 1));
      }
      ctx.fillStyle = "rgba(84,132,108,0.30)";
      ctx.fillRect(x + 1, y + 19, 2, 4);
      ctx.fillRect(x + 13, y + 9, 1, 3);
      ctx.fillRect(x + 5, y + 2, 2, 1);
      ctx.fillStyle = "rgba(120,170,140,0.20)";
      ctx.fillRect(x + 1, y + 20, 1, 2);
      ctx.fillStyle = "rgba(4,5,8,0.92)";
      ctx.fillRect(x + 7, y + 7, 2, 13);
      ctx.fillRect(x + 6, y + 6, 4, 1);
      ctx.fillRect(x + 6, y + 20, 4, 1);
      ctx.fillStyle = "rgba(120,112,100,0.14)";
      ctx.fillRect(x + 9, y + 7, 1, 13);
      const chainLink = (cx, cy, horiz, hi) => {
        ctx.fillStyle = hi ? "rgba(142,128,106,0.78)" : "rgba(54,48,40,0.95)";
        if (horiz) ctx.fillRect(cx, cy, 2, 1);
        else ctx.fillRect(cx, cy, 1, 2);
        ctx.fillStyle = "rgba(16,14,12,0.85)";
        ctx.fillRect(cx, cy + 1, 1, 1);
      };
      const chainA = [
        [x - 2, y + 1, false],
        [x - 2, y + 3, true],
        [x - 1, y + 4, true],
        [x + 1, y + 4, false],
        [x + 1, y + 6, true],
        [x + 3, y + 6, false],
        [x + 3, y + 7, true],
        [x + 5, y + 7, false]
      ];
      for (let i = 0; i < chainA.length; i++) chainLink(chainA[i][0], chainA[i][1], chainA[i][2], i % 2 === 0);
      const chainB = [
        [x + 14, y + 18, false],
        [x + 14, y + 20, true],
        [x + 15, y + 21, false],
        [x + 16, y + 22, true],
        [x + 17, y + 23, false],
        [x + 18, y + 24, true],
        [x + 18, y + 26, false],
        [x + 19, y + 27, true]
      ];
      for (let i = 0; i < chainB.length; i++) chainLink(chainB[i][0], chainB[i][1], chainB[i][2], i % 2 === 1);
      ctx.fillStyle = "rgba(92,80,64,0.7)";
      ctx.fillRect(x - 3, y + 0, 2, 2);
      ctx.fillRect(x + 19, y + 27, 2, 2);
      ctx.fillStyle = "rgba(20,17,14,0.7)";
      ctx.fillRect(x - 3, y + 1, 1, 1);
      ctx.fillRect(x + 19, y + 28, 1, 1);
      const pivotX = x + 7;
      if (up) {
        ctx.fillStyle = "#8f98a8";
        ctx.fillRect(pivotX, y + 5, 2, 8);
        ctx.fillStyle = "rgba(210,220,236,0.6)";
        ctx.fillRect(pivotX, y + 5, 1, 8);
      } else {
        ctx.fillStyle = "#8f98a8";
        ctx.fillRect(pivotX, y + 14, 2, 8);
        ctx.fillStyle = "rgba(210,220,236,0.6)";
        ctx.fillRect(pivotX, y + 14, 1, 8);
      }
      const knobX = x + 6;
      const knobY = up ? y + 1 : y + 21;
      const kg = ctx.createRadialGradient(knobX + 2, knobY + 2, 0.5, knobX + 2, knobY + 2, 4);
      kg.addColorStop(0, "#d9b46c");
      kg.addColorStop(0.55, "#9a7a3d");
      kg.addColorStop(1, "#5a4522");
      ctx.fillStyle = kg;
      ctx.fillRect(knobX, knobY, 4, 4);
      ctx.fillStyle = "rgba(255,236,184,0.6)";
      ctx.fillRect(knobX + 1, knobY + 1, 1, 1);
      ctx.fillStyle = "#2b303a";
      ctx.fillRect(x + 6, y + 12, 4, 4);
      ctx.fillStyle = "#7b8494";
      ctx.fillRect(x + 7, y + 13, 2, 2);
      ctx.fillStyle = "rgba(220,228,240,0.55)";
      ctx.fillRect(x + 7, y + 13, 1, 1);
      const dots = idx + 1;
      const dotY = y + 26;
      for (let i = 0; i < dots; i++) {
        const dx = Math.round(x + 8 - dots + i * 2);
        ctx.fillStyle = "rgba(6,6,8,0.7)";
        ctx.fillRect(dx, dotY + 1, 1, 1);
        const da = 0.5 + 0.08 * Math.sin(time * 1.6 + idx);
        ctx.fillStyle = `rgba(196,164,104,${da.toFixed(3)})`;
        ctx.fillRect(dx, dotY, 1, 1);
      }
      if (solved) {
        ctx.fillStyle = "rgba(104,168,124,0.85)";
        ctx.fillRect(x + 13, y + 2, 2, 2);
        ctx.fillStyle = "rgba(180,226,194,0.5)";
        ctx.fillRect(x + 13, y + 2, 1, 1);
      }
      ctx.fillStyle = "rgba(50,84,62,0.55)";
      ctx.fillRect(x - 4, y + 26, 4, 3);
      ctx.fillRect(x + 15, y + 27, 5, 3);
      ctx.fillStyle = "rgba(96,140,96,0.35)";
      ctx.fillRect(x - 3, y + 26, 2, 1);
      ctx.fillRect(x + 17, y + 27, 2, 1);
      ctx.fillStyle = "rgba(12,16,14,0.5)";
      ctx.fillRect(x - 4, y + 29, 24, 1);
    }
    /** 개별 PNG 슬롯을 정확한 월드 사각형(p.x,p.y,p.w,p.h)으로 그린다. 없으면 false. */
    drawObjectExact(ctx, key, x, y, w, h) {
      const cv = this.assets.resized(key, Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
      if (!cv) return false;
      ctx.drawImage(cv, Math.round(x), Math.round(y));
      return true;
    }
    /**
     * 제2장 필터 OFF 반전 표지(`obj_relief_sign_inverted`) — 원본 PNG는 건드리지 않고,
     * 캔버스에서 밝기·채도를 눌러 네온 같은 선혈 붉은빛을 걷어낸 말라붙은 암적색으로 그린다.
     * 가산 혼합 후광·맥동 발광은 없다. X자와 통제 실루엣은 어둠 속에서도 형체만 남는다.
     */
    drawReliefSignInverted(ctx, p) {
      const w = Math.max(1, Math.round(p.w + 6));
      const h = Math.max(1, Math.round(p.h + 4));
      const ck = `${this.assets.revision}|${w}x${h}`;
      let cv = this.reliefSignTintCache.get(ck);
      if (!cv) {
        const base = this.assets.resized("obj_relief_sign_inverted", w, h);
        if (!base) return false;
        cv = makeCanvas(w, h);
        const c = cv.getContext("2d");
        c.imageSmoothingEnabled = false;
        c.filter = "brightness(0.68) saturate(0.62) sepia(0.22) contrast(1.08)";
        c.drawImage(base, 0, 0);
        c.filter = "none";
        c.globalCompositeOperation = "source-atop";
        c.fillStyle = "rgba(56,18,14,0.22)";
        c.fillRect(0, 0, w, h);
        c.globalCompositeOperation = "source-over";
        this.reliefSignTintCache.set(ck, cv);
      }
      ctx.drawImage(cv, Math.round(p.x - 3), Math.round(p.y - 2));
      return true;
    }
    /** 개별 PNG 슬롯을 비율 유지(contain)로 rect 안에 맞춰 아래쪽 중앙에 그린다. 없으면 false. */
    drawObjectContain(ctx, key, x, y, w, h) {
      const img = this.assets.image(key);
      if (!img) return false;
      const ar = img.naturalWidth / Math.max(1, img.naturalHeight);
      let dw = w;
      let dh = w / ar;
      if (dh > h) {
        dh = h;
        dw = h * ar;
      }
      const dx = Math.round(x + (w - dw) / 2);
      const dy = Math.round(y + h - dh);
      const cv = this.assets.resized(key, Math.max(1, Math.round(dw)), Math.max(1, Math.round(dh)));
      if (!cv) return false;
      ctx.drawImage(cv, dx, dy);
      return true;
    }
    /** 책상 위 양초 두 자루의 일렁이는 불꽃 — 책상 PNG/내장 도트 위에 공통으로 얹는다. */
    drawDeskFlames(ctx, p, time) {
      for (const [cxi, seed] of [
        [p.x + 22, 0.3],
        [p.x + 42, 1.7]
      ]) {
        const cy0 = p.y + 12;
        const fl = 0.72 + 0.28 * Math.sin(time * 9 + seed);
        px(ctx, cxi, cy0 - 7, 2, 3, `rgba(255,166,64,${0.92 * fl})`);
        px(ctx, cxi, cy0 - 8, 1, 1, `rgba(255,232,164,${0.9 * fl})`);
        px(ctx, cxi, cy0 - 6, 1, 1, `rgba(255,244,206,${0.95 * fl})`);
        px(ctx, cxi, cy0 - 9, 1, 1, `rgba(255,196,96,${0.5 * fl})`);
      }
    }
    /* ─────────────────────────── 지면 ─────────────────────────── */
    /** 타원 접지 그림자 — 여러 겹의 반투명 타원으로 가장자리가 부드러운 접촉 그림자를 만든다. */
    softShadowEllipse(ctx, cx, cy, rx, ry, alpha) {
      ctx.save();
      ctx.fillStyle = `rgba(4,5,9,${alpha * 0.32})`;
      ctx.beginPath();
      ctx.ellipse(cx + rx * 0.14, cy + ry * 0.22, rx * 1.2, ry * 1.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(4,5,9,${alpha * 0.62})`;
      ctx.beginPath();
      ctx.ellipse(cx + rx * 0.04, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(3,4,8,${alpha})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.58, ry * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    /**
     * 바닥 접지 그림자 — 건물·소품의 밑동에 깜리는 작은 타원 접촉 그림자.
     * 그림자 방향은 광원(좌상단) 기준으로 항상 아랫쪽 + 살짝 오른쪽으로 일관되게 흐른다.
     */
    drawGroundShadows(ctx, rs) {
      for (const b of rs.scene.buildings) {
        this.drawBuildingGroundShadow(ctx, b);
      }
      for (const p of rs.scene.props) {
        if (p.kind === "lever" || p.kind === "roster" || p.kind === "frame") continue;
        if (p.kind === "doorInterior" || p.kind === "shelf") continue;
        if (p.kind === "reliefSign" || p.kind === "clueSheet" || p.kind === "ch2Lever" || p.kind === "gate" || p.kind === "exitDoor" || p.kind === "barDoor" || p.kind === "bellRope" || p.kind === "bell" || // 제2장 보강 소품(바닥 각인·균열·촛농·벽면 촛대·이끼·종지기 잔재) — 이미지 자체에 접지가 있어 그림자 타원을 따로 깔지 않는다
        p.kind === "ch2Deco" || p.kind === "ch1Deco" || p.kind === "ringerRelic")
          continue;
        const isPillar = p.kind === "pillar";
        const isCh2Crate = p.kind === "crate" && p.id.startsWith("p_ch2_crate");
        const cx = p.x + p.w / 2;
        const bottom = p.y + p.h + (isPillar ? 8 : 0);
        const isLamp = p.kind === "lamp";
        const isCrate = p.kind === "crate";
        const isTree = p.kind === "tree";
        const isDesk = p.kind === "desk";
        const rx = isPillar ? p.w * 0.8 : isCh2Crate ? Math.max(6, p.w * 0.48) : isLamp ? 8.2 : isCrate ? Math.max(5.5, p.w * 0.58) : isTree ? 6.2 : Math.max(5, p.w * 0.56);
        const ry = isPillar ? 4.4 : isLamp ? 3 : isCrate ? 2.9 : isTree ? 2.8 : isDesk ? 3.2 : 3.1;
        this.softShadowEllipse(ctx, cx + 1.8, bottom + 0.4, rx * 1.26, ry * 1.3, isPillar ? 0.36 : 0.24);
        this.softShadowEllipse(ctx, cx + 0.3, bottom - 0.3, rx, ry, isPillar ? 0.64 : 0.5);
        if (isPillar) this.softShadowEllipse(ctx, cx, bottom - 0.2, rx * 0.72, ry * 0.66, 0.5);
      }
    }
    /* ─────────────────────────── 제1장 성문·광장 그래픽 보완 ─────────────────────────── */
    /**
     * 마을(제1장) 정적 디테일 캔버스 생성(최초 1회).
     * 평탄한 회색 벽/바닥을 【석재 음영 · 습기 · 균열 · 이끼 · 젖은 자갈 광택】으로 분리한다.
     */
    /**
     * 건물 밑동 접지 — 흙·이끼 어프런 + 우하단으로 길게 드리운 넓은 투사 그림자(cast shadow) + 측면 그림자 + 다층 접촉 AO.
     * v8 두께감: 건물 뒤쪽에 두꺼운 내부 공간이 있는 것처럼 건물 오른쪽·아래로 넓게 드리우는 그림자를 키웠다.
     */
    drawBuildingGroundShadow(ctx, b) {
      const cx = b.x + b.w / 2;
      const bottom = b.y + b.h + 2;
      const wide = b.w + 34;
      ctx.save();
      const cast = ctx.createLinearGradient(b.x + b.w * 0.3, bottom - 12, b.x + b.w + 48, bottom + 34);
      cast.addColorStop(0, "rgba(3,4,8,0.52)");
      cast.addColorStop(0.5, "rgba(3,4,8,0.36)");
      cast.addColorStop(0.82, "rgba(3,4,8,0.16)");
      cast.addColorStop(1, "rgba(3,4,8,0)");
      ctx.fillStyle = cast;
      ctx.beginPath();
      ctx.moveTo(b.x + 6, bottom - 16);
      ctx.lineTo(b.x + b.w - 2, bottom - 7);
      ctx.lineTo(b.x + b.w + 46, bottom + 12);
      ctx.lineTo(b.x + b.w + 30, bottom + 32);
      ctx.lineTo(b.x + 34, bottom + 25);
      ctx.lineTo(b.x + 8, bottom + 11);
      ctx.closePath();
      ctx.fill();
      if (b.h >= 40) {
        const sideH = ctx.createLinearGradient(b.x + b.w - 2, 0, b.x + b.w + 22, 0);
        sideH.addColorStop(0, "rgba(3,4,8,0.46)");
        sideH.addColorStop(0.55, "rgba(3,4,8,0.2)");
        sideH.addColorStop(1, "rgba(3,4,8,0)");
        ctx.fillStyle = sideH;
        const sy0 = b.y + Math.min(26, b.h * 0.3);
        ctx.fillRect(b.x + b.w - 2, sy0, 24, bottom - sy0 + 20);
      }
      const apron = ctx.createRadialGradient(cx, bottom - 8, 4, cx, bottom - 8, wide * 0.72);
      apron.addColorStop(0, "rgba(9,12,14,0.58)");
      apron.addColorStop(0.5, "rgba(24,27,24,0.34)");
      apron.addColorStop(0.82, "rgba(42,50,40,0.14)");
      apron.addColorStop(1, "rgba(42,50,40,0)");
      ctx.fillStyle = apron;
      ctx.beginPath();
      ctx.ellipse(cx, bottom - 8, wide * 0.72, b.h * 0.26 + 9, 0, 0, Math.PI * 2);
      ctx.fill();
      this.softShadowEllipse(ctx, cx + 8, bottom + 3.2, wide * 0.55, 9.6, 0.46);
      this.softShadowEllipse(ctx, cx + 2.5, bottom + 1, wide * 0.5, 4.8, 0.64);
      const baseG = ctx.createLinearGradient(0, bottom - 6, 0, bottom + 4);
      baseG.addColorStop(0, "rgba(3,4,8,0)");
      baseG.addColorStop(0.7, "rgba(3,4,8,0.5)");
      baseG.addColorStop(1, "rgba(3,4,8,0)");
      ctx.fillStyle = baseG;
      ctx.fillRect(b.x + 4, bottom - 6, b.w - 8, 10);
      for (let i = 0; i < 38; i++) {
        const rx = b.x - 8 + hash2(i, b.x, 91) * (b.w + 16);
        const ry = bottom - 12 + hash2(i, b.y, 97) * 20;
        const green = hash2(i, 3, 101) > 0.36;
        ctx.fillStyle = green ? "rgba(40,62,46,0.32)" : "rgba(15,13,12,0.34)";
        ctx.fillRect(Math.round(rx), Math.round(ry), 2 + i % 3, 1 + i % 2);
      }
      ctx.restore();
    }
    /** 건물 앞면 마감 — 하단 그늘/이끼 그라데이션 + 문 앞 돌계단·문지방 돌출 */
    drawBuildingFrontOverlay(ctx, b) {
      const bottom = b.y + b.h + 2;
      const cx = b.door?.x ?? b.x + b.w / 2;
      if (b.kind === "guardhouse" || b.kind === "marta") {
        const isGuard = b.kind === "guardhouse";
        const k = isGuard ? 4 / 3 : 1.4;
        const evenW = (v) => Math.round(v * k / 2) * 2;
        ctx.save();
        const g = ctx.createLinearGradient(0, bottom - 15 * k, 0, bottom + 8 * k);
        g.addColorStop(0, "rgba(7,9,12,0)");
        g.addColorStop(0.46, "rgba(7,9,12,0.20)");
        g.addColorStop(0.74, "rgba(6,8,10,0.43)");
        g.addColorStop(0.88, "rgba(26,34,26,0.24)");
        g.addColorStop(1, "rgba(20,26,20,0)");
        ctx.fillStyle = g;
        if (isGuard) ctx.fillRect(cx - evenW(74), bottom - 15 * k, evenW(148), 23 * k);
        else ctx.fillRect(b.x + 4, bottom - 15 * k, b.w - 4, 23 * k);
        for (let i = 0; i < 22; i++) {
          const mx = b.x + 3 + hash2(i, b.y, 151) * (b.w - 6);
          const my = bottom - 3 * k + hash2(i, b.x, 157) * 6 * k;
          ctx.fillStyle = i % 3 === 0 ? "rgba(68,94,66,0.25)" : "rgba(32,46,34,0.36)";
          ctx.fillRect(Math.round(mx), Math.round(my), Math.max(2, Math.round((2 + i % 4) * k)), Math.max(1, Math.round(k)));
        }
        if (isGuard) {
          this.drawStoneStep(ctx, cx, bottom - Math.round(9 * k), evenW(38), Math.max(2, Math.round(5 * k)), 3);
          this.drawStoneStep(ctx, cx, bottom - Math.round(4 * k), evenW(46), Math.max(2, Math.round(5 * k)), 5);
        } else {
          this.drawStoneStep(ctx, cx, bottom - Math.round(10 * k), evenW(28), Math.max(2, Math.round(4 * k)), 2);
          this.drawStoneStep(ctx, cx, bottom - Math.round(6 * k), evenW(34), Math.max(2, Math.round(5 * k)), 4);
        }
        ctx.restore();
      }
    }
    /** 문지방/돌계단 한 단 — 윗면 달빛, 앞면 그늘, 좌우 AO, 이음줄. 중심 cx 기준 좌우 완전 대칭. */
    drawStoneStep(ctx, cx, y, w, h, seed) {
      const x0 = Math.round(cx - w / 2);
      ctx.fillStyle = "rgba(2,3,6,0.58)";
      ctx.fillRect(x0 - 2, y + h, w + 4, 2);
      ctx.fillStyle = "#1a1c24";
      ctx.fillRect(x0 - 1, y - 1, w + 2, h + 2);
      ctx.fillStyle = "#4a5060";
      ctx.fillRect(x0, y, w, Math.max(2, h - 2));
      ctx.fillStyle = "#7c8497";
      ctx.fillRect(x0 + 1, y, w - 2, 1);
      ctx.fillStyle = "#5d6578";
      ctx.fillRect(x0 + 2, y + 1, w - 4, 1);
      ctx.fillStyle = "#2b2f3b";
      ctx.fillRect(x0, y + h - 2, w, 2);
      ctx.fillStyle = "#12141b";
      ctx.fillRect(x0, y + h - 1, w, 1);
      const cxi = Math.round(cx);
      const half = Math.floor(w / 2);
      let d = 5 + seed % 3;
      while (d <= half - 3) {
        for (const sgn of [-1, 1]) {
          const sx = sgn < 0 ? cxi - d : cxi + d - 1;
          ctx.fillStyle = "rgba(11,13,18,0.7)";
          ctx.fillRect(sx, y + 1, 1, h - 2);
          ctx.fillStyle = "rgba(128,138,158,0.3)";
          ctx.fillRect(sgn < 0 ? sx - 1 : sx + 1, y + 1, 1, 1);
        }
        d += 9;
      }
      ctx.fillStyle = "rgba(50,72,52,0.5)";
      ctx.fillRect(x0 + seed % 3, y + h - 2, 3, 1);
      ctx.fillRect(x0 + w - 3 - seed % 3, y + h - 2, 3, 1);
      ctx.fillRect(x0 + 1 + seed % 2, y + 1, 2, 1);
      ctx.fillRect(x0 + w - 3 - seed % 2, y + 1, 2, 1);
    }
    ensureVillageDetail(map) {
      if (this.villageDetailBuilt && this.villageDetail) return;
      this.villageDetailBuilt = true;
      const W = map.widthPx;
      const H = map.heightPx;
      const cv = makeCanvas(W, H);
      const c = cv.getContext("2d");
      if (!c) return;
      c.imageSmoothingEnabled = false;
      const rnd = (a, b = 0) => hash2(a, 37 + b, 2026);
      const tileAt = (px_, py_) => map.tileAtPixel(px_, py_);
      const walkable = (px_, py_) => tileAt(px_, py_) !== 5 /* WallStone */;
      const GATE_Y = 384;
      const gateGrad = c.createLinearGradient(0, GATE_Y, 0, H);
      gateGrad.addColorStop(0, "rgba(26,40,62,0)");
      gateGrad.addColorStop(0.45, "rgba(24,38,60,0.12)");
      gateGrad.addColorStop(1, "rgba(18,30,50,0.30)");
      c.fillStyle = gateGrad;
      c.fillRect(0, GATE_Y, W, H - GATE_Y);
      const plazaWarm = c.createRadialGradient(330, 250, 30, 330, 250, 250);
      plazaWarm.addColorStop(0, "rgba(120,100,70,0.08)");
      plazaWarm.addColorStop(1, "rgba(120,100,70,0)");
      c.fillStyle = plazaWarm;
      c.fillRect(0, 60, W, 360);
      for (let ty = 0; ty < map.rows; ty++) {
        for (let tx = 0; tx < map.cols; tx++) {
          if (map.tile(tx, ty) !== 5 /* WallStone */) continue;
          const x = tx * 16;
          const y = ty * 16;
          c.fillStyle = "rgba(18,26,42,0.55)";
          c.fillRect(x, y, 16, 16);
          c.fillStyle = "rgba(150,170,200,0.14)";
          c.fillRect(x, y, 16, 1);
          c.fillStyle = "rgba(4,6,11,0.55)";
          c.fillRect(x, y + 14, 16, 2);
          c.fillStyle = "rgba(6,8,13,0.5)";
          c.fillRect(x, y + 7, 16, 1);
          c.fillStyle = "rgba(150,166,190,0.08)";
          c.fillRect(x, y + 8, 16, 1);
          const joint = 4 + Math.floor(rnd(tx * 13 + ty, 1) * 9);
          c.fillStyle = "rgba(6,8,13,0.42)";
          c.fillRect(x + joint, y, 1, 7);
          c.fillRect(x + (joint + 8) % 15, y + 8, 1, 7);
          if (ty === map.rows - 1 || rnd(tx, ty + 5) > 0.45) {
            const mossA = 0.18 + rnd(tx, ty + 9) * 0.22;
            c.fillStyle = `rgba(44,74,54,${mossA.toFixed(3)})`;
            c.fillRect(x + 1, y + 13, 14, 3);
            c.fillStyle = `rgba(88,128,82,${(mossA * 0.5).toFixed(3)})`;
            c.fillRect(x + 3, y + 13, 5, 1);
          }
          if (rnd(tx + 21, ty + 3) > 0.8) {
            c.fillStyle = "rgba(5,7,11,0.6)";
            const cx0 = x + 2 + Math.floor(rnd(tx, ty + 2) * 10);
            c.fillRect(cx0, y + 2, 1, 4);
            c.fillRect(cx0 + 1, y + 6, 1, 3);
            c.fillRect(cx0, y + 9, 1, 4);
          }
        }
      }
      for (let i = 0; i < 26; i++) {
        let cx0 = 40 + rnd(i, 11) * (W - 80);
        let cy0 = 60 + rnd(i, 12) * (H - 100);
        if (!walkable(cx0, cy0) || tileAt(cx0, cy0) === 0 /* Grass */) continue;
        let ang = rnd(i, 13) * Math.PI * 2;
        const steps = 4 + Math.floor(rnd(i, 14) * 7);
        c.fillStyle = "rgba(6,8,12,0.5)";
        for (let k = 0; k < steps; k++) {
          ang += (rnd(i * 7 + k, 15) - 0.5) * 1.2;
          const nx = cx0 + Math.cos(ang) * 3;
          const ny = cy0 + Math.sin(ang) * 3;
          c.fillRect(Math.round(cx0), Math.round(cy0), 1, 1);
          c.fillStyle = "rgba(162,178,198,0.09)";
          c.fillRect(Math.round(cx0) + 1, Math.round(cy0) + 1, 1, 1);
          c.fillStyle = "rgba(6,8,12,0.5)";
          cx0 = nx;
          cy0 = ny;
          if (k === 3 && rnd(i, 16) > 0.5) {
            c.fillRect(Math.round(cx0) + 1, Math.round(cy0), 1, 1);
            c.fillRect(Math.round(cx0) + 2, Math.round(cy0) + 1, 1, 1);
          }
        }
      }
      const damp = (x, y, rx, ry, col, a) => {
        c.save();
        c.translate(x, y);
        c.scale(1, ry / rx);
        const g = c.createRadialGradient(0, 0, 1, 0, 0, rx);
        g.addColorStop(0, col.replace("A", a.toFixed(3)));
        g.addColorStop(1, col.replace("A", "0"));
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, rx, 0, Math.PI * 2);
        c.fill();
        c.restore();
      };
      for (let i = 0; i < 40; i++) {
        const x = 20 + rnd(i, 21) * (W - 40);
        const y = 30 + rnd(i, 22) * (H - 40);
        const rx = 12 + rnd(i, 23) * 26;
        const ry = 5 + rnd(i, 24) * 10;
        const green = rnd(i, 25) > 0.35;
        damp(x, y, rx, ry, green ? "rgba(48,80,58,A)" : "rgba(12,22,34,A)", green ? 0.22 : 0.24);
      }
      for (let i = 0; i < 10; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const x = 448 + side * (24 + rnd(i, 31) * 14);
        const y = 524 + rnd(i, 32) * 26;
        damp(x, y, 10 + rnd(i, 33) * 12, 5 + rnd(i, 34) * 4, "rgba(54,94,78,A)", 0.1 + rnd(i, 35) * 0.08);
        damp(x + 2, y + 2, 8, 4, "rgba(16,28,44,A)", 0.18);
      }
      for (let i = 0; i < 14; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const sx = 448 + side * (18 + Math.floor(rnd(i, 41) * 20));
        const sy = 474 + Math.floor(rnd(i, 42) * 32);
        const len = Math.min(540 - sy, 10 + Math.floor(rnd(i, 43) * 24));
        c.fillStyle = `rgba(10,20,22,${(0.2 + rnd(i, 44) * 0.2).toFixed(3)})`;
        c.fillRect(sx, sy, 1, len);
        c.fillStyle = `rgba(70,110,86,${(0.12 + rnd(i, 45) * 0.14).toFixed(3)})`;
        c.fillRect(sx + 1, sy + 2, 1, Math.floor(len * 0.6));
      }
      for (let i = 0; i < 240; i++) {
        const gateZone = i % 3 !== 0;
        const x = gateZone ? 330 + rnd(i, 51) * 240 : 140 + rnd(i, 51) * 420;
        const y = gateZone ? GATE_Y + 20 + rnd(i, 52) * 200 : 170 + rnd(i, 52) * 240;
        if (!walkable(x, y) || tileAt(x, y) === 0 /* Grass */) continue;
        const len = 1 + Math.floor(rnd(i, 53) * 4);
        const a = 0.06 + rnd(i, 54) * 0.14;
        c.fillStyle = `rgba(150,186,220,${a.toFixed(3)})`;
        c.fillRect(Math.round(x), Math.round(y), len, 1);
        if (rnd(i, 55) > 0.6) {
          c.fillStyle = "rgba(200,224,246,0.12)";
          c.fillRect(Math.round(x) + 1, Math.round(y), 1, 1);
        }
      }
      damp(480 + 32, 256 + 16, 64 * 0.9, 32 * 0.95, "rgba(10,20,32,A)", 0.4);
      for (let y = 400; y < 596; y += 3) {
        const wob = Math.sin(y * 0.09) * 2;
        c.fillStyle = "rgba(8,12,16,0.22)";
        c.fillRect(433 + wob, y, 2, 2);
        c.fillRect(463 - wob, y, 2, 2);
      }
      c.fillStyle = "rgba(130,148,172,0.10)";
      c.fillRect(414, 546, 8, 1);
      c.fillRect(474, 546, 8, 1);
      {
        const px0 = 328;
        const py0 = 262;
        c.save();
        c.strokeStyle = "rgba(214,165,87,0.22)";
        c.lineWidth = 1;
        c.beginPath();
        c.ellipse(px0, py0 + 4, 34, 22, 0, 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = "rgba(160,182,210,0.12)";
        c.beginPath();
        c.ellipse(px0, py0 + 4, 38, 25, 0, 0, Math.PI * 2);
        c.stroke();
        for (let k = 0; k < 8; k++) {
          const ang = k / 8 * Math.PI * 2;
          c.fillStyle = "rgba(240,205,138,0.32)";
          c.fillRect(Math.round(px0 + Math.cos(ang) * 36) - 1, Math.round(py0 + 4 + Math.sin(ang) * 23), 2, 2);
        }
        c.restore();
      }
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        const lx = Math.round(486 + t * 178);
        const ly = Math.round(330 - t * 32 + Math.sin(t * 5) * 3);
        c.fillStyle = "rgba(176,190,208,0.16)";
        c.fillRect(lx, ly, 7, 2);
        c.fillStyle = "rgba(6,8,12,0.28)";
        c.fillRect(lx, ly + 2, 7, 1);
      }
      c.fillStyle = "rgba(150,58,42,0.5)";
      c.fillRect(632, 300, 5, 9);
      c.fillStyle = "rgba(214,120,80,0.35)";
      c.fillRect(632, 300, 5, 2);
      for (let i = 0; i < 22; i++) {
        const t = i / 21;
        const wx = Math.round(126 + t * 88 + Math.sin(i * 1.7) * 2);
        const wy = Math.round(430 + t * 26 + Math.cos(i * 1.3) * 2);
        c.fillStyle = `rgba(96,30,32,${(0.1 + rnd(i, 71) * 0.14).toFixed(3)})`;
        c.fillRect(wx, wy, 2 + Math.floor(rnd(i, 72) * 2), 1);
      }
      c.fillStyle = "rgba(8,10,12,0.25)";
      for (let x = 130; x < 214; x += 4) {
        const y = 424 + Math.sin(x * 0.11) * 2;
        c.fillRect(x, Math.round(y), 2, 2);
        c.fillRect(x, Math.round(y) + 8, 2, 2);
      }
      for (let y = 150; y < 206; y += 4) {
        c.fillStyle = "rgba(14,18,26,0.34)";
        c.fillRect(434, y, 2, 3);
        c.fillRect(464, y, 2, 3);
      }
      {
        for (let y = 188; y < 390; y += 2) {
          const wob = Math.sin(y * 0.19) * 4 + (rnd(y, 201) - 0.5) * 8;
          for (let k = 0; k < 3; k++) {
            const len = 3 + Math.floor(rnd(y + k * 7, 202) * 8);
            const a = 0.1 + rnd(y + k * 13, 203) * 0.16;
            c.fillStyle = `rgba(34,28,24,${a.toFixed(3)})`;
            c.fillRect(Math.round(253 + wob * 0.4 + k * 3), y + k % 2, len, 2);
            c.fillStyle = `rgba(62,51,42,${(a * 0.7).toFixed(3)})`;
            c.fillRect(Math.round(255 + wob * 0.5 + k * 4), y + 1, Math.max(1, len - 3), 1);
          }
          if (y % 4 === 0) {
            const sx = 247 + Math.floor(rnd(y, 204) * 6);
            const sy = y + Math.floor(rnd(y, 205) * 2);
            c.fillStyle = "rgba(74,80,96,0.58)";
            c.fillRect(sx, sy, 3 + y % 3, 2);
            c.fillStyle = "rgba(132,142,164,0.38)";
            c.fillRect(sx, sy, 2 + y % 2, 1);
            c.fillStyle = "rgba(14,16,22,0.5)";
            c.fillRect(sx, sy + 2, 3 + y % 3, 1);
          }
        }
        for (let x = 188; x < 262; x += 3) {
          const a = 0.1 + rnd(x, 211) * 0.13;
          const len = 3 + Math.floor(rnd(x, 212) * 5);
          c.fillStyle = `rgba(32,27,24,${a.toFixed(3)})`;
          c.fillRect(x, 381 + Math.round(Math.sin(x * 0.21) * 2), len, 3);
          if (x % 6 === 0) {
            c.fillStyle = "rgba(68,76,92,0.5)";
            c.fillRect(x + 1, 377 + Math.round(rnd(x, 213) * 3), 3, 2);
            c.fillStyle = "rgba(128,138,160,0.32)";
            c.fillRect(x + 1, 377 + Math.round(rnd(x, 214) * 3), 2, 1);
          }
        }
        damp(230, 210, 100, 22, "rgba(12,15,15,A)", 0.44);
        damp(230, 211, 82, 10, "rgba(44,64,48,A)", 0.18);
        damp(672, 291, 108, 24, "rgba(10,13,15,A)", 0.5);
        damp(672, 292, 86, 12, "rgba(42,62,48,A)", 0.2);
        for (let i = 0; i < 54; i++) {
          const t = rnd(i, 221);
          const lx = 640 + rnd(i, 222) * 64;
          const ly = 294 + t * 56 + (rnd(i, 223) - 0.5) * 10;
          c.fillStyle = `rgba(112,122,142,${(0.1 + rnd(i, 224) * 0.14).toFixed(3)})`;
          c.fillRect(Math.round(lx), Math.round(ly), 2 + i % 3, 2);
          c.fillStyle = "rgba(8,10,14,0.22)";
          c.fillRect(Math.round(lx), Math.round(ly) + 2, 3, 1);
        }
      }
      this.villageDetail = cv;
    }
    /** 마을 정적 디테일 레이어를 화면 범위만큼 블릿한다(월드 좌표계). */
    drawVillageGroundDetail(ctx, camX, camY) {
      const cv = this.villageDetail;
      if (!cv) return;
      const sx = Math.max(0, Math.min(cv.width - VIEW_W, camX));
      const sy = Math.max(0, Math.min(cv.height - VIEW_H, camY));
      ctx.drawImage(cv, sx, sy, VIEW_W, VIEW_H, sx, sy, VIEW_W, VIEW_H);
    }
    /** 안개·광휘 위에 아치 개구부 안쪽을 다시 어둡게 눌러 주는 터널 음영(화면 공간). strength 1 = 기본, 통과 중에는 0.32 */
    drawGateDepthShade(ctx, camX, camY, strength = 1) {
      const cx = GATE.cx - camX;
      const bottom = GATE.bottom - camY;
      const spring = GATE.spring - camY;
      const apex = GATE.apex - camY;
      const halfW = GATE.halfW;
      if (cx < -halfW - 4 || cx > VIEW_W + halfW + 4 || bottom < -4 || apex > VIEW_H + 4) return;
      const archPath = (inset) => {
        const l = cx - halfW + inset;
        const r = cx + halfW - inset;
        const sp = spring + inset * 0.4;
        const ap = apex + inset * 0.95;
        ctx.beginPath();
        ctx.moveTo(l, bottom);
        ctx.lineTo(l, sp);
        ctx.quadraticCurveTo(l, ap + 5, cx, ap);
        ctx.quadraticCurveTo(r, ap + 5, r, sp);
        ctx.lineTo(r, bottom);
        ctx.closePath();
      };
      ctx.save();
      archPath(2.2);
      ctx.clip();
      const k = clamp(strength, 0, 1);
      const g = ctx.createLinearGradient(0, apex, 0, bottom);
      g.addColorStop(0, `rgba(1,2,4,${(0.72 * k).toFixed(3)})`);
      g.addColorStop(0.42, `rgba(2,3,5,${(0.56 * k).toFixed(3)})`);
      g.addColorStop(0.78, `rgba(3,4,8,${(0.36 * k).toFixed(3)})`);
      g.addColorStop(1, `rgba(4,6,10,${(0.18 * k).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(cx - halfW - 1, apex - 2, halfW * 2 + 2, bottom - apex + 2);
      for (let i = 2; i >= 1; i--) {
        archPath(2.2 + i * 2.4);
        ctx.strokeStyle = i === 1 ? "rgba(96,118,148,0.18)" : "rgba(62,78,102,0.11)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(120,156,192,0.12)";
      ctx.fillRect(cx - 3, bottom - 11, 6, 1);
      ctx.restore();
      ctx.save();
      archPath(0.6);
      ctx.strokeStyle = "rgba(186,206,234,0.18)";
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.restore();
    }
    /** 젖은 자갈 표면의 은은한 반짝임과 빗방울 잔물결(성문 앞·물웅덩이 주변). */
    drawVillageWetGlints(ctx, rs, camX, camY) {
      const t = rs.time;
      const spots = [
        [430, 540],
        [446, 560],
        [462, 532],
        [410, 588],
        [482, 574],
        [470, 548],
        [436, 584],
        [454, 516],
        [392, 440],
        [402, 452],
        [508, 270],
        [530, 280],
        [360, 472],
        [372, 460],
        [520, 440]
      ];
      for (let i = 0; i < spots.length; i++) {
        const [x, y] = spots[i];
        if (x < camX - 8 || x > camX + VIEW_W + 8 || y < camY - 8 || y > camY + VIEW_H + 8) continue;
        const ph = t * (1.6 + i % 3 * 0.5) + i * 1.37;
        const tw = Math.max(0, Math.sin(ph));
        if (tw < 0.25) continue;
        const len = 2 + i % 3 + Math.floor(tw * 2);
        px(ctx, x, y, len, 1, `rgba(176,206,236,${(tw * 0.28).toFixed(3)})`);
        if (tw > 0.7) px(ctx, x + 1, y - 1, 1, 1, `rgba(228,240,252,${(tw * 0.3).toFixed(3)})`);
      }
      for (let i = 0; i < 8; i++) {
        const phase = (t * 0.9 + i * 0.37) % 1;
        const x = i < 5 ? 392 + (i * 29 + 11) % 92 : 492 + i * 17 % 44;
        const y = i < 5 ? 556 + (i * 13 + 7) % 40 : 262 + i * 9 % 22;
        if (x < camX - 6 || x > camX + VIEW_W + 6 || y < camY - 6 || y > camY + VIEW_H + 6) continue;
        const r = 1 + phase * 3.2;
        ctx.save();
        ctx.strokeStyle = `rgba(190,214,238,${(0.22 * (1 - phase)).toFixed(3)})`;
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    /* ─────────────────────────── 남문 좌우 석조 성벽 ─────────────────────────── */
    /**
     * 제1장 남문 좌우 석조 성벽 — 성문 아치(밑동 540) 양옆으로 맵 좌우 끝까지 이어지는
     * 두꺼운 석조 성벽을 정적 캔버스로 한 번 구워 두고 매 프레임 블릿한다.
     */
    drawSouthWall(ctx, rs) {
      const mapW = rs.map.widthPx;
      if (!this.southWallCanvas || this.southWallCanvasW !== mapW) {
        this.southWallCanvas = this.buildSouthWallCanvas(rs.map);
        this.southWallCanvasW = mapW;
      }
      if (this.southWallCanvas) ctx.drawImage(this.southWallCanvas, 0, 0);
    }
    /* ─────────────────────── 제2장 지하 입구 남쪽 석조 벽체 ─────────────────────── */
    /** 제2장 지하 입구 남쪽 벽체 — 나무 빗장문 양옆으로 이어지는 두꺼운 석조 벽을 정적 캔버스로 버텨 두고 매 프레임 블릿한다. */
    drawCh2EntranceWall(ctx, rs) {
      if (!this.ch2EntranceWallCanvas) this.ch2EntranceWallCanvas = this.buildCh2EntranceWallCanvas(rs.map);
      if (this.ch2EntranceWallCanvas) ctx.drawImage(this.ch2EntranceWallCanvas, 0, 0);
    }
    /**
     * 제2장 입구 남쪽 석조 벽체 정적 레이어.
     * - 윗면(갓돌) 614..626 · 앞면 석조 626..672 · 가운데 아치형 문 개구부(나무 문 PNG가 그 안에 그려진다)
     * - 좌우 버팀기둥(필라스터)으로 벽에 리듬과 두께감을 주고, 바닥 쪽 AO·밑동 이끼·갓돌 밑 그늘로 지하 종루 톤에 맞춘다.
     */
    buildCh2EntranceWallCanvas(map) {
      const cv = makeCanvas(map.widthPx, map.heightPx);
      const c = cv.getContext("2d");
      if (!c) return cv;
      c.imageSmoothingEnabled = false;
      const rnd = (a, b = 0) => hash2(a, b, 733);
      const { x0, x1, capTopY, faceTopY, baseY, doorCx, doorHalfW, doorTopY } = CH2_ENTRANCE_WALL;
      const w = x1 - x0;
      const faceH = baseY - faceTopY;
      const capH = faceTopY - capTopY;
      const ao = c.createLinearGradient(0, capTopY - 10, 0, capTopY);
      ao.addColorStop(0, "rgba(3,4,8,0)");
      ao.addColorStop(0.55, "rgba(3,4,8,0.22)");
      ao.addColorStop(1, "rgba(3,4,8,0.58)");
      c.fillStyle = ao;
      c.fillRect(x0, capTopY - 10, w, 10);
      const capGrad = c.createLinearGradient(0, capTopY, 0, faceTopY);
      capGrad.addColorStop(0, "#69717a");
      capGrad.addColorStop(0.42, "#5b636c");
      capGrad.addColorStop(1, "#48505a");
      c.fillStyle = capGrad;
      c.fillRect(x0, capTopY, w, capH);
      {
        let sx = x0 - Math.floor(rnd(1, 1) * 10);
        let si = 0;
        while (sx < x1) {
          const sw = 15 + Math.floor(rnd(si, 11) * 13);
          const lx0 = Math.max(x0, sx);
          const lx1 = Math.min(x1, sx + sw);
          if (lx1 > lx0) {
            c.fillStyle = "rgba(186,202,224,0.12)";
            c.fillRect(lx0, capTopY + 1, lx1 - lx0, 1);
            c.fillStyle = "rgba(6,8,12,0.5)";
            c.fillRect(lx1 - 1, capTopY, 1, capH);
            c.fillStyle = "rgba(8,10,14,0.22)";
            c.fillRect(lx0, capTopY + Math.floor(capH * 0.55), lx1 - lx0, 1);
          }
          sx += sw;
          si++;
        }
      }
      c.fillStyle = "rgba(204,218,238,0.28)";
      c.fillRect(x0, capTopY, w, 1);
      c.fillStyle = "rgba(206,220,240,0.36)";
      c.fillRect(x0, faceTopY - 1, w, 1);
      c.fillStyle = "rgba(4,5,9,0.74)";
      c.fillRect(x0, faceTopY, w, 2);
      const courseH = 7;
      const courseN = Math.ceil(faceH / courseH);
      const tones = ["#4b5054", "#555b5f", "#43484c", "#5e6468", "#51575b", "#3d4246", "#676d70", "#484d51"];
      for (let r = 0; r < courseN; r++) {
        const by = baseY - (r + 1) * courseH;
        const yTop = Math.max(by, faceTopY);
        const hh = by + courseH - yTop;
        if (hh <= 0) continue;
        let bx = x0 - Math.floor(rnd(r * 31, 1) * 12);
        let bi = 0;
        while (bx < x1) {
          const bw = 9 + Math.floor(rnd(r * 53 + bi * 17, 2) * 12);
          const lx0 = Math.max(x0, bx);
          const lx1 = Math.min(x1, bx + bw);
          if (lx1 > lx0) {
            c.fillStyle = tones[Math.floor(rnd(r * 67 + bi * 13, 3) * tones.length)];
            c.fillRect(lx0, yTop, lx1 - lx0, hh);
            c.fillStyle = "rgba(176,194,218,0.16)";
            c.fillRect(lx0, yTop, lx1 - lx0, 1);
            c.fillStyle = "rgba(150,166,188,0.08)";
            c.fillRect(lx0, yTop, 1, hh);
            c.fillStyle = "rgba(5,7,11,0.62)";
            c.fillRect(lx1 - 1, yTop, 1, hh);
            c.fillRect(lx0, by + courseH - 1, lx1 - lx0, 1);
            if (rnd(r * 71 + bi * 19, 4) > 0.6) {
              const sx = lx0 + 2 + Math.floor(rnd(r * 73 + bi * 23, 5) * Math.max(1, lx1 - lx0 - 5));
              const sy = yTop + 1 + Math.floor(rnd(r * 79 + bi * 29, 6) * Math.max(1, hh - 3));
              c.fillStyle = "rgba(8,10,14,0.5)";
              c.fillRect(sx, sy, 2 + bi % 2, 1);
            }
          }
          bx += bw;
          bi++;
        }
      }
      const topShade = c.createLinearGradient(0, faceTopY, 0, faceTopY + 8);
      topShade.addColorStop(0, "rgba(3,4,8,0.72)");
      topShade.addColorStop(1, "rgba(3,4,8,0)");
      c.fillStyle = topShade;
      c.fillRect(x0, faceTopY, w, 8);
      const baseShade = c.createLinearGradient(0, baseY - 9, 0, baseY);
      baseShade.addColorStop(0, "rgba(3,5,8,0)");
      baseShade.addColorStop(1, "rgba(2,3,6,0.8)");
      c.fillStyle = baseShade;
      c.fillRect(x0, baseY - 9, w, 9);
      for (let k = 0; k < 30; k++) {
        const mx = x0 + Math.floor(rnd(k, 91) * w);
        const my = baseY - 2 - Math.floor(rnd(k, 92) * 7);
        c.fillStyle = `rgba(54,86,72,${(0.16 + rnd(k, 93) * 0.22).toFixed(3)})`;
        c.fillRect(mx, my, 2 + k % 3, 1);
      }
      const archPath = (inset) => {
        const l = doorCx - doorHalfW + inset;
        const r = doorCx + doorHalfW - inset;
        const spring = 650;
        const apex = doorTopY + 1 + inset;
        c.beginPath();
        c.moveTo(l, baseY);
        c.lineTo(l, spring);
        c.quadraticCurveTo(l, apex + 2, doorCx, apex);
        c.quadraticCurveTo(r, apex + 2, r, spring);
        c.lineTo(r, baseY);
        c.closePath();
      };
      c.save();
      archPath(0);
      c.fillStyle = "#05070a";
      c.fill();
      archPath(2);
      const inner = c.createLinearGradient(0, doorTopY, 0, baseY);
      inner.addColorStop(0, "rgba(2,3,5,0.95)");
      inner.addColorStop(0.5, "rgba(7,9,13,0.9)");
      inner.addColorStop(1, "rgba(12,14,18,0.78)");
      c.fillStyle = inner;
      c.fill();
      c.restore();
      const ringOuter = doorHalfW + 8;
      const ringInner = doorHalfW + 2;
      const ringCy = 650;
      c.save();
      c.beginPath();
      c.moveTo(doorCx - ringOuter, baseY);
      c.lineTo(doorCx - ringOuter, ringCy);
      c.arc(doorCx, ringCy, ringOuter, Math.PI, Math.PI * 2, false);
      c.lineTo(doorCx + ringOuter, baseY);
      c.lineTo(doorCx + ringInner, baseY);
      c.lineTo(doorCx + ringInner, ringCy);
      c.arc(doorCx, ringCy, ringInner, Math.PI * 2, Math.PI, true);
      c.lineTo(doorCx - ringInner, baseY);
      c.closePath();
      c.fillStyle = "#5e666e";
      c.fill();
      c.strokeStyle = "rgba(6,8,12,0.7)";
      c.lineWidth = 1;
      c.stroke();
      c.strokeStyle = "rgba(8,10,14,0.62)";
      c.beginPath();
      for (let i = 1; i < 9; i++) {
        const ang = Math.PI + Math.PI * i / 9;
        if (i === 4 || i === 5) continue;
        c.moveTo(doorCx + Math.cos(ang) * ringInner, ringCy + Math.sin(ang) * ringInner);
        c.lineTo(doorCx + Math.cos(ang) * ringOuter, ringCy + Math.sin(ang) * ringOuter);
      }
      for (let y = ringCy + 5; y < baseY; y += 6) {
        c.moveTo(doorCx - ringOuter, y);
        c.lineTo(doorCx - ringInner, y);
        c.moveTo(doorCx + ringInner, y);
        c.lineTo(doorCx + ringOuter, y);
      }
      c.stroke();
      c.strokeStyle = "rgba(198,214,236,0.22)";
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(doorCx - ringOuter + 0.5, baseY);
      c.lineTo(doorCx - ringOuter + 0.5, ringCy);
      c.arc(doorCx, ringCy, ringOuter - 0.5, Math.PI, Math.PI * 2, false);
      c.lineTo(doorCx + ringOuter - 0.5, baseY);
      c.stroke();
      c.fillStyle = "#6c747c";
      c.beginPath();
      c.moveTo(doorCx - 5, ringCy - ringOuter + 1);
      c.lineTo(doorCx + 5, ringCy - ringOuter + 1);
      c.lineTo(doorCx + 3.4, ringCy - ringInner + 1);
      c.lineTo(doorCx - 3.4, ringCy - ringInner + 1);
      c.closePath();
      c.fill();
      c.strokeStyle = "rgba(204,220,242,0.28)";
      c.lineWidth = 0.8;
      c.stroke();
      c.restore();
      const pilasters = [
        [x0, 11],
        [x1 - 11, 11],
        [doorCx - ringOuter - 16, 10],
        [doorCx + ringOuter + 6, 10]
      ];
      for (let pi = 0; pi < pilasters.length; pi++) {
        const [px0, pw] = pilasters[pi];
        const pTop = capTopY - 3;
        const pg = c.createLinearGradient(px0, 0, px0 + pw, 0);
        pg.addColorStop(0, "#6e767e");
        pg.addColorStop(0.45, "#5b636b");
        pg.addColorStop(1, "#454c54");
        c.fillStyle = pg;
        c.fillRect(px0, pTop + 4, pw, baseY - pTop - 4);
        c.fillStyle = "#788089";
        c.fillRect(px0 - 1, pTop, pw + 2, 4);
        c.fillStyle = "rgba(210,224,244,0.3)";
        c.fillRect(px0 - 1, pTop, pw + 2, 1);
        c.fillStyle = "rgba(4,5,9,0.72)";
        c.fillRect(px0 - 1, pTop + 4, pw + 2, 1);
        for (let y = faceTopY + 6; y < baseY; y += 8) {
          c.fillStyle = "rgba(6,8,12,0.55)";
          c.fillRect(px0, y, pw, 1);
          c.fillStyle = "rgba(190,206,228,0.12)";
          c.fillRect(px0, y + 1, pw, 1);
        }
        c.fillStyle = "rgba(196,212,234,0.16)";
        c.fillRect(px0, pTop + 5, 1, baseY - pTop - 5);
        c.fillStyle = "rgba(4,5,9,0.6)";
        c.fillRect(px0 + pw - 1, pTop + 5, 1, baseY - pTop - 5);
        const ps = c.createLinearGradient(px0 + pw, 0, px0 + pw + 7, 0);
        ps.addColorStop(0, "rgba(3,4,8,0.5)");
        ps.addColorStop(1, "rgba(3,4,8,0)");
        c.fillStyle = ps;
        c.fillRect(px0 + pw, pTop + 5, 7, baseY - pTop - 5);
      }
      c.fillStyle = "rgba(4,5,9,0.55)";
      c.fillRect(x0, capTopY, 1, baseY - capTopY);
      c.fillRect(x1 - 1, capTopY, 1, baseY - capTopY);
      return cv;
    }
    /** 성벽 정적 레이어 생성 — 좌우 두 구간(성문 개구부 제외) + 성문 접합부 음영 + 바닥 접촉 그림자. */
    buildSouthWallCanvas(map) {
      const { baseY, topY, faceTopY, gateLeft, gateRight, buttressCenters } = SOUTH_WALL;
      const mapW = map.widthPx;
      const cv = makeCanvas(mapW, map.heightPx);
      const c = cv.getContext("2d");
      if (!c) return cv;
      c.imageSmoothingEnabled = false;
      const rnd = (a, b = 0) => hash2(a, b, 540);
      const segments = [
        [0, gateLeft],
        [gateRight, mapW]
      ];
      for (let si = 0; si < segments.length; si++) {
        const [x0, x1] = segments[si];
        this.drawSouthWallSegment(c, x0, x1, si, buttressCenters, rnd);
      }
      for (const [gx, dir] of [
        [gateLeft, -1],
        [gateRight, 1]
      ]) {
        const jw = 20;
        const g = c.createLinearGradient(gx, 0, gx + dir * jw, 0);
        g.addColorStop(0, "rgba(3,5,9,0.66)");
        g.addColorStop(0.45, "rgba(3,5,9,0.3)");
        g.addColorStop(1, "rgba(3,5,9,0)");
        c.fillStyle = g;
        c.fillRect(dir < 0 ? gx - jw : gx, topY - 8, jw, baseY - topY + 8);
      }
      for (const bx of [392, 490]) {
        c.fillStyle = "rgba(6,8,12,0.5)";
        c.fillRect(bx - 1, faceTopY + 2, 18, 37);
        c.fillStyle = "rgba(92,34,36,0.9)";
        c.fillRect(bx, faceTopY + 3, 16, 34);
        c.fillStyle = "rgba(126,52,46,0.85)";
        c.fillRect(bx + 1, faceTopY + 4, 3, 32);
        c.fillStyle = "rgba(54,18,22,0.78)";
        c.fillRect(bx + 8, faceTopY + 3, 1, 34);
        c.fillStyle = "rgba(7,9,13,0.9)";
        c.beginPath();
        c.moveTo(bx, faceTopY + 37);
        c.lineTo(bx + 8, faceTopY + 27);
        c.lineTo(bx + 16, faceTopY + 37);
        c.closePath();
        c.fill();
        c.fillStyle = "rgba(214,165,87,0.86)";
        c.fillRect(bx - 2, faceTopY + 1, 20, 2);
        c.fillStyle = "rgba(246,222,170,0.72)";
        c.fillRect(bx - 2, faceTopY + 1, 20, 1);
        c.fillStyle = "rgba(60,42,20,0.85)";
        c.fillRect(bx - 2, faceTopY + 3, 20, 1);
      }
      for (const [x0, x1] of segments) {
        const g = c.createLinearGradient(0, baseY, 0, baseY + 10);
        g.addColorStop(0, "rgba(3,4,8,0.64)");
        g.addColorStop(0.42, "rgba(3,4,8,0.32)");
        g.addColorStop(1, "rgba(3,4,8,0)");
        c.fillStyle = g;
        c.fillRect(x0, baseY, x1 - x0, 10);
        c.fillStyle = "rgba(2,3,6,0.74)";
        c.fillRect(x0, baseY - 1, x1 - x0, 2);
      }
      return cv;
    }
    /** 성벽 한 구간(좌/우) — 앞면 석조 + 두꺼운 상단 캡(파라펫) + 총안 + 이끼/균열 + 버팀기둥. */
    drawSouthWallSegment(c, x0, x1, side, buttressCenters, rnd) {
      const { baseY, topY, faceTopY } = SOUTH_WALL;
      const w = x1 - x0;
      if (w <= 0) return;
      const faceH = baseY - faceTopY;
      const copeTop = faceTopY - 6;
      const faceSeed = side * 1009;
      const courseH = 7;
      const courseCount = Math.ceil(faceH / courseH);
      const rowTones = ["#3e4448", "#464d51", "#383f43", "#4d5458", "#42494d", "#353b40", "#555c60", "#444b50", "#3b4247", "#4a5155"];
      for (let r = 0; r < courseCount; r++) {
        const by = baseY - (r + 1) * courseH;
        const bh = Math.min(courseH, baseY - by);
        const yTop = Math.max(by, faceTopY);
        const hh = by + bh - yTop;
        if (hh <= 0) continue;
        let bx = x0 - Math.floor(rnd(faceSeed + r * 31, 1) * 14);
        let bi = 0;
        while (bx < x1) {
          const bw = 8 + Math.floor(rnd(faceSeed + r * 53 + bi * 17, 2) * 11);
          const lx0 = Math.max(x0, bx);
          const lx1 = Math.min(x1, bx + bw);
          if (lx1 > lx0) {
            const tIdx = Math.floor(rnd(faceSeed + r * 67 + bi * 13, 3) * rowTones.length);
            c.fillStyle = rowTones[tIdx];
            c.fillRect(lx0, yTop, lx1 - lx0, hh);
            c.fillStyle = "rgba(160,176,196,0.16)";
            c.fillRect(lx0, yTop, lx1 - lx0, 1);
            c.fillStyle = "rgba(150,166,186,0.08)";
            c.fillRect(lx0, yTop, 1, hh);
            c.fillStyle = "rgba(6,8,13,0.54)";
            c.fillRect(lx1 - 1, yTop, 1, hh);
            c.fillRect(lx0, by + bh - 1, lx1 - lx0, 1);
            const mark = rnd(faceSeed + r * 97 + bi * 29, 4);
            if (mark > 0.78) {
              c.fillStyle = "rgba(8,11,17,0.28)";
              c.fillRect(lx0 + 1, yTop + 1, lx1 - lx0 - 2, Math.max(1, hh - 2));
            } else if (mark < 0.16 && lx1 - lx0 > 5) {
              c.fillStyle = "rgba(168,182,198,0.10)";
              c.fillRect(lx0 + 1, yTop + 1, lx1 - lx0 - 3, 1);
            }
            const sp = rnd(faceSeed + r * 113 + bi * 41, 5);
            if (sp > 0.55 && lx1 - lx0 > 4) {
              c.fillStyle = "rgba(5,7,11,0.34)";
              c.fillRect(lx0 + 1 + Math.floor(sp * (lx1 - lx0 - 2)) % Math.max(1, lx1 - lx0 - 3), yTop + 1 + Math.floor(rnd(faceSeed + bi, 6) * Math.max(1, hh - 3)), 1, 1);
            }
            if (mark > 0.6 && mark < 0.68 && lx1 - lx0 > 6) {
              c.fillStyle = "rgba(10,13,18,0.45)";
              c.fillRect(lx1 - 3, yTop + 1, 2, 1);
              c.fillRect(lx1 - 2, yTop + 2, 1, 1);
            }
          }
          bx += bw;
          bi++;
        }
      }
      const plinthG = c.createLinearGradient(0, baseY - 5, 0, baseY);
      plinthG.addColorStop(0, "#353c42");
      plinthG.addColorStop(1, "#1f252b");
      c.fillStyle = plinthG;
      c.fillRect(x0, baseY - 5, w, 5);
      c.fillStyle = "rgba(150,168,188,0.10)";
      c.fillRect(x0, baseY - 5, w, 1);
      c.fillStyle = "rgba(4,6,10,0.6)";
      let pjx = x0 + Math.floor(rnd(faceSeed + 5, 6) * 14);
      let pji = 0;
      while (pjx < x1) {
        c.fillRect(pjx, baseY - 5, 1, 5);
        pjx += 12 + Math.floor(rnd(faceSeed + 60 + pji * 7, 7) * 9);
        pji++;
      }
      const dampG = c.createLinearGradient(0, faceTopY, 0, baseY);
      dampG.addColorStop(0, "rgba(5,8,14,0.38)");
      dampG.addColorStop(0.22, "rgba(5,8,14,0.08)");
      dampG.addColorStop(0.64, "rgba(10,18,26,0.12)");
      dampG.addColorStop(1, "rgba(8,14,22,0.5)");
      c.fillStyle = dampG;
      c.fillRect(x0, faceTopY, w, faceH);
      const sideG = c.createLinearGradient(x0, 0, x1, 0);
      sideG.addColorStop(0, "rgba(150,172,200,0.05)");
      sideG.addColorStop(0.45, "rgba(150,172,200,0)");
      sideG.addColorStop(1, "rgba(3,5,10,0.18)");
      c.fillStyle = sideG;
      c.fillRect(x0, topY, w, baseY - topY);
      const grainN = Math.floor(w * faceH / 18);
      for (let i = 0; i < grainN; i++) {
        const gx = x0 + rnd(faceSeed + 700 + i * 3, 41) * w;
        const gy = faceTopY + 1 + rnd(faceSeed + 800 + i * 5, 42) * (faceH - 2);
        const bright = rnd(faceSeed + 900 + i, 43) > 0.5;
        c.fillStyle = bright ? "rgba(170,186,206,0.10)" : "rgba(4,6,10,0.2)";
        c.fillRect(Math.round(gx), Math.round(gy), 1, 1);
      }
      const topG = c.createLinearGradient(0, topY, 0, copeTop);
      topG.addColorStop(0, "#526075");
      topG.addColorStop(0.5, "#455164");
      topG.addColorStop(1, "#3a4555");
      c.fillStyle = topG;
      c.fillRect(x0, topY, w, copeTop - topY);
      c.fillStyle = "rgba(4,6,11,0.55)";
      c.fillRect(x0, topY - 1, w, 1);
      c.fillStyle = "rgba(164,184,214,0.34)";
      c.fillRect(x0, topY, w, 1);
      let sjx = x0 + Math.floor(rnd(faceSeed + 3, 7) * 14);
      let sji = 0;
      while (sjx < x1) {
        const stepW = 11 + Math.floor(rnd(faceSeed + 300 + sji * 13, 8) * 8);
        const sx1 = Math.min(x1, sjx + stepW);
        if (sx1 > sjx) {
          const sh = rnd(faceSeed + 320 + sji, 9);
          if (sh > 0.55) {
            c.fillStyle = sh > 0.8 ? "rgba(8,14,22,0.22)" : "rgba(166,190,222,0.07)";
            c.fillRect(sjx + 1, topY + 1, sx1 - sjx - 1, copeTop - topY - 1);
          }
        }
        c.fillStyle = "rgba(8,11,17,0.55)";
        c.fillRect(sjx, topY + 1, 1, copeTop - topY - 1);
        c.fillStyle = "rgba(160,182,214,0.13)";
        c.fillRect(sjx + 1, topY + 1, 1, copeTop - topY - 1);
        sjx += stepW;
        sji++;
      }
      const stainN = Math.floor(w / 24);
      for (let i = 0; i < stainN; i++) {
        const dx = x0 + 6 + rnd(faceSeed + 101 + i * 7, 10) * Math.max(1, w - 18);
        const dw = 5 + rnd(faceSeed + 13 + i, 11) * 12;
        c.fillStyle = "rgba(10,18,26,0.26)";
        c.fillRect(Math.round(dx), topY + 2, Math.round(dw), 3);
      }
      c.fillStyle = "rgba(190,212,240,0.10)";
      c.fillRect(x0 + 3, topY + 1, Math.max(0, w - 6), 1);
      const mw = 13;
      const mh = 6;
      const mgap = 14;
      let mx = x0 + 4 + Math.floor(rnd(faceSeed + 9, 13) * 6);
      let mi = 0;
      while (mx + mw <= x1) {
        const toneShift = rnd(faceSeed + 400 + mi * 11, 14);
        const mg = c.createLinearGradient(0, topY - mh, 0, topY + 2);
        mg.addColorStop(0, toneShift > 0.55 ? "#48525f" : "#404a57");
        mg.addColorStop(0.5, toneShift > 0.55 ? "#525e70" : "#4a5566");
        mg.addColorStop(1, "#313a47");
        c.fillStyle = mg;
        c.fillRect(mx, topY - mh, mw, mh + 2);
        c.fillStyle = "rgba(186,206,232,0.34)";
        c.fillRect(mx, topY - mh, mw, 2);
        c.fillStyle = "rgba(212,228,248,0.18)";
        c.fillRect(mx + 2, topY - mh + 2, mw - 4, 1);
        c.fillStyle = "rgba(4,6,11,0.55)";
        c.fillRect(mx + mw - 1, topY - mh, 1, mh + 2);
        c.fillRect(mx, topY + 2, mw, 1);
        c.fillStyle = "rgba(8,12,18,0.35)";
        c.fillRect(mx + mw, topY - 1, Math.min(mgap, x1 - (mx + mw)), 2);
        if (rnd(faceSeed + mx, 15) > 0.55) {
          c.fillStyle = "rgba(46,76,56,0.5)";
          c.fillRect(mx + 1, topY, 3 + Math.floor(rnd(faceSeed + mx, 16) * 4), 2);
        }
        if (rnd(faceSeed + mx, 17) > 0.6) {
          c.fillStyle = "rgba(6,8,13,0.55)";
          c.fillRect(mx + 3 + Math.floor(rnd(faceSeed + mx, 18) * 6), topY - mh + 2, 1, 4);
        }
        mx += mw + mgap;
        mi++;
      }
      const copeG = c.createLinearGradient(0, copeTop, 0, faceTopY);
      copeG.addColorStop(0, "#5c6b80");
      copeG.addColorStop(0.35, "#4d5b6e");
      copeG.addColorStop(0.85, "#374252");
      copeG.addColorStop(1, "#191f29");
      c.fillStyle = copeG;
      c.fillRect(x0, copeTop, w, faceTopY - copeTop);
      c.fillStyle = "rgba(198,216,240,0.28)";
      c.fillRect(x0, copeTop, w, 1);
      let cjx = x0 + Math.floor(rnd(faceSeed + 5, 19) * 16);
      let cji = 0;
      while (cjx < x1) {
        const cw = 14 + Math.floor(rnd(faceSeed + 500 + cji * 17, 20) * 9);
        const tone = rnd(faceSeed + 520 + cji, 21);
        if (tone > 0.6) {
          c.fillStyle = tone > 0.82 ? "rgba(8,14,22,0.24)" : "rgba(170,190,214,0.08)";
          c.fillRect(cjx + 1, copeTop + 1, Math.min(cw, x1 - cjx) - 1, faceTopY - copeTop - 2);
        }
        c.fillStyle = "rgba(6,8,13,0.62)";
        c.fillRect(cjx, copeTop + 1, 1, faceTopY - copeTop - 1);
        cjx += cw;
        cji++;
      }
      const copeShade = c.createLinearGradient(0, faceTopY, 0, faceTopY + 5);
      copeShade.addColorStop(0, "rgba(3,5,9,0.62)");
      copeShade.addColorStop(1, "rgba(3,5,9,0)");
      c.fillStyle = copeShade;
      c.fillRect(x0, faceTopY, w, 5);
      const mossN = Math.floor(w * faceH / 232) + 2;
      for (let i = 0; i < mossN; i++) {
        const gx = x0 + rnd(faceSeed + 131 + i * 11, 22) * w;
        const gw = 3 + Math.floor(rnd(faceSeed + 17 + i, 23) * 9);
        const gh = 2 + Math.floor(rnd(faceSeed + 18 + i, 24) * 4);
        if (gx + gw > x1) continue;
        const a = 0.28 + rnd(faceSeed + 19 + i, 25) * 0.32;
        c.fillStyle = `rgba(44,72,54,${a.toFixed(3)})`;
        c.fillRect(Math.round(gx), baseY - gh, Math.round(gw), gh);
        c.fillStyle = "rgba(100,134,96,0.32)";
        c.fillRect(Math.round(gx) + 1, baseY - gh, Math.max(1, Math.round(gw) - 3), 1);
      }
      const lichenN = Math.max(1, Math.floor(w * faceH / 2030));
      for (let i = 0; i < lichenN; i++) {
        const lx = x0 + 10 + rnd(faceSeed + 211 + i * 29, 26) * Math.max(1, w - 30);
        const ly = faceTopY + 4 + rnd(faceSeed + 27 + i, 27) * Math.max(1, faceH - 12);
        const lw = 6 + rnd(faceSeed + 31 + i, 28) * 9;
        const lh = 3 + rnd(faceSeed + 37 + i, 29) * 4;
        c.fillStyle = "rgba(58,84,64,0.22)";
        c.fillRect(Math.round(lx), Math.round(ly), Math.round(lw), Math.round(lh));
        c.fillStyle = "rgba(150,170,146,0.16)";
        c.fillRect(Math.round(lx) + 1, Math.round(ly), Math.max(1, Math.round(lw) - 4), 1);
      }
      const streakN = Math.floor(w * faceH / 986) + 1;
      for (let i = 0; i < streakN; i++) {
        const tx = x0 + 8 + rnd(faceSeed + 173 + i * 19, 30) * Math.max(1, w - 16);
        const len = 8 + Math.floor(rnd(faceSeed + 21 + i, 31) * 20);
        const dy0 = faceTopY + 1 + Math.floor(rnd(faceSeed + 22 + i, 32) * 3);
        c.fillStyle = `rgba(8,14,20,${(0.2 + rnd(faceSeed + 23 + i, 33) * 0.16).toFixed(3)})`;
        c.fillRect(Math.round(tx), dy0, 1, len);
        c.fillStyle = `rgba(72,110,86,${(0.12 + rnd(faceSeed + 24 + i, 34) * 0.15).toFixed(3)})`;
        c.fillRect(Math.round(tx) + 1, dy0 + 1, 1, Math.floor(len * 0.6));
      }
      const crackN = Math.max(1, Math.floor(w * faceH / 1798));
      for (let i = 0; i < crackN; i++) {
        let cxx = x0 + 14 + rnd(faceSeed + 197 + i * 23, 35) * Math.max(1, w - 28);
        let cyy = faceTopY + 4 + rnd(faceSeed + 26 + i, 36) * Math.max(4, faceH - 22);
        const steps = 6 + Math.floor(rnd(faceSeed + 27 + i, 37) * 6);
        for (let k = 0; k < steps; k++) {
          c.fillStyle = "rgba(5,7,11,0.6)";
          c.fillRect(Math.round(cxx), Math.round(cyy), 1, 2);
          c.fillStyle = "rgba(152,168,190,0.13)";
          c.fillRect(Math.round(cxx) + 1, Math.round(cyy), 1, 1);
          cxx += (rnd(faceSeed + i * 7 + k, 38) - 0.45) * 3;
          cyy += 2 + rnd(faceSeed + i * 5 + k, 39) * 2;
          if (cyy > baseY - 4) break;
        }
      }
      for (const bcx of buttressCenters) {
        if (bcx < x0 + 10 || bcx > x1 - 10) continue;
        this.drawSouthWallButtress(c, bcx, faceSeed, rnd);
      }
    }
    /** 남문 성벽 버팀기둥 — 상단 왕관 돌 + 사다리꼴 몸통 + 이끼/접지 그림자 + 벽면 그림자. */
    drawSouthWallButtress(c, cx, seed, rnd) {
      const { baseY, topY } = SOUTH_WALL;
      const by = baseY + 2;
      const capTop = topY - 4;
      const capH = 7;
      const capHalf = 5;
      const bodyHalf = 7;
      const bodyTop = capTop + capH;
      const cs = c.createLinearGradient(cx + bodyHalf, 0, cx + bodyHalf + 12, 0);
      cs.addColorStop(0, "rgba(3,5,9,0.5)");
      cs.addColorStop(1, "rgba(3,5,9,0)");
      c.fillStyle = cs;
      c.fillRect(cx + bodyHalf, capTop + 2, 12, by - capTop);
      const bodyG = c.createLinearGradient(cx - bodyHalf, 0, cx + bodyHalf, 0);
      bodyG.addColorStop(0, "#5a6474");
      bodyG.addColorStop(0.45, "#434b56");
      bodyG.addColorStop(1, "#282e37");
      c.fillStyle = bodyG;
      c.beginPath();
      c.moveTo(cx - capHalf, bodyTop);
      c.lineTo(cx + capHalf, bodyTop);
      c.lineTo(cx + bodyHalf, bodyTop + 4);
      c.lineTo(cx + bodyHalf, by);
      c.lineTo(cx - bodyHalf, by);
      c.lineTo(cx - bodyHalf, bodyTop + 4);
      c.closePath();
      c.fill();
      c.fillStyle = "rgba(6,8,13,0.55)";
      for (let y = bodyTop + 8; y < by; y += 7) c.fillRect(cx - bodyHalf, y, bodyHalf * 2, 1);
      c.fillStyle = "rgba(150,168,190,0.14)";
      for (let y = bodyTop + 9; y < by; y += 7) c.fillRect(cx - bodyHalf + 1, y, bodyHalf * 2 - 2, 1);
      c.fillStyle = "rgba(6,8,13,0.5)";
      c.fillRect(cx - 1, bodyTop + 1, 1, by - bodyTop - 1);
      c.fillRect(cx + 2, bodyTop + 14, 1, 8);
      c.fillStyle = "rgba(174,192,218,0.36)";
      c.fillRect(cx - bodyHalf, bodyTop + 4, 1, by - bodyTop - 4);
      c.fillStyle = "rgba(4,6,11,0.6)";
      c.fillRect(cx + bodyHalf - 1, bodyTop + 4, 1, by - bodyTop - 4);
      const capG = c.createLinearGradient(0, capTop, 0, capTop + capH);
      capG.addColorStop(0, "#6c7c92");
      capG.addColorStop(0.4, "#525d6e");
      capG.addColorStop(1, "#2d3541");
      c.fillStyle = capG;
      c.fillRect(cx - capHalf, capTop, capHalf * 2, capH);
      c.fillStyle = "rgba(204,222,244,0.46)";
      c.fillRect(cx - capHalf, capTop, capHalf * 2, 1);
      c.fillStyle = "rgba(6,8,13,0.6)";
      c.fillRect(cx + capHalf - 1, capTop, 1, capH);
      c.fillRect(cx - capHalf, capTop + capH - 1, capHalf * 2, 1);
      c.fillStyle = "rgba(6,8,13,0.5)";
      c.fillRect(cx - capHalf, capTop + 3, capHalf * 2, 1);
      c.fillStyle = "rgba(44,72,54,0.55)";
      c.fillRect(cx - bodyHalf + 1, baseY - 4, 4, 4);
      c.fillRect(cx + 1, baseY - 3, 5, 3);
      c.fillStyle = "rgba(100,134,96,0.32)";
      c.fillRect(cx - bodyHalf + 2, baseY - 4, 2, 1);
      c.fillStyle = "rgba(3,4,8,0.6)";
      c.beginPath();
      c.ellipse(cx + 1, by, bodyHalf + 3, 3, 0, 0, Math.PI * 2);
      c.fill();
      c.fillRect(cx - bodyHalf + 1, baseY, bodyHalf * 2 - 2, 2);
      if (rnd(seed + cx, 47) > 0.4) {
        c.fillStyle = "rgba(5,7,11,0.62)";
        let kx = cx - 3 + Math.floor(rnd(seed + cx, 48) * 5);
        let ky = bodyTop + 8;
        for (let k = 0; k < 4; k++) {
          c.fillRect(Math.round(kx), Math.round(ky), 1, 3);
          kx += (rnd(seed + cx + k, 49) - 0.5) * 2.4;
          ky += 3;
        }
      }
    }
    /** 성문 아치 PNG — 아치 밑동을 y-정렬 기준으로 그린다. 약간 눕힌 어둠을 얹어 정면 입면이 과하게 튀지 않게 한다. */
    drawGateArch(ctx) {
      const cv = this.assets.variant("obj_gate_arch", GATE.width, GATE.height, {
        shade: 0.14,
        tint: "#0b1322",
        tintAlpha: 0.08
      });
      if (!cv) return;
      const dx = Math.round(GATE.cx - GATE.width / 2);
      const dy = Math.round(GATE.bottom - GATE.height);
      ctx.save();
      ctx.fillStyle = "rgba(3,4,8,0.5)";
      ctx.beginPath();
      ctx.ellipse(GATE.cx, GATE.bottom + 2, GATE.width * 0.44, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.drawImage(cv, dx, dy);
      ctx.fillStyle = "rgba(6,8,13,0.55)";
      ctx.fillRect(dx + 4, GATE.bottom - 1, GATE.width - 8, 2);
    }
    /** 성문 깊은 아치 — 성문 PNG 뒤로 들어가는 석조 터널(홍예 고리·석재 음영·안쪽 바닥·안턱). */
    drawGateRecess(ctx, rs) {
      const { cx, bottom, spring, apex, halfW } = GATE;
      ctx.save();
      ctx.translate(cx, bottom - 4);
      ctx.scale(1, 0.6);
      const sh = ctx.createRadialGradient(0, 0, 8, 0, 0, GATE.width * 0.72);
      sh.addColorStop(0, "rgba(4,6,10,0.5)");
      sh.addColorStop(0.62, "rgba(4,6,10,0.24)");
      sh.addColorStop(1, "rgba(4,6,10,0)");
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.arc(0, 0, GATE.width * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const archPath = (inset) => {
        const l = cx - halfW + inset;
        const r = cx + halfW - inset;
        const sp = spring + inset * 0.4;
        const ap = apex + inset * 0.95;
        ctx.beginPath();
        ctx.moveTo(l, bottom);
        ctx.lineTo(l, sp);
        ctx.quadraticCurveTo(l, ap + 5, cx, ap);
        ctx.quadraticCurveTo(r, ap + 5, r, sp);
        ctx.lineTo(r, bottom);
        ctx.closePath();
      };
      ctx.save();
      archPath(0);
      ctx.clip();
      const deep = ctx.createLinearGradient(0, apex, 0, bottom);
      deep.addColorStop(0, "#010103");
      deep.addColorStop(0.5, "#020305");
      deep.addColorStop(0.82, "#04060a");
      deep.addColorStop(1, "#06090e");
      ctx.fillStyle = deep;
      ctx.fillRect(cx - halfW - 1, apex - 2, halfW * 2 + 2, bottom - apex + 2);
      archPath(0);
      ctx.strokeStyle = "rgba(196,214,238,0.26)";
      ctx.lineWidth = 1;
      ctx.stroke();
      archPath(1.5);
      ctx.strokeStyle = "rgba(0,0,0,0.64)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      for (let i = 3; i >= 1; i--) {
        archPath(i * 2.6);
        ctx.strokeStyle = i === 1 ? "rgba(94,116,148,0.15)" : i === 2 ? "rgba(60,76,100,0.11)" : "rgba(36,46,62,0.12)";
        ctx.lineWidth = 0.9;
        ctx.stroke();
        archPath(i * 2.6 + 0.9);
        ctx.strokeStyle = "rgba(0,0,0,0.5)";
        ctx.lineWidth = 0.7;
        ctx.stroke();
      }
      const wallShade = ctx.createLinearGradient(cx - halfW, 0, cx + halfW, 0);
      wallShade.addColorStop(0, "rgba(0,0,0,0.6)");
      wallShade.addColorStop(0.3, "rgba(0,0,0,0.1)");
      wallShade.addColorStop(0.7, "rgba(0,0,0,0.1)");
      wallShade.addColorStop(1, "rgba(0,0,0,0.64)");
      ctx.fillStyle = wallShade;
      ctx.fillRect(cx - halfW, apex, halfW * 2, bottom - apex);
      const fy0 = bottom - 20;
      const floorG = ctx.createLinearGradient(0, fy0, 0, bottom);
      floorG.addColorStop(0, "rgba(3,4,7,0.95)");
      floorG.addColorStop(1, "rgba(9,13,19,0.96)");
      ctx.fillStyle = floorG;
      ctx.beginPath();
      ctx.moveTo(cx - halfW * 0.62, fy0);
      ctx.lineTo(cx + halfW * 0.62, fy0);
      ctx.lineTo(cx + halfW, bottom);
      ctx.lineTo(cx - halfW, bottom);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(4,6,10,0.65)";
      ctx.lineWidth = 1;
      for (let k = 0; k <= 3; k++) {
        const t = k / 3;
        const y = fy0 + (bottom - fy0) * (t * t);
        ctx.beginPath();
        ctx.moveTo(cx - halfW * (0.62 + 0.38 * t), y);
        ctx.lineTo(cx + halfW * (0.62 + 0.38 * t), y);
        ctx.stroke();
      }
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(cx + k * halfW * 0.62, fy0);
        ctx.lineTo(cx + k * halfW, bottom);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(140,176,212,0.08)";
      ctx.fillRect(cx - 4, bottom - 16, 5, 1);
      ctx.fillRect(cx - 2, bottom - 9, 6, 1);
      const mist = ctx.createRadialGradient(cx, bottom - 8, 2, cx, bottom - 8, halfW + 4);
      mist.addColorStop(0, "rgba(140,172,206,0.05)");
      mist.addColorStop(0.55, "rgba(104,136,176,0.025)");
      mist.addColorStop(1, "rgba(104,136,176,0)");
      ctx.fillStyle = mist;
      ctx.fillRect(cx - halfW - 4, bottom - 26, (halfW + 4) * 2, 26);
      ctx.restore();
      ctx.save();
      ctx.fillStyle = "rgba(3,4,8,0.7)";
      ctx.fillRect(cx - halfW + 1, bottom - 5, halfW * 2 - 2, 3);
      const sillG = ctx.createLinearGradient(0, bottom - 8, 0, bottom - 2);
      sillG.addColorStop(0, "#2e3542");
      sillG.addColorStop(0.55, "#1f2630");
      sillG.addColorStop(1, "#080b10");
      ctx.fillStyle = sillG;
      ctx.fillRect(cx - halfW + 1, bottom - 8, halfW * 2 - 2, 6);
      ctx.fillStyle = "rgba(170,190,214,0.18)";
      ctx.fillRect(cx - halfW + 2, bottom - 8, halfW * 2 - 4, 1);
      ctx.fillStyle = "rgba(5,7,10,0.7)";
      for (const jx of [-7, 1, 8]) ctx.fillRect(cx + jx, bottom - 8, 1, 6);
      ctx.fillStyle = "rgba(60,96,66,0.45)";
      ctx.fillRect(cx - halfW + 1, bottom - 4, 4, 2);
      ctx.fillRect(cx + halfW - 5, bottom - 4, 4, 2);
      ctx.restore();
    }
    /** 성문 앞 돌턱(문지방) — 아치 기둥 밑동 앞을 닫는 닳은 석재 단차. */
    drawGateThresholdFront(ctx, rs) {
      const cx = GATE.cx;
      const by = GATE.bottom;
      const t = rs.time;
      ctx.save();
      ctx.fillStyle = "rgba(3,4,8,0.55)";
      ctx.beginPath();
      ctx.ellipse(cx, by + 7, 36, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const frontG = ctx.createLinearGradient(0, by + 1, 0, by + 10);
      frontG.addColorStop(0, "#1a202a");
      frontG.addColorStop(0.5, "#0d1118");
      frontG.addColorStop(1, "#06080d");
      ctx.fillStyle = frontG;
      ctx.fillRect(cx - 30, by + 1, 60, 9);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - 26, by - 1);
      ctx.lineTo(cx + 26, by - 1);
      ctx.lineTo(cx + 31, by + 2);
      ctx.lineTo(cx - 31, by + 2);
      ctx.closePath();
      const topG = ctx.createLinearGradient(0, by - 3, 0, by + 3);
      topG.addColorStop(0, "#6e788c");
      topG.addColorStop(0.5, "#525c6f");
      topG.addColorStop(1, "#303845");
      ctx.fillStyle = topG;
      ctx.fill();
      ctx.clip();
      const worn = ctx.createRadialGradient(cx, by, 1, cx, by, 18);
      worn.addColorStop(0, "rgba(186,202,222,0.30)");
      worn.addColorStop(0.6, "rgba(140,160,186,0.10)");
      worn.addColorStop(1, "rgba(140,160,186,0)");
      ctx.fillStyle = worn;
      ctx.fillRect(cx - 26, by - 2, 52, 5);
      ctx.fillStyle = "rgba(5,7,11,0.75)";
      for (const jx of [-16, -4, 9, 19]) ctx.fillRect(cx + jx, by - 2, 1, 5);
      ctx.fillStyle = "rgba(4,6,10,0.7)";
      ctx.fillRect(cx + 3, by - 1, 1, 2);
      ctx.fillRect(cx + 4, by + 1, 1, 1);
      ctx.fillStyle = "rgba(196,214,236,0.3)";
      ctx.fillRect(cx - 25, by - 1, 50, 1);
      ctx.restore();
      ctx.fillStyle = "rgba(150,170,196,0.15)";
      ctx.fillRect(cx - 31, by + 2, 62, 1);
      ctx.fillStyle = "rgba(2,3,6,0.7)";
      for (const jx of [-18, -3, 12, 22]) ctx.fillRect(cx + jx, by + 2, 1, 6);
      ctx.fillStyle = "rgba(52,86,60,0.5)";
      ctx.fillRect(cx - 30, by + 1, 5, 2);
      ctx.fillRect(cx + 25, by + 1, 5, 2);
      ctx.fillRect(cx - 10, by + 5, 3, 2);
      ctx.fillStyle = "rgba(150,188,222,0.14)";
      ctx.fillRect(cx - 2, by + 2, 1, 4);
      ctx.fillRect(cx + 15, by + 3, 1, 3);
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - 32, by - 5, 64, 9);
      ctx.clip();
      ctx.globalCompositeOperation = "lighter";
      const m = 0.5 + 0.5 * Math.sin(t * 0.7);
      const mg = ctx.createLinearGradient(cx - 32, 0, cx + 32, 0);
      mg.addColorStop(0, "rgba(120,150,186,0)");
      mg.addColorStop(0.5, `rgba(130,160,196,${(0.04 + 0.03 * m).toFixed(3)})`);
      mg.addColorStop(1, "rgba(120,150,186,0)");
      ctx.fillStyle = mg;
      ctx.fillRect(cx - 32, by - 4, 64, 7);
      ctx.restore();
    }
    /** 마을 지면에 낮게 깔리는 안개 레이어(월드 공간) — 오브젝트 앞을 가로지르며 깊이를 준다. */
    drawVillageMistLow(ctx, rs, camX, camY) {
      const t = rs.time;
      const gateBias = Math.max(0, Math.min(1, (camY + VIEW_H - 400) / 200));
      for (let i = 0; i < 4; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const span = VIEW_W + 160;
        const cx = camX + ((i * 97 + t * (6 + i * 1.7) * dir) % span + span) % span - 80;
        const cy = camY + VIEW_H - 26 - i % 3 * 12 + Math.sin(t * 0.4 + i * 1.3) * 3;
        const rx = 88 + i % 2 * 34;
        const ry = 13 + i % 2 * 5;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        const a = (0.085 + gateBias * 0.055) * (0.9 + 0.1 * Math.sin(t * 0.5 + i));
        g.addColorStop(0, `rgba(156,188,220,${a.toFixed(3)})`);
        g.addColorStop(0.6, `rgba(120,154,194,${(a * 0.55).toFixed(3)})`);
        g.addColorStop(1, "rgba(100,134,176,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    /** 성문 아치 입구에서 흘러나와 문지방 안쪽에서만 스치는 차가운 물안개(조명 뒤 가산 합성). */
    drawGateMistSpill(ctx, rs, camX, camY) {
      const gx = GATE.cx - camX;
      const gy = GATE.bottom - camY;
      if (gx < -40 || gx > VIEW_W + 40 || gy < -40 || gy > VIEW_H + 40) return;
      const t = rs.time;
      ctx.save();
      ctx.beginPath();
      ctx.rect(gx - GATE.halfW - 1, gy - 34, (GATE.halfW + 1) * 2, 34 + 4);
      ctx.clip();
      ctx.globalCompositeOperation = "lighter";
      const col = ctx.createLinearGradient(0, gy - 32, 0, gy + 3);
      col.addColorStop(0, "rgba(170,200,232,0)");
      col.addColorStop(0.6, "rgba(150,184,220,0.06)");
      col.addColorStop(1, "rgba(120,156,196,0.02)");
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(gx - 8, gy - 30);
      ctx.lineTo(gx + 8, gy - 30);
      ctx.lineTo(gx + 16, gy + 3);
      ctx.lineTo(gx - 16, gy + 3);
      ctx.closePath();
      ctx.fill();
      for (let i = 0; i < 3; i++) {
        const ph = t * (0.25 + i * 0.06) + i * 1.9;
        const dir = i % 2 === 0 ? 1 : -1;
        const cx = gx + dir * (3 + i * 5) + Math.sin(ph) * 3;
        const cy = gy - 8 + i * 2.6 + Math.sin(ph * 1.4) * 1.2;
        const r = 8 + i * 3 + Math.sin(ph * 0.9) * 1.5;
        const a = 0.05 - i * 0.01;
        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
        g.addColorStop(0, `rgba(176,206,238,${a.toFixed(3)})`);
        g.addColorStop(0.55, `rgba(130,166,204,${(a * 0.5).toFixed(3)})`);
        g.addColorStop(1, "rgba(110,146,186,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    /** 안개 속 가로등·화덕 빛의 볼류메트릭 산란 — 후광과 빛기둥으로 공기층을 분리한다. */
    drawFogLightShafts(ctx, rs, camX, camY) {
      const t = rs.time;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < rs.scene.lights.length; i++) {
        const l = rs.scene.lights[i];
        if (l.id.includes("moon")) continue;
        const sx = l.x - camX;
        const sy = l.y - camY;
        const r = l.radius;
        if (sx < -r * 2 || sx > VIEW_W + r * 2 || sy < -r * 2 || sy > VIEW_H + r * 2) continue;
        const [cr, cg, cb] = hexToRgb(l.color);
        const flick = 0.9 + 0.1 * Math.sin(t * 6.3 + i * 2.1) * Math.min(1, l.flicker * 2);
        const hr = r * 1.75 * flick;
        const hg = ctx.createRadialGradient(sx, sy, r * 0.15, sx, sy, hr);
        hg.addColorStop(0, `rgba(${cr},${cg},${cb},0.055)`);
        hg.addColorStop(0.5, `rgba(${cr},${cg},${cb},0.026)`);
        hg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(sx, sy, hr, 0, Math.PI * 2);
        ctx.fill();
        for (const [ang, lenMul, aMul] of [[1.18, 1.25, 1], [1.96, 1.05, 0.72]]) {
          const ex = sx + Math.cos(ang) * r * lenMul * flick;
          const ey = sy + Math.sin(ang) * r * lenMul * flick;
          const lg = ctx.createLinearGradient(sx, sy, ex, ey);
          lg.addColorStop(0, `rgba(${cr},${cg},${cb},${(0.06 * aMul).toFixed(3)})`);
          lg.addColorStop(0.55, `rgba(${cr},${cg},${cb},${(0.026 * aMul).toFixed(3)})`);
          lg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.moveTo(sx - 3, sy);
          ctx.lineTo(sx + 3, sy);
          ctx.lineTo(ex + 12, ey);
          ctx.lineTo(ex - 12, ey);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }
    drawGround(ctx, rs, camX, camY) {
      const map = rs.map;
      const tx0 = Math.floor(camX / TILE);
      const ty0 = Math.floor(camY / TILE);
      const tx1 = Math.ceil((camX + VIEW_W) / TILE);
      const ty1 = Math.ceil((camY + VIEW_H) / TILE);
      this.ensureTileTex();
      const extTiles = this.assets.has("tiles");
      for (let ty = ty0; ty <= ty1; ty++) {
        for (let tx = tx0; tx <= tx1; tx++) {
          const t = map.tile(tx, ty);
          const tex = this.tileTex[t];
          if (tex) {
            const h = Math.abs(Math.imul(tx, 374761393) ^ Math.imul(ty, 668265263)) % tex.length;
            ctx.drawImage(tex[h], tx * TILE, ty * TILE);
            continue;
          }
          if (extTiles) {
            const h = Math.abs(Math.imul(tx, 374761393) ^ Math.imul(ty, 668265263)) % 4;
            if (this.assets.cell(ctx, "tiles", h, t, 16, 16, tx * TILE, ty * TILE, 16, 16)) continue;
          }
          this.atlas.draw(ctx, t, tx * TILE, ty * TILE, tx, ty);
        }
      }
    }
    /** 물웅덩이(마을) — 잔물결 + 감찰관 반사(어긋남/괴물 실루엣 엔딩 훅) */
    drawPuddle(ctx, rs) {
      const p = rs.scene.puddle;
      if (!p) return;
      this.drawPuddleCore(ctx, rs, p, true, false);
    }
    /** 제2장 물웅덩이·깨진 유리 — 평상시엔 미세하게 어긋난 반사, 필터 OFF 2.0초 동안 기형 실루엣으로 교체 */
    drawPuddleArea(ctx, rs, p) {
      this.drawPuddleCore(ctx, rs, p, false, !!p.glass);
    }
    drawPuddleCore(ctx, rs, p, isVillage, glass) {
      const player = rs.player;
      if (isVillage) {
        this.puddleReflectionInfo = { ...this.puddleReflectionInfo, active: false, faceBlurred: false, lagSeconds: 0, sampleAge: 0, historyCount: 0 };
      }
      const warpedBase = rs.story.appearance.reflectionWarp > 0 || rs.story.endingHookArmed;
      const warpLevel = isVillage ? warpedBase ? 2 : 0 : Math.max(rs.story.appearance.reflectionWarp > 0 ? 1 : 0, rs.filterOff ? 2 : 0);
      const t = rs.time;
      if (!glass && this.assets.has("obj_puddle")) {
        this.drawObject(ctx, "obj_puddle", p.x + p.w / 2, p.y + p.h / 2 + 28, 70);
      } else if (glass) {
        ctx.save();
        ctx.fillStyle = rs.filterOff ? "rgba(255,60,90,0.16)" : "rgba(90,120,150,0.16)";
        ctx.fillRect(p.x + 2, p.y + 3, p.w - 4, p.h - 6);
        const shardCol = rs.filterOff ? "rgba(255,150,170,0.55)" : "rgba(170,210,235,0.5)";
        for (let i = 0; i < 7; i++) {
          const sx = p.x + 4 + i * 13 % Math.max(4, p.w - 10);
          const sy = p.y + 4 + i * 9 % Math.max(4, p.h - 10);
          px(ctx, sx, sy, 6 + i % 3 * 2, 1, shardCol);
          px(ctx, sx + 2, sy + 1, 1, 4, shardCol);
          px(ctx, sx + 5, sy + 1, 5, 1, "rgba(230,242,252,0.32)");
        }
        px(ctx, p.x + 1, p.y + 2, p.w - 2, 1, "rgba(20,26,34,0.6)");
        ctx.restore();
      }
      const near = isVillage ? player.x > p.x - 34 && player.x < p.x + p.w + 34 && player.y > p.y - 24 && player.y < p.y + p.h + 38 : player.x > p.x - 60 && player.x < p.x + p.w + 60 && player.y > p.y - 44 && player.y < p.y + p.h + 52;
      const puddleMask = !glass && this.assets.has("obj_puddle") ? (() => {
        const cv = this.assets.resized("obj_puddle", 70, 51);
        if (!cv) return null;
        return { cv, x: Math.round(p.x + p.w / 2 - 35), y: Math.round(p.y + p.h / 2 + 28 - 51) };
      })() : null;
      this.drawPuddleSurfaceFx(ctx, rs, p, puddleMask, near);
      ctx.save();
      if (!puddleMask) {
        ctx.beginPath();
        ctx.rect(p.x - 2, p.y + 1, p.w + 4, p.h - 2);
        ctx.clip();
      }
      if (near) {
        const waterY = p.y + 6;
        const softWarp = !glass && warpLevel === 1 && rs.story.chapter === 2 && rs.story.ch1LedgerChoice === "open" && rs.story.playMs < CH2_LEDGER_OPEN_EARLY_MS;
        this.drawMirrorReflection(ctx, rs, p, {
          puddleMask,
          glass,
          warp: warpLevel,
          softWarp
        });
        if (warpLevel >= 2) {
          const reflH = 22;
          if (!this.lagReflection.init) {
            this.lagReflection.x = player.x;
            this.lagReflection.y = player.y;
            this.lagReflection.init = true;
          }
          this.lagReflection.x += (player.x - this.lagReflection.x) * 0.035;
          this.lagReflection.y += (player.y - this.lagReflection.y) * 0.035;
          const mx = clamp(this.lagReflection.x, p.x + 14, p.x + p.w - 14);
          const inWater = this.lagReflection.y > p.y - 10 && this.lagReflection.y < p.y + p.h + 30;
          if (inWater) {
            const inkSil = this.assets.silhouette("inspector_ch1", 22, CHAR_H.inspector, "#0b0813") ?? getGhostSilhouette("inspector", "down", 0, 1, "#0b0813");
            const rimSil = this.assets.silhouette("inspector_ch1", 22, CHAR_H.inspector, "#5c7896") ?? getGhostSilhouette("inspector", "down", 0, 1, "#5c7896");
            const lean = 3.4 + Math.sin(t * 1.25) * 1.4;
            this.drawRippledReflection(ctx, rimSil, mx + 2.6, waterY - 1, reflH + 4, t, {
              waveAmp: 2.5,
              lean: -lean - 0.6,
              alpha: 0.3,
              speed: 3.1,
              freq: 1,
              flipY: true
            });
            const body = this.drawRippledReflection(ctx, inkSil, mx + 1.5, waterY - 0.5, reflH + 3, t, {
              waveAmp: 2.2,
              lean: -lean,
              alpha: 0.86,
              speed: 3.1,
              freq: 1.3,
              flipY: true
            });
            this.drawReflectedArm(ctx, body.headX - 5, body.headY - 2, t, "#0b0813");
            ctx.save();
            ctx.strokeStyle = "rgba(11,8,19,0.55)";
            ctx.lineWidth = 1;
            for (let i = 0; i < 3; i++) {
              ctx.beginPath();
              ctx.moveTo(body.headX - 4 + i * 4, body.headY + 2 + i);
              ctx.quadraticCurveTo(
                body.headX - 9 - i * 2 + Math.sin(t * 2.4 + i) * 2.5,
                body.headY + 5 + i * 2,
                body.headX - 12 + i * 4 + Math.sin(t * 3.1 + i * 1.4) * 3,
                body.headY + 8 + i % 2
              );
              ctx.stroke();
            }
            ctx.restore();
            const eyeA = 0.5 + 0.32 * Math.sin(t * 3.6) + 0.1 * Math.sin(t * 11.3);
            const eyeX = Math.round(body.headX);
            const eyeY = Math.round(body.headY);
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            const eg = ctx.createRadialGradient(eyeX, eyeY, 0.5, eyeX, eyeY, 10);
            eg.addColorStop(0, `rgba(255,70,56,${0.38 * Math.max(0.25, eyeA)})`);
            eg.addColorStop(0.55, `rgba(200,40,40,${0.14 * Math.max(0.25, eyeA)})`);
            eg.addColorStop(1, "rgba(200,40,40,0)");
            ctx.fillStyle = eg;
            ctx.fillRect(eyeX - 11, eyeY - 11, 22, 22);
            ctx.restore();
            const ea = Math.max(0.35, eyeA);
            px(ctx, eyeX - 4, eyeY, 2, 2, `rgba(232,64,54,${ea})`);
            px(ctx, eyeX + 2, eyeY, 2, 2, `rgba(232,64,54,${ea})`);
            px(ctx, eyeX - 4, eyeY, 1, 1, `rgba(255,196,176,${Math.min(1, ea + 0.12)})`);
            px(ctx, eyeX + 2, eyeY, 1, 1, `rgba(255,196,176,${Math.min(1, ea + 0.12)})`);
            px(ctx, eyeX - 2, eyeY + 2, 4, 1, `rgba(150,30,32,${ea * 0.35})`);
          }
        }
      }
      ctx.restore();
      if (!glass && !this.assets.has("obj_puddle")) {
        px(ctx, p.x + 2, p.y + 2, p.w - 4, 1, "rgba(120,170,204,0.45)");
        px(ctx, p.x + 4, p.y + p.h - 2, p.w - 8, 1, "rgba(8,14,20,0.55)");
      }
    }
    /** 물웅덩이 표면 효과(잔물결·물빛 띠·광원 반사) — PNG 알파 마스크 안쪽에만 합성한다. */
    drawPuddleSurfaceFx(ctx, rs, p, mask, near) {
      const t = rs.time;
      const draw = (c) => {
        for (let i = 0; i < 7; i++) {
          const dir = i % 2 === 0 ? 1 : -1;
          const rx = p.x + 3 + ((i * 23 + t * 7 * dir) % (p.w - 10) + (p.w - 10)) % (p.w - 10);
          const ry = p.y + 5 + i * 4;
          px(c, rx, ry, 7 + i % 3, 1, "rgba(130,180,214,0.25)");
          px(c, rx + 2, ry + 1, 3, 1, "rgba(180,220,240,0.2)");
        }
        if (!near) return;
        this.drawPuddleLightStreaks(c, rs, p);
        for (let k = 0; k < 3; k++) {
          const ly = p.y + 4 + k * 7 + (Math.floor(t * 4) + k) % 2;
          const lx = p.x + 4 + k * 17 % Math.max(4, p.w - 26) + Math.sin(t * 1.7 + k * 1.9) * 3;
          px(c, lx, ly, 12 + k * 2, 1, "rgba(140,186,216,0.16)");
        }
      };
      if (mask) {
        const cv = mask.cv;
        if (!this.puddleFxScratch || this.puddleFxScratch.width !== cv.width || this.puddleFxScratch.height !== cv.height) {
          this.puddleFxScratch = makeCanvas(cv.width, cv.height);
        }
        const f = this.puddleFxScratch.getContext("2d");
        f.setTransform(1, 0, 0, 1, 0, 0);
        f.globalAlpha = 1;
        f.globalCompositeOperation = "source-over";
        f.clearRect(0, 0, cv.width, cv.height);
        f.save();
        f.translate(-mask.x, -mask.y);
        draw(f);
        f.restore();
        f.globalCompositeOperation = "destination-in";
        f.drawImage(cv, 0, 0);
        f.globalCompositeOperation = "source-over";
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.puddleFxScratch, mask.x, mask.y);
        ctx.restore();
        return;
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(p.x - 2, p.y + 1, p.w + 4, p.h - 2);
      ctx.clip();
      draw(ctx);
      ctx.restore();
    }
    /** 물결 속에서 비대칭으로 일그러지는 반사 실루엣 — 원본을 가로 띠로 잘라 물결·기울임을 준다. */
    drawRippledReflection(ctx, sil, cx, waterY, height, time, opts = {}) {
      const { waveAmp = 1.2, lean = 0, freq = 0.6, speed = 3, alpha = 0.72, flipY = false } = opts;
      const h = Math.max(1, Math.round(height));
      const w = Math.max(1, Math.round(h * sil.width / sil.height));
      const band = 2;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = alpha;
      for (let y = 0; y < h; y += band) {
        const bh = Math.min(band, h - y);
        const u = y / h;
        const sh = Math.max(1, Math.ceil(bh / h * sil.height));
        const su = flipY ? Math.max(0, 1 - (y + bh) / h) : u;
        const sy = Math.max(0, Math.min(sil.height - sh, Math.floor(su * sil.height)));
        const shift = Math.sin(time * speed + u * 5.4 + freq) * waveAmp * (0.25 + u) + lean * u;
        const stretch = 1 + Math.sin(time * speed * 0.8 + u * 7.1) * 0.08;
        const dw = w * stretch;
        ctx.drawImage(sil, 0, sy, sil.width, sh, Math.round(cx + shift - dw / 2), Math.round(waterY + y), Math.round(dw), Math.round(bh));
      }
      ctx.restore();
      return { headX: cx + lean * 0.22, headY: waterY + Math.round(h * (flipY ? 0.8 : 0.2)), width: w };
    }
    /* ─────────────────────────── 물웅덩이 거울 반사(flipY) ─────────────────────────── */
    /** 현재 플레이어의 걷기 시트 셀(행=방향, 열=프레임) — 엔티티 드로잉과 같은 규칙. */
    playerSheetState(rs) {
      const p = rs.player;
      const outdoorBare = !!rs.outdoorNoLantern || !p.hasLantern;
      const variantIdx = rs.story.cloakStage >= 6 ? 2 : rs.story.appearance.cloakTear >= 1 || rs.story.appearance.waistGear >= 1 ? 1 : 0;
      let key = variantIdx === 2 ? "inspector_monster" : variantIdx === 1 ? "inspector_damaged" : "inspector_ch1";
      if (outdoorBare && variantIdx === 0 && this.assets.has("inspector_ch1_nolantern")) key = "inspector_ch1_nolantern";
      const sheet = CHAR_SHEET_FOR[key];
      if (!sheet || !this.assets.has(sheet)) return null;
      const col = p.anim === "walk" ? p.animFrame || 1 : 0;
      return { sheet, row: WALK_ROW[p.dir], col };
    }
    /** 반사상 색 보정(어둡고 채도 낮게 + 차가운 물빛) — 셀 단위 캐시. */
    reflectionTone(sheet, row, col) {
      const ck = `${sheet}|${row}|${col}`;
      let cv = this.reflectionToneCache.get(ck);
      if (!cv) {
        const cell = this.assets.walkCell(sheet);
        const img = this.assets.image(sheet);
        if (!cell || !img) return null;
        const { cw, ch } = cell;
        cv = makeCanvas(cw, ch);
        const c = cv.getContext("2d");
        c.imageSmoothingEnabled = false;
        c.filter = "brightness(0.66) saturate(0.42) contrast(1.04)";
        c.drawImage(img, col * cw, row * ch, cw, ch, 0, 0, cw, ch);
        c.filter = "none";
        c.globalCompositeOperation = "source-atop";
        c.fillStyle = "rgba(16,40,62,0.26)";
        c.fillRect(0, 0, cw, ch);
        c.globalCompositeOperation = "source-over";
        this.reflectionToneCache.set(ck, cv);
      }
      return cv;
    }
    /**
     * 발밑 기준 scale(1,-1) 거울 반사 — 사각 판을 삭제하고 캐릭터를 수면 아래로 꺼꾸로 잠그며,
     * 행 단위 사인파 곡선 물결 왜곡과 아래로 갈수록 옅어지는 투명도를 적용해
     * 웅덩이 영역 내부로만 클립한다. 화면에 보이는 웅덩이 근처만 계산한다.
     * (2026-12-26: 반사 유예 지연·얼굴 번짐을 걷어 내고 이전 버전의 또렷한 반사로 복구)
     */
    drawMirrorReflection(ctx, rs, p, opts) {
      const camX = Math.round(this.cam.x);
      const camY = Math.round(this.cam.y);
      if (p.x + p.w < camX - 8 || p.x > camX + VIEW_W + 8 || p.y + p.h < camY - 8 || p.y > camY + VIEW_H + 8) return;
      const pl = rs.player;
      if (pl.hidden) return;
      if (pl.x < p.x - 44 || pl.x > p.x + p.w + 44 || pl.y < p.y - 64 || pl.y > p.y + p.h + 46) return;
      const state = this.playerSheetState(rs);
      if (!state) return;
      const cell = this.assets.walkCell(state.sheet);
      const tone = this.reflectionTone(state.sheet, state.row, state.col);
      if (!cell || !tone) return;
      this.puddleReflectionInfo = {
        active: true,
        lagSeconds: 0,
        sampleAge: 0,
        sampleX: Math.round(pl.x * 10) / 10,
        sampleY: Math.round(pl.y * 10) / 10,
        curX: Math.round(pl.x * 10) / 10,
        curY: Math.round(pl.y * 10) / 10,
        sampleDir: state.row === WALK_ROW.left ? "left" : state.row === WALK_ROW.right ? "right" : state.row === WALK_ROW.up ? "up" : "down",
        curDir: pl.dir,
        faceBlurred: false,
        historyCount: 0
      };
      const { cw, ch } = cell;
      if (!this.reflectionScratch) this.reflectionScratch = makeCanvas(VIEW_W, VIEW_H);
      const sctx = this.reflectionScratch.getContext("2d");
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalAlpha = 1;
      sctx.globalCompositeOperation = "source-over";
      sctx.clearRect(0, 0, VIEW_W, VIEW_H);
      sctx.imageSmoothingEnabled = false;
      const baseX = Math.round(pl.x - cw / 2) - camX;
      const feetY = Math.round(pl.y) - camY;
      const deep = opts.warp >= 2;
      let amp = deep ? 2.4 : 1.25;
      let speed = deep ? 3 : 1.9;
      let freq = deep ? 1.15 : 0.85;
      let topAlpha = deep ? 0.74 : 0.96;
      if (!deep && opts.softWarp) {
        amp = 1.55;
        speed = 2.15;
        freq = 0.95;
        topAlpha = 0.9;
      }
      this.ledgerPuddleAmp = amp;
      for (let r = 0; r < ch; r++) {
        const vy = feetY + r;
        if (vy < -1 || vy > VIEW_H) continue;
        const u = r / ch;
        const shift = Math.sin(rs.time * speed + r * freq) * amp * (0.3 + 0.9 * u);
        const rowAlpha = Math.max(0.2, topAlpha * (1 - u * 0.46));
        sctx.globalAlpha = rowAlpha;
        sctx.drawImage(tone, 0, ch - 1 - r, cw, 1, baseX + Math.round(shift), vy, cw, 1);
      }
      sctx.globalAlpha = 1;
      sctx.globalCompositeOperation = "destination-in";
      if (opts.puddleMask) {
        sctx.drawImage(
          opts.puddleMask.cv,
          Math.round(opts.puddleMask.x - camX),
          Math.round(opts.puddleMask.y - camY),
          opts.puddleMask.cv.width,
          opts.puddleMask.cv.height
        );
      } else {
        sctx.fillStyle = "#ffffff";
        if (opts.glass) sctx.fillRect(Math.round(p.x - camX) + 1, Math.round(p.y - camY) + 2, p.w - 2, p.h - 4);
        else sctx.fillRect(Math.round(p.x - camX), Math.round(p.y - camY), p.w, p.h);
      }
      sctx.globalCompositeOperation = "source-over";
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.reflectionScratch, camX, camY);
      ctx.restore();
    }
    /** 가로등·달빛의 세로로 긴 물웅덩이 반사 하이라이트 — 웅덩이 근처 광원만 계산한다 */
    drawPuddleLightStreaks(ctx, rs, p) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(p.x + 1, p.y + 2, p.w - 2, p.h - 4);
      ctx.clip();
      for (const l of rs.scene.lights) {
        if (l.x < p.x - 6 || l.x > p.x + p.w + 6) continue;
        if (l.y < p.y - 150 || l.y > p.y + p.h + 60) continue;
        const hex = l.color.replace("#", "");
        const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
        const n = parseInt(full, 16);
        const cr = n >> 16 & 255;
        const cg = n >> 8 & 255;
        const cb = n & 255;
        const baseX = clamp(l.x, p.x + 4, p.x + p.w - 4);
        const rows = Math.max(4, p.h - 6);
        for (let i = 0; i < rows; i += 2) {
          const yy = p.y + 3 + i;
          const v = i / rows;
          const wob = Math.sin(rs.time * 2.2 + i * 0.62 + l.x * 0.11) * (0.5 + v * 1.8);
          const flick = l.flicker > 0.1 ? 0.8 + 0.2 * Math.sin(rs.time * 9 + l.x) : 1;
          const a = Math.max(0, (0.1 + 0.2 * Math.sin(Math.PI * (0.12 + v * 0.76))) * flick);
          ctx.fillStyle = `rgba(${cr},${cg},${cb},${a.toFixed(3)})`;
          ctx.fillRect(Math.round(baseX + wob), yy, 1 + (i % 6 === 0 ? 1 : 0), 2);
          if (i % 4 === 0) {
            ctx.fillStyle = `rgba(235,225,205,${(a * 0.55).toFixed(3)})`;
            ctx.fillRect(Math.round(baseX + wob), yy, 1, 1);
          }
        }
      }
      ctx.restore();
    }
    /** 물속 반사상에서 비정상적으로 길게 뻗은 팔 그림자 — 어깨에서 왼쪽 아래로 꺾여 뻗고 끝이 갈라진다 */
    drawReflectedArm(ctx, x, y, t, color) {
      const wob = Math.sin(t * 2.5) * 1.6;
      const pts = [
        [x, y, 2.3],
        [x - 3.5 + wob * 0.3, y + 3.2, 1.9],
        [x - 7.5 - wob * 0.4, y + 5.2, 1.6],
        [x - 10.5 + wob * 0.5, y + 8.6, 1.35],
        [x - 12.5 - wob, y + 11.2, 1.1]
      ];
      ctx.save();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.9;
      for (const [px_, py_, r] of pts) {
        ctx.beginPath();
        ctx.arc(px_, py_, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(Math.round(x - 13.6 - wob + i * 1.6), Math.round(y + 11.6 + i * 0.9), 1, 3 + i % 2);
      }
      ctx.restore();
    }
    /* ─────────────────────────── 안개·먼지 ─────────────────────────── */
    /** 먼 안개 — 느리게 흐르는 큰 안개 덩어리 + 가로로 누운 중경 안개 띠(원경/중경을 분리한 다층 안개). */
    drawFog(ctx, time) {
      ctx.save();
      for (let i = 0; i < 6; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const cx = ((i * 73 + time * (4 + i * 1) * dir) % 460 + 460) % 460 - 70;
        const cy = 22 + i * 37 % 104 + Math.sin(time * 0.3 + i) * 6;
        const rx = 82 + i % 3 * 26;
        const ry = 22 + i % 2 * 9;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        g.addColorStop(0, "rgba(142,156,176,0.13)");
        g.addColorStop(0.55, "rgba(124,138,158,0.07)");
        g.addColorStop(0.85, "rgba(110,124,144,0.025)");
        g.addColorStop(1, "rgba(110,122,140,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      for (let i = 0; i < 5; i++) {
        const dir = i % 2 === 0 ? -1 : 1;
        const span = VIEW_W + 220;
        const cx = ((i * 113 + time * (9 + i * 2.4) * dir) % span + span) % span - 110;
        const cy = 74 + i * 19 % 74 + Math.sin(time * 0.36 + i * 1.7) * 5;
        const rx = 96 + i % 2 * 42;
        const ry = 10 + i % 2 * 4;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, 8, 0, 0, rx);
        g.addColorStop(0, "rgba(168,188,214,0.085)");
        g.addColorStop(0.5, "rgba(138,162,194,0.05)");
        g.addColorStop(1, "rgba(110,138,176,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    /** 야외 남문·광장의 차가운 안개 — 낮게 깔리는 띠 + 물결치는 지면 안개 + 흐르는 차가운 덩어리 3층. */
    drawColdFog(ctx, time) {
      ctx.save();
      const base = ctx.createLinearGradient(0, 54, 0, 180);
      base.addColorStop(0, "rgba(96,128,168,0)");
      base.addColorStop(0.4, "rgba(96,128,168,0.055)");
      base.addColorStop(0.72, "rgba(84,116,158,0.10)");
      base.addColorStop(1, "rgba(60,92,136,0.14)");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      for (let i = 0; i < 8; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const speed = i < 4 ? 5.5 + i * 1.3 : 10 + (i - 4) * 2.2;
        const span = 560;
        const cx = ((i * 83 + time * speed * dir) % span + span) % span - 120;
        const cy = i < 4 ? 66 + i * 23 % 52 + Math.sin(time * 0.4 + i * 1.3) * 5 : 110 + (i - 4) * 17 + Math.sin(time * 0.5 + i) * 4;
        const rx = i < 4 ? 96 + i % 3 * 26 : 72 + i % 2 * 30;
        const ry = i < 4 ? 14 + i % 2 * 6 : 9 + i % 2 * 4;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        const a = i < 4 ? 0.07 : 0.08;
        g.addColorStop(0, `rgba(156,190,226,${a})`);
        g.addColorStop(0.55, `rgba(118,154,196,${(a * 0.5).toFixed(3)})`);
        g.addColorStop(1, "rgba(90,126,170,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const amp = 5.5;
      const waveY = (x) => 138 + Math.sin(x * 0.021 + time * 0.55) * amp + Math.sin(x * 0.049 - time * 0.8) * amp * 0.45;
      ctx.beginPath();
      ctx.moveTo(0, VIEW_H);
      for (let x = 0; x <= VIEW_W; x += 8) ctx.lineTo(x, waveY(x));
      ctx.lineTo(VIEW_W, VIEW_H);
      ctx.closePath();
      const sheet = ctx.createLinearGradient(0, 130, 0, VIEW_H);
      sheet.addColorStop(0, "rgba(148,184,222,0)");
      sheet.addColorStop(0.35, "rgba(136,172,212,0.05)");
      sheet.addColorStop(1, "rgba(84,120,164,0.09)");
      ctx.fillStyle = sheet;
      ctx.fill();
      ctx.strokeStyle = "rgba(186,214,242,0.08)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      for (let x = 0; x <= VIEW_W; x += 8) {
        if (x === 0) ctx.moveTo(x, waveY(x));
        else ctx.lineTo(x, waveY(x));
      }
      ctx.stroke();
      ctx.restore();
    }
    /** 빵집 화덕·굴뚝에서 피어오르는 연기 — 위로 오를수록 넓어지고 흐려지는 반투명 회색 덩어리 */
    drawBakerySmoke(ctx, time) {
      const bx = 282;
      const by = 126;
      for (let i = 0; i < 7; i++) {
        const t = ((time * 0.2 + i / 7) % 1 + 1) % 1;
        const x = bx + Math.sin(time * 0.9 + i * 1.7) * 4 * t + t * 8;
        const y = by - t * 46;
        const r = 3 + t * 8;
        const a = 0.14 * (1 - t) * Math.min(1, t * 6);
        if (a <= 5e-3) continue;
        const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
        g.addColorStop(0, `rgba(156,150,142,${a})`);
        g.addColorStop(0.6, `rgba(124,120,118,${a * 0.55})`);
        g.addColorStop(1, "rgba(110,110,112,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    /** 가늘게 내리는 비 — 대각선 스트릭(화면 공간). passedLight=true 면 빛/광휘 위에 더 옅게 얹는다. */
    drawRain(ctx, time, passedLight = false) {
      ctx.save();
      ctx.lineCap = "round";
      const count = passedLight ? 26 : 30;
      for (let i = 0; i < count; i++) {
        const speed = 150 + i % 6 * 26;
        const x = ((i * 73.7 + time * speed * 0.42) % 372 + 372) % 372 - 26;
        const y = ((i * 47.3 + time * speed) % 226 + 226) % 226 - 24;
        const len = 5 + i % 4 * 2;
        const a = (passedLight ? 0.075 : 0.13) + 0.04 * Math.sin(time * 3 + i * 1.7);
        ctx.strokeStyle = `rgba(176,198,222,${Math.max(0.02, a)})`;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.22, y + len);
        ctx.stroke();
      }
      for (let i = 0; i < 10; i++) {
        const t = (time * (1.3 + i % 3 * 0.4) + i * 0.37) % 1;
        const x = (i * 131 + 37) % 300 + 10;
        const y = (i * 67 + 53) % 150 + 18;
        const r = 1 + t * 2.4;
        ctx.strokeStyle = `rgba(186,208,230,${0.16 * (1 - t)})`;
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.45, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    /** 실내(경비실·종루) 안개 — 답답하고 어두운 따뜻한 먼지 기운. 야외의 차고 습한 푸른 안개와 톤을 분리한다. */
    drawIndoorHaze(ctx, time, mapId) {
      ctx.save();
      const base = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      base.addColorStop(0, "rgba(96,66,38,0.05)");
      base.addColorStop(0.55, "rgba(84,56,30,0.09)");
      base.addColorStop(1, "rgba(56,36,18,0.15)");
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const k = mapId === "belltower" ? 0.85 : 1;
      for (let i = 0; i < 5; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const span = VIEW_W + 160;
        const cx = ((i * 87 + time * (2.4 + i * 0.7) * dir) % span + span) % span - 80;
        const cy = 96 + i * 23 % 74 + Math.sin(time * 0.24 + i * 1.3) * 4;
        const rx = 74 + i % 3 * 22;
        const ry = 18 + i % 2 * 8;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
        const a = (0.075 + i % 2 * 0.02) * k;
        g.addColorStop(0, `rgba(168,124,72,${a.toFixed(3)})`);
        g.addColorStop(0.55, `rgba(128,90,50,${(a * 0.55).toFixed(3)})`);
        g.addColorStop(1, "rgba(92,62,32,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const veil = ctx.createLinearGradient(0, 0, 0, 70);
      veil.addColorStop(0, `rgba(52,34,18,${0.16 * k})`);
      veil.addColorStop(1, "rgba(52,34,18,0)");
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, VIEW_W, 70);
      ctx.restore();
    }
    drawDust(ctx, time) {
      for (let i = 0; i < 34; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const x = ((i * 97 + time * (4 + i % 3 * 2) * dir) % 340 + 340) % 340 - 10;
        const y = 14 + i * 53 % 156 + Math.sin(time * 0.7 + i * 1.7) * 4;
        const a = 0.09 + 0.06 * Math.sin(time * 1.4 + i);
        px(ctx, x, y, 1, 1, `rgba(220,208,182,${Math.max(0, a)})`);
      }
    }
    /* ─────────────────────────── 조명 ─────────────────────────── */
    drawLighting(ctx, rs, camX, camY) {
      const lc = this.lightCtx;
      lc.setTransform(1, 0, 0, 1, 0, 0);
      lc.globalCompositeOperation = "source-over";
      lc.clearRect(0, 0, VIEW_W, VIEW_H);
      const outdoor = rs.mapId === "village";
      const bright = clamp(rs.brightness ?? 1, 0.5, 1.5);
      const darkK = clamp(1.62 - bright * 0.72, 0.2, 1.12);
      lc.fillStyle = outdoor ? `rgba(4,7,14,${Math.min(1, 0.87 * darkK).toFixed(3)})` : `rgba(4,5,10,${Math.min(1, 0.9 * darkK).toFixed(3)})`;
      lc.fillRect(0, 0, VIEW_W, VIEW_H);
      lc.globalCompositeOperation = "destination-out";
      const punch = (sx, sy, radius, strength) => {
        if (radius <= 0 || strength <= 0) return;
        if (sx < -radius || sx > VIEW_W + radius || sy < -radius || sy > VIEW_H + radius) return;
        const g = lc.createRadialGradient(sx, sy, radius * 0.1, sx, sy, radius);
        g.addColorStop(0, `rgba(0,0,0,${Math.min(1, strength)})`);
        g.addColorStop(0.5, `rgba(0,0,0,${Math.min(1, strength * 0.78)})`);
        g.addColorStop(0.8, `rgba(0,0,0,${Math.min(1, strength * 0.32)})`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        lc.fillStyle = g;
        lc.beginPath();
        lc.arc(sx, sy, radius, 0, Math.PI * 2);
        lc.fill();
      };
      const punchCone = (sx, sy, ang, range, half, strength) => {
        const steps = 10;
        for (let i = 0; i < steps; i++) {
          const t = i / (steps - 1);
          const d = 10 + t * (range - 10);
          const r = 30 + t * 46;
          const s = strength * (1 - t * 0.74);
          punch(sx + Math.cos(ang) * d, sy + Math.sin(ang) * d, r, s);
          if (t > 0.1) {
            for (const side of [-1, 1]) {
              const a2 = ang + side * half * 0.6;
              punch(
                sx + Math.cos(a2) * d * 0.92,
                sy + Math.sin(a2) * d * 0.92,
                r * 0.74,
                s * 0.62
              );
            }
          }
        }
      };
      for (let i = 0; i < rs.scene.lights.length; i++) {
        const l = rs.scene.lights[i];
        const nearM = rs.mapId === "belltower" && rs.monster.active ? clamp(1 - Math.hypot(l.x - rs.monster.x, l.y - rs.monster.y) / 110, 0, 1) : 0;
        const nearFlick = nearM > 0.01 ? 1 + nearM * 0.24 * Math.sin(rs.time * 17.5 + l.x * 0.13) + nearM * 0.08 * Math.sin(rs.time * 29.3 + l.y) : 1;
        const flick = easeFlicker(rs.time, i + 0.7, outdoor ? Math.min(1, l.flicker * 1.6 + 0.08) : l.flicker) * nearFlick;
        const outK = l.id === "l_lamp_3" && rs.lampOut ? clamp(1 - rs.lampOut, 0.04, 1) : 1;
        if (outK <= 0.05) continue;
        if (outdoor) {
          punch(l.x - camX, l.y - camY, l.radius * 1.12 * flick, 0.42 * outK);
          punch(l.x - camX, l.y - camY, l.radius * 0.8 * flick, 0.84 * outK);
          punch(l.x - camX, l.y - camY, l.radius * 0.4 * flick, 1 * outK);
        } else {
          punch(l.x - camX, l.y - camY, l.radius * 1.45 * flick, 0.5 * outK);
          punch(l.x - camX, l.y - camY, l.radius * 1.05 * flick, 0.92 * outK);
          punch(l.x - camX, l.y - camY, l.radius * 0.5 * flick, 1 * outK);
        }
      }
      if (rs.doorCutscene && rs.doorCutscene.active) {
        const op = rs.doorCutscene.target === "ch1_guard_exit" ? DOOR_CUTSCENE.ch1.opening : DOOR_CUTSCENE.ch2.opening;
        const fx = op.x + op.w / 2 - camX;
        const fy = op.y + op.h * 0.55 - camY;
        punch(fx, fy, 120, 0.88);
        punch(fx, fy, 70, 1);
        punch(fx, fy - 12, 38, 0.95);
      }
      const p = rs.player;
      const psx = p.x - camX;
      const psy = p.y - 12 - camY;
      const hasLantern = !outdoor && !rs.outdoorNoLantern && p.hasLantern;
      if (rs.hidden) {
        punch(psx, psy, 34, 0.34);
      } else if (outdoor) {
        punch(psx, psy, 47, 0.38);
        punch(psx, psy, 26, 0.6);
      } else if (hasLantern) {
        const flick = easeFlicker(rs.time, 3.1, 0.24) * clamp(1 - (rs.lanternFlicker ?? 0) * 0.86, 0.12, 1);
        const sway = Math.round((p.lanternLagX || 0) * 1.6);
        const swayY = Math.round((p.lanternLagY || 0) * 1.2);
        const sxp = psx + sway;
        const syp = psy + 1 + swayY;
        if (p.shutterClosed) {
          punch(psx, psy + 4, 46 * flick, 0.5);
          punch(psx, psy + 4, 24 * flick, 0.82);
        } else {
          punch(sxp, syp, 100 * flick, 0.34);
          punch(sxp, syp, 58 * flick, 0.7);
          punch(sxp, syp, 28 * flick, 0.95);
          const swayAng = (p.lanternLagX || 0) * 0.05 + (p.lanternSway || 0) * 0.02;
          punchCone(psx, syp, p.facingAngle + swayAng, 122 * flick, 0.62, 0.86);
          punch(sxp + Math.cos(p.facingAngle) * 3, syp + Math.sin(p.facingAngle) * 3 + 2, 34 * flick, 1);
        }
      }
      lc.globalCompositeOperation = "source-over";
      ctx.drawImage(this.lightCanvas, 0, 0);
    }
    drawWarmGlow(ctx, rs, camX, camY) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const glow = (sx, sy, radius, color, alpha) => {
        if (radius <= 0 || alpha <= 0) return;
        if (sx < -radius || sx > VIEW_W + radius || sy < -radius || sy > VIEW_H + radius) return;
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius);
        g.addColorStop(0, `rgba(${color[0]},${color[1]},${color[2]},${alpha})`);
        g.addColorStop(0.55, `rgba(${color[0]},${color[1]},${color[2]},${alpha * 0.45})`);
        g.addColorStop(1, `rgba(${color[0]},${color[1]},${color[2]},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();
      };
      for (let i = 0; i < rs.scene.lights.length; i++) {
        const l = rs.scene.lights[i];
        const rgb = hexToRgb(l.color);
        const nearM = rs.mapId === "belltower" && rs.monster.active ? clamp(1 - Math.hypot(l.x - rs.monster.x, l.y - rs.monster.y) / 110, 0, 1) : 0;
        const nearFlick = nearM > 0.01 ? 1 + nearM * 0.24 * Math.sin(rs.time * 17.5 + l.x * 0.13) + nearM * 0.08 * Math.sin(rs.time * 29.3 + l.y) : 1;
        const flick = easeFlicker(rs.time, i + 0.7, l.flicker) * nearFlick;
        const outK = l.id === "l_lamp_3" && rs.lampOut ? clamp(1 - rs.lampOut, 0, 1) : 1;
        const brightGlow = clamp(rs.brightness ?? 1, 0.5, 1.5);
        glow(l.x - camX, l.y - camY, l.radius * 0.85 * flick, rgb, 0.11 * outK * Math.min(1.35, 0.55 + brightGlow * 0.45));
      }
      if (rs.doorCutscene && rs.doorCutscene.active) {
        const op = rs.doorCutscene.target === "ch1_guard_exit" ? DOOR_CUTSCENE.ch1.opening : DOOR_CUTSCENE.ch2.opening;
        const fx = op.x + op.w / 2 - camX;
        const fy = op.y + op.h * 0.5 - camY;
        glow(fx, fy, 66, [232, 166, 74], 0.16);
        glow(fx, fy + 8, 36, [255, 214, 150], 0.12);
      }
      const p = rs.player;
      const outdoor = rs.mapId === "village";
      const hasLantern = !outdoor && !rs.outdoorNoLantern && p.hasLantern;
      if (outdoor && !rs.hidden) {
        const bsx = p.x - camX;
        const bsy = p.y - 11 - camY;
        glow(bsx, bsy, 30, [170, 192, 218], 0.1);
        glow(bsx, bsy - 7, 15, [206, 220, 236], 0.09);
      }
      if (hasLantern && !rs.hidden && !p.shutterClosed) {
        const psx = p.x - camX;
        const psy = p.y - 12 - camY;
        const ang = p.facingAngle;
        const flick = easeFlicker(rs.time, 3.1, 0.22) * clamp(1 - (rs.lanternFlicker ?? 0) * 0.86, 0.12, 1);
        const range = 110 * flick;
        for (let i = 0; i < 7; i++) {
          const t = i / 6;
          const d = 10 + t * (range - 10);
          const a = 0.06 * (1 - t * 0.82);
          glow(psx + Math.cos(ang) * d, psy + Math.sin(ang) * d + 1, 22 + t * 30, [255, 198, 104], a);
          if (t > 0.14) {
            glow(
              psx + Math.cos(ang + 0.34) * d * 0.9,
              psy + Math.sin(ang + 0.34) * d * 0.9 + 1,
              (20 + t * 26) * 0.8,
              [255, 186, 92],
              a * 0.45
            );
            glow(
              psx + Math.cos(ang - 0.34) * d * 0.9,
              psy + Math.sin(ang - 0.34) * d * 0.9 + 1,
              (20 + t * 26) * 0.8,
              [255, 186, 92],
              a * 0.45
            );
          }
        }
        glow(psx, psy, 18 * flick, [255, 210, 120], 0.14);
        glow(psx, psy + 13, 42 * flick, [255, 186, 96], 0.1);
        glow(psx, psy + 8, 22 * flick, [255, 200, 110], 0.08);
      }
      ctx.restore();
    }
    /* ─────────────────────────── 발광 레이어 ─────────────────────────── */
    drawHintWall(ctx, rs) {
      const hw = rs.scene.hintWall;
      const p = rs.player;
      this.hintWallLit = false;
      if (p.shutterClosed || rs.hidden) return;
      const cxCenter = hw.x + hw.w / 2;
      const cyCenter = hw.y + hw.h / 2;
      const dx = cxCenter - p.x;
      const dy = cyCenter - (p.y - 12);
      const dist = Math.hypot(dx, dy);
      if (dist > 96) return;
      let diff = Math.atan2(dy, dx) - p.facingAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 1) return;
      this.hintWallLit = true;
      const proximity = clamp((96 - dist) / 56, 0, 1);
      const base = (0.2 + 0.8 * proximity) * (rs.story.wallHintRevealed ? 1 : 0.82);
      const pulse = base * (0.7 + 0.3 * Math.sin(rs.time * 2.2));
      const scratch = `rgba(186,164,246,${0.52 * pulse})`;
      const arrows = ["down", "up", "down"];
      arrows.forEach((dir, i) => {
        const cy = hw.y + 12 + i * 24;
        ctx.fillStyle = `rgba(124,94,214,${0.1 * pulse})`;
        ctx.fillRect(cxCenter - 8, cy - 8, 16, 16);
        const rx = cxCenter - 15;
        for (let k = 0; k <= i; k++) px(ctx, rx + k * 2, cy - 2, 1, 4, scratch);
        px(ctx, cxCenter - 10, cy, 2, 1, scratch);
        drawPixelArrow(ctx, cxCenter, cy, dir, `rgba(206,184,255,${0.74 * pulse})`, `rgba(140,110,230,${0.3 * pulse})`);
        for (let k = 0; k <= i; k++) {
          px(ctx, cxCenter - i + k * 2, cy + 8, 1, 1, `rgba(181,155,255,${0.5 * pulse})`);
        }
      });
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(cxCenter, hw.y + 38, 4, cxCenter, hw.y + 38, 48);
      g.addColorStop(0, `rgba(124,94,214,${0.12 * pulse})`);
      g.addColorStop(1, "rgba(124,94,214,0)");
      ctx.fillStyle = g;
      ctx.fillRect(hw.x - 42, hw.y - 16, 96, 108);
      ctx.restore();
    }
    /** 제2장 종지기의 발그림자·먼지 흔적 — 바닥 y-정렬 패스보다 먼저 깔리는 간접 신호(필터 ON에도 보인다) */
    drawMonsterTrail(ctx, rs) {
      const m = rs.monster;
      const trail = m.trail;
      const t = rs.time;
      ctx.save();
      for (let i = 0; i < trail.length; i++) {
        const p = trail[i];
        const k = (i + 1) / trail.length;
        const a = 0.16 * k + 0.05 * (0.5 + 0.5 * Math.sin(t * 2.4 + i));
        ctx.fillStyle = `rgba(2,2,5,${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(Math.round(p.x), Math.round(p.y) - 1, 4.6 * k + 1.2, 1.8 * k + 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = Math.max(0, trail.length - 3); i < trail.length; i++) {
        const p = trail[i];
        const k = (i + 1) / trail.length;
        const dx = i % 2 === 0 ? -2 : 2;
        ctx.fillStyle = `rgba(154,150,140,${(0.08 * k).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(Math.round(p.x) + dx, Math.round(p.y) - 1, 2.4, 1.1, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const pulse = 0.4 + 0.2 * Math.sin(t * 4.2);
      const g = ctx.createRadialGradient(m.x, m.y - 1, 2, m.x, m.y - 1, 15);
      g.addColorStop(0, `rgba(2,2,4,${(0.34 + pulse * 0.16).toFixed(3)})`);
      g.addColorStop(1, "rgba(2,2,4,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(m.x, m.y - 1, 15, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    /** 「기록 확정」 잉크 도장 파동 — 플레이어 발치에서 황동 잉크 고리와 방울이 짧게 퍼진다 */
    drawRecordStamp(ctx, rs) {
      const k = rs.recordStampK;
      if (k == null || k <= 0 || k >= 1) return;
      const p = rs.player;
      const cx = p.x;
      const cy = p.y - 10;
      const ease = 1 - Math.pow(1 - k, 2);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 2; i++) {
        const kk = clamp(k - i * 0.14, 0, 1);
        if (kk <= 0) continue;
        const r = 5 + kk * 22;
        const a = (1 - kk) * (i === 0 ? 0.62 : 0.34);
        ctx.strokeStyle = `rgba(240,200,130,${a.toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const ang = i / 8 * Math.PI * 2 + 0.35;
        const d = 6 + ease * 20 * (i % 2 === 0 ? 1 : 0.72);
        const a = (1 - k) * 0.7;
        px(ctx, Math.round(cx + Math.cos(ang) * d), Math.round(cy + Math.sin(ang) * d * 0.62), 1, 1, `rgba(246,222,168,${a.toFixed(3)})`);
      }
      ctx.restore();
    }
    /** 거꾸로 기록(암적색 잉크 맥동) / 바로잡기(옅은 황동 잔광) — 화면 테두리와 플레이어 주변 */
    drawRecordInkEdge(ctx, rs, fx, time, camX, camY) {
      const k = clamp(fx.k, 0, 1);
      const env = Math.sin(k * Math.PI);
      if (env <= 0.01) return;
      const reversed = fx.kind === "reversed";
      const pulse = 0.62 + 0.38 * Math.sin(time * 15.5);
      const col = reversed ? [112, 16, 28] : [214, 178, 106];
      const strength = reversed ? 1 : 0.5;
      const aEdge = (reversed ? 0.46 * (0.55 + 0.45 * pulse) : 0.18) * env;
      ctx.save();
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 62, VIEW_W / 2, VIEW_H / 2, 188);
      g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},0)`);
      g.addColorStop(0.7, `rgba(${col[0]},${col[1]},${col[2]},${(aEdge * 0.3 * strength).toFixed(3)})`);
      g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},${(aEdge * strength).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const px0 = rs.player.x - camX;
      const py0 = rs.player.y - 12 - camY;
      const rr = 10 + k * 24;
      const ga = ctx.createRadialGradient(px0, py0, 2, px0, py0, rr);
      if (reversed) {
        ga.addColorStop(0, `rgba(150,22,32,${(0.34 * env * pulse).toFixed(3)})`);
        ga.addColorStop(0.6, `rgba(96,12,22,${(0.2 * env).toFixed(3)})`);
        ga.addColorStop(1, "rgba(60,6,14,0)");
      } else {
        ga.addColorStop(0, `rgba(224,190,120,${(0.2 * env).toFixed(3)})`);
        ga.addColorStop(1, "rgba(180,150,90,0)");
      }
      ctx.fillStyle = ga;
      ctx.fillRect(px0 - rr, py0 - rr, rr * 2, rr * 2);
      ctx.restore();
    }
    /** 제2장 붙잡힘 유예 — 화면 테두리 암적색 맥동 (들켰다 → 사망 사이 1.2초) */
    drawCaughtGraceEdge(ctx, k, time) {
      const kk = clamp(k, 0, 1);
      const pulse = 0.55 + 0.45 * Math.sin(time * 12.5);
      const aEdge = (0.3 + 0.26 * pulse) * (0.55 + 0.45 * kk);
      ctx.save();
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 52, VIEW_W / 2, VIEW_H / 2, 186);
      g.addColorStop(0, "rgba(128,10,22,0)");
      g.addColorStop(0.66, `rgba(128,10,22,${(aEdge * 0.34).toFixed(3)})`);
      g.addColorStop(1, `rgba(150,12,26,${(aEdge * (0.72 + 0.28 * kk)).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }
    /**
     * 경비 껍질 투구 슬릿 잔광 (발광 레이어).
     * 어둠·은신·셔터 차폐 중에도 실제 투구 바이저 틈 안쪽에서만 은은하게 새어 나오는 잉걸빛을 그린다.
     * 정면은 코받이 그늘로 나뉜 좁은 두 줄, 옆모습은 앞쪽 모서리 틈의 1줄, 뒷모습은 완전히 끈다.
     */
    drawMonsterEyes(ctx, rs) {
      this.monsterEyesVisible = false;
      if (!rs.monster.active) return;
      const m = rs.monster;
      const a = this.guardVisorAnchor;
      if (!a || a.dir === "up") return;
      const slit = GUARD_VISOR_SLIT[a.dir][Math.max(0, Math.min(4, a.col))];
      if (!slit) return;
      const [rowY, x0, x1] = slit;
      const chase = m.state === "chase";
      const alert = clamp(m.alertLevel, 0, 1);
      const pulse = chase ? 0.82 + 0.18 * Math.sin(rs.time * 8.6) : 0.9 + 0.1 * Math.sin(rs.time * 3.2);
      const glow = (chase ? 0.92 : 0.5 + 0.26 * alert) * pulse;
      this.monsterEyesVisible = true;
      const baseY = a.dy + rowY;
      const span = x1 - x0;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i <= span; i++) {
        const cx = a.dir === "right" ? x1 - i : x0 + i;
        let w;
        if (a.dir === "down") {
          w = cx === 21 ? 0.32 : cx === 18 || cx === 25 ? 0.55 : cx === 19 || cx === 24 ? 0.9 : 1;
        } else {
          const k = span > 0 ? i / span : 0;
          w = 0.16 + 0.84 * Math.pow(1 - k, 1.15);
        }
        const wx = a.dx + cx;
        const wy = baseY;
        px(ctx, wx, wy, 1, 1, `rgba(196,56,36,${(0.9 * glow * w).toFixed(3)})`);
        px(ctx, wx, wy - 1, 1, 1, `rgba(128,30,22,${(0.24 * glow * w).toFixed(3)})`);
        px(ctx, wx, wy + 1, 1, 1, `rgba(128,30,22,${(0.2 * glow * w).toFixed(3)})`);
        if (i === 0) px(ctx, a.dir === "right" ? wx + 1 : wx - 1, wy, 1, 1, `rgba(128,30,22,${(0.3 * glow * w).toFixed(3)})`);
        if (i === span) px(ctx, a.dir === "right" ? wx - 1 : wx + 1, wy, 1, 1, `rgba(128,30,22,${(0.3 * glow * w).toFixed(3)})`);
      }
      if (chase) {
        const midX = a.dx + (x0 + x1) / 2 + 0.5;
        const midY = baseY + 0.5;
        const g = ctx.createRadialGradient(midX, midY, 0.5, midX, midY, 4.5);
        g.addColorStop(0, `rgba(150,34,24,${(0.2 * pulse).toFixed(3)})`);
        g.addColorStop(1, "rgba(120,20,18,0)");
        ctx.fillStyle = g;
        ctx.fillRect(midX - 5, midY - 5, 10, 10);
      }
      ctx.restore();
    }
    /** 조사 가능한 사물 가까이서 작고 은은하게 깜빡이는 황동 마커(발광 레이어). */
    /** 성문 아치 개구부(435~461, 474~540 · 아치 height 94) 안쪽을 가로질러 스치는 옅은 그림자 — 첫 이상 현상 전용 */
    drawGateShadow(ctx, k) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(435, 500, 26, 44);
      ctx.clip();
      const a = Math.max(0, Math.min(1, k));
      const sx = 432 + a * 30;
      const sway = Math.sin(a * Math.PI);
      ctx.globalAlpha = 0.7 * sway;
      ctx.fillStyle = "#04060b";
      ctx.beginPath();
      ctx.ellipse(sx, 528, 4.6, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx, 512, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(sx - 6, 522, 2, 12);
      ctx.fillRect(sx + 4, 522, 2, 12);
      ctx.restore();
    }
    /**
     * 제2장 진입 첫 프레임 — 종루 계단 난간에 감찰관 모자 그림자만 먼저 서 있다.
     * (1장에서 장부를 펼쳐 열 번째 줄에 무게를 남긴 경우에만) 완전 무자막 시각 연출.
     */
    drawCh2HatShadow(ctx, alpha, time) {
      const a = clamp(alpha, 0, 1);
      if (a <= 0.01) return;
      const cx = 296;
      const baseY = 548;
      const sway = Math.sin(time * 1.3) * 0.6;
      ctx.save();
      const g = ctx.createRadialGradient(cx, baseY - 12, 1, cx, baseY - 12, 22);
      g.addColorStop(0, `rgba(104,128,164,${(0.2 * a).toFixed(3)})`);
      g.addColorStop(1, "rgba(104,128,164,0)");
      ctx.fillStyle = g;
      ctx.fillRect(cx - 24, baseY - 36, 48, 44);
      ctx.fillStyle = `rgba(5,6,12,${(0.82 * a).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx + sway, baseY - 4, 9.5, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 7 + sway, baseY - 6, 14, 8);
      ctx.beginPath();
      ctx.ellipse(cx + sway, baseY - 13, 12.5, 2.6, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 6 + sway, baseY - 13);
      ctx.lineTo(cx - 4.2 + sway, baseY - 22);
      ctx.lineTo(cx + 4.2 + sway, baseY - 22);
      ctx.lineTo(cx + 6 + sway, baseY - 13);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgba(132,158,192,${(0.42 * a).toFixed(3)})`;
      ctx.fillRect(Math.round(cx - 11 + sway), Math.round(baseY - 14), 6, 1);
      ctx.fillRect(Math.round(cx - 4 + sway), Math.round(baseY - 22), 3, 1);
      ctx.fillStyle = `rgba(132,158,192,${(0.22 * a).toFixed(3)})`;
      ctx.fillRect(Math.round(cx - 8 + sway), Math.round(baseY - 20), 1, 6);
      ctx.fillStyle = `rgba(3,4,8,${(0.5 * a).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx + sway, baseY, 11, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    drawInteractMarkers(ctx, rs) {
      const list = rs.interactMarkers;
      if (!list || list.length === 0) return;
      const t = rs.time;
      for (let i = 0; i < list.length; i++) {
        const mk = list[i];
        const pulse = 0.55 + 0.45 * Math.sin(t * 3.1 + i * 1.7);
        const a = Math.max(0, Math.min(1, mk.strength)) * (0.35 + 0.5 * pulse);
        const bob = Math.sin(t * 2.2 + i) * 0.8;
        const cx = Math.round(mk.x);
        const cy = Math.round(mk.y + bob);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const g = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, 7);
        g.addColorStop(0, `rgba(255,206,120,${0.3 * a})`);
        g.addColorStop(0.5, `rgba(214,165,87,${0.12 * a})`);
        g.addColorStop(1, "rgba(214,165,87,0)");
        ctx.fillStyle = g;
        ctx.fillRect(cx - 8, cy - 8, 16, 16);
        ctx.restore();
        const glare = 0.62 + 0.36 * a;
        px(ctx, cx - 1, cy - 2, 2, 4, `rgba(246,216,150,${glare})`);
        px(ctx, cx - 2, cy - 1, 4, 2, `rgba(246,216,150,${glare})`);
        px(ctx, cx - 1, cy - 1, 2, 2, `rgba(255,244,214,${Math.min(1, 0.7 + 0.3 * a)})`);
      }
    }
    /** 제2장 종소리 2.0초 — 어두운 붉은 비네트만 남긴다 */
    drawFilterDistortion(ctx, rs) {
      this.filterFxActive = true;
      const boost = rs.story.chapter === 2 && rs.story.ch1LedgerChoice === "open" && rs.story.playMs < CH2_LEDGER_OPEN_EARLY_MS ? 1.15 : 1;
      this.filterDistortionBoost = boost;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.save();
      const pulse = 0.7 + 0.3 * Math.sin(rs.time * 22);
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 48, VIEW_W / 2, VIEW_H / 2, 190);
      g.addColorStop(0, "rgba(110,12,24,0)");
      g.addColorStop(0.68, `rgba(110,12,24,${0.14 * pulse * boost})`);
      g.addColorStop(1, `rgba(150,16,30,${0.44 * pulse * boost})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    }
    inView(x, y, camX, camY, margin = 40) {
      return x > camX - margin && x < camX + VIEW_W + margin && y > camY - margin && y < camY + VIEW_H + 30;
    }
    /* ─────────────────────────── 비네트 ─────────────────────────── */
    drawVignette(ctx, rs) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const village = rs.mapId === "village";
      const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 40, VIEW_W / 2, VIEW_H / 2, 184);
      g.addColorStop(0, village ? "rgba(4,6,12,0)" : "rgba(4,4,8,0)");
      g.addColorStop(0.45, village ? "rgba(4,6,12,0.14)" : "rgba(4,4,8,0.12)");
      g.addColorStop(0.72, village ? "rgba(4,7,14,0.38)" : "rgba(4,4,8,0.34)");
      g.addColorStop(1, village ? "rgba(3,5,10,0.84)" : "rgba(3,3,6,0.78)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const g2 = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      g2.addColorStop(0, "rgba(3,3,6,0.32)");
      g2.addColorStop(0.16, "rgba(3,3,6,0)");
      g2.addColorStop(0.84, "rgba(3,3,6,0)");
      g2.addColorStop(1, "rgba(3,3,6,0.36)");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      if (rs.monster.active) {
        const a = rs.monster.alertLevel;
        const pulse = 0.75 + 0.25 * Math.sin(rs.time * (rs.monster.state === "chase" ? 8 : 3));
        const rg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 56, VIEW_W / 2, VIEW_H / 2, 182);
        rg.addColorStop(0, "rgba(120,16,26,0)");
        rg.addColorStop(0.7, `rgba(120,16,26,${0.14 * a * pulse})`);
        rg.addColorStop(1, `rgba(120,16,26,${0.5 * a * pulse})`);
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
      if (rs.hidden) {
        ctx.fillStyle = "rgba(4,4,8,0.34)";
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        ctx.fillStyle = "rgba(3,3,6,0.55)";
        ctx.fillRect(0, 62, VIEW_W, 8);
        ctx.fillRect(0, 112, VIEW_W, 8);
      }
    }
  };
  /** 제2장 소품 밀도 보강 — ch2Deco variant → 슬롯 PNG */
  __publicField(_WorldRenderer, "CH2_DECO_SLOTS", [
    "obj_ch2_sconce",
    "obj_ch2_rope_coil",
    "obj_ch2_wax_drips",
    "obj_ch2_brazier",
    "obj_ch2_cracked_crate",
    "obj_ch2_wall_stain",
    "obj_ch2_wall_stain_b",
    "obj_ch2_floor_seal",
    "obj_ch2_floor_crack",
    // 2026-12-25 Part 2 — 바닥 디테일 레이어(variant 9~13, variant>=7 이라 바닥 정렬)
    "obj_ch2_floor_carpet",
    "obj_ch2_floor_carpet_b",
    "obj_ch2_floor_grate",
    "obj_ch2_floor_rubble_a",
    "obj_ch2_floor_rubble_b"
  ]);
  /** 제1장 경비실 소품 밀도 보강 — ch1Deco variant 0~4 → 슬롯 PNG */
  __publicField(_WorldRenderer, "CH1_DECO_SLOTS", [
    "obj_ch1_guard_carpet",
    "obj_ch1_guard_papers",
    "obj_ch1_guard_chair",
    "obj_ch1_guard_map",
    "obj_ch1_guard_sconce"
  ]);
  /**
   * 제2장 부러진 석조 교각 파손 변형 5종(variant 0~4 → 슬롯) — 실제로 서로 다른 PNG 를 쓴다(수평 반전 금지).
   *   0 A obj_ch2_pillar   왼쪽이 살짝 높은 중간 파손(104×192) · 1 B obj_ch2_pillar_b 오른쪽이 더 높은 대각 파손+굵은 균열·짙은 이끼(104×192)
   *   2 C obj_ch2_pillar_c 낮고 뭉툭하게 무너진 밑동(허리~가슴 높이)+큰 돌덩이 잔해(104×97) · 3 D obj_ch2_pillar_d 높은 V자 계단식 상단+사선 균열(104×212)
   *   4 E obj_ch2_pillar_e 이끼가 많이 낀 석주+왼쪽 어깨 모서리가 깊게 떨어진 상단(104×192)
   * 슬롯이 없으면 변형 A 로 조용히 폴백한다.
   */
  __publicField(_WorldRenderer, "CH2_PILLAR_SLOTS", [
    "obj_ch2_pillar",
    "obj_ch2_pillar_b",
    "obj_ch2_pillar_c",
    "obj_ch2_pillar_d",
    "obj_ch2_pillar_e"
  ]);
  var WorldRenderer = _WorldRenderer;
  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  function drawPixelArrow(ctx, cx, cy, dir, color, glow) {
    for (let i = 0; i < 5; i++) {
      const w = (5 - i) * 2 + 1;
      const y = dir === "down" ? cy - 5 + i : cy + 5 - i;
      px(ctx, cx - Math.floor(w / 2), y, w, 1, color);
    }
    px(ctx, cx - 1, dir === "down" ? cy + 1 : cy - 4, 3, 4, color);
    px(ctx, cx - 6, cy - 6, 1, 1, glow);
    px(ctx, cx + 5, cy - 6, 1, 1, glow);
    px(ctx, cx - 6, cy + 5, 1, 1, glow);
    px(ctx, cx + 5, cy + 5, 1, 1, glow);
  }

  // client/src/story/chapter1.ts
  var CHAPTER_TITLE = "1\uC7A5 \uC548\uAC1C \uAD11\uC7A5";
  var TITLE_ENGLISH_SUBTITLE = "The Ninth Ledger";
  var RECORD_HOLD_SECONDS = 0.65;
  var RECORD_CONFIRM_TOAST = "\uAE30\uB85D\uC744 \uD655\uC815\uD588\uB2E4.";
  var RECORD_MISMATCH_LINE = "\uADFC\uBB34 \uC778\uC6D0\uC740 \uB458\uC778\uB370, \uADF8\uB9BC\uC790\uB294 \uC14B\uC774\uB2E4.";
  var MARTA_STAGE_META = {
    initial: { label: "\uCD08\uAE30", range: "\uC81C1~3\uC7A5", note: "\uD770 \uB450\uAC74, \uD68C\uC0C9 \uC204, \uC55E\uCE58\uB9C8. \uC131\uBB38\uACFC \uAD11\uC7A5\uC744 \uC548\uB0B4\uD558\uB294 \uB178\uC778." },
    cracked: { label: "\uADE0\uC5F4", range: "\uC81C4~5\uC7A5", note: "\uC5BC\uAD74\uC5D0 \uAE08\uC774 \uAC04 \uB4EF\uD55C \uC5B4\uB460, \uD55C\uCABD \uB208\uC774 \uD750\uB824\uC9C4\uB2E4." },
    fused: { label: "\uD654\uB355 \uC735\uD569", range: "\uC81C6~7\uC7A5", note: "\uD654\uB355\uACFC \uBCBD\uB3CC\uC774 \uBAB8\uC5D0 \uC735\uD569\uB41C \uBE44\uC801\uB300 \uAE30\uAD34 \uC870\uB825\uC790." }
  };
  var CHAPTER_SKELETON = [
    {
      chapter: 2,
      title: "\uC7A0\uAE34 \uC885\uB8E8",
      zone: "\uC885\uB8E8 \uC9C0\uD558, \uC885\uD0D1",
      gimmick: "\uC885\uC18C\uB9AC \uC8FC\uAE30 \uB300\uC870: \uC885\uC18C\uB9AC \uC911 \uAE30\uB85D\uD558\uBA74 \uBB38\uC7A5\uC774 \uAC70\uAFB8\uB85C \uC801\uD788\uACE0 \uC794\uB958 \uAC1C\uCCB4\uAC00 \uB2E4\uAC00\uC628\uB2E4",
      monster: "\uC21C\uB840\uC790 \uAECD\uC9C8 \u300C\uC6B8\uC74C\uAFBC\u300D",
      martaStage: "initial",
      appearance: "waistGear +1, \uC885\uB8E8 \uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8",
      endingNote: "\uC9C4\uC5D4\uB529 \u300C\uAC70\uC6B8\uC758 \uC815\uC0B0\u300D, \uBD09\uC1C4 \uC2E0\uD638 \uAE30\uB85D",
      state: "skeleton"
    },
    {
      chapter: 3,
      title: "\uBE75\uC9D1\uC758 \uC7AC",
      zone: "\uAD11\uC7A5 \uBD81\uC11C, \uBE75\uC9D1 \uD654\uB355",
      gimmick: "\uBCC0\uC774 \uAC1C\uCCB4 \uCC98\uB9AC \uB77C\uC778: \uD654\uB355\uC758 \uC7AC\uC640 \uC18C\uAC01 \uC21C\uC11C\uB97C \uB9DE\uCD98\uB2E4",
      monster: "\uC81C\uBE75\uC0AC \uAECD\uC9C8 \u300C\uC815\uC721\uC810 \uC8FC\uC778\u300D",
      martaStage: "initial",
      appearance: "cloakTear +1, \uADF8\uC744\uB9B0 \uB9DD\uD1A0 \uC790\uB77D",
      endingNote: "\uACF5\uBC94 \u300C\uBD09\uC778\uB41C \uC7A5\uBD80\u300D, \uCC98\uB9AC \uAE30\uB85D \uC740\uD3D0",
      state: "skeleton"
    },
    {
      chapter: 4,
      title: "\uACE0\uD574\uC18C\uC758 \uC785",
      zone: "\uC608\uBC30\uB2F9, \uACE0\uD574\uC18C",
      gimmick: "\uBD84\uB958\uD45C: \uACE0\uD574\uC2E4 \uCE78\uB9C9\uC774\uB85C \uC2DC\uC120\uC744 \uB04A\uB294\uB2E4",
      monster: "\uC218\uB140 \uAECD\uC9C8 \u300C\uC131\uAC00\uB300\u300D",
      martaStage: "cracked",
      appearance: "handShadow +1, \uC190\uB4F1 \uADF8\uB9BC\uC790 \uBC88\uC9D0",
      endingNote: "\uACF5\uBC94 \u300C\uBD09\uC778\uB41C \uC7A5\uBD80\u300D, \uBD84\uB958\uD45C \uBA85\uB2E8",
      state: "skeleton"
    },
    {
      chapter: 5,
      title: "\uC57D\uC81C\uC18C \uC9C0\uD558",
      zone: "\uC57D\uC81C\uC18C \uC800\uC7A5\uACE0",
      gimmick: "\uCD09\uC9C4\uC81C \uBC30\uD569\uD45C: \uCC98\uBC29 \uC870\uD569\uC744 \uB9DE\uCDB0 \uBCF5\uC6A9 \uAE30\uB85D\uC744 \uC5F0\uB2E4",
      monster: "\uBCF5\uC6A9\uC790 \uAECD\uC9C8 \u300C\uD658\uC790\u300D",
      martaStage: "cracked",
      appearance: "waistGear +1, \uC1E0\uC9C0\uB81B\uB300\uC640 \uC7A5\uBD80",
      endingNote: "\uBD95\uAD34 \u300C\uBAA9\uC18C\uB9AC\uB9CC \uB0A8\uC740 \uAC10\uCC30\uAD00\u300D, \uC790\uAE30 \uCC98\uBC29",
      state: "skeleton"
    },
    {
      chapter: 6,
      title: "\uD654\uB355\uC758 \uC131\uCC2C",
      zone: "\uBE75\uC9D1 \uD654\uB355 \uC2EC\uBD80",
      gimmick: "\uB9C8\uB974\uD0C0 \uC735\uD569, \uD638\uCE6D \uBD95\uAD34: \uC735\uD569 \uB9C8\uB974\uD0C0\uAC00 \uC5B4\uADF8\uB85C\uB97C \uB048\uB2E4",
      monster: "\uD654\uB355 \uAECD\uC9C8 \u300C\uC885\uC9C0\uAE30\u300D",
      martaStage: "fused",
      appearance: "cloakTear +1, \uCC22\uC5B4\uC9C4 \uC5B4\uB450\uC6B4 \uB9DD\uD1A0",
      endingNote: "\uBD84\uAE30 \uD655\uC815, \uB9C8\uB974\uD0C0\uC758 \uC99D\uC5B8 / \uC704\uD611",
      state: "skeleton"
    },
    {
      chapter: 7,
      title: "\uC5B4\uAE0B\uB09C \uBC18\uC0AC",
      zone: "\uAD11\uC7A5 \uBB3C\uC6C5\uB369\uC774, \uC131\uBB38",
      gimmick: "\uBC18\uC0AC\uC0C1 \uBC18\uC804: \uD754\uC801\uACFC \uBCF4\uD3ED\uC774 \uB9DE\uC73C\uBA74 \uC815\uCCB4\uB97C \uD655\uC815\uD55C\uB2E4",
      monster: "\uAC10\uCC30\uAD00\uC758 \uBC18\uC0AC\uC0C1",
      martaStage: "fused",
      appearance: "monsterForm, \uAD34\uBB3C \uC190\uBC1C\uACFC \uC2E4\uB8E8\uC5E3",
      endingNote: "\uC9C4\uC5D4\uB529 \u300C\uAC70\uC6B8\uC758 \uC815\uC0B0\u300D, \uC5D4\uB529 \uBD84\uAE30 \uD655\uC815",
      state: "skeleton"
    },
    {
      chapter: 8,
      title: "\uB9C8\uC9C0\uB9C9 \uC7A5\uBD80",
      zone: "\uB0A8\uBB38\uACFC \uAD11\uC7A5(\uC81C1\uC7A5 \uACF5\uAC04\uC758 \uBCC0\uD615 \uC7AC\uC0AC\uC6A9)",
      gimmick: "\uD544\uD130 \uD574\uC81C \uC644\uACB0, \uCD5C\uC885 \uC11C\uBA85: \uAE30\uB85D \uD655\uC815 \uD558\uB098\uB85C \uC138 \uC5D4\uB529 \uC911 \uD558\uB098\uB97C \uD655\uC815\uD55C\uB2E4",
      monster: "\uAC10\uCC30\uAD00\uC758 \uBC18\uC0AC\uC0C1, \uB9C8\uC9C0\uB9C9 \uC7A5\uBD80",
      martaStage: "fused",
      appearance: "cloakStage 6, \uCD5C\uC885 \uAE30\uB85D \uC778\uC7A5",
      endingNote: "\uC9C4\uC5D4\uB529 \u300C\uAC70\uC6B8\uC758 \uC815\uC0B0\u300D, \uACF5\uBC94 \u300C\uBD09\uC778\uB41C \uC7A5\uBD80\u300D, \uBD95\uAD34 \u300C\uBAA9\uC18C\uB9AC\uB9CC \uB0A8\uC740 \uAC10\uCC30\uAD00\u300D, \uD788\uB4E0 \uC5D0\uD544\uB85C\uADF8",
      state: "skeleton"
    }
  ];
  function createInitialStory(now) {
    return {
      chapter: 1,
      mode: "explore",
      stage: "gate",
      clues: { A: false, B: false, C: false, D: false, E: false, F: false },
      keys: { rustyGuardKey: false, bellBarKey: false, bellKeyBundle: false },
      leverPuzzleSolved: false,
      checkpointRecorded: false,
      martaStage: "initial",
      martaTalkCount: 0,
      chaseTriggered: false,
      chaseEvaded: false,
      caughtCount: 0,
      hideSuccesses: 0,
      puddleSeen: false,
      endingHookArmed: false,
      levers: [1, 0, 1],
      wallHintRevealed: false,
      hintsRead: { roster: false, frame: false, wall: false },
      appearance: { cloakTear: 0, waistGear: 0, handShadow: 0, reflectionWarp: 0 },
      cloakStage: 1,
      startedAt: now,
      playMs: 0,
      openingChoice: null,
      anomalySeen: false,
      npcs: { thomas: false, agnes: false, wellVillager: false, eavesDweller: false },
      traces: { clawMarks: false, dragTrail: false, tornLog: false, crushedHelmet: false },
      scares: { slam: false, guardBreath: false, whisper: false },
      ch1LedgerChoice: null,
      shadowDepth: 0,
      recordedClues: { notice: false, roster: false, frame: false, wall: false },
      ch1TenthLine: null,
      ch2: {
        filterRemaining: 0,
        filterDrops: 0,
        lastFilterDropSource: null,
        bellCount: 0,
        nextPeriodicIn: 9,
        ropeCooldown: 0,
        leverProgress: 0,
        leverStates: [1, 1, 1],
        leverWrongCount: 0,
        leverSolved: false,
        topSealOpen: false,
        puzzleMessage: "",
        martaNoteRead: false,
        keyBundleTaken: false,
        exitReached: false,
        tutorialPuddleTriggered: false,
        enterMonologueShown: false,
        filterFirstShown: false,
        filterRepeatShown: false,
        sprintWarned: false,
        waistGearStart: 0,
        reflectionWarpStart: 0,
        noiseMasked: false,
        ledgerEchoPlayed: false,
        // 제2장 「종소리 중 거꾸로 기록」 — 구세이브 기본값 빈 배열/0
        reversedClues: [],
        confirmedClues: [],
        reversedRecordCount: 0,
        monsterPulls: 0,
        doorKnockSeen: false,
        doorKnockCount: 0,
        ringerRelicSeen: false
      }
    };
  }
  function applyStoryEffect(state, effect) {
    switch (effect) {
      case "openingMove":
        state.stage = "explore";
        state.openingChoice = "move";
        break;
      case "openingStill":
        state.stage = "explore";
        state.openingChoice = "still";
        break;
      case "clueA":
        state.clues.A = true;
        if (state.stage === "gate") state.stage = "explore";
        break;
      case "clueB":
        state.clues.B = true;
        break;
      case "clueC":
        state.clues.C = true;
        break;
      case "martaFirst":
        state.martaTalkCount++;
        state.stage = "explore";
        break;
      case "martaFarewell":
        if (!state.keys.rustyGuardKey) {
          state.keys.rustyGuardKey = true;
          state.appearance.waistGear = Math.max(state.appearance.waistGear, 1);
        }
        break;
      case "hintRoster":
        state.hintsRead.roster = true;
        break;
      case "hintFrame":
        state.hintsRead.frame = true;
        break;
      case "hintWall":
        state.hintsRead.wall = true;
        state.wallHintRevealed = true;
        break;
      case "key2":
        state.keys.bellBarKey = true;
        state.leverPuzzleSolved = true;
        state.appearance.waistGear = Math.max(state.appearance.waistGear, 2);
        break;
      case "recordCheckpoint":
        state.checkpointRecorded = true;
        state.appearance.reflectionWarp = Math.max(state.appearance.reflectionWarp, 1);
        state.stage = "revisit";
        break;
      case "puddle":
        state.puddleSeen = true;
        break;
      case "armEnding":
        state.endingHookArmed = true;
        state.appearance.reflectionWarp = Math.max(state.appearance.reflectionWarp, 1);
        break;
      case "caught":
        state.caughtCount++;
        break;
      case "npcThomas":
        state.npcs.thomas = true;
        break;
      case "npcAgnes":
        state.npcs.agnes = true;
        break;
      case "npcWellVillager":
        state.npcs.wellVillager = true;
        break;
      case "npcEavesDweller":
        state.npcs.eavesDweller = true;
        break;
      case "traceClaw":
        state.traces.clawMarks = true;
        break;
      case "traceDrag":
        state.traces.dragTrail = true;
        break;
      case "traceLog":
        state.traces.tornLog = true;
        break;
      case "traceHelmet":
        state.traces.crushedHelmet = true;
        break;
      case "ledgerClose":
        state.ch1LedgerChoice = "close";
        break;
      case "ledgerOpen":
        state.ch1LedgerChoice = "open";
        break;
      case "recordNotice":
        recordClue(state, "notice");
        state.clues.A = true;
        if (state.stage === "gate") state.stage = "explore";
        break;
      case "recordRoster":
        recordClue(state, "roster");
        break;
      case "recordFrame":
        recordClue(state, "frame");
        break;
      case "recordWall":
        recordClue(state, "wall");
        state.wallHintRevealed = true;
        break;
      case "tenthDate":
        state.ch1TenthLine = "date";
        break;
      case "tenthWeight":
        state.ch1TenthLine = "weight";
        break;
      default:
        break;
    }
  }
  function shadowDepthOf(state) {
    return typeof state.shadowDepth === "number" && Number.isFinite(state.shadowDepth) && state.shadowDepth > 0 ? Math.floor(state.shadowDepth) : 0;
  }
  function recordedCluesOf(state) {
    const r = state.recordedClues;
    return {
      notice: !!r?.notice,
      roster: !!r?.roster,
      frame: !!r?.frame,
      wall: !!r?.wall
    };
  }
  function isRecorded(state, key) {
    return recordedCluesOf(state)[key];
  }
  function guardhouseRecordCount(state) {
    const r = recordedCluesOf(state);
    return (r.roster ? 1 : 0) + (r.frame ? 1 : 0) + (r.wall ? 1 : 0);
  }
  function guardMismatchRecorded(state) {
    return guardhouseRecordCount(state) >= 2;
  }
  function recordClue(state, key) {
    if (!state.recordedClues) state.recordedClues = { notice: false, roster: false, frame: false, wall: false };
    if (state.recordedClues[key]) return false;
    state.recordedClues[key] = true;
    state.shadowDepth = shadowDepthOf(state) + 1;
    return true;
  }
  function getObjective(state) {
    if (state.mode === "settlement" || state.stage === "settlement") return "\uC7A5\uBD80\uB97C \uC815\uB9AC\uD55C\uB2E4";
    if (state.stage === "gate") return "\uB0A8\uBB38 \uC55E\uC5D0\uC11C \uBD09\uC1C4 \uC0C1\uD0DC\uB97C \uD655\uC778\uD55C\uB2E4";
    if (state.stage === "revisit" && state.checkpointRecorded) return "\uB9C8\uB974\uD0C0\uC5D0\uAC8C \uB3CC\uC544\uAC00 \uC7A5\uBD80\uB97C \uC815\uB9AC\uD55C\uB2E4";
    if (state.stage === "bellstair") return "\uC885\uB8E8 \uC9C0\uD558 \uACC4\uB2E8\uC5D0\uC11C \uC810\uAC80 \uAE30\uB85D\uC744 \uB0A8\uAE34\uB2E4";
    if (state.stage === "chase" || state.chaseTriggered) {
      if (state.chaseEvaded) {
        return state.checkpointRecorded ? "\uB9C8\uB974\uD0C0\uC5D0\uAC8C \uB3CC\uC544\uAC00 \uC7A5\uBD80\uB97C \uC815\uB9AC\uD55C\uB2E4" : "\uC885\uB8E8 \uC9C0\uD558 \uACC4\uB2E8\uC5D0\uC11C \uC810\uAC80 \uAE30\uB85D\uC744 \uB0A8\uAE34\uB2E4";
      }
      if (state.chaseTriggered) return "\uBC1C\uC18C\uB9AC\uAC00 \uBA48\uCD9C \uB54C\uAE4C\uC9C0 \uC228\uB294\uB2E4";
    }
    if (state.stage === "guardhouse" || state.stage === "puzzle") {
      if (!state.leverPuzzleSolved) return "\uADFC\uBB34\uD45C\uC640 \uBE48 \uC561\uC790\uC758 \uBD88\uC77C\uCE58\uB97C \uAE30\uB85D\uD55C\uB2E4";
      return "\uACBD\uBE44\uC2E4\uC744 \uBE60\uC838\uB098\uC640 \uC885\uB8E8 \uACC4\uB2E8\uC73C\uB85C \uD5A5\uD55C\uB2E4";
    }
    if (state.stage === "evaded") {
      return state.checkpointRecorded ? "\uB9C8\uB974\uD0C0\uC5D0\uAC8C \uB3CC\uC544\uAC00 \uC7A5\uBD80\uB97C \uC815\uB9AC\uD55C\uB2E4" : "\uC885\uB8E8 \uC9C0\uD558 \uACC4\uB2E8\uC5D0\uC11C \uC810\uAC80 \uAE30\uB85D\uC744 \uB0A8\uAE34\uB2E4";
    }
    if (!state.clues.A && state.martaTalkCount === 0) return "\uB0A8\uBB38 \uC55E\uC5D0\uC11C \uBD09\uC1C4 \uC0C1\uD0DC\uB97C \uD655\uC778\uD55C\uB2E4";
    if (state.martaTalkCount === 0) return "\uB9C8\uB974\uD0C0\uC5D0\uAC8C \uCD08\uC18C \uC5F4\uC1E0\uB97C \uBC1B\uB294\uB2E4";
    if (!state.keys.rustyGuardKey) return "\uB9C8\uB974\uD0C0\uC5D0\uAC8C \uCD08\uC18C \uC5F4\uC1E0\uB97C \uBC1B\uB294\uB2E4";
    if (!state.npcs.thomas) return "\uD1A0\uB9C8\uC2A4\uC758 \uC99D\uC5B8\uC744 \uB4E3\uB294\uB2E4";
    if (!state.npcs.agnes) return "\uC544\uADF8\uB124\uC2A4\uC5D0\uAC8C \uC885\uB8E8 \uAE30\uB85D\uC744 \uBB3B\uB294\uB2E4";
    if (!state.keys.bellBarKey) return "\uB3D9\uCABD \uACBD\uBE44\uC2E4 \uBB38\uC744 \uC5F0\uB2E4";
    if (!state.chaseEvaded) return "\uBC1C\uC18C\uB9AC\uAC00 \uBA48\uCD9C \uB54C\uAE4C\uC9C0 \uC228\uB294\uB2E4";
    if (!state.checkpointRecorded) return "\uC885\uB8E8 \uC9C0\uD558 \uACC4\uB2E8\uC5D0\uC11C \uC810\uAC80 \uAE30\uB85D\uC744 \uB0A8\uAE34\uB2E4";
    return "\uB9C8\uB974\uD0C0\uC5D0\uAC8C \uB3CC\uC544\uAC00 \uC7A5\uBD80\uB97C \uC815\uB9AC\uD55C\uB2E4";
  }
  function cluesCollected(state) {
    return (state.clues.A ? 1 : 0) + (state.clues.B ? 1 : 0) + (state.clues.C ? 1 : 0);
  }
  var CHARS_PER_SEC = 34;
  var DialogueController = class {
    constructor(cb) {
      __publicField(this, "cb", cb);
      __publicField(this, "active", false);
      __publicField(this, "tree", null);
      __publicField(this, "nodeId", "");
      __publicField(this, "lineIndex", 0);
      __publicField(this, "typed", 0);
      __publicField(this, "resolvedLines", []);
      /** 거꾸로 기록된 줄 인덱스 — 대화창에서 붉게 그린다(제2장 종소리 중 기록된 단서 재조사). */
      __publicField(this, "resolvedReversedLineIndices", []);
      __publicField(this, "resolvedNext", null);
      __publicField(this, "resolvedOptions", []);
      __publicField(this, "waitingChoice", false);
      __publicField(this, "endNodeId", "");
    }
    open(tree, startId) {
      this.tree = tree;
      this.active = true;
      this.enter(startId);
    }
    get node() {
      if (!this.tree) return null;
      return this.tree[this.nodeId] ?? null;
    }
    get currentLine() {
      return this.resolvedLines[this.lineIndex] ?? "";
    }
    get isLineComplete() {
      return this.typed >= this.currentLine.length;
    }
    get visibleText() {
      return this.currentLine.slice(0, Math.floor(this.typed));
    }
    get isLastLine() {
      return this.lineIndex >= this.resolvedLines.length - 1;
    }
    get options() {
      if (!this.waitingChoice) return [];
      return this.resolvedOptions;
    }
    get canAdvance() {
      return this.active && !this.waitingChoice;
    }
    update(dt) {
      if (!this.active) return;
      if (!this.isLineComplete) {
        this.typed = Math.min(this.currentLine.length, this.typed + dt * CHARS_PER_SEC);
      }
    }
    /** 타이핑 중이면 전체 표시, 아니면 다음 줄/다음 노드/종료 */
    advance() {
      if (!this.active || this.waitingChoice) return;
      if (!this.isLineComplete) {
        this.typed = this.currentLine.length;
        return;
      }
      if (this.lineIndex < this.resolvedLines.length - 1) {
        this.lineIndex++;
        this.typed = 0;
        return;
      }
      if (this.resolvedOptions.length > 0) {
        this.waitingChoice = true;
        return;
      }
      if (this.resolvedNext) {
        this.enter(this.resolvedNext);
      } else {
        this.end();
      }
    }
    choose(index) {
      if (!this.active || !this.waitingChoice) return;
      const opt = this.resolvedOptions[index];
      if (!opt) return;
      if (opt.effect) this.cb.applyEffect(opt.effect);
      this.waitingChoice = false;
      this.enter(opt.next);
    }
    /** 선택지가 뜬 상태에서 바로 고르기(키보드 1~4) */
    chooseIfWaiting(index) {
      if (!this.waitingChoice) return false;
      this.choose(index);
      return true;
    }
    /** 진행 중인 대화를 콜백 없이 즉시 닫는다(사망 복원, 세이브 로드용). */
    forceClose() {
      this.active = false;
      this.waitingChoice = false;
      this.tree = null;
      this.resolvedLines = [];
      this.resolvedReversedLineIndices = [];
      this.resolvedOptions = [];
      this.resolvedNext = null;
    }
    enter(nodeId) {
      if (!this.tree || !this.tree[nodeId]) {
        this.end();
        return;
      }
      const node = this.tree[nodeId];
      this.nodeId = nodeId;
      this.endNodeId = nodeId;
      this.lineIndex = 0;
      this.typed = 0;
      this.waitingChoice = false;
      if (node.onEnter) this.cb.applyEffect(node.onEnter);
      this.cb.onNodeEnter?.(node);
      this.resolvedLines = typeof node.lines === "function" ? node.lines() : node.lines;
      this.resolvedReversedLineIndices = [...node.reversedLineIndices ?? []];
      this.resolvedNext = typeof node.next === "function" ? node.next() : node.next ?? null;
      this.resolvedOptions = typeof node.options === "function" ? node.options() : node.options ?? [];
      if (this.resolvedLines.length === 0) this.resolvedLines = ["\uCE68\uBB35\uC774 \uD750\uB978\uB2E4."];
      this.waitingChoice = false;
    }
    end() {
      this.active = false;
      this.waitingChoice = false;
      const id = this.endNodeId;
      this.tree = null;
      this.cb.onDialogueEnd(id);
    }
  };
  function simpleTree2(node) {
    return { [node.id]: node };
  }
  function buildOpeningTree() {
    return simpleTree2({
      id: "start",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      onEnter: "openingMove",
      lines: [
        "\uC544\uCE58 \uC548\uC740 \uB354 \uC5B4\uB461\uB2E4. \uC548\uAC1C\uAC00 \uC9D9\uACE0, \uB4E4\uB9AC\uB294 \uC18C\uB9AC\uB77C\uACE4 \uBE57\uC18C\uB9AC\uBFD0\uC774\uB2E4.",
        "\uC131\uBB38\uC744 \uC5F4\uB824\uBA74 \uC774 \uC548\uC758 \uAE30\uB85D\uC744 \uB9DE\uCDB0\uC57C \uD55C\uB2E4. \uC816\uC740 \uC790\uAC08\uC744 \uBC1F\uACE0 \uAD11\uC7A5\uC73C\uB85C \uB4E4\uC5B4\uAC04\uB2E4."
      ]
    });
  }
  function buildNoticeTree(alreadySeen) {
    return simpleTree2({
      id: "notice",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      lines: alreadySeen ? [
        "\uC544\uAE4C \uADF8 \uBD09\uC1C4 \uBA85\uB839\uC11C\uB2E4. \uC624\uB974\uB378 \uBD09\uC1C4\uAD6C \uC81C9\uD638.",
        "\uACA9\uB9AC \uB4F1\uAE09 \uAC11. \uC794\uB958 \uAC1C\uCCB4 \uBBF8\uD655\uC778. \uD3D0\uAE30 \uC5EC\uBD80 \uBCF4\uB958.",
        "\uBD89\uC740 \uC904\uC740 \uC9C0\uAE08\uB3C4 \uB0B4\uBD80 \uAC1C\uBC29 \uAE08\uC9C0 \uC704\uC5D0\uB9CC \uADF8\uC5B4\uC838 \uC788\uB2E4."
      ] : [
        "\uBE44\uC5D0 \uC816\uC740 \uC885\uC774\uAC00 \uAC8C\uC2DC\uD310\uC5D0 \uBD99\uC5B4 \uC788\uB2E4. \uBD09\uC1C4 \uBA85\uB839\uC11C, \uC624\uB974\uB378 \uBD09\uC1C4\uAD6C \uC81C9\uD638.",
        "\uACA9\uB9AC \uB4F1\uAE09 \uAC11. \uC794\uB958 \uAC1C\uCCB4 \uBBF8\uD655\uC778. \uD3D0\uAE30 \uC5EC\uBD80 \uBCF4\uB958.",
        "\uB9E8 \uC544\uB798\uC5D0 \uBD89\uC740 \uC904\uC774 \uADF8\uC5B4\uC838 \uC788\uB2E4. \uB0B4\uBD80 \uAC1C\uBC29 \uAE08\uC9C0.",
        "\uBC1C\uB839 \uC11C\uBA85\uC740 \uBE57\uBB3C\uC5D0 \uBC88\uC838 \uC788\uB2E4. \uB204\uAC00, \uC5B8\uC81C \uB0B4\uB838\uB294\uC9C0 \uC54C \uC218 \uC5C6\uB2E4."
      ]
    });
  }
  function buildMartaFirstTree(_state) {
    return {
      start: {
        id: "start",
        speaker: "\uB9C8\uB974\uD0C0",
        portrait: "marta",
        martaStage: "initial",
        onEnter: "martaFirst",
        lines: [
          "\uC5B4\uBA38, \uAC10\uCC30\uAD00\uB2D8\uC774\uC2DC\uAD70\uC694. \uC131\uBB38 \uC548\uC73C\uB85C \uC815\uB9D0 \uBC1C\uC744 \uB4E4\uC774\uC2E4 \uC904\uC740 \uBAB0\uB790\uC5B4\uC694.",
          "\uBE75\uC740 \uC2DD\uC5C8\uACE0 \uC57D\uB3C4 \uB5A8\uC5B4\uC84C\uB294\uB370. \uBCFC\uC77C\uB9CC \uBCF4\uACE0 \uAC00\uC2DC\uC8E0."
        ],
        next: "ask"
      },
      ask: {
        id: "ask",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uBC16\uC5D0\uC11C \uC628 \uAC10\uCC30\uAD00\uC785\uB2C8\uB2E4. \uC131\uBB38\uC774 \uC5F4\uB9AC\uC9C0 \uC54A\uC544 \uB4E4\uC5B4\uC654\uC2B5\uB2C8\uB2E4. \uC774 \uB9C8\uC744\uC5D0 \uBB34\uC2A8 \uC77C\uC774 \uC788\uC5C8\uC2B5\uB2C8\uAE4C?"],
        next: "evade"
      },
      evade: {
        id: "evade",
        speaker: "\uB9C8\uB974\uD0C0",
        portrait: "marta",
        martaStage: "initial",
        lines: [
          "\uC624\uB798\uC804\uC5D0 \uBCD1\uC774 \uB3CC\uC558\uB2E4\uACE0\uB9CC \uD574\uC694. \uC800\uB294 \uADF8 \uB4A4\uB85C \uBE75 \uAD7D\uB294 \uC77C\uB9CC \uD588\uC2B5\uB2C8\uB2E4.",
          "\uADF8\uB798\uB3C4 \uD654\uB355\uC740 \uC544\uC9C1 \uAEBC\uC9C0\uC9C0 \uC54A\uC558\uC5B4\uC694. \uC774 \uC9D1 \uD654\uB355\uC740 \uAEBC\uC9C0\uB294 \uBC95\uC744 \uC78A\uC5B4\uBC84\uB838\uAC70\uB4E0\uC694."
        ],
        next: "ask2"
      },
      ask2: {
        id: "ask2",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uAC70\uB9AC\uC5D0\uB294 \uC0AC\uB78C\uC774 \uC544\uBB34\uB3C4 \uC5C6\uB358\uB370\uC694. \uC8FC\uBBFC\uB4E4\uC740 \uC5B4\uB514\uB85C \uAC14\uC2B5\uB2C8\uAE4C?"],
        next: "key"
      },
      key: {
        id: "key",
        speaker: "\uB9C8\uB974\uD0C0",
        portrait: "marta",
        martaStage: "initial",
        onEnter: "martaFarewell",
        next: "ask3",
        lines: [
          "\uB2E4\uB4E4 \uC81C\uC790\uB9AC\uC5D0 \uC788\uC5B4\uC694. \uBC16\uC73C\uB85C \uB098\uC624\uC9C0 \uC54A\uC744 \uBFD0\uC774\uC8E0. \uC800\uB3C4 \uB9C8\uCC2C\uAC00\uC9C0\uC608\uC694.",
          "\uB3D9\uCABD \uACBD\uBE44\uC2E4 \uBB38\uC740 \uC81C\uAC00 \uC7A0\uAC00 \uB450\uC5C8\uC5B4\uC694. \uC774 \uC5F4\uC1E0\uB97C \uCC59\uAE30\uC138\uC694. \uAC70\uAE30\uC11C\uBD80\uD130 \uBCF4\uC2DC\uBA74 \uB429\uB2C8\uB2E4.",
          "[\uC5F4\uC1E0 1, \uB179\uC2A8 \uCD08\uC18C \uC5F4\uC1E0]"
        ]
      },
      ask3: {
        id: "ask3",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uACE0\uB9D9\uC2B5\uB2C8\uB2E4. \uACBD\uBE44\uC2E4 \uCABD\uC5D0\uB294 \uB204\uAC00 \uC788\uC2B5\uB2C8\uAE4C?"],
        next: "guide"
      },
      guide: {
        id: "guide",
        speaker: "\uB9C8\uB974\uD0C0",
        portrait: "marta",
        martaStage: "initial",
        next: "note",
        lines: [
          "\uD1A0\uB9C8\uC2A4\uC5D0\uAC8C\uB294 \uBA3C\uC800 \uB4E4\uB974\uC138\uC694. \uADF8 \uC0AC\uB78C\uC740 \uBC1C\uC18C\uB9AC\uB97C \uC798 \uAE30\uC5B5\uD569\uB2C8\uB2E4.",
          "\uC544\uADF8\uB124\uC2A4\uC5D0\uAC8C\uB294 \uC885\uB8E8 \uC774\uC57C\uAE30\uB97C \uB4E4\uC73C\uC138\uC694. \uB2E4\uB9CC, \uC774\uB984\uC744 \uBB3B\uC9C0\uB294 \uB9C8\uC138\uC694."
        ]
      },
      note: {
        id: "note",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uC774\uB984\uC744 \uBB3B\uC9C0 \uB9D0\uB77C. \uC9C0\uAE08 \uADF8\uB7F0 \uB9D0\uC744 \uD558\uB294 \uC0AC\uB78C\uC740 \uBB34\uC5B8\uAC00 \uC228\uAE30\uACE0 \uC788\uB2E4."]
      }
    };
  }
  function buildCartLedgerTree(alreadySeen) {
    return simpleTree2({
      id: "cartLedger",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      onEnter: "clueB",
      lines: alreadySeen ? ["\uC544\uAE4C \uADF8 \uC218\uB808 \uC7A5\uBD80\uB2E4. \uC774\uB984\uC740 \uC5C6\uACE0 \uBB34\uAC8C\uB9CC \uC801\uD600 \uC788\uC5C8\uB2E4. \uC9D0\uC758 \uBB34\uAC8C\uAC00 \uB0A0\uB9C8\uB2E4 \uB2EC\uB790\uB2E4\uB294 \uB300\uBAA9\uC774 \uC790\uAFB8 \uAC78\uB9B0\uB2E4."] : [
        "\uC218\uB808 \uC606\uC5D0 \uBC30\uAE09 \uC7A5\uBD80\uAC00 \uB193\uC5EC \uC788\uB2E4. \uC774\uB984\uC740 \uC5C6\uACE0 \uBB34\uAC8C\uB9CC \uC801\uD600 \uC788\uB2E4.",
        "\uB9C8\uC9C0\uB9C9 \uC904\uC5D0\uB294 \uC131\uBB38 \uBC16\uC73C\uB85C \uB098\uAC04 \uC790\uAC00 \uC5C6\uB2E4\uACE0 \uB418\uC5B4 \uC788\uB2E4. \uADF8\uB7F0\uB370 \uC9D0\uC758 \uBB34\uAC8C\uB294 \uB0A0\uB9C8\uB2E4 \uB2EC\uB790\uB2E4.",
        "\uB098\uAC04 \uC0AC\uB78C\uC774 \uC5C6\uB294\uB370 \uBB34\uAC8C\uAC00 \uC904\uC5C8\uB2E4. \uB204\uAD70\uAC00 \uBAB0\uB798 \uC131\uBB38\uC744 \uB118\uC5C8\uB2E4\uB294 \uB73B\uC774\uB2E4.",
        "[\uB2E8\uC11C B, \uD54F\uBE5B \uC218\uB808 \uC7A5\uBD80]"
      ]
    });
  }
  function buildPrescriptionTree(alreadySeen) {
    return simpleTree2({
      id: "prescription",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      onEnter: "clueC",
      lines: alreadySeen ? ["\uC544\uAE4C \uADF8 \uCC98\uBC29\uC804\uC774\uB2E4. \uBD89\uC740 \uAF43\uC78E, \uD558\uB8E8 \uC138 \uBC88. \uBC16\uC73C\uB85C \uB098\uAC00\uC9C0 \uB9D0\uB77C\uB294 \uBB38\uAD6C\uAC00 \uB208\uC5D0 \uBC1F\uD78C\uB2E4."] : [
        "\uC57D\uC81C\uC18C \uCC3D\uD131\uC5D0 \uCC98\uBC29\uC804\uC774 \uBD99\uC5B4 \uC788\uB2E4. \uBD89\uC740 \uAF43\uC78E, \uD558\uB8E8 \uC138 \uBC88. \uBCF5\uC6A9\uC790 \uC678\uBD80 \uC774\uB3D9 \uAE08\uC9C0.",
        "\uD574\uC5F4\uC81C\uB77C\uACE0 \uC801\uD600 \uC788\uC9C0\uB9CC, \uC5F4\uC744 \uB0B4\uB9AC\uB294 \uC57D \uAC19\uC9C0\uB294 \uC54A\uB2E4. \uBC16\uC73C\uB85C \uBABB \uB098\uAC00\uAC8C \uBD99\uC7A1\uC544 \uB450\uB294 \uCC98\uBC29\uC5D0 \uAC00\uAE5D\uB2E4.",
        "\uC5F4\uC774 \uB0B4\uB824\uAC00\uB294 \uC57D\uC774\uB77C\uBA74 \uC65C \uBC16\uC73C\uB85C \uBABB \uB098\uAC00\uAC8C \uD560\uAE4C. \uC774 \uC57D\uC758 \uBAA9\uC801\uC740 \uC5F4\uC774 \uC544\uB2CC \uAC83 \uAC19\uB2E4.",
        "[\uB2E8\uC11C C, \uC57D\uC81C\uC18C \uCC98\uBC29\uC804]"
      ]
    });
  }
  function buildMartaRevisitTree(state) {
    const allRead = cluesCollected(state) === 3;
    return {
      start: {
        id: "start",
        speaker: "\uB9C8\uB974\uD0C0",
        portrait: "marta",
        martaStage: "cracked",
        setMartaStage: "cracked",
        lines: [
          "\uB3CC\uC544\uC624\uC168\uB124\uC694. \uADF8\uB7F0\uB370 \uAC10\uCC30\uAD00\uB2D8, \uC544\uAE4C\uBCF4\uB2E4 \uADF8\uB9BC\uC790\uAC00 \uAE38\uC5B4\uC84C\uC5B4\uC694.",
          "\uD654\uB355 \uBD88 \uD0D3\uC774\uBA74 \uC88B\uACA0\uC2B5\uB2C8\uB2E4. \uC774\uC81C \uC7A5\uBD80\uB97C \uC5B4\uB5BB\uAC8C \uD558\uC2DC\uACA0\uC5B4\uC694?"
        ],
        options: [
          { id: "close", label: "\uC7A5\uBD80\uB97C \uB36E\uB294\uB2E4", next: "endClose", effect: "ledgerClose" },
          { id: "open", label: "\uC7A5\uBD80\uB97C \uD3BC\uCE5C\uB2E4", next: "endOpen", effect: "ledgerOpen" }
        ]
      },
      endClose: {
        id: "endClose",
        speaker: "\uB9C8\uB974\uD0C0",
        portrait: "marta",
        martaStage: "cracked",
        onEnter: "armEnding",
        lines: ["\uADF8\uB7FC \uC5EC\uAE30\uC11C \uB05D\uC785\uB2C8\uB2E4. \uC131\uBB38 \uCABD\uC740 \uBCF4\uC9C0 \uB9D0\uACE0 \uAC00\uC138\uC694. \uC81C\uBC1C, \uC774\uBC88\uC5D0\uB294\uC694."],
        next: () => allRead ? "sealed" : void 0
      },
      endOpen: {
        id: "endOpen",
        speaker: "\uB9C8\uB974\uD0C0",
        portrait: "marta",
        martaStage: "cracked",
        onEnter: "armEnding",
        // 의도적인 호칭 붕괴 복선 — 수정 금지: 존댓말이 무너지며 감찰관이 아닌 아이에게 말하는 순간이다.
        // 윤문·자동 교정 도구가 이 마지막 줄의 반말 호칭을 존댓말로 바꾸지 않도록 그대로 유지한다.
        lines: ["\uAD73\uC774 \uD3BC\uCE58\uC2DC\uACA0\uB2E4\uBA74 \uB9D0\uB9AC\uC9C0 \uC54A\uACA0\uC2B5\uB2C8\uB2E4. \uB2E4\uB9CC, \uB124 \uC774\uB984\uBD80\uD130 \uCC3E\uC9C0\uB294 \uB9C8\uC138\uC694."],
        next: () => allRead ? "sealed" : void 0
      },
      // 단서를 모두 읽은 사람에게 남기는 작은 여운(마감 카드 대신 마지막 대사 한 줄)
      sealed: {
        id: "sealed",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uBE48\uCE78 \uC5C6\uC774 \uC7A5\uBD80\uB97C \uB2EB\uC558\uB2E4."]
      }
    };
  }
  function buildGuardLockedTree() {
    return simpleTree2({
      id: "locked",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      lines: ["\uCCA0\uBB38\uC774 \uC7A0\uACA8 \uC788\uB2E4. \uB179\uC2A8 \uCD08\uC18C \uC5F4\uC1E0\uAC00 \uD544\uC694\uD558\uB2E4."]
    });
  }
  function buildGuardUnlockTree() {
    return simpleTree2({
      id: "unlock",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      lines: ["\uC790\uBB3C\uC1E0\uAC00 \uBED1\uBED1\uD558\uAC8C \uB3CC\uC544\uAC00\uBA70 \uCCA0\uBB38\uC774 \uC5F4\uB9B0\uB2E4.", "\uB2EB\uD78C \uC9C0 \uC624\uB798\uB41C \uBA3C\uC9C0 \uB0C4\uC0C8\uAC00 \uBC00\uB824\uC628\uB2E4. \uC548\uCABD \uBCBD\uC5D0 \uB808\uBC84 \uC138 \uAC1C\uAC00 \uBCF4\uC778\uB2E4."]
    });
  }
  function buildHintTree(kind, state, opts) {
    if (kind === "roster") {
      return simpleTree2({
        id: "roster",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        onEnter: "hintRoster",
        lines: [
          "\uBCBD\uC5D0 \uADFC\uBB34\uD45C\uAC00 \uAC78\uB824 \uC788\uB2E4. \uB450 \uAD50\uB300\uC758 \uC774\uB984 \uC606\uC5D0, \uC138 \uBC88\uC9F8 \uC904\uC740 \uBE44\uC5B4 \uC788\uB2E4.",
          "\uC5EC\uBC31\uC5D0 \uAD50\uB300 \uC778\uC6D0\uC774 \uD55C \uBA85\uC529 \uBAA8\uC790\uB780\uB2E4\uACE0 \uC801\uD600 \uC788\uB2E4. \uC789\uD06C\uAC00 \uBC88\uC9C4 \uC790\uB9AC\uAC00 \uC138 \uAD70\uB370\uB2E4.",
          "\uB450 \uC0AC\uB78C\uC774 \uC124 \uC790\uB9AC\uC5D0 \uC138 \uBC88\uC9F8 \uC774\uB984\uC774 \uC788\uC5B4\uC57C \uD55C\uB2E4\uB294 \uB9D0\uC774\uB2E4. \uB204\uAC00 \uC9C0\uC6B4 \uAC78\uAE4C."
        ]
      });
    }
    if (kind === "frame") {
      return simpleTree2({
        id: "frame",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        onEnter: "hintFrame",
        lines: [
          "\uBE48 \uC561\uC790\uC5D0\uB294 \uBABB \uC790\uAD6D \uC14B\uC774 \uB0A8\uC544 \uC788\uB2E4. \uB192\uC774\uAC00 \uC870\uAE08\uC529 \uB2E4\uB974\uB2E4.",
          "\uADF8\uB9BC\uC774 \uC788\uB358 \uC790\uB9AC\uC5D0\uB294 \uBA3C\uC9C0\uAC00 \uC549\uC9C0 \uC54A\uC558\uB2E4. \uB204\uAC00 \uB9E4\uC77C \uB2E6\uC544 \uB0B8 \uAC83\uCC98\uB7FC.",
          "\uC5C6\uB294 \uADF8\uB9BC\uC744 \uB2E6\uB294 \uC0AC\uB78C\uC774 \uC788\uC5C8\uB2E4\uB294 \uB73B\uC774\uB2E4. \uADF8 \uC0AC\uB78C\uC740 \uC9C0\uAE08 \uC5B4\uB514\uC5D0 \uC788\uC744\uAE4C."
        ]
      });
    }
    const lanternOn = opts?.lanternOn !== false;
    return simpleTree2({
      id: "hintWall",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      onEnter: lanternOn ? "hintWall" : void 0,
      lines: () => {
        if (!lanternOn) {
          return ["\uBCBD\uBA74\uC774 \uC5B4\uB461\uB2E4. \uB79C\uD134 \uBD88\uBE5B\uC744 \uBE44\uCD94\uBA74 \uC790\uAD6D\uC774 \uB5A0\uC624\uB97C \uAC83 \uAC19\uB2E4."];
        }
        return ["\uB79C\uD134 \uBD88\uBE5B\uC744 \uBE44\uCD94\uC790 \uBCBD\uBA74\uC5D0 \uD750\uB9BF\uD55C \uC790\uAD6D\uC774 \uB5A0\uC624\uB978\uB2E4. \uB0AE\uC740 \uACF3, \uB192\uC740 \uACF3, \uB2E4\uC2DC \uB0AE\uC740 \uACF3."];
      }
    });
  }
  function buildLeverToast(leverIndex, up) {
    const roman = ["I", "II", "III"][leverIndex];
    return `\uB808\uBC84 ${roman}, ${up ? "\uC62C\uB9BC" : "\uB0B4\uB9BC"}`;
  }
  function buildKey2Tree() {
    return simpleTree2({
      id: "key2",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      onEnter: "key2",
      lines: ["\uC11C\uB958\uD568\uC774 \uC5F4\uB9B0\uB2E4. \uC548\uC5D0\uC11C \uC885\uB8E8 \uC9C0\uD558 \uBE57\uC7A5\uC1E0\uB97C \uAEBC\uB0C8\uB2E4. \uC190\uC5D0 \uBB35\uC9C1\uD558\uAC8C \uAC78\uB9B0\uB2E4.", "[\uC5F4\uC1E0 2, \uC885\uB8E8 \uC9C0\uD558 \uBE57\uC7A5\uC1E0]"]
    });
  }
  function buildChaseWarningTree() {
    return simpleTree2({
      id: "chaseWarning",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      lines: ["\uBCF5\uB3C4 \uB05D\uC5D0\uC11C \uBB34\uAC70\uC6B4 \uBC1C\uAC78\uC74C\uC774 \uBA48\uCDC4\uB2E4."]
    });
  }
  function buildMartaWaitTree() {
    return simpleTree2({
      id: "martaWait",
      speaker: "\uB9C8\uB974\uD0C0",
      portrait: "marta",
      martaStage: "initial",
      lines: ["\uC885\uB8E8 \uC9C0\uD558 \uACC4\uB2E8\uC5D0 \uC544\uC9C1 \uB0A8\uAE38 \uAE30\uB85D\uC774 \uC788\uC5B4\uC694. \uB2E4\uB140\uC624\uC2E0 \uB4A4\uC5D0 \uB2E4\uC2DC \uC624\uC138\uC694."]
    });
  }
  function getBellStairStartId(state) {
    if (!state.keys.bellBarKey) return "bellLocked";
    if (!state.chaseEvaded) return "bellWait";
    if (!state.checkpointRecorded) return "bellRecord";
    return "bellDone";
  }
  function buildBellStairTree() {
    return {
      bellLocked: {
        id: "bellLocked",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uACC4\uB2E8 \uC785\uAD6C\uC5D0 \uBE57\uC7A5\uC774 \uAC78\uB824 \uC788\uB2E4.", "\uC885\uB8E8 \uC9C0\uD558 \uBE57\uC7A5\uC1E0\uAC00 \uD544\uC694\uD558\uB2E4."]
      },
      bellWait: {
        id: "bellWait",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uACC4\uB2E8 \uC55E\uAE4C\uC9C0 \uC654\uB294\uB370 \uB4F1 \uB4A4\uC5D0\uC11C \uBC1C\uC18C\uB9AC\uAC00 \uB5A8\uC5B4\uC9C0\uC9C0 \uC54A\uB294\uB2E4. \uD55C \uAC78\uC74C \uB2A6\uAC8C, \uB610 \uD55C \uAC78\uC74C \uB2A6\uAC8C.", "\uBA3C\uC800 \uBAB8\uC744 \uC228\uAE30\uC790."]
      },
      bellRecord: {
        id: "bellRecord",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        onEnter: "recordCheckpoint",
        lines: [
          "\uBE57\uC7A5\uC744 \uAC78\uACE0 \uC810\uAC80 \uAE30\uB85D\uC744 \uB0A8\uACBC\uB2E4. \uD39C \uB05D\uC774 \uBBF8\uC138\uD558\uAC8C \uB5A8\uB9B0\uB2E4.",
          "\uAD11\uC7A5 \uCABD\uC5D0\uC11C \uD76C\uBBF8\uD55C \uC778\uAE30\uCC99\uC774 \uB290\uAEF4\uC9C4\uB2E4. \uB3CC\uC544\uAC00\uC11C \uB9C8\uB974\uD0C0\uB97C \uB9CC\uB098\uC57C\uACA0\uB2E4."
        ]
      },
      bellDone: {
        id: "bellDone",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uACC4\uB2E8 \uC544\uB798\uB294 \uC5B4\uB461\uACE0 \uC870\uC6A9\uD558\uB2E4. \uB9C8\uB974\uD0C0\uC5D0\uAC8C \uB3CC\uC544\uAC00\uC790."]
      }
    };
  }
  function buildPuddleTree(state) {
    return simpleTree2({
      id: "puddle",
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      onEnter: "puddle",
      lines: () => {
        if (state.appearance.reflectionWarp > 0 || state.endingHookArmed) {
          return ["\uC218\uBA74 \uC18D \uAC80\uC740 \uADF8\uB9BC\uC790\uAC00 \uD55C \uBC15\uC790 \uB2A6\uAC8C \uACE0\uAC1C\uB97C \uB4E0\uB2E4. \uBD89\uC740 \uB208\uC774 \uB098\uB97C \uBCF8\uB2E4."];
        }
        return ["\uC218\uBA74\uC5D0 \uB0B4 \uBAA8\uC2B5\uC774 \uADF8\uB300\uB85C \uBE44\uCE5C\uB2E4. \uBAA8\uC790\uB3C4 \uB9DD\uD1A0\uB3C4, \uC5BC\uAD74\uAE4C\uC9C0."];
      }
    });
  }
  function buildThomasTree(state) {
    const firstTime = !state.npcs.thomas;
    return {
      start: {
        id: "start",
        speaker: "\uD1A0\uB9C8\uC2A4",
        portrait: "thomas",
        onEnter: "npcThomas",
        lines: () => firstTime ? [
          "\uC0B4\uC544 \uC788\uB294 \uC0AC\uB78C\uC774 \uC544\uC9C1 \uC788\uAD70. \uB09C \uD1A0\uB9C8\uC2A4\uB2E4. \uC870\uC6A9\uD788 \uB9D0\uD574. \uBC14\uAE65 \uC18C\uB9AC\uAC00 \uB108\uBB34 \uC798 \uB4E4\uB824.",
          "\uBC29\uAE08\uB3C4 \uCC3D\uBC16\uC5D0\uC11C \uB0B4 \uC774\uB984\uC744 \uBD88\uB800\uB2E4. \uB300\uB2F5\uD558\uC9C0 \uB9C8."
        ] : ["\uB610 \uC654\uAD70. \uBB38 \uCABD\uC5D0\uC11C \uAE30\uCC99\uC774 \uB4E4\uB824\uB3C4 \uD06C\uAC8C \uB300\uB2F5\uD558\uC9C0 \uB9C8.", "\uB3D9\uCABD \uACBD\uBE44\uC2E4 \uBB38\uC740 \uB179\uC2A8 \uCD08\uC18C \uC5F4\uC1E0\uB85C \uC5F4\uBA74 \uB41C\uB2E4."],
        next: () => firstTime ? "ask" : "guide"
      },
      ask: {
        id: "ask",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uC131\uBB38\uC774 \uC5F4\uB9AC\uC9C0 \uC54A\uC2B5\uB2C8\uB2E4. \uBC16\uC73C\uB85C \uB098\uAC00\uB824\uBA74 \uC5B4\uB5BB\uAC8C \uD574\uC57C \uD558\uC8E0?"],
        next: "answer"
      },
      answer: {
        id: "answer",
        speaker: "\uD1A0\uB9C8\uC2A4",
        portrait: "thomas",
        lines: [
          "\uBB38\uC740 \uC7A5\uBD80\uAC00 \uB9DE\uC544\uC57C \uC5F4\uB824. \uB9C8\uB974\uD0C0\uAC00 \uC5F4\uC1E0\uB97C \uC92C\uB2E4\uBA74 \uB3D9\uCABD \uACBD\uBE44\uC2E4\uBD80\uD130 \uAC00 \uBD10.",
          "\uADFC\uBB34\uD45C\uB294 \uBBFF\uC9C0 \uB9C8. \uAD50\uB300 \uC778\uC6D0\uC774 \uD55C \uBA85\uC529 \uBAA8\uC790\uB77C."
        ],
        next: "ask2"
      },
      ask2: {
        id: "ask2",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uACBD\uBE44\uC2E4\uC5D0\uC11C \uBB34\uC5C7\uC744 \uCC3E\uC544\uC57C \uD569\uB2C8\uAE4C?"],
        next: "hint"
      },
      hint: {
        id: "hint",
        speaker: "\uD1A0\uB9C8\uC2A4",
        portrait: "thomas",
        lines: [
          "\uC561\uC790 \uBABB \uC790\uAD6D\uC744 \uBD10. \uADF8\uB9BC\uC774 \uC788\uB358 \uC790\uB9AC\uBCF4\uB2E4, \uBE44\uC5B4 \uC788\uB294 \uC790\uB9AC\uAC00 \uB354 \uC815\uD655\uD574.",
          "\uC544\uADF8\uB124\uC2A4\uD55C\uD14C\uB3C4 \uAC00 \uBD10. \uADF8 \uB178\uC778\uC740 \uC9C0\uC6B0\uB2E4 \uB9CC \uAE30\uB85D\uC744 \uC544\uC9C1 \uC190\uC5D0 \uB4E4\uACE0 \uC788\uC5B4."
        ],
        next: "leave"
      },
      leave: {
        id: "leave",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uACE0\uB9D9\uC2B5\uB2C8\uB2E4. \uBB38 \uCABD\uC740 \uB0B4\uAC00 \uC0B4\uD3B4\uBCF4\uC8E0."],
        next: "guide"
      },
      guide: {
        id: "guide",
        speaker: "\uD1A0\uB9C8\uC2A4",
        portrait: "thomas",
        lines: () => state.npcs.agnes ? ["\uC88B\uC544. \uB4A4\uB3CC\uC544\uBCF4\uC9C0 \uB9D0\uACE0 \uC6C0\uC9C1\uC5EC."] : ["\uC544\uADF8\uB124\uC2A4\uD55C\uD14C \uAC00 \uBD10. \uC885\uB8E8 \uCABD \uC774\uC57C\uAE30\uB77C\uBA74 \uADF8 \uB178\uC778\uC774 \uAC00\uC7A5 \uC798 \uC54C\uC544."]
      }
    };
  }
  function buildAgnesTree(state) {
    const firstTime = !state.npcs.agnes;
    const traceCount = ["clawMarks", "dragTrail", "tornLog", "crushedHelmet"].filter((id) => state.traces[id]).length;
    return {
      start: {
        id: "start",
        speaker: "\uC544\uADF8\uB124\uC2A4",
        portrait: "agnes",
        onEnter: "npcAgnes",
        lines: () => firstTime ? [
          "\uBC1C\uC790\uAD6D\uC774 \uC816\uC5C8\uB124\uC694. \uC774 \uB9C8\uC744\uC740 \uAE30\uB85D\uBCF4\uB2E4 \uC0AC\uB78C\uC774 \uBA3C\uC800 \uC904\uC5C8\uC2B5\uB2C8\uB2E4.",
          "\uC608\uBC30\uB2F9 \uBB38\uC740 \uC624\uB798\uC804\uC5D0 \uC7A0\uACBC\uC5B4\uC694. \uAD81\uAE08\uD55C \uAC8C \uC788\uC73C\uBA74 \uC800\uD55C\uD14C \uBB3C\uC5B4\uBCF4\uC138\uC694."
        ] : ["\uB2E4\uC2DC \uC624\uC168\uAD70\uC694. \uC885\uC18C\uB9AC\uAC00 \uC544\uC9C1 \uADC0\uC5D0 \uB0A8\uC544 \uC788\uB098 \uBD10\uC694.", "\uC608\uBC30\uB2F9 \uBB38\uC740 \uADF8\uB300\uB85C \uC7A0\uACA8 \uC788\uC2B5\uB2C8\uB2E4."],
        next: () => firstTime ? "ask" : "guide"
      },
      ask: {
        id: "ask",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uAC70\uB9AC\uC5D0 \uC0AC\uB78C\uC774 \uC544\uBB34\uB3C4 \uC5C6\uB358\uB370\uC694. \uC8FC\uBBFC\uB4E4\uC740 \uC5B4\uB514\uB85C \uAC14\uC2B5\uB2C8\uAE4C?"],
        next: "answer"
      },
      answer: {
        id: "answer",
        speaker: "\uC544\uADF8\uB124\uC2A4",
        portrait: "agnes",
        lines: [
          "\uB2E4\uB4E4 \uC9D1 \uC548\uC5D0\uC11C \uB098\uC624\uC9C0 \uC54A\uC544\uC694. \uC5B4\uC81C \uC77C\uB3C4 \uC624\uB298 \uC77C\uCC98\uB7FC \uC78A\uC5B4\uBC84\uB9AC\uB2C8, \uB098\uAC08 \uC0DD\uAC01\uBD80\uD130 \uC5C6\uC5B4\uC9D1\uB2C8\uB2E4.",
          "\uC57D\uC81C\uC18C\uC5D0\uC11C \uC8FC\uB294 \uBD89\uC740 \uC78E \uB2EC\uC778 \uBB3C\uC744 \uB9C8\uC2DC\uBA74 \uC5F4\uC740 \uAC00\uB77C\uC549\uC8E0. \uB300\uC2E0 \uC5B4\uC81C \uC77C\uBD80\uD130 \uBA3C\uC800 \uD750\uB824\uC9D1\uB2C8\uB2E4."
        ],
        next: "ask2"
      },
      ask2: {
        id: "ask2",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uADF8 \uBB3C\uC740 \uB204\uAC00 \uCC98\uBC29\uD569\uB2C8\uAE4C?"],
        next: "answer2"
      },
      answer2: {
        id: "answer2",
        speaker: "\uC544\uADF8\uB124\uC2A4",
        portrait: "agnes",
        lines: [
          "\uCC98\uBC29\uC740 \uBD89\uC740 \uAF43\uC78E\uC744 \uD558\uB8E8 \uC138 \uBC88, \uBC16\uC73C\uB85C\uB294 \uB098\uAC00\uC9C0 \uB9D0\uB77C\uB294 \uAC83\uC774\uC5C8\uC5B4\uC694.",
          "\uAE30\uC5B5\uC774 \uD750\uB824\uC9C0\uBA74 \uC544\uBB34\uB3C4 \uB354\uB294 \uBB3B\uC9C0 \uBABB\uD558\uB2C8\uAE4C\uC694. \uBB3B\uC9C0 \uBABB\uD558\uB2C8 \uB9C8\uC744\uC740 \uC774\uB807\uAC8C \uC870\uC6A9\uD558\uACE0\uC694."
        ],
        next: "ask3"
      },
      ask3: {
        id: "ask3",
        speaker: "\uAC10\uCC30\uAD00",
        portrait: "inspector",
        lines: ["\uC885\uB8E8\uC5D0\uC11C\uB294 \uC65C \uC790\uAFB8 \uC885\uC774 \uC6B8\uB9BD\uB2C8\uAE4C?"],
        next: "answer3"
      },
      answer3: {
        id: "answer3",
        speaker: "\uC544\uADF8\uB124\uC2A4",
        portrait: "agnes",
        lines: [
          "\uC608\uC804\uC5D4 \uC885\uC774 \uC2DC\uAC04\uC744 \uC54C\uB838\uB294\uB370, \uC694\uC998\uC740 \uC885\uC774 \uC6B8\uB9AC\uACE0 \uB098\uBA74 \uBCF4\uC774\uB294 \uAC83\uB4E4\uC774 \uD55C \uBC15\uC790 \uB2A6\uAC8C \uB530\uB77C\uC640\uC694.",
          "\uADF8\uB54C \uBCF4\uC774\uB294 \uAC74 \uD3C9\uC18C\uC758 \uB9C8\uC744\uC774 \uC544\uB2C8\uC5D0\uC694. \uC885\uC774 \uC6B8\uB9AC\uB294 \uB3D9\uC548\uC740 \uC544\uBB34\uAC83\uB3C4 \uBBFF\uC9C0 \uB9C8\uC138\uC694."
        ],
        next: "guide"
      },
      guide: {
        id: "guide",
        speaker: "\uC544\uADF8\uB124\uC2A4",
        portrait: "agnes",
        lines: () => {
          const out = [];
          if (!firstTime) out.push("\uBD89\uC740 \uC78E \uB2EC\uC778 \uBB3C\uC740 \uC5F4\uC744 \uAC00\uB77C\uC549\uD788\uC9C0\uB9CC, \uC5B4\uC81C \uC77C\uBD80\uD130 \uD750\uB824\uC9C0\uAC8C \uD569\uB2C8\uB2E4. \uB4DC\uC2DC\uC9C0 \uB9C8\uC138\uC694.");
          if (traceCount >= 2) out.push("\uD754\uC801\uC744 \uBC8C\uC368 \uC5EC\uB7FF \uBCF4\uC168\uAD70\uC694. \uC190\uC5D0 \uC7AC\uAC00 \uBB3B\uAE30 \uC804\uC5D0 \uBA48\uCD94\uC138\uC694.");
          out.push(
            state.keys.rustyGuardKey ? "\uB3D9\uCABD \uACBD\uBE44\uC2E4\uC5D0 \uAC00\uC2DC\uBA74 \uADFC\uBB34\uD45C\uC5D0 \uBE48 \uC774\uB984\uC774 \uD558\uB098 \uC788\uC744 \uAC70\uC608\uC694. \uADF8 \uBE48\uCE78\uC5D0 \uB2F9\uC2E0 \uC774\uB984\uC744 \uC4F0\uC9C0\uB294 \uB9C8\uC138\uC694." : "\uB3D9\uCABD \uACBD\uBE44\uC2E4 \uC5F4\uC1E0\uB294 \uBE75\uC9D1\uC758 \uB9C8\uB974\uD0C0\uC5D0\uAC8C\uC11C \uBC1B\uC73C\uC138\uC694. \uADFC\uBB34\uD45C\uC5D0 \uBE48 \uC774\uB984\uC774 \uD558\uB098 \uC788\uC744 \uD150\uB370, \uAC70\uAE30\uC5D0 \uC774\uB984\uC744 \uC4F0\uC9C0\uB294 \uB9C8\uC138\uC694."
          );
          return out;
        }
      }
    };
  }
  function silentNpcReply(id, alreadySeen) {
    if (id === "wellVillager") {
      return alreadySeen ? "\uC624\uB298\uB3C4 \uAC19\uC740 \uC790\uB9AC\uB2E4. \uACE0\uAC1C\uB294 \uB4E4\uC9C0 \uC54A\uB294\uB2E4." : "\uC6B0\uBB3C\uAC00 \uC8FC\uBBFC\uC740 \uBB3C\uC5D0 \uBE44\uCE5C \uC5BC\uAD74\uC744 \uBCF4\uC9C0 \uC54A\uC73C\uB824\uACE0 \uAC19\uC740 \uC790\uB9AC\uC5D0 \uC11C \uC788\uB2E4.";
    }
    return alreadySeen ? "\uC816\uC740 \uC5B4\uAE68\uB294 \uADF8\uB300\uB85C\uB2E4. \uBE57\uBB3C\uB9CC \uCC9C\uCC9C\uD788 \uB5A8\uC5B4\uC9C4\uB2E4." : "\uBBF8\uB3D9\uB3C4 \uC5C6\uB2E4. \uBE44\uAC00 \uADF8\uCCD0\uB3C4 \uC816\uC740 \uC5B4\uAE68\uB97C \uB9D0\uB9AC\uC9C0 \uC54A\uB294\uB2E4.";
  }
  function buildTraceTree(id, alreadySeen) {
    const defs = {
      clawMarks: {
        effect: "traceClaw",
        lines: [
          "\uC131\uBCBD\uC5D0 \uBABB\uC73C\uB85C \uBC15\uC544 \uB454 \uACBD\uACE0\uC7A5\uC774 \uCC22\uACA8 \uC788\uB2E4. \uC57C\uAC04 \uC131\uBCBD \uC811\uADFC \uAE08\uC9C0. \uADF8 \uC544\uB798\uB294 \uC77D\uC744 \uC218 \uC5C6\uB2E4.",
          "\uCC22\uAE34 \uC544\uB7AB\uB2E8 \uAC00\uC7A5\uC790\uB9AC\uC5D0 \uB9C8\uB978 \uD54F\uC790\uAD6D\uC774 \uB0A8\uC558\uB2E4. \uB204\uAC00 \uC774 \uC885\uC774\uB97C \uBB3C\uC5B4\uB72F\uC740 \uAC78\uAE4C.",
          "[\uD754\uC801, \uCC22\uC5B4\uC9C4 \uACBD\uACE0\uC7A5]"
        ],
        again: ["\uC544\uAE4C \uADF8 \uACBD\uACE0\uC7A5\uC774\uB2E4. \uC57C\uAC04 \uC131\uBCBD \uC811\uADFC \uAE08\uC9C0. \uCC22\uAE34 \uC544\uB7AB\uB2E8\uC758 \uB9C8\uB978 \uD54F\uC790\uAD6D\uC740 \uADF8\uB300\uB85C\uB2E4."]
      },
      dragTrail: {
        effect: "traceDrag",
        lines: [
          "\uACBD\uBE44\uC2E4 \uB3CC\uACC4\uB2E8 \uC55E\uC5D0 \uC9D9\uC740 \uD53C\uAC00 \uACE0\uC5EC \uC788\uB2E4. \uD55C \uC0AC\uB78C \uBAAB\uC778\uB370 \uBC1C\uC790\uAD6D\uC774 \uACB9\uCCD0 \uC788\uB2E4.",
          "\uD54F\uBB3C\uC774 \uC544\uC9C1 \uB9C8\uB974\uC9C0 \uC54A\uC558\uB2E4. \uB458\uC774 \uD55C\uAEBC\uBC88\uC5D0 \uC774 \uC790\uB9AC\uB97C \uBC97\uC5B4\uB0AC\uB2E4\uB294 \uB73B\uC774\uB2E4. \uC5B4\uB514\uB85C \uAC14\uC744\uAE4C.",
          "[\uD754\uC801, \uACBD\uBE44\uC2E4 \uBB38 \uC55E\uC758 \uD53C \uC6C5\uB369\uC774]"
        ],
        again: ["\uC544\uAE4C \uADF8 \uD53C \uC6C5\uB369\uC774\uB2E4. \uC544\uC9C1 \uB9C8\uB974\uC9C0 \uC54A\uC558\uB2E4. \uBC1C\uC790\uAD6D\uC774 \uACB9\uCE5C \uC790\uB9AC\uAC00 \uC720\uB09C\uD788 \uAC80\uB2E4."]
      },
      tornLog: {
        effect: "traceLog",
        lines: [
          "\uACBD\uBE44\uC2E4 \uBCBD\uC5D0 \uBABB\uC73C\uB85C \uBC15\uC544 \uB454 \uC21C\uCC30 \uC77C\uC9C0\uB2E4. \uAD50\uB300 \uC778\uC6D0 \uBD88\uC77C\uCE58. \uB300\uB2F5\uD558\uC9C0 \uB9D0 \uAC83.",
          "\uC544\uB798 \uC904\uC740 \uBE44\uC5D0 \uC816\uC5B4 \uC77D\uC744 \uC218 \uC5C6\uB2E4. \uB300\uB2F5\uD558\uC9C0 \uB9D0\uB77C\uB2C8, \uB204\uAD6C\uC5D0\uAC8C \uD558\uB358 \uB9D0\uC774\uC5C8\uC744\uAE4C.",
          "[\uD754\uC801, \uCC22\uC5B4\uC9C4 \uC21C\uCC30 \uC77C\uC9C0]"
        ],
        again: ["\uC544\uAE4C \uADF8 \uCC22\uC5B4\uC9C4 \uC77C\uC9C0\uB2E4. \uAD50\uB300 \uC778\uC6D0 \uBD88\uC77C\uCE58. \uB300\uB2F5\uD558\uC9C0 \uB9D0 \uAC83. \uC816\uC740 \uB4B7\uC7A5\uC740 \uC5EC\uC804\uD788 \uC77D\uC744 \uC218 \uC5C6\uB2E4."]
      },
      crushedHelmet: {
        effect: "traceHelmet",
        lines: [
          "\uC774\uAC74, \uACBD\uBE44\uBCD1 \uD22C\uAD6C\uC796\uC544. \uC815\uBA74\uC774 \uD1B5\uC9F8\uB85C \uCC0C\uADF8\uB7EC\uC84C\uC5B4. \uC548\uCABD\uC5D0 \uD53C\uAC00 \uBB3B\uC5B4 \uC788\uC5B4.",
          "\uC0AC\uB78C\uC774 \uC4F4 \uCC44\uB85C \uC774\uB807\uAC8C \uBD80\uB7EC\uC9C0\uC9C0\uB294 \uC54A\uB294\uB2E4. \uC4F4 \uC0AC\uB78C\uC740 \uC5B4\uB514\uB85C \uAC04 \uAC70\uC9C0.",
          "[\uD754\uC801, \uCC0C\uADF8\uB7EC\uC9C4 \uCCA0\uD22C\uAD6C]"
        ],
        again: ["\uD53C\uAC00 \uC544\uC9C1 \uB2E4 \uB9C8\uB974\uC9C0 \uC54A\uC558\uB2E4. \uC548\uC5D0\uC11C \uBC00\uB824\uB09C \uC790\uAD6D\uC774 \uADF8\uB300\uB85C \uB0A8\uC544 \uC788\uB2E4. \uC624\uB798 \uB4E4\uC5EC\uB2E4\uBCF4\uACE0 \uC2F6\uC9C0 \uC54A\uB2E4."]
      }
    };
    const def = defs[id];
    return simpleTree2({
      id,
      speaker: "\uAC10\uCC30\uAD00",
      portrait: "inspector",
      onEnter: def.effect,
      lines: alreadySeen ? def.again : def.lines
    });
  }

  // client/src/render/uiOverlay.ts
  var END_SCREEN_SPOILER_PATTERNS = [
    "\uC81C7\uC7A5 \uAD34\uBB3C\uD654",
    "\uCD08\uC0C1 3\uB2E8\uACC4",
    "\uD654\uB355 \uC735\uD569",
    "\uC5D4\uB529",
    "\uC5B4\uAE0B\uB09C \uBC18\uC0AC",
    "\uBC18\uC0AC\uC0C1",
    "\uBC18\uC0AC \uC65C\uACE1",
    "\uCC55\uD130 2~7",
    "\uD655\uC7A5 \uACE8\uACA9",
    "Ch.2",
    "Ch.3",
    "Ch.4",
    "Ch.5",
    "Ch.6",
    "Ch.7",
    "cloakStage",
    "cloakTear",
    "waistGear",
    "handShadow",
    "reflectionWarp",
    "\uAC70\uC6B8\uC758 \uC815\uC0B0",
    "\uBD09\uC778\uB41C \uC7A5\uBD80",
    "\uBAA9\uC18C\uB9AC\uB9CC \uB0A8\uC740 \uAC10\uCC30\uAD00",
    "\uBE75\uC9D1\uC758 \uC7AC",
    "\uACE0\uD574\uC18C\uC758 \uC785",
    "\uC57D\uC81C\uC18C \uC9C0\uD558",
    "\uD654\uB355\uC758 \uC131\uCC2C",
    "\uCC55\uD130 2~8",
    "\uB9C8\uC9C0\uB9C9 \uC7A5\uBD80"
  ];
  var END_SCREEN_SPOILER_PATTERNS_CH2 = [
    "\uC81C7\uC7A5 \uAD34\uBB3C\uD654",
    "\uCD08\uC0C1 3\uB2E8\uACC4",
    "\uD654\uB355 \uC735\uD569",
    "\uC5D4\uB529",
    "\uC5B4\uAE0B\uB09C \uBC18\uC0AC",
    "\uBC18\uC0AC\uC0C1",
    "\uBC18\uC0AC \uC65C\uACE1",
    "\uCC55\uD130 2~7",
    "\uD655\uC7A5 \uACE8\uACA9",
    "Ch.2",
    "Ch.3",
    "Ch.4",
    "Ch.5",
    "Ch.6",
    "Ch.7",
    "cloakStage",
    "cloakTear",
    "waistGear",
    "handShadow",
    "reflectionWarp",
    "\uAC70\uC6B8\uC758 \uC815\uC0B0",
    "\uBD09\uC778\uB41C \uC7A5\uBD80",
    "\uBAA9\uC18C\uB9AC\uB9CC \uB0A8\uC740 \uAC10\uCC30\uAD00",
    "\uBE75\uC9D1\uC758 \uC7AC",
    "\uACE0\uD574\uC18C\uC758 \uC785",
    "\uC57D\uC81C\uC18C \uC9C0\uD558",
    "\uD654\uB355\uC758 \uC131\uCC2C",
    "\uCC55\uD130 2~8",
    "\uB9C8\uC9C0\uB9C9 \uC7A5\uBD80"
  ];
  var END_CARD_FONT = {
    title: 2.85,
    tag: 1.95,
    zone: 2,
    gimmickStart: 2.15,
    gimmickMin: 2,
    gimmickLineStep: 3.3,
    monsterLabel: 1.95,
    monsterMax: 2,
    monsterMin: 1.9,
    marta: 2,
    accumLabel: 1.95,
    accumMax: 2,
    accumMin: 1.9,
    ending: 1.95,
    endingLineStep: 2.9,
    endingMaxLines: 2
  };
  var PIXEL_FONT = '"Gowun Batang", "Noto Serif CJK KR", "Noto Serif KR", "Nanum Myeongjo", "Batang", serif';
  var LOGO_FONT = '"Cinzel", "Cormorant Garamond", "Gowun Batang", "Noto Serif CJK KR", serif';
  var SANS = PIXEL_FONT;
  var SERIF = PIXEL_FONT;
  var GOLD = "#d6a557";
  var GOLD_HI = "#f0cd8a";
  var GOLD_LO = "#8a6a35";
  var CREAM = "#f3efe4";
  var DIM = "#b9b1a0";
  function clamp2(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }
  function hs(ctx) {
    ctx.shadowColor = "rgba(0,0,0,0.85)";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;
  }
  function ns(ctx) {
    ctx.shadowColor = "transparent";
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }
  var UiOverlay = class {
    constructor(canvas) {
      __publicField(this, "canvas");
      __publicField(this, "ctx");
      __publicField(this, "scale", 4);
      __publicField(this, "dpr", 1);
      __publicField(this, "cssW", 1280);
      __publicField(this, "cssH", 720);
      __publicField(this, "hitboxes", []);
      /** 마감 화면 챕터 2~7 카드 렌더 메트릭(검증/디버그용) */
      __publicField(this, "settlementMetrics", null);
      /** 사망 화면·이어하기 프롬프트·타이틀 카드에 그려진 텍스트(검증용) */
      __publicField(this, "deathTexts", []);
      __publicField(this, "continueTexts", []);
      __publicField(this, "titleCardTexts", []);
      /** 이번 프레임 오프닝 자막에 그려진 텍스트(검증용) */
      __publicField(this, "openingTexts", []);
      /** 타이틀 화면에 그려진 텍스트(검증용) */
      __publicField(this, "titleTexts", []);
      /** 타이틀 화면의 정렬·캐릭터 배치 수치(검증용, 타이틀이 아니면 null) */
      __publicField(this, "titleLayout", null);
      /** 하단 페이드 마스크를 적용한 전신 초상 캐시 */
      __publicField(this, "maskedPortraitCache", /* @__PURE__ */ new Map());
      /** 일시정지·저장·설정 메뉴에 그려진 텍스트(검증용) */
      __publicField(this, "pauseTexts", []);
      /** 하단 상호작용 프롬프트에 그려진 텍스트(검증용) */
      __publicField(this, "promptTexts", []);
      /** 사건 자막(noteSubtitle)에 그려진 텍스트(검증용) */
      __publicField(this, "noteTexts", []);
      /** 필터 종료 비차단 자막(filterSubtitle)에 그려진 텍스트(검증용) */
      __publicField(this, "filterTexts", []);
      __publicField(this, "martaPortraits");
      __publicField(this, "inspectorPortraits");
      __publicField(this, "formPreviews");
      /** 개별 PNG 에셋 슬롯(초상화·스프라이트) — WorldRenderer.assets 와 공유 */
      __publicField(this, "assets", null);
      __publicField(this, "staticFormKeys", [
        { key: "inspector_ch1", label: "\uC81C1\uC7A5 \uAE30\uBCF8" },
        { key: "inspector_damaged", label: "\uB204\uC801 \uC190\uC0C1" },
        { key: "inspector_monster", shade: 0.12, label: "\uC81C7\uC7A5 \uAD34\uBB3C\uD654" }
      ]);
      /* ─────────────────────────── HUD ─────────────────────────── */
      /** HUD 에 이번 프레임에 그려진 텍스트(검증용) — 기본 화면에서 개발자 문구가 숨겨졌는지 확인한다. */
      __publicField(this, "hudTexts", []);
      /* ─────────────────────────── 타이틀 · 일시정지 · 설정 · 기록 ─────────────────────────── */
      /** 메뉴 버튼 히트박스 일련번호(타이틀·일시정지 화면에서 0부터) */
      __publicField(this, "menuSeq", 0);
      /* ─────────────────────────── 대화창 (도트 RPG 업그레이드) ─────────────────────────── */
      /** 이번 프레임 대화창·선택지에 그려진 텍스트(검증용 — 금지 문자 0건 검사) */
      __publicField(this, "dialogueTexts", []);
      /** 이번 프레임 대화창 메트릭(검증용) — 폰트·테두리·초상 정렬·선택지 여유 패딩·말줄임 0 */
      __publicField(this, "dialogueMetrics", null);
      this.canvas = canvas;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("ui 2d context unavailable");
      this.ctx = ctx;
      this.martaPortraits = {
        initial: renderMartaPortrait("initial"),
        cracked: renderMartaPortrait("cracked"),
        fused: renderMartaPortrait("fused")
      };
      this.inspectorPortraits = {
        ch1: renderInspectorPortrait("ch1"),
        damaged: renderInspectorPortrait("damaged"),
        monster: renderInspectorPortrait("monster")
      };
      const premult = (cloakStage, appearance, lanternOn, label) => {
        const cv = makeCanvas(32, 46);
        const c = cv.getContext("2d");
        c.imageSmoothingEnabled = false;
        drawInspector(c, 16, 42, "right", 0, { cloakStage, appearance, lanternOn });
        return { canvas: cv, label };
      };
      this.formPreviews = [
        premult(1, { cloakTear: 0, waistGear: 0, handShadow: 0, reflectionWarp: 0 }, true, "\uC81C1\uC7A5 \uAE30\uBCF8"),
        premult(4, { cloakTear: 1, waistGear: 2, handShadow: 1, reflectionWarp: 1 }, true, "\uB204\uC801 \uC190\uC0C1"),
        premult(6, { cloakTear: 1, waistGear: 2, handShadow: 1, reflectionWarp: 1 }, false, "\uC81C7\uC7A5 \uAD34\uBB3C\uD654")
      ];
    }
    /** 월드 렌더러의 에셋 아틀라스를 UI 초상화·스프라이트에도 연결한다 */
    bindAssets(assets) {
      this.assets = assets;
    }
    resize(scale, dpr) {
      this.scale = scale;
      this.dpr = dpr;
      this.cssW = 320 * scale;
      this.cssH = 180 * scale;
      this.canvas.width = Math.round(this.cssW * dpr);
      this.canvas.height = Math.round(this.cssH * dpr);
      this.canvas.style.width = `${this.cssW}px`;
      this.canvas.style.height = `${this.cssH}px`;
    }
    hitTest(cssX, cssY) {
      for (let i = this.hitboxes.length - 1; i >= 0; i--) {
        const h = this.hitboxes[i];
        if (cssX >= h.x && cssX <= h.x + h.w && cssY >= h.y && cssY <= h.y + h.h) return h;
      }
      return null;
    }
    /* ─────────────────────────── 메인 렌더 ─────────────────────────── */
    render(st) {
      const ctx = this.ctx;
      const s = this.scale;
      this.hitboxes = [];
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.clearRect(0, 0, this.cssW, this.cssH);
      ctx.imageSmoothingEnabled = false;
      ctx.textBaseline = "alphabetic";
      ns(ctx);
      this.settlementMetrics = null;
      this.deathTexts = [];
      this.continueTexts = [];
      this.titleCardTexts = [];
      this.openingTexts = [];
      this.titleTexts = [];
      this.titleLayout = null;
      this.pauseTexts = [];
      this.promptTexts = [];
      this.noteTexts = [];
      this.filterTexts = [];
      this.dialogueTexts = [];
      this.dialogueMetrics = null;
      if (st.titleScreen) {
        this.drawTitleScreen(st, st.titleScreen, s);
        return;
      }
      if (st.settlement) {
        this.drawSettlement(st, s);
        return;
      }
      if (st.story.mode === "dead") {
        this.drawDeathScreen(st, s);
        return;
      }
      if (st.continuePrompt) {
        this.drawContinuePrompt(st, s);
        return;
      }
      this.drawHud(st, s);
      this.drawToasts(st, s);
      if ((st.cinematicBars ?? 0) > 1e-3) this.drawCinematicBars(st.cinematicBars ?? 0, s);
      if (st.openingSubtitle) this.drawOpeningSubtitle(st.openingSubtitle, s);
      if (st.noteSubtitle) this.drawNoteSubtitle(st.noteSubtitle, s);
      if (st.filterSubtitle) this.drawFilterSubtitle(st.filterSubtitle, s);
      if (st.dialogueActive && st.dialogue) {
        this.drawDialogue(st, s);
      } else if (st.interactPrompt) {
        this.drawPrompt(st, s);
      }
      this.drawMonsterTag(st, s);
      this.drawHiddenTag(st, s);
      if (st.chapterTitleCard && st.chapterTitleCard.alpha > 1e-3) {
        this.drawChapterTitleCard(st.chapterTitleCard, s);
      }
      if (st.pauseMenu) {
        this.drawPauseMenu(st, st.pauseMenu, s);
      }
    }
    drawHud(st, s) {
      const ctx = this.ctx;
      const hudA = Math.max(0, Math.min(1, st.hudAlpha ?? 1));
      if (hudA <= 0.01) {
        this.hudTexts = [];
        return;
      }
      const captured = [];
      const origFillText = ctx.fillText;
      ctx.fillText = ((text, x, y, maxWidth) => {
        captured.push(String(text));
        if (maxWidth === void 0) return origFillText.call(ctx, text, x, y);
        return origFillText.call(ctx, text, x, y, maxWidth);
      });
      ctx.save();
      ctx.globalAlpha = hudA;
      try {
        this.drawHudContent(st, s);
      } finally {
        ctx.restore();
        ctx.fillText = origFillText;
        this.hudTexts = captured;
      }
    }
    drawHudContent(st, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const compact = !!st.compactMobile;
      const grad = ctx.createLinearGradient(0, 0, 0, 20 * s);
      grad.addColorStop(0, "rgba(4,5,9,0.78)");
      grad.addColorStop(0.62, "rgba(4,5,9,0.34)");
      grad.addColorStop(1, "rgba(4,5,9,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, 20 * s);
      const chapter = st.story.chapter;
      hs(ctx);
      ctx.textAlign = "left";
      ctx.font = `700 ${(compact ? 6 : 5.4) * s}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      ctx.fillText(`ORDEL, ${chapter === 2 ? "2\uC7A5 \uC7A0\uAE34 \uC885\uB8E8" : CHAPTER_TITLE}`, 6 * s, 9.4 * s);
      ns(ctx);
      ctx.strokeStyle = "rgba(214,165,87,0.42)";
      ctx.lineWidth = Math.max(1, 0.24 * s);
      ctx.beginPath();
      ctx.moveTo(6 * s, (compact ? 11.8 : 11.4) * s);
      ctx.lineTo((compact ? 100 : 92) * s, (compact ? 11.8 : 11.4) * s);
      ctx.stroke();
      hs(ctx);
      ctx.font = `500 ${(compact ? 5.6 : 5) * s}px ${SANS}`;
      ctx.fillStyle = GOLD_HI;
      ctx.fillText("\u25C6", 6 * s, (compact ? 18.9 : 18) * s);
      ctx.fillStyle = CREAM;
      ctx.fillText(st.objective, 12.2 * s, (compact ? 18.9 : 18) * s, Math.max(80 * s, W - 12.2 * s - (compact ? 136 : 128) * s));
      ns(ctx);
      const story = st.story;
      const fs = (compact ? 5.4 : 4.8) * s;
      const baseY = (compact ? 10.2 : 9.6) * s;
      let xr = W - 7 * s;
      const lanternAvail = st.lanternAvailable !== false;
      const off = !!st.lanternOff || st.hidden;
      const lanternTxt = !lanternAvail ? "\uB79C\uD134 \uC5C6\uC74C (\uC2E4\uB0B4 \uC810\uB4F1)" : off ? "\uB79C\uD134 \uAEBC\uC9D0 [F]" : "\uB79C\uD134 \uCF1C\uC9D0 [F]";
      xr = this.drawHudItem(ctx, lanternTxt, xr, baseY, fs, !lanternAvail ? DIM : off ? DIM : GOLD_HI, 4.4 * s);
      const keyCount = chapter === 2 ? story.keys.bellKeyBundle ? 1 : 0 : (story.keys.rustyGuardKey ? 1 : 0) + (story.keys.bellBarKey ? 1 : 0);
      xr = this.drawHudItem(ctx, `\uC5F4\uC1E0 ${keyCount}/${chapter === 2 ? 1 : 2}`, xr, baseY, fs, CREAM, 4.8 * s);
      ctx.textAlign = "left";
      ctx.textAlign = "right";
      ctx.font = `400 ${(compact ? 3.6 : 3.2) * s}px ${SANS}`;
      ctx.fillStyle = "rgba(214,204,184,0.72)";
      ctx.fillText(st.zoneLabel, W - 7 * s, (compact ? 18.4 : 17.6) * s);
      ctx.textAlign = "left";
    }
    /** 우상단 인라인 HUD 텍스트 항목 하나를 오른쪽 정렬로 그리고 다음 시작 x 를 반환 */
    drawHudItem(ctx, txt, xRight, baseY, fs, color, gap) {
      ctx.font = `600 ${fs}px ${SANS}`;
      ctx.textAlign = "right";
      hs(ctx);
      ctx.fillStyle = color;
      ctx.fillText(txt, xRight, baseY);
      ns(ctx);
      ctx.textAlign = "left";
      return xRight - ctx.measureText(txt).width - gap;
    }
    drawChip(ctx, txt, xRight, y, fs, color, border) {
      ctx.font = `500 ${fs}px ${SANS}`;
      const tw = ctx.measureText(txt).width;
      const padX = 2.2 * this.scale;
      const h = fs + 2.2 * this.scale;
      const w = tw + padX * 2;
      const x = xRight - w;
      ctx.fillStyle = "rgba(12,10,13,0.74)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = border;
      ctx.lineWidth = Math.max(1, 0.28 * this.scale);
      ctx.strokeRect(x + 0.2, y + 0.2, w - 0.4, h - 0.4);
      ctx.fillStyle = color;
      ctx.textAlign = "left";
      ctx.fillText(txt, x + padX, y + fs + 0.5 * this.scale);
      return x - 1.6 * this.scale;
    }
    /**
     * 사건·획득 로그 — 화면 중앙 시야를 가리지 않도록 좌상단 HUD 아래 구석에
     * 최대 2줄의 얇은 반투명 토스트로만 띄운다(2.0초 유지 후 0.6초 페이드).
     */
    drawToasts(st, s) {
      const ctx = this.ctx;
      const visible = st.toasts.filter((t) => t.age < 2.6).slice(-2);
      const x0 = 6 * s;
      let y = (st.compactMobile ? 24.4 : 22.6) * s;
      for (const t of visible) {
        const alpha = t.age < 2 ? Math.min(1, 0.25 + t.age / 0.25) : clamp2(1 - (t.age - 2) / 0.6, 0, 1);
        if (alpha <= 0) continue;
        const fs = (st.compactMobile ? 3.8 : 3.2) * s;
        const reversed = t.tone === "reversed";
        ctx.font = `500 ${fs}px ${SANS}`;
        const tw = ctx.measureText(t.text).width;
        const w = Math.min(tw + 7.4 * s, 156 * s);
        const h = 5.6 * s;
        ctx.globalAlpha = alpha * 0.92;
        ctx.fillStyle = reversed ? "rgba(28,9,12,0.72)" : "rgba(10,8,9,0.56)";
        ctx.fillRect(x0, y, w, h);
        px(ctx, x0, y, 0.9 * s, h, reversed ? "rgba(196,98,86,0.9)" : "rgba(214,165,87,0.78)");
        ctx.fillStyle = reversed ? "#f3c8bb" : "#e9e0cd";
        ctx.textAlign = "left";
        ctx.fillText(t.text, x0 + 3.4 * s, y + 3.95 * s, w - 4.8 * s);
        ctx.globalAlpha = 1;
        y += h + 1.2 * s;
      }
      ctx.textAlign = "left";
    }
    /** 제2장 필터 종료 자동 독백 — 이동을 막지 않는 비차단 자막(대화창 위쪽, 2줄 페어를 순차로) */
    drawFilterSubtitle(sub, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const H = 180 * s;
      const text = sub.text;
      let fs = (sub.count > 1 ? 4.6 : 4.8) * s;
      ctx.font = `600 ${fs}px ${SERIF}`;
      const maxW = W - 26 * s;
      while (ctx.measureText(text).width > maxW && fs > 3.4 * s) {
        fs -= 0.2 * s;
        ctx.font = `600 ${fs}px ${SERIF}`;
      }
      const tw = Math.min(maxW, ctx.measureText(text).width);
      const w = tw + 22 * s;
      const h = 11.5 * s;
      const x = W / 2 - w / 2;
      const y = H - 58 * s;
      ctx.save();
      ctx.globalAlpha = sub.alpha;
      const bg = ctx.createLinearGradient(x, 0, x + w, 0);
      bg.addColorStop(0, "rgba(8,7,9,0)");
      bg.addColorStop(0.14, "rgba(8,7,9,0.5)");
      bg.addColorStop(0.86, "rgba(8,7,9,0.5)");
      bg.addColorStop(1, "rgba(8,7,9,0)");
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(214,165,87,0.26)";
      ctx.lineWidth = Math.max(1, 0.22 * s);
      ctx.beginPath();
      ctx.moveTo(x + w * 0.18, y + h);
      ctx.lineTo(x + w * 0.82, y + h);
      ctx.stroke();
      ctx.textAlign = "center";
      hs(ctx);
      ctx.fillStyle = CREAM;
      ctx.fillText(text, W / 2, y + 7.4 * s);
      ns(ctx);
      this.filterTexts = [text];
      ctx.restore();
      ctx.textAlign = "left";
    }
    /** 컷신 전용 상하 시네마틱 바 — 평소 플레이 화면과 구분되는 짧은 영화적 호흡을 만든다 */
    drawCinematicBars(alpha, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const H = 180 * s;
      const barH = 13 * s * Math.max(0, Math.min(1, alpha));
      ctx.save();
      ctx.fillStyle = "rgba(2,2,4,0.96)";
      ctx.fillRect(0, 0, W, barH);
      ctx.fillRect(0, H - barH, W, barH);
      ctx.strokeStyle = "rgba(214,165,87,0.34)";
      ctx.lineWidth = Math.max(1, 0.22 * s);
      ctx.beginPath();
      ctx.moveTo(0, barH);
      ctx.lineTo(W, barH);
      ctx.moveTo(0, H - barH);
      ctx.lineTo(W, H - barH);
      ctx.stroke();
      ctx.restore();
    }
    /** 1장 오프닝 혼자 독백 자막 — 하단 중앙의 얇고 은은한 반투명 바 + 드롭섀도 */
    drawOpeningSubtitle(sub, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const H = 180 * s;
      const text = sub.text;
      let fs = 4.5 * s;
      ctx.font = `500 ${fs}px ${SERIF}`;
      const maxW = W - 28 * s;
      while (ctx.measureText(text).width > maxW && fs > 3.2 * s) {
        fs -= 0.2 * s;
        ctx.font = `500 ${fs}px ${SERIF}`;
      }
      const tw = Math.min(maxW, ctx.measureText(text).width);
      const w = tw + 22 * s;
      const h = 11.5 * s;
      const x = W / 2 - w / 2;
      const y = H - 36 * s;
      ctx.save();
      ctx.globalAlpha = sub.alpha;
      const bg = ctx.createLinearGradient(x, 0, x + w, 0);
      bg.addColorStop(0, "rgba(8,7,9,0)");
      bg.addColorStop(0.14, "rgba(8,7,9,0.5)");
      bg.addColorStop(0.86, "rgba(8,7,9,0.5)");
      bg.addColorStop(1, "rgba(8,7,9,0)");
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(214,165,87,0.26)";
      ctx.lineWidth = Math.max(1, 0.22 * s);
      ctx.beginPath();
      ctx.moveTo(x + w * 0.18, y + h);
      ctx.lineTo(x + w * 0.82, y + h);
      ctx.stroke();
      ctx.textAlign = "center";
      hs(ctx);
      ctx.fillStyle = CREAM;
      ctx.fillText(text, W / 2, y + 7.4 * s);
      ns(ctx);
      ctx.font = `400 ${2.6 * s}px ${SANS}`;
      ctx.fillStyle = "rgba(200,192,176,0.52)";
      ctx.fillText("Space / \uD130\uCE58\uB85C \uAC74\uB108\uB6F0\uAE30", W / 2, H - 19 * s);
      this.openingTexts = [text];
      ctx.restore();
      ctx.textAlign = "left";
    }
    /** 짧은 사건 자막 — 오프닝 자막과 같은 얇은 반투명 바 양식, 상단 여백을 더 둔다.
     *  slow(정상성 필터 흔들림 채널)는 자간을 조금 넓히고 글자가 느리게 드러난다 — 색·이펙트 과잉 금지 */
    drawNoteSubtitle(sub, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const H = 180 * s;
      const text = sub.text;
      const slow = !!sub.slow;
      let fs = 4.8 * s;
      ctx.font = `600 ${fs}px ${SERIF}`;
      const maxW = W - 26 * s;
      while (ctx.measureText(text).width > maxW && fs > 3.4 * s) {
        fs -= 0.2 * s;
        ctx.font = `600 ${fs}px ${SERIF}`;
      }
      const tw = Math.min(maxW, ctx.measureText(text).width);
      const w = tw + 22 * s;
      const h = 11.5 * s;
      const x = W / 2 - w / 2;
      const y = H - 44 * s;
      ctx.save();
      ctx.globalAlpha = sub.alpha;
      const bg = ctx.createLinearGradient(x, 0, x + w, 0);
      bg.addColorStop(0, "rgba(8,7,9,0)");
      bg.addColorStop(0.14, "rgba(8,7,9,0.62)");
      bg.addColorStop(0.86, "rgba(8,7,9,0.62)");
      bg.addColorStop(1, "rgba(8,7,9,0)");
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(214,165,87,0.38)";
      ctx.lineWidth = Math.max(1, 0.24 * s);
      ctx.beginPath();
      ctx.moveTo(x + w * 0.16, y + h);
      ctx.lineTo(x + w * 0.84, y + h);
      ctx.stroke();
      ctx.textAlign = "center";
      hs(ctx);
      ctx.fillStyle = CREAM;
      const prevSpacing = ctx.letterSpacing;
      if (slow) {
        try {
          ctx.letterSpacing = `${0.35 * s}px`;
        } catch {
        }
        const shown = sub.alpha >= 0.999 ? text : text.slice(0, Math.max(1, Math.ceil(text.length * Math.min(1, sub.alpha * 0.85))));
        ctx.fillText(shown, W / 2, y + 7.5 * s);
        try {
          ctx.letterSpacing = prevSpacing ?? "0px";
        } catch {
        }
      } else {
        ctx.fillText(text, W / 2, y + 7.5 * s);
      }
      ns(ctx);
      this.noteTexts = [text];
      ctx.restore();
      ctx.textAlign = "left";
    }
    drawPrompt(st, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const H = 180 * s;
      const text = st.interactPrompt;
      const compact = !!st.compactMobile;
      const fs = (compact ? 6 : 5.4) * s;
      const key = "E";
      const pulse = 0.72 + 0.28 * Math.sin(st.time * 5.2);
      ctx.font = `700 ${fs}px ${SANS}`;
      const keyW = Math.max(fs * 1.15, ctx.measureText(key).width + 2.6 * s);
      ctx.font = `600 ${fs}px ${SANS}`;
      const tw = ctx.measureText(text).width;
      const iconW = 7 * s;
      const w = keyW + iconW + tw + 12 * s;
      const h = 10.6 * s;
      const x = W / 2 - w / 2;
      const y = H - 16.4 * s;
      ctx.fillStyle = "rgba(11,9,9,0.9)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = GOLD_HI;
      ctx.globalAlpha = 0.55 + 0.45 * pulse;
      ctx.lineWidth = Math.max(1, 0.45 * s);
      ctx.strokeRect(x + 0.4 * s, y + 0.4 * s, w - 0.8 * s, h - 0.8 * s);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(138,106,53,0.75)";
      ctx.lineWidth = Math.max(1, 0.22 * s);
      ctx.strokeRect(x + 1.5 * s, y + 1.5 * s, w - 3 * s, h - 3 * s);
      ctx.fillStyle = "rgba(214,165,87,0.26)";
      ctx.fillRect(x + 2 * s, y + 2 * s, keyW, h - 4 * s);
      ctx.strokeStyle = GOLD_HI;
      ctx.lineWidth = Math.max(1, 0.3 * s);
      ctx.strokeRect(x + 2 * s, y + 2 * s, keyW, h - 4 * s);
      ctx.textAlign = "center";
      ctx.font = `700 ${fs}px ${SANS}`;
      ctx.fillStyle = "#fff0d0";
      ctx.fillText(key, x + 2 * s + keyW / 2, y + h / 2 + fs * 0.36);
      const ix = x + 2 * s + keyW + 5.4 * s;
      const iy = y + h / 2;
      const ic = GOLD_HI;
      px(ctx, ix - 1.5 * s, iy - 1.5 * s, 3 * s, 3 * s, ic);
      px(ctx, ix - 0.75 * s, iy - 2.25 * s, 1.5 * s, 1.5 * s, ic);
      px(ctx, ix - 0.75 * s, iy + 0.75 * s, 1.5 * s, 1.5 * s, ic);
      px(ctx, ix - 0.75 * s, iy - 0.75 * s, 1.5 * s, 1.5 * s, "#fff6dc");
      ctx.textAlign = "left";
      hs(ctx);
      ctx.font = `600 ${fs}px ${SANS}`;
      ctx.fillStyle = CREAM;
      const tx = ix + 4.4 * s;
      ctx.fillText(text, tx, y + h / 2 + fs * 0.36);
      ns(ctx);
      if (st.interactRecordable) {
        const hintText = "\uAE38\uAC8C \uB20C\uB7EC \uAE30\uB85D \uD655\uC815";
        ctx.textAlign = "center";
        ctx.font = `500 ${(compact ? 3.1 : 2.7) * s}px ${SANS}`;
        ctx.fillStyle = "rgba(0,0,0,0.72)";
        ctx.fillText(hintText, W / 2 + 0.15 * s, y - 1.1 * s + 0.2 * s);
        ctx.fillStyle = "rgba(228,196,130,0.92)";
        ctx.fillText(hintText, W / 2, y - 1.1 * s);
        ctx.textAlign = "left";
        const hold = Math.max(0, Math.min(1, st.interactHold ?? 0));
        if (hold > 1e-3) {
          const barX = x + 1.5 * s;
          const barY = y + h + 1.5 * s;
          const barW = w - 3 * s;
          const barH = 1.5 * s;
          ctx.fillStyle = "rgba(8,6,7,0.9)";
          ctx.fillRect(barX, barY, barW, barH);
          ctx.fillStyle = "rgba(240,205,138,0.95)";
          ctx.fillRect(barX, barY, barW * hold, barH);
          ctx.fillStyle = "rgba(255,246,220,0.85)";
          ctx.fillRect(barX + Math.max(0, barW * hold - 1.2 * s), barY, 1.2 * s, barH);
        }
      }
      this.promptTexts = ["[E]", text, ...st.interactRecordable ? ["\uAE38\uAC8C \uB20C\uB7EC \uAE30\uB85D \uD655\uC815"] : []];
    }
    drawMonsterTag(st, s) {
      if (!st.monsterActive || st.hidden) return;
      const ctx = this.ctx;
      const W = 320 * s;
      const name = st.story.chapter === 2 ? "\uC885\uC9C0\uAE30" : "\uACBD\uBE44 \uAECD\uC9C8";
      const dir = st.story.chapter === 2 && st.monsterDir ? `  ${st.monsterDir}` : "";
      const map = {
        chase: { txt: `!!  ${name} \uCD94\uACA9 \uC911${dir}`, col: "#ff6a55" },
        suspicious: { txt: `?  ${name} \uC758\uC2EC${dir}`, col: "#e8c070" },
        search: { txt: `?  ${name} \uC218\uC0C9${dir}`, col: "#e8c070" },
        cooldown: { txt: `${name} \uBB3C\uB7EC\uB098\uB294 \uC911${dir}`, col: "#a9b7c9" },
        patrol: { txt: `${name} \uBC30\uD68C${dir}`, col: "#a9b7c9" }
      };
      const info = map[st.monsterState] ?? map.patrol;
      const fs = 3.4 * s;
      ctx.font = `600 ${fs}px ${SANS}`;
      const tw = ctx.measureText(info.txt).width;
      const w = tw + 8 * s;
      const h = 5.8 * s;
      const x = W / 2 - w / 2;
      const y = 4.6 * s;
      const pulse = st.monsterState === "chase" ? 0.65 + 0.35 * Math.sin(st.time * 9) : 0.7;
      ctx.fillStyle = st.monsterState === "chase" ? `rgba(36,8,10,${0.78 + 0.1 * pulse})` : "rgba(14,12,14,0.7)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = info.col;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = Math.max(1, 0.3 * s);
      ctx.strokeRect(x + 0.4, y + 0.4, w - 0.8, h - 0.8);
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      hs(ctx);
      ctx.fillStyle = info.col;
      ctx.fillText(info.txt, W / 2, y + 4.1 * s);
      ns(ctx);
      ctx.textAlign = "left";
    }
    /** 은신 상태 배지 — 긴 설명문 대신 작은 아이콘과 '은신' 두 글자만 상단 중앙에 띄운다. */
    drawHiddenTag(st, s) {
      if (!st.hidden) return;
      const ctx = this.ctx;
      const W = 320 * s;
      const txt = "\uC740\uC2E0";
      const fs = 3.4 * s;
      ctx.font = `600 ${fs}px ${SANS}`;
      const tw = ctx.measureText(txt).width;
      const w = tw + 8.4 * s;
      const h = 5.8 * s;
      const x = W / 2 - w / 2;
      const y = 4.6 * s;
      ctx.fillStyle = "rgba(8,12,20,0.72)";
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "rgba(93,127,163,0.85)";
      ctx.lineWidth = Math.max(1, 0.28 * s);
      ctx.strokeRect(x + 0.3, y + 0.3, w - 0.6, h - 0.6);
      px(ctx, x + 2.1 * s, y + h / 2 - 0.3 * s, 2.3 * s, 0.6 * s, "#cfe2f2");
      ctx.fillStyle = "#cfe2f2";
      ctx.textAlign = "left";
      ctx.fillText(txt, x + 5.3 * s, y + 4.05 * s);
      ctx.textAlign = "left";
    }
    /* ─────────────────────────── 사망 · 이어하기 · 타이틀 카드 ─────────────────────────── */
    /** 1회 붙잡힘 즉시 사망 화면 — "붙잡혔다" + 붉은 플래시 잔광 + [R / 터치] 직전 기록으로 */
    drawDeathScreen(st, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const H = 180 * s;
      const texts = [];
      const origFillText = ctx.fillText;
      ctx.fillText = ((text, x, y, maxWidth) => {
        texts.push(String(text));
        if (maxWidth === void 0) return origFillText.call(ctx, text, x, y);
        return origFillText.call(ctx, text, x, y, maxWidth);
      });
      try {
        ctx.fillStyle = "rgba(7,2,4,0.96)";
        ctx.fillRect(0, 0, W, H);
        const pulse = 0.72 + 0.28 * Math.sin(st.time * 3.4);
        const vg = ctx.createRadialGradient(W / 2, H * 0.42, 18 * s, W / 2, H * 0.42, 176 * s);
        vg.addColorStop(0, `rgba(96,10,18,${0.42 * pulse})`);
        vg.addColorStop(0.5, `rgba(56,6,12,${0.5})`);
        vg.addColorStop(1, "rgba(2,1,3,0.96)");
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.strokeStyle = `rgba(150,24,30,${0.28 + 0.14 * pulse})`;
        ctx.lineWidth = Math.max(1, 0.5 * s);
        for (let i = 0; i < 5; i++) {
          const y0 = (52 + i * 13) * s;
          ctx.beginPath();
          ctx.moveTo((46 + i * 9) * s, y0);
          ctx.bezierCurveTo((112 + i * 5) * s, y0 + (i % 2 === 0 ? 5 : -4) * s, (212 - i * 7) * s, y0 + 6 * s, (274 - i * 5) * s, y0 - 2 * s);
          ctx.stroke();
        }
        ctx.restore();
        ctx.textAlign = "center";
        hs(ctx);
        ctx.font = `700 ${3.3 * s}px ${SERIF}`;
        ctx.fillStyle = "#9c4a48";
        ctx.fillText("ORDEL", W / 2, 52 * s);
        ctx.font = `800 ${14.5 * s}px ${SERIF}`;
        ctx.fillStyle = "#e8c4b8";
        ctx.fillText("\uBD99\uC7A1\uD614\uB2E4", W / 2, 82 * s);
        ctx.font = `500 ${4 * s}px ${SANS}`;
        ctx.fillStyle = "rgba(216,176,164,0.82)";
        ctx.fillText("\uAC70\uCE5C \uC190\uC774 \uB9DD\uD1A0\uB97C \uC6C0\uCF1C\uC950\uC5C8\uB2E4. \uAE30\uB85D\uC774 \uC5EC\uAE30\uC11C \uB04A\uAE34\uB2E4.", W / 2, 96 * s);
        const zoneLabel = st.deathInfo?.zoneLabel ?? "\uC9C1\uC804 \uAE30\uB85D";
        ctx.font = `500 ${3.5 * s}px ${SANS}`;
        ctx.fillStyle = "rgba(200,170,150,0.75)";
        ctx.fillText(`\uB9C8\uC9C0\uB9C9 \uAE30\uB85D, ${zoneLabel}`, W / 2, 106 * s);
        ns(ctx);
        const btnW = 112 * s;
        const btnH = 13 * s;
        const btnX = W / 2 - btnW / 2;
        const btnY = 126 * s;
        const glow = 0.5 + 0.5 * Math.sin(st.time * 4.2);
        ctx.fillStyle = "rgba(46,14,16,0.95)";
        ctx.fillRect(btnX, btnY, btnW, btnH);
        ctx.strokeStyle = `rgba(232,170,120,${0.72 + 0.28 * glow})`;
        ctx.lineWidth = Math.max(1, 0.55 * s);
        ctx.strokeRect(btnX + 0.5 * s, btnY + 0.5 * s, btnW - 1 * s, btnH - 1 * s);
        ctx.font = `700 ${4.3 * s}px ${SERIF}`;
        hs(ctx);
        ctx.fillStyle = "#ffd9a8";
        ctx.fillText("[R / \uD130\uCE58] \uC9C1\uC804 \uAE30\uB85D\uC73C\uB85C", W / 2, btnY + 8.2 * s);
        ns(ctx);
        ctx.textAlign = "left";
        this.hitboxes.push({ id: "retry", x: btnX, y: btnY, w: btnW, h: btnH });
        ctx.textAlign = "center";
        ctx.font = `400 ${2.7 * s}px ${SANS}`;
        ctx.fillStyle = "rgba(180,150,140,0.65)";
        ctx.fillText("\uC138\uC774\uBE0C \uC874\uC5D0\uC11C \uB2E4\uC2DC \uC2DC\uC791\uD55C\uB2E4. \uD130\uCE58\uB85C\uB3C4 \uC774\uC5B4\uC11C \uC7AC\uB3C4\uC804\uD560 \uC218 \uC788\uB2E4.", W / 2, 152 * s);
        ctx.textAlign = "left";
      } finally {
        ctx.fillText = origFillText;
        this.deathTexts = texts;
      }
    }
    /** localStorage 세이브가 있을 때 부팅 화면 — 이어하기 / 새로 시작 */
    drawContinuePrompt(st, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const H = 180 * s;
      const info = st.continuePrompt;
      const texts = [];
      const origFillText = ctx.fillText;
      ctx.fillText = ((text, x, y, maxWidth) => {
        texts.push(String(text));
        if (maxWidth === void 0) return origFillText.call(ctx, text, x, y);
        return origFillText.call(ctx, text, x, y, maxWidth);
      });
      try {
        ctx.fillStyle = "rgba(5,5,9,0.9)";
        ctx.fillRect(0, 0, W, H);
        const vg = ctx.createRadialGradient(W / 2, H / 2, 20 * s, W / 2, H / 2, 190 * s);
        vg.addColorStop(0, "rgba(52,38,24,0.42)");
        vg.addColorStop(1, "rgba(2,2,4,0.88)");
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, W, H);
        const px0 = 70 * s;
        const py0 = 30 * s;
        const pw = 180 * s;
        const ph = 120 * s;
        ctx.fillStyle = "rgba(14,12,14,0.94)";
        ctx.fillRect(px0, py0, pw, ph);
        this.drawOrnateFrame(ctx, px0, py0, pw, ph, s, "rgba(12,9,8,0.95)", "#8a6a35", GOLD, 0.8);
        ctx.textAlign = "center";
        hs(ctx);
        ctx.font = `700 ${3.1 * s}px ${SERIF}`;
        ctx.fillStyle = GOLD;
        ctx.fillText("ORDEL, \uB0A8\uC544 \uC788\uB294 \uAE30\uB85D", W / 2, py0 + 14 * s);
        ctx.font = `700 ${7 * s}px ${SERIF}`;
        ctx.fillStyle = CREAM;
        ctx.fillText("\uC774\uC5B4\uD558\uAE30", W / 2, py0 + 29 * s);
        ns(ctx);
        ctx.strokeStyle = "rgba(138,106,53,0.6)";
        ctx.lineWidth = Math.max(1, 0.3 * s);
        ctx.beginPath();
        ctx.moveTo(px0 + 18 * s, py0 + 35 * s);
        ctx.lineTo(px0 + pw - 18 * s, py0 + 35 * s);
        ctx.stroke();
        ctx.font = `500 ${3.6 * s}px ${SANS}`;
        ctx.fillStyle = CREAM;
        ctx.fillText(info.summary, W / 2, py0 + 48 * s);
        ctx.font = `400 ${3 * s}px ${SANS}`;
        ctx.fillStyle = DIM;
        ctx.fillText("\uB9C8\uC9C0\uB9C9 \uC138\uC774\uBE0C \uC874\uC5D0\uC11C \uB2E4\uC2DC \uC2DC\uC791\uD569\uB2C8\uB2E4.", W / 2, py0 + 58 * s);
        const cw = 112 * s;
        const ch = 12 * s;
        const cx = W / 2 - cw / 2;
        const cy = py0 + 70 * s;
        ctx.fillStyle = "rgba(56,38,20,0.96)";
        ctx.fillRect(cx, cy, cw, ch);
        ctx.strokeStyle = GOLD_HI;
        ctx.lineWidth = Math.max(1, 0.45 * s);
        ctx.strokeRect(cx + 0.4 * s, cy + 0.4 * s, cw - 0.8 * s, ch - 0.8 * s);
        ctx.font = `700 ${4.2 * s}px ${SERIF}`;
        hs(ctx);
        ctx.fillStyle = GOLD_HI;
        ctx.fillText("[Enter / \uD130\uCE58] \uC774\uC5B4\uD558\uAE30", W / 2, cy + 7.6 * s);
        ns(ctx);
        this.hitboxes.push({ id: "continue", x: cx, y: cy, w: cw, h: ch });
        const nw = 88 * s;
        const nh = 9 * s;
        const nx = W / 2 - nw / 2;
        const ny = py0 + 88 * s;
        ctx.fillStyle = "rgba(26,20,18,0.92)";
        ctx.fillRect(nx, ny, nw, nh);
        ctx.strokeStyle = "rgba(138,106,53,0.7)";
        ctx.lineWidth = Math.max(1, 0.3 * s);
        ctx.strokeRect(nx + 0.4 * s, ny + 0.4 * s, nw - 0.8 * s, nh - 0.8 * s);
        ctx.font = `600 ${3.1 * s}px ${SANS}`;
        ctx.fillStyle = DIM;
        ctx.fillText("[R] \uC0C8\uB85C \uC2DC\uC791", W / 2, ny + 5.9 * s);
        this.hitboxes.push({ id: "newGame", x: nx, y: ny, w: nw, h: nh });
        ctx.textAlign = "left";
      } finally {
        ctx.fillText = origFillText;
        this.continueTexts = texts;
      }
    }
    /** Ch.1 → Ch.2 전환 타이틀 카드 (1.2초) */
    drawChapterTitleCard(card, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const H = 180 * s;
      const texts = [];
      const origFillText = ctx.fillText;
      ctx.fillText = ((text, x, y, maxWidth) => {
        texts.push(String(text));
        if (maxWidth === void 0) return origFillText.call(ctx, text, x, y);
        return origFillText.call(ctx, text, x, y, maxWidth);
      });
      try {
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, card.alpha));
        ctx.fillStyle = "#04050a";
        ctx.fillRect(0, 0, W, H);
        const g = ctx.createRadialGradient(W / 2, H / 2, 8 * s, W / 2, H / 2, 150 * s);
        g.addColorStop(0, "rgba(58,42,26,0.42)");
        g.addColorStop(0.6, "rgba(18,14,12,0.2)");
        g.addColorStop(1, "rgba(2,2,4,0.85)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.textAlign = "center";
        ctx.font = `700 ${3.2 * s}px ${SERIF}`;
        ctx.fillStyle = GOLD;
        ctx.fillText("ORDEL, CHAPTER 2", W / 2, 74 * s);
        ctx.strokeStyle = "rgba(214,165,87,0.55)";
        ctx.lineWidth = Math.max(1, 0.3 * s);
        ctx.beginPath();
        ctx.moveTo(W / 2 - 42 * s, 79 * s);
        ctx.lineTo(W / 2 + 42 * s, 79 * s);
        ctx.stroke();
        ctx.font = `800 ${11.5 * s}px ${SERIF}`;
        ctx.fillStyle = CREAM;
        ctx.fillText(card.title, W / 2, 99 * s);
        ctx.font = `500 ${3.4 * s}px ${SANS}`;
        ctx.fillStyle = "rgba(200,192,176,0.8)";
        ctx.fillText(card.subtitle, W / 2, 113 * s);
        ctx.textAlign = "left";
        ctx.restore();
      } finally {
        ctx.fillText = origFillText;
        this.titleCardTexts = texts;
      }
    }
    pushMenuHit(h) {
      const i = this.menuSeq++;
      this.hitboxes.push(h);
      return i;
    }
    /** 각진 황동 이중 테두리 메뉴 버튼 (기본 둥근 웹 버튼 대신 게임 세계관 양식) */
    drawMenuButton(ctx, x, y, w, h, s, label, opts) {
      const fs = (opts.fsUnits ?? 4.6) * s;
      const dis = !!opts.disabled;
      ctx.fillStyle = opts.selected ? "rgba(58,40,20,0.96)" : "rgba(16,13,14,0.92)";
      ctx.fillRect(x, y, w, h);
      if (opts.selected && !dis) {
        const g = ctx.createLinearGradient(x, y, x, y + h);
        g.addColorStop(0, "rgba(230,186,114,0.24)");
        g.addColorStop(1, "rgba(120,84,40,0.08)");
        ctx.fillStyle = g;
        ctx.fillRect(x, y, w, h);
      }
      ctx.strokeStyle = dis ? "rgba(110,98,80,0.5)" : opts.selected ? GOLD_HI : GOLD_LO;
      ctx.lineWidth = Math.max(1, 0.5 * s);
      ctx.strokeRect(x + 0.5 * s, y + 0.5 * s, w - s, h - s);
      ctx.strokeStyle = dis ? "rgba(80,72,60,0.35)" : opts.selected ? "rgba(240,205,138,0.55)" : "rgba(138,106,53,0.42)";
      ctx.lineWidth = Math.max(1, 0.24 * s);
      ctx.strokeRect(x + 1.7 * s, y + 1.7 * s, w - 3.4 * s, h - 3.4 * s);
      const c = 2 * s;
      const cornerCol = dis ? "rgba(110,98,80,0.5)" : "rgba(240,205,138,0.72)";
      for (const [cx, cy] of [
        [x + 1.7 * s, y + 1.7 * s],
        [x + w - 1.7 * s - c, y + 1.7 * s],
        [x + 1.7 * s, y + h - 1.7 * s - 0.5 * s],
        [x + w - 1.7 * s - c, y + h - 1.7 * s - 0.5 * s]
      ]) {
        px(ctx, cx, cy, c, 0.5 * s, cornerCol);
        px(ctx, cx, cy, 0.5 * s, c, cornerCol);
      }
      ctx.textAlign = "center";
      hs(ctx);
      ctx.font = `700 ${fs}px ${opts.pixelFont ? SANS : SERIF}`;
      ctx.fillStyle = dis ? "rgba(150,140,124,0.55)" : opts.selected ? "#fff0d0" : GOLD_HI;
      ctx.fillText(label, x + w / 2, y + h / 2 + fs * 0.36);
      ns(ctx);
      if (opts.selected && !dis) {
        ctx.fillStyle = GOLD_HI;
        ctx.font = `600 ${2.6 * s}px ${SANS}`;
        ctx.fillText("\u25C6", x + 6.4 * s, y + h / 2 + 0.9 * s);
        ctx.fillText("\u25C6", x + w - 6.4 * s, y + h / 2 + 0.9 * s);
      }
      ctx.textAlign = "left";
    }
    /** 타이틀 화면 — 로드 직후 본편 대사·오프닝보다 먼저 뜨는 첫 화면 (v5: 제미나이 시안 구도 기반) */
    drawTitleScreen(st, ts, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const H = 180 * s;
      const T = st.time;
      this.menuSeq = 0;
      const texts = [];
      const origFillText = ctx.fillText;
      ctx.fillText = ((text, x, y, maxWidth) => {
        texts.push(String(text));
        if (maxWidth === void 0) return origFillText.call(ctx, text, x, y);
        return origFillText.call(ctx, text, x, y, maxWidth);
      });
      try {
        const bg = this.drawTitleBackdrop(st, s, W, H);
        const C = W / 2;
        const isRoot = ts.screen === "root";
        ctx.textAlign = "center";
        ctx.textBaseline = "alphabetic";
        ns(ctx);
        if (!isRoot) {
          ctx.fillStyle = "rgba(4,5,9,0.8)";
          ctx.fillRect(0, 0, W, H);
        }
        const logoM = null;
        const zoneBase = 13.8 * s;
        ctx.font = `700 ${4.9 * s}px ${SANS}`;
        ctx.fillStyle = "rgba(0,0,0,0.72)";
        ctx.fillText("\uC81C1\uC7A5 \uC548\uAC1C \uAD11\uC7A5", C + 0.25 * s, zoneBase + 0.3 * s);
        ctx.fillStyle = "#edcf92";
        ctx.fillText("\uC81C1\uC7A5 \uC548\uAC1C \uAD11\uC7A5", C, zoneBase);
        const zoneM = this.measureCenteredText(ctx, "\uC81C1\uC7A5 \uC548\uAC1C \uAD11\uC7A5", C, zoneBase);
        const ruleY = 16.4 * s;
        ctx.strokeStyle = "rgba(196,152,84,0.72)";
        ctx.lineWidth = Math.max(1, 0.26 * s);
        ctx.beginPath();
        ctx.moveTo(C - 56 * s, ruleY);
        ctx.lineTo(C + 56 * s, ruleY);
        ctx.stroke();
        ctx.fillStyle = "#dcb06a";
        ctx.beginPath();
        ctx.moveTo(C, ruleY - 1 * s);
        ctx.lineTo(C + 1.25 * s, ruleY);
        ctx.lineTo(C, ruleY + 1 * s);
        ctx.lineTo(C - 1.25 * s, ruleY);
        ctx.closePath();
        ctx.fill();
        const ruleM = { x0: C - 56 * s, x1: C + 56 * s, y: ruleY, centerX: C };
        const engBase = 21.8 * s;
        ctx.font = `600 ${3.3 * s}px ${LOGO_FONT}`;
        const prevSpacing = ctx.letterSpacing;
        try {
          ctx.letterSpacing = `${0.55 * s}px`;
        } catch {
        }
        ctx.fillStyle = "rgba(0,0,0,0.72)";
        ctx.fillText(TITLE_ENGLISH_SUBTITLE, C + 0.25 * s, engBase + 0.3 * s);
        ctx.fillStyle = "rgba(216,188,138,0.86)";
        ctx.fillText(TITLE_ENGLISH_SUBTITLE, C, engBase);
        const englishSubtitleM = this.measureCenteredText(ctx, TITLE_ENGLISH_SUBTITLE, C, engBase);
        try {
          ctx.letterSpacing = prevSpacing ?? "0px";
        } catch {
        }
        let subtitleM = this.measureCenteredText(ctx, "", C, 45.6 * s);
        let story = null;
        let promptM = null;
        let saveLine = null;
        let hint = null;
        const buttons = [];
        if (isRoot) {
          const boxX = C - 100 * s;
          const boxY = 27 * s;
          const boxW = 200 * s;
          const boxH = 65.5 * s;
          this.drawRivetPlate(ctx, boxX, boxY, boxW, boxH, s);
          const QUOTE = '"\uAE30\uB85D\uB418\uC9C0 \uC54A\uC740 \uC5ED\uC0AC\uB294 \uAD34\uBB3C\uC774 \uB41C\uB2E4."';
          const BODY = [
            "\uD608\uD654\uBCD1\uC73C\uB85C \uC624\uB798\uC804\uC5D0 \uBD09\uC1C4\uB41C \uB9C8\uC744, \uC624\uB974\uB378.",
            "\uC885\uACB0 \uC11C\uBA85\uB9CC \uCC0D\uACE0 \uD558\uB8E8 \uB9CC\uC5D0 \uB3CC\uC544\uC62C \uD30C\uACAC\uC778 \uC904 \uC54C\uC558\uB2E4.",
            "\uD558\uC9C0\uB9CC \uBA3C\uC800 \uAC04 \uAC10\uCC30\uAD00 \uC544\uD649 \uBA85\uC758 \uBCF5\uADC0 \uAE30\uB85D\uC774 \uC5C6\uB2E4.",
            "\uC5F4 \uBC88\uC9F8 \uC904\uC740 \uBE44\uC5B4 \uC788\uACE0, \uB0A8\uBB38\uC740 \uC7A5\uBD80\uB97C \uB9DE\uCDB0\uC57C\uB9CC \uC5F4\uB9B0\uB2E4.",
            "\uC774\uACF3\uC744 \uBE60\uC838\uB098\uAC04 \uC0AC\uB78C\uC740 \uC544\uC9C1 \uC5C6\uB2E4."
          ];
          const quoteBase = 38.1 * s;
          ctx.font = `700 ${4.6 * s}px ${SANS}`;
          ctx.fillStyle = "rgba(0,0,0,0.75)";
          ctx.fillText(QUOTE, C + 0.3 * s, quoteBase + 0.4 * s);
          ctx.fillStyle = "#f5d897";
          ctx.fillText(QUOTE, C, quoteBase);
          const quoteM = this.measureCenteredText(ctx, QUOTE, C, quoteBase);
          subtitleM = quoteM;
          const divY = 42.1 * s;
          ctx.strokeStyle = "rgba(190,148,82,0.55)";
          ctx.lineWidth = Math.max(1, 0.22 * s);
          ctx.beginPath();
          ctx.moveTo(C - 25 * s, divY);
          ctx.lineTo(C - 3.2 * s, divY);
          ctx.moveTo(C + 3.2 * s, divY);
          ctx.lineTo(C + 25 * s, divY);
          ctx.stroke();
          ctx.fillStyle = "rgba(216,172,102,0.92)";
          ctx.beginPath();
          ctx.moveTo(C, divY - 0.75 * s);
          ctx.lineTo(C + 0.95 * s, divY);
          ctx.lineTo(C, divY + 0.75 * s);
          ctx.lineTo(C - 0.95 * s, divY);
          ctx.closePath();
          ctx.fill();
          const bodyYs = [48.7, 56.3, 63.9, 71.5, 80.9];
          ctx.font = `500 ${4.5 * s}px ${SANS}`;
          const lineMs = [];
          for (let i = 0; i < BODY.length; i++) {
            const by2 = bodyYs[i] * s;
            ctx.fillStyle = "rgba(0,0,0,0.7)";
            ctx.fillText(BODY[i], C + 0.32 * s, by2 + 0.36 * s);
            ctx.fillStyle = i === BODY.length - 1 ? "#f3e2bd" : "#eae2d0";
            ctx.fillText(BODY[i], C, by2);
            lineMs.push(this.measureCenteredText(ctx, BODY[i], C, by2));
          }
          const innerPad = 5.8 * s;
          const inner = { x: boxX + innerPad, y: boxY + innerPad, w: boxW - innerPad * 2, h: boxH - innerPad * 2 };
          const overflow = lineMs.some((m) => m.left < inner.x || m.right > inner.x + inner.w || m.top < inner.y || m.bottom > inner.y + inner.h) || quoteM.left < inner.x || quoteM.right > inner.x + inner.w;
          story = {
            box: { x: boxX, y: boxY, w: boxW, h: boxH, centerX: boxX + boxW / 2 },
            inner,
            quote: quoteM,
            lines: lineMs,
            overflow
          };
          const savedText = ts.hasSave && ts.saveSummary ? ts.saveSummary : "\uB0A8\uC740 \uAE30\uB85D\uC774 \uC5C6\uB2E4. \uC0C8 \uAC8C\uC784\uC73C\uB85C \uB0A8\uBB38 \uC55E\uC5D0 \uC120\uB2E4";
          ctx.fillStyle = "rgba(5,7,11,0.86)";
          ctx.fillRect(C - 74 * s, 95 * s, 148 * s, 7.8 * s);
          ctx.font = `500 ${3 * s}px ${SANS}`;
          ctx.fillStyle = "rgba(0,0,0,0.72)";
          ctx.fillText(savedText, C + 0.2 * s, 100.4 * s + 0.25 * s, 136 * s);
          ctx.fillStyle = ts.hasSave ? "rgba(228,218,196,0.96)" : "rgba(186,178,162,0.92)";
          ctx.fillText(savedText, C, 100.4 * s, 136 * s);
          saveLine = this.measureCenteredText(ctx, savedText, C, 100.4 * s, 136 * s);
          const bottomBgW = 210 * s;
          const bbG = ctx.createLinearGradient(C - bottomBgW / 2, 0, C + bottomBgW / 2, 0);
          bbG.addColorStop(0, "rgba(4,6,10,0)");
          bbG.addColorStop(0.06, "rgba(4,6,10,0.78)");
          bbG.addColorStop(0.94, "rgba(4,6,10,0.78)");
          bbG.addColorStop(1, "rgba(4,6,10,0)");
          ctx.fillStyle = bbG;
          ctx.fillRect(C - bottomBgW / 2, 150.4 * s, bottomBgW, 22 * s);
          ctx.textAlign = "center";
          const promptText = "[ SPACE / ENTER ] \uAE30\uB85D\uC744 \uC2DC\uC791\uD55C\uB2E4";
          const promptBase = 147.7 * s;
          ctx.font = `700 ${5 * s}px ${SANS}`;
          const promptRough = this.measureCenteredText(ctx, promptText, C, promptBase);
          const pbW = Math.max(promptRough.width + 12 * s, 116 * s);
          const pg = ctx.createLinearGradient(C - pbW / 2, 0, C + pbW / 2, 0);
          pg.addColorStop(0, "rgba(4,6,10,0)");
          pg.addColorStop(0.12, "rgba(4,6,10,0.74)");
          pg.addColorStop(0.88, "rgba(4,6,10,0.74)");
          pg.addColorStop(1, "rgba(4,6,10,0)");
          ctx.fillStyle = pg;
          ctx.fillRect(C - pbW / 2, 140.2 * s, pbW, 10.2 * s);
          ctx.fillStyle = "rgba(0,0,0,0.82)";
          ctx.fillText(promptText, C + 0.4 * s, promptBase + 0.42 * s);
          ctx.fillStyle = "#f9e5b6";
          ctx.fillText(promptText, C, promptBase);
          promptM = this.measureCenteredText(ctx, promptText, C, promptBase);
          this.hitboxes.push({ id: "titleStart", x: promptM.left - 5 * s, y: 140.7 * s, w: promptM.width + 10 * s, h: 9.6 * s });
          const items = [
            { id: "titleNew", label: "\uC0C8 \uAC8C\uC784" },
            { id: "titleContinue", label: "\uC774\uC5B4\uD558\uAE30", disabled: !ts.hasSave },
            { id: "titleSettings", label: "\uC124\uC815" }
          ];
          const bw = 44 * s;
          const bh = 11 * s;
          const gap = 5 * s;
          const totalW = bw * items.length + gap * (items.length - 1);
          const bx0 = C - totalW / 2;
          const by = 152.7 * s;
          const fsBtn = 3.6;
          for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const bx = bx0 + i * (bw + gap);
            const hi = this.menuSeq;
            this.drawMenuButton(ctx, bx, by, bw, bh, s, it.label, {
              selected: !it.disabled && ts.selected === hi,
              disabled: it.disabled,
              fsUnits: fsBtn,
              pixelFont: true
            });
            ctx.font = `700 ${fsBtn * s}px ${SANS}`;
            const lm = this.measureCenteredText(ctx, it.label, bx + bw / 2, by + bh / 2 + fsBtn * s * 0.36);
            buttons.push({
              id: it.id,
              label: it.label,
              x: bx,
              y: by,
              w: bw,
              h: bh,
              centerX: bx + bw / 2,
              labelLeft: lm.left,
              labelRight: lm.right,
              labelCenterX: lm.centerX,
              disabled: !!it.disabled
            });
            if (!it.disabled) {
              this.pushMenuHit({ id: it.id, row: hi, x: bx, y: by, w: bw, h: bh });
            }
          }
          ctx.textAlign = "center";
          const hintText = "\u2191\u2193 \uC120\uD0DD / Enter \uD655\uC778 / Esc \uB4A4\uB85C";
          const hintBase = 169.8 * s;
          ctx.fillStyle = "rgba(4,6,10,0.86)";
          ctx.fillRect(C - 30 * s, 164.9 * s, 60 * s, 7.5 * s);
          ctx.font = `500 ${2.6 * s}px ${SANS}`;
          ctx.fillStyle = "rgba(0,0,0,0.72)";
          ctx.fillText(hintText, C + 0.2 * s, hintBase + 0.22 * s);
          ctx.fillStyle = "rgba(208,200,182,0.94)";
          ctx.fillText(hintText, C, hintBase);
          hint = this.measureCenteredText(ctx, hintText, C, hintBase);
        } else {
          const px0 = C - 122 * s;
          const py0 = 40 * s;
          const pw = 244 * s;
          const ph = 106 * s;
          this.drawRivetPlate(ctx, px0, py0, pw, ph, s);
          ctx.textAlign = "center";
          ctx.font = `700 ${5.4 * s}px ${SANS}`;
          ctx.fillStyle = "#f0cd8a";
          ctx.fillText("\uC124\uC815", C, 53.5 * s);
          ctx.textAlign = "left";
          this.drawSettingsRows(ctx, ts.settings, ts.selected, s, 61 * s);
          subtitleM = this.measureCenteredText(ctx, "", C, 45.3 * s);
        }
        ctx.textAlign = "left";
        this.titleLayout = this.buildTitleLayout(
          ts,
          s,
          W,
          H,
          logoM,
          ruleM,
          zoneM,
          englishSubtitleM,
          subtitleM,
          story,
          promptM,
          buttons,
          saveLine,
          hint,
          bg
        );
      } finally {
        ctx.textAlign = "left";
        ctx.fillText = origFillText;
        this.titleTexts = texts;
      }
    }
    /** 타이틀 배경(네이티브 픽셀 성문) + 실시간 램프 잔불·바닥 안개·빗줄기 */
    drawTitleBackdrop(st, s, W, H) {
      const ctx = this.ctx;
      const t = st.time;
      const slot = "bg_title_ch1";
      const img = this.assets ? this.assets.image(slot) : null;
      let drawn = false;
      let imgW = 0;
      let imgH = 0;
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        drawn = true;
        imgW = img.naturalWidth;
        imgH = img.naturalHeight;
        const prev = ctx.imageSmoothingEnabled;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, W, H);
        ctx.imageSmoothingEnabled = prev;
      } else {
        ctx.fillStyle = "#05060b";
        ctx.fillRect(0, 0, W, H);
        const g = ctx.createRadialGradient(W / 2, H * 0.42, 8 * s, W / 2, H * 0.5, 190 * s);
        g.addColorStop(0, "rgba(56,44,30,0.5)");
        g.addColorStop(0.55, "rgba(18,20,30,0.25)");
        g.addColorStop(1, "rgba(2,3,6,0.92)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.save();
        ctx.fillStyle = "rgba(10,13,20,0.85)";
        ctx.fillRect(W / 2 - 70 * s, 100 * s, 140 * s, 42 * s);
        ctx.fillStyle = "rgba(3,4,8,0.9)";
        ctx.beginPath();
        ctx.moveTo(W / 2 - 14 * s, 142 * s);
        ctx.lineTo(W / 2 - 14 * s, 116 * s);
        ctx.quadraticCurveTo(W / 2, 104 * s, W / 2 + 14 * s, 116 * s);
        ctx.lineTo(W / 2 + 14 * s, 142 * s);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const fg = ctx.createRadialGradient(W / 2, 140 * s, 1, W / 2, 140 * s, 16 * s);
        fg.addColorStop(0, "rgba(255,206,120,0.4)");
        fg.addColorStop(1, "rgba(255,180,90,0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(W / 2, 140 * s, 16 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const flickA = 0.78 + 0.16 * Math.sin(t * 2.9) + 0.06 * Math.sin(t * 8.3 + 1.2);
      const flickB = 0.8 + 0.14 * Math.sin(t * 5.6 + 0.7) + 0.06 * Math.sin(t * 11.3);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (const [lx, ly, lr, fl] of [
        [268, 102.6, 34, flickA],
        [169, 138.6, 13, flickB]
      ]) {
        const gg = ctx.createRadialGradient(lx * s, ly * s, 0.5 * s, lx * s, ly * s, lr * s * (0.9 + 0.1 * fl));
        gg.addColorStop(0, `rgba(255,206,124,${0.16 * fl})`);
        gg.addColorStop(0.5, `rgba(244,172,84,${0.07 * fl})`);
        gg.addColorStop(1, "rgba(244,160,70,0)");
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(lx * s, ly * s, lr * s * 1.05, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      const fogBands = 6;
      for (let i = 0; i < fogBands; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const speed = 4 + i % 3 * 1.9;
        const span = 390;
        const raw = i * 67 + 24 + dir * t * speed;
        const fx = (raw % span + span) % span - 36;
        const fy = 131 + i % 3 * 11 + Math.sin(t * 0.45 + i * 1.7) * 1.4;
        const rx = 46 + i % 3 * 15;
        const ry = 8 + i % 2 * 4;
        ctx.save();
        ctx.translate(fx * s, fy * s);
        ctx.scale(1, ry / rx);
        const fg2 = ctx.createRadialGradient(0, 0, 2 * s, 0, 0, rx * s);
        fg2.addColorStop(0, "rgba(156,178,200,0.15)");
        fg2.addColorStop(0.55, "rgba(140,162,186,0.075)");
        fg2.addColorStop(1, "rgba(120,140,160,0)");
        ctx.fillStyle = fg2;
        ctx.beginPath();
        ctx.arc(0, 0, rx * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const hash01 = (n) => {
        let h = Math.imul(n ^ 2654435769, 2246822507) >>> 0;
        h ^= h >>> 13;
        h = Math.imul(h, 3266489909) >>> 0;
        h ^= h >>> 16;
        return (h >>> 0) / 4294967296;
      };
      const rainStreaks = 92;
      ctx.save();
      ctx.lineCap = "butt";
      for (let bucket = 0; bucket < 3; bucket++) {
        ctx.strokeStyle = `rgba(178,198,216,${[0.1, 0.16, 0.22][bucket]})`;
        ctx.lineWidth = Math.max(1, (0.3 + bucket * 0.05) * s);
        ctx.beginPath();
        for (let i = bucket; i < rainStreaks; i += 3) {
          const hx = hash01(i * 3 + 1);
          const hp = hash01(i * 5 + 2);
          const hs2 = hash01(i * 7 + 3);
          const hl = hash01(i * 11 + 4);
          const speed = 128 + hs2 * 86;
          const len = 4.2 + hl * 5.2;
          const spanY = 204;
          const y = (hp * spanY + t * speed) % spanY - 12;
          const x = ((hx * 400 - y * 0.27) % 400 + 400) % 400 - 36;
          ctx.moveTo(x * s, y * s);
          ctx.lineTo((x - len * 0.27) * s, (y + len) * s);
        }
        ctx.stroke();
      }
      ctx.restore();
      return { drawn, slot, imgW, imgH, x: 0, y: 0, w: W, h: H, rainStreaks, fogBands };
    }
    /** 타이틀 · 설정 공용 — 각진 청동 리벳 철판 프레임 */
    drawRivetPlate(ctx, x, y, w, h, s) {
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(x + 1.2 * s, y + 1.4 * s, w, h);
      const fg = ctx.createLinearGradient(0, y, 0, y + h);
      fg.addColorStop(0, "#8c6b3a");
      fg.addColorStop(0.18, "#6c5129");
      fg.addColorStop(0.55, "#4a3619");
      fg.addColorStop(0.86, "#33250f");
      fg.addColorStop(1, "#241a0b");
      ctx.fillStyle = fg;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = "rgba(218,174,100,0.85)";
      ctx.fillRect(x, y, w, Math.max(1, 0.36 * s));
      ctx.fillStyle = "rgba(162,124,66,0.72)";
      ctx.fillRect(x, y, Math.max(1, 0.32 * s), h);
      ctx.fillStyle = "rgba(16,11,5,0.86)";
      ctx.fillRect(x, y + h - Math.max(1, 0.36 * s), w, Math.max(1, 0.36 * s));
      ctx.fillRect(x + w - Math.max(1, 0.32 * s), y, Math.max(1, 0.32 * s), h);
      const pad = 2.4 * s;
      const ig = ctx.createLinearGradient(0, y + pad, 0, y + h - pad);
      ig.addColorStop(0, "#12141b");
      ig.addColorStop(0.5, "#0c0e14");
      ig.addColorStop(1, "#07090d");
      ctx.fillStyle = ig;
      ctx.fillRect(x + pad, y + pad, w - pad * 2, h - pad * 2);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(x + pad, y + pad, w - pad * 2, Math.max(1, 0.5 * s));
      const ip = pad + 1.5 * s;
      ctx.strokeStyle = "rgba(166,128,66,0.6)";
      ctx.lineWidth = Math.max(1, 0.24 * s);
      ctx.strokeRect(x + ip, y + ip, w - ip * 2, h - ip * 2);
      const bl = 5.2 * s;
      ctx.strokeStyle = "rgba(202,160,92,0.72)";
      ctx.lineWidth = Math.max(1, 0.32 * s);
      const bx0 = x + ip + 1.3 * s;
      const by0 = y + ip + 1.3 * s;
      const bx1 = x + w - ip - 1.3 * s;
      const by1 = y + h - ip - 1.3 * s;
      for (const [cx2, cy2, dx, dy] of [
        [bx0, by0, 1, 1],
        [bx1, by0, -1, 1],
        [bx0, by1, 1, -1],
        [bx1, by1, -1, -1]
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx2 + dx * bl, cy2);
        ctx.lineTo(cx2, cy2);
        ctx.lineTo(cx2, cy2 + dy * bl);
        ctx.stroke();
      }
      const cx = x + w / 2;
      const cy = y + h / 2;
      const ins = 1.5 * s;
      const rivets = [
        [x + ins, y + ins],
        [x + w - ins, y + ins],
        [x + ins, y + h - ins],
        [x + w - ins, y + h - ins],
        [cx, y + ins],
        [cx, y + h - ins],
        [x + ins, cy],
        [x + w - ins, cy]
      ];
      for (const [rx, ry] of rivets) {
        ctx.fillStyle = "#17100a";
        ctx.fillRect(rx - 1.45 * s, ry - 1.45 * s, 2.9 * s, 2.9 * s);
        ctx.fillStyle = "#a88048";
        ctx.fillRect(rx - 1.1 * s, ry - 1.1 * s, 2.2 * s, 2.2 * s);
        ctx.fillStyle = "#f2d69a";
        ctx.fillRect(rx - 1.1 * s, ry - 1.1 * s, 0.9 * s, 0.9 * s);
        ctx.fillStyle = "#3a2a12";
        ctx.fillRect(rx + 0.2 * s, ry + 0.2 * s, 0.9 * s, 0.9 * s);
      }
      ctx.fillStyle = "rgba(28,44,32,0.55)";
      for (const [ux, uy, uw] of [
        [x + 14 * s, y + 0.5 * s, 4 * s],
        [x + w - 30 * s, y + h - 1.1 * s, 5 * s],
        [x + 0.5 * s, y + 26 * s, 1.2 * s],
        [x + w - 1.5 * s, y + 40 * s, 1.2 * s]
      ]) {
        ctx.fillRect(ux, uy, uw, 0.6 * s);
      }
    }
    /** textAlign='center' 로 그린 텍스트의 실제 잉크 박스(검증용) */
    measureCenteredText(ctx, text, anchorX, baselineY, maxWidth) {
      const prevAlign = ctx.textAlign;
      ctx.textAlign = "center";
      const m = ctx.measureText(text);
      ctx.textAlign = prevAlign;
      const k = maxWidth && m.width > maxWidth ? maxWidth / m.width : 1;
      const left = anchorX - m.actualBoundingBoxLeft * k;
      const right = anchorX + m.actualBoundingBoxRight * k;
      const fm = /(\d+(?:\.\d+)?)px/.exec(ctx.font);
      return {
        text,
        anchorX,
        baselineY,
        left,
        right,
        top: baselineY - m.actualBoundingBoxAscent * k,
        bottom: baselineY + m.actualBoundingBoxDescent * k,
        width: right - left,
        centerX: (left + right) / 2,
        fontSize: fm ? parseFloat(fm[1]) : 0
      };
    }
    buildTitleLayout(ts, s, W, H, logo, rule, zoneTitle, englishSubtitle, subtitle, story, prompt, buttons, saveLine, hint, background) {
      const C = W / 2;
      const offsets = [
        Math.abs(rule.centerX - C),
        Math.abs(zoneTitle.centerX - C),
        Math.abs(subtitle.centerX - C)
      ];
      if (englishSubtitle) offsets.push(Math.abs(englishSubtitle.centerX - C));
      if (logo) offsets.push(Math.abs(logo.centerX - C));
      if (story) {
        offsets.push(Math.abs(story.box.centerX - C));
        offsets.push(Math.abs(story.quote.centerX - C));
        for (const ln of story.lines) offsets.push(Math.abs(ln.centerX - C));
      }
      if (prompt) offsets.push(Math.abs(prompt.centerX - C));
      const buttonRow = buttons.length ? {
        x0: Math.min(...buttons.map((b) => b.x)),
        x1: Math.max(...buttons.map((b) => b.x + b.w)),
        centerX: (Math.min(...buttons.map((b) => b.x)) + Math.max(...buttons.map((b) => b.x + b.w))) / 2
      } : null;
      if (buttonRow) offsets.push(Math.abs(buttonRow.centerX - C));
      if (saveLine) offsets.push(Math.abs(saveLine.centerX - C));
      if (hint) offsets.push(Math.abs(hint.centerX - C));
      const overlaps = [];
      if (story) {
        if (story.overflow) overlaps.push("story-overflow");
        const b = story.box;
        const inside = (m) => m.left >= b.x + 2 * s && m.right <= b.x + b.w - 2 * s && m.top >= b.y + 1 * s && m.bottom <= b.y + b.h - 1 * s;
        if (!inside(story.quote)) overlaps.push("story-quote-outside");
        for (let i = 0; i < story.lines.length; i++) {
          if (!inside(story.lines[i])) overlaps.push("story-line-" + i);
        }
        for (let i = 0; i < story.lines.length - 1; i++) {
          if (story.lines[i].bottom > story.lines[i + 1].top) overlaps.push("story-line-overlap-" + i);
        }
        if (story.quote.bottom > story.lines[0].top) overlaps.push("story-quote-body");
      }
      const bands = [];
      if (story) bands.push({ name: "storyBox", l: story.box.x, r: story.box.x + story.box.w, t: story.box.y, b: story.box.y + story.box.h });
      if (saveLine) bands.push({ name: "saveLine", l: saveLine.left - 2 * s, r: saveLine.right + 2 * s, t: saveLine.top - 1.6 * s, b: saveLine.bottom + 1.4 * s });
      if (prompt) bands.push({ name: "prompt", l: prompt.left - 4 * s, r: prompt.right + 4 * s, t: prompt.top - 2.2 * s, b: prompt.bottom + 2.4 * s });
      for (const b of buttons) bands.push({ name: "button:" + b.id, l: b.x, r: b.x + b.w, t: b.y, b: b.y + b.h });
      if (hint) bands.push({ name: "hint", l: hint.left - 2 * s, r: hint.right + 2 * s, t: hint.top - 1.4 * s, b: hint.bottom + 1.2 * s });
      for (let i = 0; i < bands.length; i++) {
        for (let j = i + 1; j < bands.length; j++) {
          const a = bands[i];
          const c = bands[j];
          if (a.l < c.r && a.r > c.l && a.t < c.b && a.b > c.t) overlaps.push(`${a.name} x ${c.name}`);
        }
      }
      for (let i = 0; i < buttons.length; i++) {
        for (let j = i + 1; j < buttons.length; j++) {
          const a = buttons[i];
          const c = buttons[j];
          if (a.x < c.x + c.w && a.x + a.w > c.x && a.y < c.y + c.h && a.y + a.h > c.y) overlaps.push(`button ${a.id} x ${c.id}`);
        }
        if (Math.abs(buttons[i].labelCenterX - buttons[i].centerX) > 2 * s) overlaps.push(`button-label-off:${buttons[i].id}`);
      }
      return {
        screen: ts.screen,
        scale: s,
        cssW: W,
        cssH: H,
        centerX: C,
        logo,
        rule,
        zoneTitle,
        englishSubtitle,
        subtitle,
        story,
        prompt,
        buttons,
        buttonRow,
        saveLine,
        hint,
        hero: null,
        background,
        overlaps,
        maxCenterOffset: offsets.reduce((a, b) => Math.max(a, b), 0)
      };
    }
    /** 설정 3행(BGM 음량 · 효과음 음량 · 화면 밝기) + 돌아가기 — topY 기준으로 그린다 */
    drawSettingsRows(ctx, cfg, selected, s, topY) {
      const W = 320 * s;
      const bw = 230 * s;
      const bx = W / 2 - bw / 2;
      const rows = [
        { label: "BGM \uC74C\uB7C9", value: cfg.bgm, dec: "setBgmDec", inc: "setBgmInc", fmt: `${Math.round(cfg.bgm * 100)}%` },
        { label: "\uD6A8\uACFC\uC74C \uC74C\uB7C9", value: cfg.se, dec: "setSeDec", inc: "setSeInc", fmt: `${Math.round(cfg.se * 100)}%` },
        { label: "\uD654\uBA74 \uBC1D\uAE30", value: (cfg.brightness - 0.6) / 0.8, dec: "setBrightDec", inc: "setBrightInc", fmt: `${Math.round(cfg.brightness * 100)}%` }
      ];
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const y = topY + i * 17 * s;
        const h = 14 * s;
        const iDec = this.menuSeq;
        const iInc = this.menuSeq + 1;
        const isSel = selected === iDec || selected === iInc;
        ctx.fillStyle = isSel ? "rgba(46,34,20,0.92)" : "rgba(14,12,14,0.86)";
        ctx.fillRect(bx, y, bw, h);
        ctx.strokeStyle = isSel ? GOLD_HI : "rgba(138,106,53,0.6)";
        ctx.lineWidth = Math.max(1, (isSel ? 0.42 : 0.26) * s);
        ctx.strokeRect(bx + 0.3 * s, y + 0.3 * s, bw - 0.6 * s, h - 0.6 * s);
        ctx.textAlign = "left";
        ctx.font = `600 ${4.1 * s}px ${SANS}`;
        ctx.fillStyle = isSel ? "#fff0d0" : CREAM;
        ctx.fillText(row.label, bx + 7 * s, y + 9 * s);
        const barX = bx + 96 * s;
        const barW = 56 * s;
        const v = Math.max(0, Math.min(1, row.value));
        ctx.fillStyle = "rgba(8,7,9,0.8)";
        ctx.fillRect(barX, y + 5.6 * s, barW, 3 * s);
        ctx.fillStyle = "rgba(214,165,87,0.9)";
        ctx.fillRect(barX, y + 5.6 * s, barW * v, 3 * s);
        ctx.strokeStyle = "rgba(138,106,53,0.7)";
        ctx.lineWidth = Math.max(1, 0.22 * s);
        ctx.strokeRect(barX + 0.2 * s, y + 5.6 * s, barW - 0.4 * s, 3 * s);
        ctx.textAlign = "center";
        ctx.font = `700 ${4.4 * s}px ${SANS}`;
        ctx.fillStyle = selected === iDec ? GOLD_HI : GOLD;
        ctx.fillText("\u25C0", bx + bw - 48 * s, y + 9 * s);
        ctx.fillStyle = isSel ? "#fff0d0" : CREAM;
        ctx.fillText(row.fmt, bx + bw - 28 * s, y + 9 * s);
        ctx.fillStyle = selected === iInc ? GOLD_HI : GOLD;
        ctx.fillText("\u25B6", bx + bw - 8 * s, y + 9 * s);
        ctx.textAlign = "left";
        this.pushMenuHit({ id: row.dec, row: iDec, x: bx + bw - 60 * s, y, w: 24 * s, h });
        this.pushMenuHit({ id: row.inc, row: iInc, x: bx + bw - 42 * s, y, w: 42 * s, h });
      }
      const by = topY + 56 * s;
      const bh = 12 * s;
      const bwx = 100 * s;
      const iBack = this.menuSeq;
      this.drawMenuButton(ctx, W / 2 - bwx / 2, by, bwx, bh, s, "\uB3CC\uC544\uAC00\uAE30", { selected: selected === iBack, fsUnits: 3.9 });
      this.pushMenuHit({ id: "menuBack", row: iBack, x: W / 2 - bwx / 2, y: by, w: bwx, h: bh });
    }
    /** 일시정지(Esc) · 기록(3슬롯) · 설정 메뉴 */
    drawPauseMenu(st, pm, s) {
      const ctx = this.ctx;
      const W = 320 * s;
      const H = 180 * s;
      this.menuSeq = 0;
      const texts = [];
      const origFillText = ctx.fillText;
      ctx.fillText = ((text, x, y, maxWidth) => {
        texts.push(String(text));
        if (maxWidth === void 0) return origFillText.call(ctx, text, x, y);
        return origFillText.call(ctx, text, x, y, maxWidth);
      });
      try {
        ctx.fillStyle = "rgba(4,5,9,0.74)";
        ctx.fillRect(0, 0, W, H);
        const px0 = 44 * s;
        const py0 = 18 * s;
        const pw = 232 * s;
        const ph = 144 * s;
        ctx.fillStyle = "rgba(12,10,13,0.96)";
        ctx.fillRect(px0, py0, pw, ph);
        this.drawOrnateFrame(ctx, px0, py0, pw, ph, s, "rgba(10,8,8,0.98)", "#8a6a35", GOLD, 0.8);
        ctx.textAlign = "center";
        hs(ctx);
        ctx.font = `700 ${2.9 * s}px ${SERIF}`;
        ctx.fillStyle = GOLD;
        ctx.fillText(`ORDEL, ${st.story.chapter === 2 ? "2\uC7A5 \uC7A0\uAE34 \uC885\uB8E8" : "1\uC7A5 \uC548\uAC1C \uAD11\uC7A5"}`, W / 2, py0 + 11 * s);
        ns(ctx);
        if (pm.screen === "root") {
          ctx.font = `800 ${8.2 * s}px ${SERIF}`;
          ctx.fillStyle = CREAM;
          ctx.fillText("\uC77C\uC2DC\uC815\uC9C0", W / 2, py0 + 25 * s);
          ctx.font = `500 ${3 * s}px ${SANS}`;
          ctx.fillStyle = "rgba(200,192,176,0.8)";
          ctx.fillText(`\uD604\uC7AC \uC704\uCE58, ${pm.zoneLabel}`, W / 2, py0 + 35 * s);
          ctx.textAlign = "left";
          const bw = 116 * s;
          const bh = 10.8 * s;
          const bx = W / 2 - bw / 2;
          const items = [
            { id: "pauseResume", label: "\uACC4\uC18D\uD558\uAE30" },
            { id: "pauseSave", label: "\uC800\uC7A5\uACFC \uBD88\uB7EC\uC624\uAE30" },
            { id: "pauseSettings", label: "\uC124\uC815" },
            { id: "pauseTitle", label: "\uD0C0\uC774\uD2C0\uB85C" }
          ];
          for (let i = 0; i < items.length; i++) {
            const by = (50 + i * 12.4) * s;
            const hi = this.menuSeq;
            this.drawMenuButton(ctx, bx, by, bw, bh, s, items[i].label, { selected: pm.selected === hi, fsUnits: 3.8 });
            this.pushMenuHit({ id: items[i].id, row: hi, x: bx, y: by, w: bw, h: bh });
          }
          const ps = st.story;
          const pclues = ps.chapter === 2 ? [ps.clues.D, ps.clues.E, ps.clues.F] : [ps.clues.A, ps.clues.B, ps.clues.C];
          const pclueN = pclues.filter(Boolean).length;
          const pkeyN = ps.chapter === 2 ? ps.keys.bellKeyBundle ? 1 : 0 : (ps.keys.rustyGuardKey ? 1 : 0) + (ps.keys.bellBarKey ? 1 : 0);
          const pkeyTotal = ps.chapter === 2 ? 1 : 2;
          const ptraceN = (ps.traces.clawMarks ? 1 : 0) + (ps.traces.dragTrail ? 1 : 0) + (ps.traces.tornLog ? 1 : 0) + (ps.traces.crushedHelmet ? 1 : 0);
          const pchoice = ps.ch1LedgerChoice === "close" ? "\uC7A5\uBD80\uB97C \uB36E\uC5C8\uB2E4" : ps.ch1LedgerChoice === "open" ? "\uC7A5\uBD80\uB97C \uD3BC\uCCE4\uB2E4" : "\uC7A5\uBD80 \uC120\uD0DD \uC5C6\uC74C";
          const clueList = pm.clues ?? [];
          ctx.textAlign = "center";
          ctx.font = `600 ${2.5 * s}px ${SANS}`;
          ctx.fillStyle = "rgba(214,165,87,0.88)";
          ctx.fillText(`\uAE30\uB85D \uC694\uC57D, \uB2E8\uC11C ${pclueN} / ${pclues.length}   \uC5F4\uC1E0 ${pkeyN} / ${pkeyTotal}   \uD754\uC801 ${ptraceN} / 4`, W / 2, py0 + 104.6 * s);
          let listBottom = py0 + 104.6 * s;
          if (clueList.length > 0) {
            const listX = px0 + 9 * s;
            const maxW = pw - 18 * s;
            let ly = py0 + 111 * s;
            for (const c of clueList) {
              ctx.textAlign = "left";
              ctx.font = `700 ${2.3 * s}px ${SANS}`;
              ctx.fillStyle = c.reversed ? "rgba(226,140,124,0.95)" : "rgba(214,165,87,0.95)";
              ctx.fillText(`${c.letter}  ${c.title}`, listX, ly);
              ly += 3.15 * s;
              ctx.font = `500 ${2.2 * s}px ${SANS}`;
              ctx.fillStyle = c.reversed ? "#ec9684" : "rgba(226,216,196,0.9)";
              const body = c.lines.join(" ");
              const wrapped = this.wrapText(ctx, body, `500 ${2.2 * s}px ${SANS}`, maxW).slice(0, 2);
              for (const ln of wrapped) {
                ctx.fillText(ln, listX, ly);
                ly += 2.95 * s;
              }
              ly += 0.9 * s;
            }
            listBottom = ly - 0.9 * s;
          }
          ctx.textAlign = "center";
          const afterList = Math.max(listBottom + 4.4 * s, py0 + 113.4 * s);
          ctx.font = `400 ${2.45 * s}px ${SANS}`;
          ctx.fillStyle = "rgba(190,180,162,0.74)";
          ctx.fillText(pchoice, W / 2, afterList);
          ctx.font = `400 ${2.5 * s}px ${SANS}`;
          ctx.fillStyle = "rgba(186,176,158,0.7)";
          ctx.fillText("\uC138\uC774\uBE0C \uC874\uC744 \uC9C0\uB098\uBA74 \uC790\uB3D9 \uC800\uC7A5 / \uC218\uB3D9 \uAE30\uB85D\uC740 3\uCE78", W / 2, afterList + 6.4 * s);
          ctx.fillStyle = "rgba(190,180,160,0.55)";
          ctx.fillText("\u2191\u2193 \uC120\uD0DD / Enter \uD655\uC778 / Esc \uACC4\uC18D\uD558\uAE30", W / 2, Math.min(py0 + 155.5 * s, afterList + 12.2 * s));
          ctx.textAlign = "left";
        } else if (pm.screen === "slots") {
          ctx.font = `800 ${6.4 * s}px ${SERIF}`;
          ctx.fillStyle = CREAM;
          ctx.fillText("\uAE30\uB85D", W / 2, py0 + 24 * s);
          ctx.textAlign = "left";
          for (let i = 0; i < 3; i++) {
            const slot = pm.slots[i];
            const ry = (42 + i * 29) * s;
            const rh = 26 * s;
            const rx = px0 + 8 * s;
            const rw = pw - 16 * s;
            ctx.fillStyle = "rgba(20,16,15,0.92)";
            ctx.fillRect(rx, ry, rw, rh);
            ctx.strokeStyle = "rgba(138,106,53,0.6)";
            ctx.lineWidth = Math.max(1, 0.28 * s);
            ctx.strokeRect(rx + 0.3 * s, ry + 0.3 * s, rw - 0.6 * s, rh - 0.6 * s);
            ctx.font = `700 ${3.8 * s}px ${SERIF}`;
            ctx.fillStyle = GOLD_HI;
            ctx.fillText(`\uAE30\uB85D ${i + 1}`, rx + 6 * s, ry + 8.6 * s);
            ctx.font = `500 ${2.9 * s}px ${SANS}`;
            ctx.fillStyle = slot ? CREAM : "rgba(160,152,138,0.6)";
            ctx.fillText(slot ? slot.summary : "\uBE48 \uAE30\uB85D", rx + 6 * s, ry + 14.6 * s, rw - 70 * s);
            ctx.font = `400 ${2.6 * s}px ${SANS}`;
            ctx.fillStyle = "rgba(200,192,176,0.65)";
            ctx.fillText(slot ? `${slot.time} \uC800\uC7A5` : "\uC544\uC9C1 \uC800\uC7A5\uD558\uC9C0 \uC54A\uC558\uB2E4", rx + 6 * s, ry + 20.6 * s);
            const sbw = 30 * s;
            const sbh = 11 * s;
            const sbx = rx + rw - 68 * s;
            const iSave = this.menuSeq;
            this.drawMenuButton(ctx, sbx, ry + 7.5 * s, sbw, sbh, s, "\uC800\uC7A5", { selected: pm.selected === iSave, fsUnits: 3.1 });
            this.pushMenuHit({ id: `slotSave${i + 1}`, row: iSave, x: sbx, y: ry + 7.5 * s, w: sbw, h: sbh });
            if (slot) {
              const iLoad = this.menuSeq;
              this.drawMenuButton(ctx, sbx + sbw + 3 * s, ry + 7.5 * s, sbw + 8 * s, sbh, s, "\uBD88\uB7EC\uC624\uAE30", {
                selected: pm.selected === iLoad,
                fsUnits: 2.9
              });
              this.pushMenuHit({ id: `slotLoad${i + 1}`, row: iLoad, x: sbx + sbw + 3 * s, y: ry + 7.5 * s, w: sbw + 8 * s, h: sbh });
            }
          }
          const bbw = 100 * s;
          const bbh = 12 * s;
          const bbx = W / 2 - bbw / 2;
          const bby = py0 + 128 * s;
          const iBack = this.menuSeq;
          this.drawMenuButton(ctx, bbx, bby, bbw, bbh, s, "\uB3CC\uC544\uAC00\uAE30", { selected: pm.selected === iBack, fsUnits: 3.8 });
          this.pushMenuHit({ id: "menuBack", row: iBack, x: bbx, y: bby, w: bbw, h: bbh });
        } else {
          ctx.font = `800 ${6.4 * s}px ${SERIF}`;
          ctx.fillStyle = CREAM;
          ctx.fillText("\uC124\uC815", W / 2, py0 + 24 * s);
          ctx.textAlign = "left";
          this.drawSettingsRows(ctx, pm.settings, pm.selected, s, py0 + 34 * s);
          ctx.textAlign = "center";
          ctx.font = `400 ${2.6 * s}px ${SANS}`;
          ctx.fillStyle = "rgba(190,180,160,0.55)";
          ctx.fillText("\u2190 \u2192 \uB85C \uC870\uC808 / Esc \uB4A4\uB85C", W / 2, py0 + 140 * s);
          ctx.textAlign = "left";
        }
        ctx.textAlign = "left";
      } finally {
        ctx.fillText = origFillText;
        this.pauseTexts = texts;
      }
    }
    drawDialogue(st, s) {
      const ctx = this.ctx;
      const dlg = st.dialogue;
      const node = dlg.node;
      if (!node) return;
      const H = 180 * s;
      const choices = dlg.options;
      const hasChoices = dlg.waitingChoice && choices.length > 0;
      const drawnTexts = [];
      const compact = !!st.compactMobile;
      const boxX = 42 * s;
      const boxW = 244 * s;
      const boxH = (compact ? 43 : 36) * s;
      const boxY = H - 4.5 * s - boxH;
      const bg = ctx.createLinearGradient(0, boxY, 0, boxY + boxH);
      bg.addColorStop(0, "rgba(18,14,14,0.93)");
      bg.addColorStop(0.5, "rgba(11,9,11,0.95)");
      bg.addColorStop(1, "rgba(6,5,8,0.96)");
      ctx.fillStyle = bg;
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.save();
      ctx.globalAlpha = 0.055;
      ctx.fillStyle = GOLD;
      for (let yy = boxY + 5 * s; yy < boxY + boxH - 3 * s; yy += 3 * s) {
        ctx.fillRect(boxX + 3 * s, Math.round(yy), boxW - 6 * s, Math.max(1, Math.round(0.4 * s)));
      }
      ctx.restore();
      this.drawPixelBrassFrame(ctx, boxX, boxY, boxW, boxH, s, { studs: true });
      const pf = 30 * s;
      const px0 = boxX + 4.5 * s;
      const py0 = boxY + (boxH - pf) / 2;
      ctx.fillStyle = "#09080b";
      ctx.fillRect(px0 - 1.5 * s, py0 - 1.5 * s, pf + 3 * s, pf + 3 * s);
      const pbg = ctx.createLinearGradient(0, py0, 0, py0 + pf);
      pbg.addColorStop(0, "rgba(46,34,26,0.95)");
      pbg.addColorStop(1, "rgba(20,15,13,0.97)");
      ctx.fillStyle = pbg;
      ctx.fillRect(px0, py0, pf, pf);
      const pKind = node.portrait;
      const inset = 2.2 * s;
      let portraitKey = pKind;
      if (pKind === "marta") {
        const stage = node.martaStage ?? node.setMartaStage ?? st.story.martaStage;
        const pKey = stage === "cracked" ? "portrait_marta_cracked" : stage === "fused" ? "portrait_marta_fused" : "portrait_marta_initial";
        portraitKey = pKey;
        if (!this.drawSlotPortrait(pKey, px0 + inset, py0 + inset, pf - inset * 2)) {
          portraitKey = `builtin_marta_${stage}`;
          this.drawPixelCanvas(this.martaPortraits[stage], px0 + inset, py0 + inset, pf - inset * 2);
        }
      } else if (pKind === "inspector") {
        const variant = st.story.cloakStage >= 6 ? "monster" : st.story.appearance.cloakTear >= 1 ? "damaged" : "ch1";
        const ok = this.drawSlotPortrait("portrait_inspector_hood", px0 + inset, py0 + inset, pf - inset * 2, {
          shade: variant === "monster" ? 0.42 : variant === "damaged" ? 0.14 : 0,
          tint: variant === "monster" ? "#4a2a3a" : void 0,
          tintAlpha: 0.35
        });
        if (!ok) {
          portraitKey = `builtin_inspector_${variant}`;
          this.drawPixelCanvas(this.inspectorPortraits[variant], px0 + inset, py0 + inset, pf - inset * 2);
        }
      } else if (pKind === "thomas" || pKind === "agnes") {
        const pKey = pKind === "thomas" ? "portrait_thomas" : "portrait_agnes";
        portraitKey = pKey;
        if (!this.drawSlotPortrait(pKey, px0 + inset, py0 + inset, pf - inset * 2)) {
          portraitKey = `silhouette_${pKind}`;
          this.drawSilhouettePortrait(px0 + inset, py0 + inset, pf - inset * 2, pKind);
        }
      } else {
        portraitKey = "none";
      }
      this.drawPixelBrassFrame(ctx, px0 - 1.5 * s, py0 - 1.5 * s, pf + 3 * s, pf + 3 * s, s, { studs: true, thin: true });
      const badgeFs = (compact ? 5.1 : 4.5) * s;
      const badgeFont = `700 ${badgeFs}px ${SANS}`;
      ctx.font = badgeFont;
      const nameW = Math.max(26 * s, ctx.measureText(node.speaker).width + 11 * s);
      const badgeH = 8.4 * s;
      const badgeX = px0 + pf + 4.6 * s;
      const badgeY = boxY - badgeH * 0.56;
      this.drawNameBadge(ctx, badgeX, badgeY, nameW, badgeH, s, node.speaker, pKind);
      drawnTexts.push(node.speaker);
      const textX = px0 + pf + 4.6 * s;
      const textMaxW = boxX + boxW - 5.5 * s - textX;
      const bodyFs = (compact ? 6.2 : 5.3) * s;
      const lineH = (compact ? 8.8 : 7.7) * s;
      const bodyFont = `500 ${bodyFs}px ${SANS}`;
      const fullLines = this.wrapText(ctx, dlg.currentLine, bodyFont, textMaxW);
      const visibleChars = Math.floor(dlg.typed);
      let remaining = visibleChars;
      const shownLines = [];
      for (const ln of fullLines) {
        if (remaining <= 0) break;
        shownLines.push(ln.slice(0, remaining));
        remaining -= ln.length;
      }
      const maxLines = Math.max(1, Math.floor((boxH - (compact ? 12.5 : 11) * s) / lineH));
      const totalLines = Math.min(fullLines.length, maxLines);
      const areaTop = boxY + (compact ? 6.2 : 5.2) * s;
      const areaH = boxH - (compact ? 12.4 : 10.4) * s;
      const baseY = areaTop + Math.max(0, (areaH - totalLines * lineH) / 2) + bodyFs * 0.84;
      ctx.font = bodyFont;
      hs(ctx);
      const reversedLine = dlg.resolvedReversedLineIndices.includes(dlg.lineIndex);
      ctx.fillStyle = "rgba(0,0,0,0.68)";
      for (let i = 0; i < Math.min(shownLines.length, maxLines); i++) {
        ctx.fillText(shownLines[i], textX + 0.6 * s, baseY + i * lineH + 0.7 * s);
      }
      ctx.fillStyle = reversedLine ? "#ec9684" : CREAM;
      for (let i = 0; i < Math.min(shownLines.length, maxLines); i++) {
        ctx.fillText(shownLines[i], textX, baseY + i * lineH);
        drawnTexts.push(shownLines[i]);
      }
      ns(ctx);
      ctx.font = `700 ${3 * s}px ${SANS}`;
      ctx.fillStyle = "rgba(214,170,92,0.72)";
      ctx.textAlign = "right";
      ctx.fillText(`${dlg.lineIndex + 1}/${dlg.resolvedLines.length}`, boxX + boxW - 4.6 * s, boxY + 6.2 * s);
      ctx.textAlign = "left";
      if (!dlg.waitingChoice) {
        const bob = dlg.isLineComplete ? Math.round(Math.sin(st.time * 6) * 0.8) * s : 0;
        const ax = Math.round(boxX + boxW / 2);
        const ay = Math.round(boxY + boxH - 4.8 * s) + bob;
        ctx.globalAlpha = dlg.isLineComplete ? 0.98 : 0.32;
        const c = dlg.isLineComplete ? GOLD_HI : "#cfc3ad";
        px(ctx, ax - 3 * s, ay - 1.4 * s, 6 * s, 1.1 * s, c);
        px(ctx, ax - 2.2 * s, ay - 0.3 * s, 4.4 * s, 1.1 * s, c);
        px(ctx, ax - 1.2 * s, ay + 0.8 * s, 2.4 * s, 1.1 * s, c);
        ctx.globalAlpha = 1;
      }
      this.hitboxes.push({ id: "advance", x: boxX, y: boxY, w: boxW, h: boxH });
      let choiceMetric = null;
      if (hasChoices) {
        const baseFs = (compact ? 5.2 : 4.5) * s;
        const selWeight = 700;
        const measureWidest = (fontPx) => {
          ctx.font = `${selWeight} ${fontPx}px ${SANS}`;
          let mx = 0;
          for (const c of choices) mx = Math.max(mx, ctx.measureText(c.label).width);
          return mx;
        };
        let optFont = baseFs;
        let widest = measureWidest(optFont);
        const gutter = 8.6 * s;
        const padL = 3.2 * s;
        const padR = 3.4 * s;
        const maxPanelW = 208 * s;
        while (gutter + widest + padL + padR > maxPanelW && optFont > 3.5 * s) {
          optFont -= 0.15 * s;
          widest = measureWidest(optFont);
        }
        const choiceW = Math.min(maxPanelW, Math.max(86 * s, gutter + widest + padL + padR));
        const rowH = (compact ? 12.8 : 11.4) * s;
        const rowGap = 1.3 * s;
        const pad = (compact ? 4 : 3.6) * s;
        const chBoxH = pad * 2 + choices.length * rowH + (choices.length - 1) * rowGap;
        const chBoxX = boxX + boxW - choiceW;
        const chBoxY = Math.max(2 * s, boxY - 3.2 * s - chBoxH);
        const chBg = ctx.createLinearGradient(0, chBoxY, 0, chBoxY + chBoxH);
        chBg.addColorStop(0, "rgba(46,33,22,0.95)");
        chBg.addColorStop(0.5, "rgba(28,20,15,0.96)");
        chBg.addColorStop(1, "rgba(14,10,9,0.97)");
        ctx.fillStyle = chBg;
        ctx.fillRect(chBoxX, chBoxY, choiceW, chBoxH);
        this.drawPixelBrassFrame(ctx, chBoxX, chBoxY, choiceW, chBoxH, s, { studs: true });
        const sel = clamp2(st.choiceIndex, 0, choices.length - 1);
        const cursorBob = Math.round(Math.sin(st.time * 8) * 0.45) * s;
        let truncated = 0;
        for (let i = 0; i < choices.length; i++) {
          const rx = chBoxX + 3.2 * s;
          const ry = chBoxY + pad + i * (rowH + rowGap);
          const rw = choiceW - 6.4 * s;
          const isSel = i === sel;
          ctx.fillStyle = isSel ? "rgba(114,78,40,0.96)" : "rgba(20,15,12,0.62)";
          ctx.fillRect(rx, ry, rw, rowH);
          if (isSel) {
            ctx.fillStyle = "rgba(255,238,198,0.16)";
            ctx.fillRect(rx + 1 * s, ry + 1 * s, rw - 2 * s, 1 * s);
            ctx.fillStyle = "#f6e6be";
            ctx.fillRect(rx, ry, rw, 0.75 * s);
            ctx.fillRect(rx, ry + rowH - 0.75 * s, rw, 0.75 * s);
            ctx.fillRect(rx, ry, 0.75 * s, rowH);
            ctx.fillRect(rx + rw - 0.75 * s, ry, 0.75 * s, rowH);
            ctx.fillStyle = "rgba(92,61,27,0.95)";
            ctx.fillRect(rx + 1.3 * s, ry + 1.3 * s, rw - 2.6 * s, 0.4 * s);
            ctx.fillRect(rx + 1.3 * s, ry + rowH - 1.7 * s, rw - 2.6 * s, 0.4 * s);
          } else {
            ctx.fillStyle = "rgba(138,106,53,0.34)";
            ctx.fillRect(rx, ry, rw, 0.35 * s);
            ctx.fillRect(rx, ry + rowH - 0.35 * s, rw, 0.35 * s);
            ctx.fillRect(rx, ry, 0.35 * s, rowH);
            ctx.fillRect(rx + rw - 0.35 * s, ry, 0.35 * s, rowH);
          }
          const cy0 = Math.round(ry + rowH / 2);
          if (isSel) {
            const cx0 = Math.round(rx + 2.6 * s + cursorBob);
            px(ctx, cx0, cy0 - 2.4 * s, 1.2 * s, 4.8 * s, GOLD_HI);
            px(ctx, cx0 + 1.2 * s, cy0 - 1.8 * s, 1.2 * s, 3.6 * s, GOLD_HI);
            px(ctx, cx0 + 2.4 * s, cy0 - 1.2 * s, 1.2 * s, 2.4 * s, GOLD_HI);
            px(ctx, cx0 + 3.6 * s, cy0 - 0.6 * s, 1.2 * s, 1.2 * s, "#fff4d0");
          } else {
            px(ctx, Math.round(rx + 4.2 * s), cy0, 1.2 * s, 1.2 * s, "rgba(214,165,87,0.45)");
          }
          const label = choices[i].label;
          const textStart = rx + gutter;
          const weight = isSel ? selWeight : 500;
          ctx.font = `${weight} ${optFont}px ${SANS}`;
          if (ctx.measureText(label).width > rw - gutter - padR + 0.5) truncated++;
          ctx.textAlign = "left";
          hs(ctx);
          if (isSel) {
            ctx.fillStyle = "rgba(0,0,0,0.55)";
            ctx.fillText(label, textStart + 0.5 * s, ry + rowH / 2 + optFont * 0.36 + 0.6 * s);
          }
          ctx.fillStyle = isSel ? "#fff7e2" : "#d6cab2";
          ctx.fillText(label, textStart, ry + rowH / 2 + optFont * 0.36);
          ns(ctx);
          drawnTexts.push(label);
          this.hitboxes.push({ id: "choice", index: i, x: rx, y: ry, w: rw, h: rowH });
        }
        choiceMetric = {
          boxX: chBoxX,
          boxY: chBoxY,
          boxW: choiceW,
          boxH: chBoxH,
          rowH,
          pad,
          cursor: "\u25B8",
          selected: sel,
          labels: choices.map((c) => c.label),
          truncated,
          fontPx: optFont,
          gutter,
          minSidePad: 3.2 * s
        };
      }
      this.dialogueMetrics = {
        box: { x: boxX, y: boxY, w: boxW, h: boxH },
        portrait: {
          x: px0,
          y: py0,
          w: pf,
          h: pf,
          key: portraitKey,
          aligned: Math.abs(py0 + pf / 2 - (boxY + boxH / 2)) < 0.51 * s && Math.abs(px0 - (boxX + 4.5 * s)) < 0.51 * s
        },
        nameBadge: { x: badgeX, y: badgeY, w: nameW, h: badgeH, text: node.speaker, font: badgeFont },
        body: {
          font: bodyFont,
          sizePx: bodyFs,
          lines: fullLines.length,
          maxLines,
          overflow: fullLines.length > maxLines
        },
        choices: choiceMetric,
        fonts: { body: SANS, badge: SANS, choice: SANS }
      };
      this.dialogueTexts = drawnTexts;
    }
    /** 각진 황동 이중 테두리 — 픽셀 스트립 + 모서리 청동 못(대화창·초상 프레임·선택지 박스 공통) */
    drawPixelBrassFrame(ctx, x, y, w, h, s, opts = {}) {
      const k = opts.thin ? 0.75 : 1;
      ctx.fillStyle = "rgba(10,7,5,0.96)";
      ctx.fillRect(x, y, w, 1 * s * k);
      ctx.fillRect(x, y + h - 1 * s * k, w, 1 * s * k);
      ctx.fillRect(x, y, 1 * s * k, h);
      ctx.fillRect(x + w - 1 * s * k, y, 1 * s * k, h);
      const inset = 1 * s * k;
      const lw = 0.75 * s * k;
      ctx.fillStyle = "#c9964e";
      ctx.fillRect(x + inset, y + inset, w - inset * 2, lw);
      ctx.fillRect(x + inset, y + h - inset - lw, w - inset * 2, lw);
      ctx.fillRect(x + inset, y + inset, lw, h - inset * 2);
      ctx.fillRect(x + w - inset - lw, y + inset, lw, h - inset * 2);
      const i2 = inset + 1.5 * s * k;
      const g2 = 0.55 * s * k;
      ctx.fillStyle = "rgba(52,33,15,0.95)";
      ctx.fillRect(x + i2, y + i2, w - i2 * 2, g2);
      ctx.fillRect(x + i2, y + h - i2 - g2, w - i2 * 2, g2);
      ctx.fillRect(x + i2, y + i2, g2, h - i2 * 2);
      ctx.fillRect(x + w - i2 - g2, y + i2, g2, h - i2 * 2);
      const i3 = i2 + 1.4 * s * k;
      const g3 = 0.45 * s * k;
      ctx.fillStyle = "rgba(240,205,138,0.62)";
      ctx.fillRect(x + i3, y + i3, w - i3 * 2, g3);
      ctx.fillRect(x + i3, y + h - i3 - g3, w - i3 * 2, g3);
      ctx.fillRect(x + i3, y + i3, g3, h - i3 * 2);
      ctx.fillRect(x + w - i3 - g3, y + i3, g3, h - i3 * 2);
      if (opts.studs !== false) {
        const b = (opts.thin ? 2.1 : 2.7) * s;
        for (const [cx, cy] of [
          [x, y],
          [x + w - b, y],
          [x, y + h - b],
          [x + w - b, y + h - b]
        ]) {
          ctx.fillStyle = "#0b0705";
          ctx.fillRect(cx, cy, b, b);
          ctx.fillStyle = "#e8c27a";
          ctx.fillRect(cx + 0.5 * s, cy + 0.5 * s, b - 1 * s, b - 1 * s);
          ctx.fillStyle = "#5c3d1b";
          ctx.fillRect(cx + b * 0.32, cy + b * 0.32, b * 0.36, b * 0.36);
          ctx.fillStyle = "#f8e6b8";
          ctx.fillRect(cx + b * 0.34, cy + b * 0.34, b * 0.22, b * 0.22);
        }
      }
    }
    /** 화자 이름표 배지 — 각진 모따기 황동 명판. 화자별 좌우 인장 색이 살짝 다르다 */
    drawNameBadge(ctx, x, y, w, h, s, text, kind) {
      const cut = 1.6 * s;
      const accent = kind === "thomas" ? "#c4574a" : kind === "agnes" ? "#b7a98f" : kind === "marta" ? "#e8c9a0" : GOLD_HI;
      ctx.fillStyle = "#0a0705";
      ctx.fillRect(x + cut, y, w - cut * 2, h);
      ctx.fillRect(x, y + cut, w, h - cut * 2);
      ctx.fillStyle = "#241a11";
      ctx.fillRect(x + cut, y + 0.9 * s, w - cut * 2, h - 1.8 * s);
      ctx.fillRect(x + 1.4 * s, y + cut, w - 2.8 * s, h - cut * 2);
      ctx.fillStyle = "#c9964e";
      ctx.fillRect(x + cut, y + 0.9 * s, w - cut * 2, 0.7 * s);
      ctx.fillRect(x + cut, y + h - 1.6 * s, w - cut * 2, 0.7 * s);
      ctx.fillRect(x + 1.4 * s, y + cut, 0.7 * s, h - cut * 2);
      ctx.fillRect(x + w - 2.1 * s, y + cut, 0.7 * s, h - cut * 2);
      ctx.fillStyle = "#c9964e";
      ctx.fillRect(x + 1.2 * s, y + cut - 0.8 * s, 1.4 * s, 0.7 * s);
      ctx.fillRect(x + w - 2.6 * s, y + cut - 0.8 * s, 1.4 * s, 0.7 * s);
      ctx.fillRect(x + 1.2 * s, y + h - cut + 0.1 * s, 1.4 * s, 0.7 * s);
      ctx.fillRect(x + w - 2.6 * s, y + h - cut + 0.1 * s, 1.4 * s, 0.7 * s);
      ctx.fillStyle = "rgba(240,205,138,0.55)";
      ctx.fillRect(x + cut + 1 * s, y + 2.5 * s, w - cut * 2 - 2 * s, 0.4 * s);
      ctx.fillStyle = accent;
      ctx.fillRect(x + cut - 0.6 * s, y + h / 2 - 1.1 * s, 1.6 * s, 2.2 * s);
      ctx.fillRect(x + w - cut - 1 * s, y + h / 2 - 1.1 * s, 1.6 * s, 2.2 * s);
      ctx.font = `700 ${4.5 * s}px ${SANS}`;
      ctx.textAlign = "center";
      hs(ctx);
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.fillText(text, x + w / 2 + 0.5 * s, y + h / 2 + 2.05 * s);
      ctx.fillStyle = "#f8e6b8";
      ctx.fillText(text, x + w / 2, y + h / 2 + 1.6 * s);
      ns(ctx);
      ctx.textAlign = "left";
    }
    /** 초상화 슬롯이 없을 때의 깔끔한 실루엣 프레임(토마스=붉은 붕대 띠 / 아그네스=베일 윤곽) */
    drawSilhouettePortrait(x, y, size, kind) {
      const ctx = this.ctx;
      const bg = ctx.createLinearGradient(0, y, 0, y + size);
      if (kind === "thomas") {
        bg.addColorStop(0, "#2a1c16");
        bg.addColorStop(1, "#120c0b");
      } else {
        bg.addColorStop(0, "#1f1c1a");
        bg.addColorStop(1, "#0d0b0c");
      }
      ctx.fillStyle = bg;
      ctx.fillRect(x, y, size, size);
      ctx.fillStyle = "rgba(8,6,8,0.92)";
      ctx.beginPath();
      ctx.ellipse(x + size * 0.5, y + size * 0.74, size * 0.42, size * 0.3, 0, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x + size * 0.5, y + size * 0.42, size * 0.22, size * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      if (kind === "thomas") {
        ctx.fillStyle = "rgba(168,62,48,0.82)";
        ctx.fillRect(x + size * 0.28, y + size * 0.34, size * 0.44, size * 0.06);
      } else {
        ctx.strokeStyle = "rgba(196,176,144,0.5)";
        ctx.lineWidth = Math.max(1, size * 0.04);
        ctx.beginPath();
        ctx.ellipse(x + size * 0.5, y + size * 0.42, size * 0.26, size * 0.3, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(214,165,87,0.6)";
      ctx.fillRect(x + size * 0.3, y + size * 0.9, size * 0.4, Math.max(1, size * 0.025));
    }
    drawOrnateFrame(ctx, x, y, w, h, s, outer, mid, inner, lw) {
      ctx.strokeStyle = outer;
      ctx.lineWidth = lw * s;
      ctx.strokeRect(x + lw * s / 2, y + lw * s / 2, w - lw * s, h - lw * s);
      ctx.strokeStyle = mid;
      ctx.lineWidth = 0.55 * s;
      ctx.strokeRect(x + 1.4 * s, y + 1.4 * s, w - 2.8 * s, h - 2.8 * s);
      ctx.strokeStyle = inner;
      ctx.lineWidth = 0.32 * s;
      ctx.globalAlpha = 0.55;
      ctx.strokeRect(x + 2.3 * s, y + 2.3 * s, w - 4.6 * s, h - 4.6 * s);
      ctx.globalAlpha = 1;
      const c = 3.4 * s;
      for (const [cx, cy, dx, dy] of [
        [x + 0.8 * s, y + 0.8 * s, 1, 1],
        [x + w - 0.8 * s, y + 0.8 * s, -1, 1],
        [x + 0.8 * s, y + h - 0.8 * s, 1, -1],
        [x + w - 0.8 * s, y + h - 0.8 * s, -1, -1]
      ]) {
        px(ctx, dx > 0 ? cx : cx - c, cy, c, 0.7 * s, GOLD_HI);
        px(ctx, cx - (dx > 0 ? 0 : 0.7 * s), dy > 0 ? cy : cy - c, 0.7 * s, c, GOLD_HI);
      }
    }
    drawPixelCanvas(img, x, y, size) {
      const ctx = this.ctx;
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = false;
      const ratio = img.height / img.width;
      ctx.drawImage(img, Math.round(x), Math.round(y), Math.round(size), Math.round(size * ratio));
      ctx.imageSmoothingEnabled = prev;
    }
    /** 정사각 초상화 PNG 슬롯을 (x,y,size) 에 고해상도로 그린다. 슬롯이 없으면 false(내장 픽셀 폴백). */
    drawSlotPortrait(key, x, y, size, opts = {}) {
      if (!this.assets || !this.assets.has(key)) return false;
      const img = this.assets.image(key);
      if (!img) return false;
      const ctx = this.ctx;
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      const s = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - s) / 2;
      const sy = (img.naturalHeight - s) / 2;
      ctx.drawImage(img, sx, sy, s, s, Math.round(x), Math.round(y), Math.round(size), Math.round(size));
      if (opts.tint || (opts.shade ?? 0) > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(Math.round(x), Math.round(y), Math.round(size), Math.round(size));
        ctx.clip();
        if (opts.tint) {
          ctx.globalAlpha = Math.min(1, opts.tintAlpha ?? 1);
          ctx.fillStyle = opts.tint;
          ctx.fillRect(Math.round(x), Math.round(y), Math.round(size), Math.round(size));
        }
        if (opts.shade && opts.shade > 0) {
          ctx.globalAlpha = Math.min(1, opts.shade);
          ctx.fillStyle = "#05060b";
          ctx.fillRect(Math.round(x), Math.round(y), Math.round(size), Math.round(size));
        }
        ctx.restore();
      }
      ctx.imageSmoothingEnabled = prev;
      return true;
    }
    /**
     * 세로로 긴 전신 초상 PNG 슬롯을 원본 비율 그대로(정사각 크롭 없이) 지정한 높이로 그린다.
     *  - anchorX: align='right'면 오른쪽 끝 x, 'center'명 가로 중심
     *  - fadeStart 비율 아래는 destination-out 그라데이션 마스크로 부드럽게 페이드(하단 잘림 방지)
     *  - 실제로 그린 사각형·원본 전체 사용 여부·보이는 머리/발끝 y 를 되돌려 준다(검증용)
     */
    drawSlotPortraitFull(key, anchorX, bottom, height, opts = {}) {
      if (!this.assets || !this.assets.has(key)) return null;
      const img = this.assets.image(key);
      if (!img || img.naturalWidth <= 0 || img.naturalHeight <= 0) return null;
      const ctx = this.ctx;
      const w = height * img.naturalWidth / img.naturalHeight;
      const h = height;
      const x = opts.align === "right" ? anchorX - w : anchorX - w / 2;
      const y = bottom - h;
      const fadeStart = clamp2(opts.fadeStart ?? 0.9, 0, 1);
      const minAlpha = clamp2(opts.minAlpha ?? 0, 0, 1);
      const dpr = Math.max(1, this.dpr);
      const cw = Math.max(1, Math.round(w * dpr));
      const ch = Math.max(1, Math.round(h * dpr));
      const cacheKey = `${key}|${cw}x${ch}|${fadeStart}|${minAlpha}`;
      let entry = this.maskedPortraitCache.get(cacheKey);
      if (!entry) {
        const cv = makeCanvas(cw, ch);
        const c = cv.getContext("2d");
        c.imageSmoothingEnabled = true;
        c.imageSmoothingQuality = "high";
        c.drawImage(img, 0, 0, cw, ch);
        if (fadeStart < 1) {
          const fy = Math.floor(ch * fadeStart);
          const g = c.createLinearGradient(0, fy, 0, ch);
          g.addColorStop(0, "rgba(0,0,0,0)");
          g.addColorStop(1, `rgba(0,0,0,${(1 - minAlpha).toFixed(3)})`);
          c.globalCompositeOperation = "destination-out";
          c.fillStyle = g;
          c.fillRect(0, fy, cw, ch - fy);
          c.globalCompositeOperation = "source-over";
        }
        let visTop = 0;
        let visBottom = ch - 1;
        try {
          const data = c.getImageData(0, 0, cw, ch).data;
          let top = -1;
          let bot = -1;
          for (let row = 0; row < ch; row++) {
            const base = row * cw * 4;
            let any = false;
            for (let col = 0; col < cw; col++) {
              if (data[base + col * 4 + 3] > 12) {
                any = true;
                break;
              }
            }
            if (any) {
              if (top < 0) top = row;
              bot = row;
            }
          }
          if (top >= 0) {
            visTop = top;
            visBottom = bot;
          }
        } catch {
        }
        entry = { canvas: cv, cw, ch, visTop, visBottom };
        this.maskedPortraitCache.set(cacheKey, entry);
      }
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(entry.canvas, Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      ctx.imageSmoothingEnabled = prev;
      return {
        drawn: true,
        x,
        y,
        w,
        h,
        srcX: 0,
        srcY: 0,
        srcW: img.naturalWidth,
        srcH: img.naturalHeight,
        imgW: img.naturalWidth,
        imgH: img.naturalHeight,
        fadeStartY: y + h * fadeStart,
        fadeEndY: y + h,
        visibleTopY: y + entry.visTop / entry.ch * h,
        visibleBottomY: y + (entry.visBottom + 1) / entry.ch * h
      };
    }
    /** 캐릭터 PNG 스프라이트를 (cx 중심, bottom 기준) 높이 h 로 그린다. 없으면 false. */
    drawSlotSprite(key, cx, bottom, h, shade = 0) {
      if (!this.assets || !this.assets.has(key)) return false;
      const img = this.assets.image(key);
      if (!img) return false;
      const w = h * img.naturalWidth / img.naturalHeight;
      const ctx = this.ctx;
      const prev = ctx.imageSmoothingEnabled;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, Math.round(cx - w / 2), Math.round(bottom - h), Math.round(w), Math.round(h));
      if (shade > 0) {
        ctx.globalAlpha = shade;
        ctx.fillStyle = "#05060b";
        ctx.fillRect(Math.round(cx - w / 2), Math.round(bottom - h), Math.round(w), Math.round(h));
        ctx.globalAlpha = 1;
      }
      ctx.imageSmoothingEnabled = prev;
      return true;
    }
    wrapText(ctx, text, font, maxWidth) {
      ctx.font = font;
      if (ctx.measureText(text).width <= maxWidth) return [text];
      const lines = [];
      let cur = "";
      let i = 0;
      const isWordChar = (ch) => /[A-Za-z0-9_.+\-']/.test(ch);
      while (i < text.length) {
        const ch = text[i];
        if (ch === "\n") {
          lines.push(cur);
          cur = "";
          i += 1;
          continue;
        }
        let token = ch;
        if (isWordChar(ch)) {
          let j = i + 1;
          while (j < text.length && isWordChar(text[j])) j += 1;
          token = text.slice(i, j);
          i = j;
        } else {
          i += 1;
        }
        if (cur.length > 0 && ctx.measureText(cur + token).width > maxWidth) {
          lines.push(cur);
          cur = token === " " ? "" : token;
        } else {
          cur += token;
        }
      }
      if (cur.length > 0) lines.push(cur);
      return lines;
    }
    /**
     * 단어(공백) 단위로 먼저 줄을 나누고, 한 단어가 폭을 넘으면 글자 단위로 나눈다. 설명문·카드용.
     * maxLines > 0 이고 줄이 넘치면 마지막 줄 끝에 '…' 말줄임을 붙여 폭 안에 맞춘다.
     */
    wrapTextWords(ctx, text, font, maxWidth, maxLines = 0) {
      ctx.font = font;
      const lines = [];
      const paragraphs = text.split("\n");
      for (const para of paragraphs) {
        const words = para.split(" ").filter((w) => w.length > 0);
        let cur = "";
        for (const w of words) {
          const test = cur ? `${cur} ${w}` : w;
          if (ctx.measureText(test).width <= maxWidth) {
            cur = test;
            continue;
          }
          if (cur) {
            lines.push(cur);
            cur = "";
          }
          if (ctx.measureText(w).width <= maxWidth) {
            cur = w;
            continue;
          }
          let chunk = "";
          for (const ch of w) {
            if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          cur = chunk;
        }
        if (cur) lines.push(cur);
      }
      if (lines.length === 0) return [""];
      if (maxLines > 0 && lines.length > maxLines) {
        const kept = lines.slice(0, maxLines);
        let last = kept[maxLines - 1];
        while (last.length > 0 && ctx.measureText(last + "...").width > maxWidth) last = last.slice(0, -1);
        kept[maxLines - 1] = `${last.trimEnd()}...`;
        return kept;
      }
      return lines;
    }
    /* ─────────────────────────── 마감 화면 ─────────────────────────── */
    drawSettlement(st, s) {
      const ctx = this.ctx;
      const summary = st.settlement;
      const story = st.story;
      const W = 320 * s;
      const H = 180 * s;
      let devMetrics = null;
      const texts = [];
      const origFillText = ctx.fillText;
      ctx.fillText = ((text, x, y, maxWidth) => {
        texts.push(String(text));
        if (maxWidth === void 0) return origFillText.call(ctx, text, x, y);
        return origFillText.call(ctx, text, x, y, maxWidth);
      });
      if (story.chapter === 2) {
        try {
          if (!st.devSpoilers) this.drawCh2SettlementClean(st, s, texts);
          else this.drawCh2SettlementDev(st, s, texts);
        } finally {
          ctx.fillText = origFillText;
        }
        return;
      }
      if (!st.devSpoilers) {
        try {
          this.drawSettlementClean(st, s, texts);
        } finally {
          ctx.fillText = origFillText;
        }
        return;
      }
      ctx.fillStyle = "rgba(6,6,10,0.93)";
      ctx.fillRect(0, 0, W, H);
      const vg = ctx.createRadialGradient(W / 2, H / 2, 30 * s, W / 2, H / 2, 190 * s);
      vg.addColorStop(0, "rgba(46,34,26,0.35)");
      vg.addColorStop(0.65, "rgba(16,12,12,0.1)");
      vg.addColorStop(1, "rgba(2,2,4,0.8)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 5; i++) {
        const cx = (st.time * 4 + i * 83) % 340 * s;
        ctx.fillStyle = "rgba(120,130,150,0.035)";
        ctx.fillRect(cx - 50 * s, (30 + i * 30) * s, 100 * s, 22 * s);
      }
      const fx = 6 * s;
      const fy = 4.5 * s;
      const fw = 308 * s;
      const fh = 171 * s;
      ctx.fillStyle = "rgba(15,13,15,0.72)";
      ctx.fillRect(fx, fy, fw, fh);
      this.drawOrnateFrame(ctx, fx, fy, fw, fh, s, "rgba(12,9,8,0.95)", "#8a6a35", GOLD, 0.8);
      ctx.textAlign = "left";
      hs(ctx);
      ctx.font = `700 ${3.4 * s}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      ctx.fillText("ORDEL, CHAPTER 1, DEV LEDGER", 13 * s, 11.2 * s);
      ctx.font = `700 ${6.2 * s}px ${SERIF}`;
      ctx.fillStyle = CREAM;
      ctx.fillText("1\uC7A5 \uC548\uAC1C \uAD11\uC7A5, \uAE30\uB85D \uD655\uC815", 13 * s, 19.4 * s);
      ns(ctx);
      ctx.strokeStyle = "rgba(138,106,53,0.7)";
      ctx.lineWidth = Math.max(1, 0.3 * s);
      ctx.beginPath();
      ctx.moveTo(13 * s, 22 * s);
      ctx.lineTo(307 * s, 22 * s);
      ctx.stroke();
      ctx.strokeStyle = "rgba(138,106,53,0.28)";
      ctx.lineWidth = Math.max(1, 0.25 * s);
      for (const vx of [106, 208]) {
        ctx.beginPath();
        ctx.moveTo(vx * s, 25 * s);
        ctx.lineTo(vx * s, 121 * s);
        ctx.stroke();
      }
      this.sectionTitle("\uAE30\uB85D \uD68C\uC218\uC728", 12, 29, s);
      const rows = [
        { label: "\uB2E8\uC11C A, \uBD09\uC1C4 \uBA85\uB839\uC11C", ok: story.clues.A },
        { label: "\uB2E8\uC11C B, \uD54F\uBE5B \uC218\uB808 \uC7A5\uBD80", ok: story.clues.B },
        { label: "\uB2E8\uC11C C, \uC57D\uC81C\uC18C \uCC98\uBC29\uC804", ok: story.clues.C },
        { label: "\uC5F4\uC1E0 1, \uB179\uC2A8 \uCD08\uC18C \uC5F4\uC1E0", ok: story.keys.rustyGuardKey },
        { label: "\uC5F4\uC1E0 2, \uC885\uB8E8 \uC9C0\uD558 \uBE57\uC7A5\uC1E0", ok: story.keys.bellBarKey }
      ];
      let ry = 37.5;
      for (const r of rows) {
        this.statCheck(r.label, r.ok, 13, ry, s);
        ry += 6.4;
      }
      ctx.strokeStyle = "rgba(138,106,53,0.25)";
      ctx.lineWidth = Math.max(1, 0.22 * s);
      ctx.beginPath();
      ctx.moveTo(13 * s, (ry - 2.6) * s);
      ctx.lineTo(101 * s, (ry - 2.6) * s);
      ctx.stroke();
      ry += 2.4;
      this.statText("\uC740\uC2E0 / \uC0AC\uB9DD", `${summary.hideSuccesses} / ${summary.caughtCount}`, 13, ry, s, CREAM);
      ry += 6.2;
      this.statText("\uAE30\uB85D \uC2DC\uAC04", summary.elapsedText, 13, ry, s, CREAM);
      ry += 6.2;
      this.statText("\uAC10\uCC30\uAD00 \uB204\uC801 \uB2E8\uACC4", `Ch.1, cloakStage ${summary.cloakStage}`, 13, ry, s, GOLD_HI);
      const gbY = 98 * s;
      const gbX = 12 * s;
      const gbW = 90 * s;
      const gbH = 19 * s;
      ctx.fillStyle = "rgba(26,19,15,0.85)";
      ctx.fillRect(gbX, gbY, gbW, gbH);
      ctx.strokeStyle = "rgba(138,106,53,0.55)";
      ctx.lineWidth = Math.max(1, 0.28 * s);
      ctx.strokeRect(gbX + 0.3, gbY + 0.3, gbW - 0.6, gbH - 0.6);
      ctx.font = `700 ${3.4 * s}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      ctx.fillText("\uC7A5\uBD80 \uD55C \uC904", gbX + 3 * s, gbY + 5.2 * s);
      ctx.font = `400 ${2.85 * s}px ${SANS}`;
      ctx.fillStyle = CREAM;
      const noteLines = this.wrapTextWords(
        ctx,
        summary.ledgerLine + " \uB2E4\uC74C \uCC55\uD130\uC5D0\uC11C \uC774 \uAE30\uB85D\uC774 \uAC10\uCC30\uAD00\uC758 \uC678\uD615\uACFC \uBC18\uC0AC\uC0C1\uC5D0 \uB0A8\uB294\uB2E4.",
        `400 ${2.85 * s}px ${SANS}`,
        gbW - 6 * s
      );
      for (let i = 0; i < Math.min(3, noteLines.length); i++) {
        ctx.fillText(noteLines[i], gbX + 3 * s, gbY + 9.3 * s + i * 3.65 * s);
      }
      this.sectionTitle("\uAC10\uCC30\uAD00 \uB204\uC801 \uC678\uD615", 110, 29, s);
      const curVariant = story.cloakStage >= 6 ? "monster" : story.appearance.cloakTear >= 1 ? "damaged" : "ch1";
      ctx.fillStyle = "#0c0f16";
      ctx.fillRect(188 * s, 25 * s, 17 * s, 17 * s);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = Math.max(1, 0.35 * s);
      ctx.strokeRect(188 * s, 25 * s, 17 * s, 17 * s);
      if (!this.drawSlotPortrait("portrait_inspector_hood", 189.4 * s, 26.4 * s, 14.2 * s, {
        shade: curVariant === "monster" ? 0.42 : curVariant === "damaged" ? 0.14 : 0,
        tint: curVariant === "monster" ? "#4a2a3a" : void 0,
        tintAlpha: 0.35
      })) {
        this.drawPixelCanvas(this.inspectorPortraits[curVariant], 189.4 * s, 26.4 * s, 14.2 * s);
      }
      const cellW = 29 * s;
      const cellY = 37 * s;
      for (let i = 0; i < 3; i++) {
        const cellX = (111 + i * 30.5) * s;
        const isCurrent = i === 1;
        ctx.fillStyle = isCurrent ? "rgba(46,34,22,0.72)" : "rgba(18,15,17,0.6)";
        ctx.fillRect(cellX, cellY, cellW, 30 * s);
        ctx.strokeStyle = isCurrent ? GOLD : "rgba(138,106,53,0.3)";
        ctx.lineWidth = Math.max(1, (isCurrent ? 0.45 : 0.25) * s);
        ctx.strokeRect(cellX + 0.3, cellY + 0.3, cellW - 0.6, 30 * s - 0.6);
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.beginPath();
        ctx.ellipse(cellX + cellW / 2, cellY + 27.2 * s, 7 * s, 1.8 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        const formSpec = this.staticFormKeys[i];
        const formDrawn = this.drawSlotSprite(formSpec.key, cellX + cellW / 2, cellY + 28.4 * s, 25 * s, formSpec.shade ?? 0);
        if (!formDrawn) {
          const pv = this.formPreviews[i].canvas;
          this.drawPixelCanvas(pv, cellX + 2.5 * s, cellY + 1.2 * s, 24 * s);
        }
        ctx.font = `${isCurrent ? "600" : "400"} ${2.55 * s}px ${SANS}`;
        ctx.fillStyle = isCurrent ? GOLD_HI : DIM;
        ctx.textAlign = "center";
        ctx.fillText(this.formPreviews[i].label, cellX + cellW / 2, cellY + 35.2 * s);
        if (isCurrent) {
          ctx.fillStyle = GOLD_HI;
          ctx.font = `700 ${2.2 * s}px ${SANS}`;
          ctx.fillText("\u25B2 \uC774\uBC88 \uAE30\uB85D", cellX + cellW / 2, cellY - 1.2 * s);
        }
      }
      ctx.textAlign = "left";
      const flagRows = [
        { label: "\uB9DD\uD1A0 \uCC22\uAE40", value: summary.appearance.cloakTear, max: 5, color: "#a9b7c9" },
        { label: "\uD5C8\uB9AC \uC7A5\uBE44", value: summary.appearance.waistGear, max: 5, color: GOLD },
        { label: "\uC190\uB4F1 \uADF8\uB9BC\uC790", value: summary.appearance.handShadow, max: 5, color: "#9a86c4" },
        { label: "\uBC18\uC0AC \uC65C\uACE1", value: summary.appearance.reflectionWarp, max: 5, color: "#7fb3d4" }
      ];
      let fyRow = 78.5;
      for (const f of flagRows) {
        ctx.font = `500 ${3 * s}px ${SANS}`;
        ctx.fillStyle = CREAM;
        ctx.fillText(f.label, 113 * s, fyRow * s);
        for (let i = 0; i < f.max; i++) {
          const pxp = (148 + i * 5.2) * s;
          const pyp = (fyRow - 3.1) * s;
          ctx.fillStyle = i < f.value ? f.color : "rgba(80,76,80,0.55)";
          ctx.fillRect(pxp, pyp, 3.6 * s, 3.2 * s);
          if (i < f.value) {
            ctx.fillStyle = "rgba(255,255,255,0.25)";
            ctx.fillRect(pxp, pyp, 3.6 * s, 0.8 * s);
          }
        }
        ctx.font = `600 ${3 * s}px ${SANS}`;
        ctx.fillStyle = f.color;
        ctx.textAlign = "right";
        ctx.fillText(`${f.value}`, 203 * s, fyRow * s);
        ctx.textAlign = "left";
        fyRow += 7.2;
      }
      ctx.font = `400 ${2.45 * s}px ${SANS}`;
      ctx.fillStyle = "rgba(200,192,176,0.72)";
      const descLines = this.wrapTextWords(
        ctx,
        "\uAE30\uB85D \uD655\uC815\uB9C8\uB2E4 \uB204\uC801\uB418\uC5B4 \uC2A4\uD504\uB77C\uC774\uD2B8, \uCD08\uC0C1\uD654, \uBB3C\uC6C5\uB369\uC774 \uBC18\uC0AC\uC0C1\uC5D0 \uBC18\uC601\uB41C\uB2E4. cloakTear, waistGear, handShadow, reflectionWarp.",
        `400 ${2.45 * s}px ${SANS}`,
        90 * s
      );
      for (let i = 0; i < Math.min(4, descLines.length); i++) {
        ctx.fillText(descLines[i], 112 * s, (107.8 + i * 3.15) * s);
      }
      this.sectionTitle("\uB9C8\uB974\uD0C0 \uCD08\uC0C1 3\uB2E8\uACC4", 212, 29, s);
      const stages = ["initial", "cracked", "fused"];
      const curStage = summary.martaStage;
      for (let i = 0; i < 3; i++) {
        const stg = stages[i];
        const cellX = (212 + i * 32) * s;
        const cellY2 = 36 * s;
        const box = 28 * s;
        const active = stg === curStage;
        ctx.fillStyle = "#0c0f16";
        ctx.fillRect(cellX, cellY2, box, box);
        const mKey = stg === "cracked" ? "portrait_marta_cracked" : stg === "fused" ? "portrait_marta_fused" : "portrait_marta_initial";
        if (!this.drawSlotPortrait(mKey, cellX + 1.6 * s, cellY2 + 1.6 * s, box - 3.2 * s)) {
          this.drawPixelCanvas(this.martaPortraits[stg], cellX + 1.6 * s, cellY2 + 1.6 * s, box - 3.2 * s);
        }
        ctx.strokeStyle = active ? GOLD_HI : "rgba(138,106,53,0.45)";
        ctx.lineWidth = Math.max(1, (active ? 0.55 : 0.3) * s);
        ctx.strokeRect(cellX + 0.3, cellY2 + 0.3, box - 0.6, box - 0.6);
        if (active) {
          ctx.fillStyle = GOLD_HI;
          ctx.fillRect(cellX + 0.3, cellY2 - 3.4 * s, 13 * s, 3.2 * s);
          ctx.fillStyle = "#1b130d";
          ctx.font = `700 ${2.1 * s}px ${SANS}`;
          ctx.textAlign = "center";
          ctx.fillText("\uD604\uC7AC", cellX + 6.8 * s, cellY2 - 0.9 * s);
          ctx.textAlign = "left";
        }
        ctx.textAlign = "center";
        ctx.font = `700 ${2.75 * s}px ${SANS}`;
        ctx.fillStyle = active ? GOLD_HI : DIM;
        ctx.fillText(MARTA_STAGE_META[stg].label, cellX + box / 2, cellY2 + box + 4.2 * s);
        ctx.font = `400 ${2.15 * s}px ${SANS}`;
        ctx.fillStyle = "rgba(200,192,176,0.7)";
        ctx.fillText(MARTA_STAGE_META[stg].range, cellX + box / 2, cellY2 + box + 7.4 * s);
        ctx.textAlign = "left";
      }
      const meta = MARTA_STAGE_META[curStage];
      ctx.font = `400 ${2.55 * s}px ${SANS}`;
      ctx.fillStyle = CREAM;
      const mLines = this.wrapTextWords(
        ctx,
        `${meta.label}. ${meta.note} \uC81C7\uC7A5\uC5D0\uC11C\uB3C4 \u300C\uBE44\uC801\uB300 \uAE30\uAD34 \uC870\uB825\uC790\u300D\uB85C \uC774\uC5B4\uC9C4\uB2E4.`,
        `400 ${2.55 * s}px ${SANS}`,
        90 * s
      );
      for (let i = 0; i < Math.min(4, mLines.length); i++) {
        ctx.fillText(mLines[i], 212 * s, (76 + i * 3.55) * s);
      }
      ctx.font = `600 ${2.8 * s}px ${SANS}`;
      ctx.fillStyle = "#9cc6e6";
      ctx.fillText("\u25C6 \uC5D4\uB529 \uD6C5, \uC5B4\uAE0B\uB09C \uBC18\uC0AC\uC0C1", 212 * s, 98 * s);
      ctx.font = `400 ${2.45 * s}px ${SANS}`;
      ctx.fillStyle = "rgba(200,192,176,0.8)";
      const hLines = this.wrapTextWords(
        ctx,
        "\uAD11\uC7A5 \uBB3C\uC6C5\uB369\uC774\uC5D0\uC11C \uBC18\uC0AC\uC0C1\uC774 \uD55C \uBC15\uC790 \uB2A6\uAC8C \uC6C0\uC9C1\uC774\uAC70\uB098 \uAD34\uBB3C \uC2E4\uB8E8\uC5E3\uC73C\uB85C \uBE44\uCE5C\uB2E4. (reflectionWarp)",
        `400 ${2.45 * s}px ${SANS}`,
        90 * s
      );
      for (let i = 0; i < Math.min(4, hLines.length); i++) {
        ctx.fillText(hLines[i], 212 * s, (102.5 + i * 3.4) * s);
      }
      ctx.strokeStyle = "rgba(138,106,53,0.5)";
      ctx.lineWidth = Math.max(1, 0.28 * s);
      ctx.beginPath();
      ctx.moveTo(12 * s, 123 * s);
      ctx.lineTo(308 * s, 123 * s);
      ctx.stroke();
      this.sectionTitle("\uCC55\uD130 2~8 \uD655\uC7A5 \uACE8\uACA9", 12, 127.8, s);
      ctx.textAlign = "right";
      ctx.font = `400 ${2.5 * s}px ${SANS}`;
      ctx.fillStyle = "rgba(200,192,176,0.62)";
      ctx.fillText("\uC81C1\uC7A5 \uD50C\uB808\uC774 \uAC00\uB2A5, \uC774\uD6C4 \uCC55\uD130\uB294 \uB370\uC774\uD130 \uACE8\uACA9", 307 * s, 127.6 * s);
      ctx.textAlign = "left";
      const F = END_CARD_FONT;
      const cardGap = 2.08;
      const cardX0 = 12;
      const cardCountUI = Math.max(1, CHAPTER_SKELETON.length);
      const cardW = (296 - cardGap * (cardCountUI - 1)) / cardCountUI;
      const cardY = 129.4;
      const cardH = 37;
      const cardMetrics = [];
      for (let i = 0; i < CHAPTER_SKELETON.length; i++) {
        const c = CHAPTER_SKELETON[i];
        const cx = (cardX0 + i * (cardW + cardGap)) * s;
        const cy = cardY * s;
        const cw = cardW * s;
        const ch = cardH * s;
        const isNext = c.chapter === 2;
        ctx.fillStyle = isNext ? "rgba(40,29,18,0.86)" : "rgba(18,15,18,0.82)";
        ctx.fillRect(cx, cy, cw, ch);
        ctx.strokeStyle = isNext ? GOLD : "rgba(120,96,58,0.42)";
        ctx.lineWidth = Math.max(1, (isNext ? 0.45 : 0.25) * s);
        ctx.strokeRect(cx + 0.3, cy + 0.3, cw - 0.6, ch - 0.6);
        px(ctx, cx + 0.6 * s, cy + 0.6 * s, cw - 1.2 * s, 1.2 * s, isNext ? GOLD_HI : "rgba(140,122,160,0.55)");
        const padX = 2.5 * s;
        const left = cx + padX;
        const innerW = cw - padX * 2;
        const divider = (yy) => {
          px(ctx, left, yy, innerW, Math.max(1, 0.16 * s), "rgba(138,106,53,0.3)");
        };
        const metricLines = [];
        const track = (text, xPx, baselinePx, fsPx, maxW) => {
          metricLines.push({ text, x: xPx, baseline: baselinePx, fontSize: fsPx, width: ctx.measureText(text).width, maxWidth: maxW });
        };
        const titleFs = F.title * s;
        ctx.font = `700 ${titleFs}px ${SERIF}`;
        ctx.fillStyle = isNext ? GOLD_HI : "#e2d8c6";
        const titleRoom = isNext ? innerW - 11.8 * s : innerW;
        const titleText = this.clipText(ctx, `Ch.${c.chapter} ${c.title}`, titleRoom);
        ctx.fillText(titleText, left, cy + 4.9 * s);
        track(titleText, left, cy + 4.9 * s, titleFs, titleRoom);
        if (isNext) {
          ctx.font = `700 ${F.tag * s}px ${SANS}`;
          ctx.fillStyle = GOLD;
          ctx.textAlign = "right";
          ctx.fillText("\uB2E4\uC74C \uCC55\uD130", cx + cw - padX, cy + 4.8 * s);
          ctx.textAlign = "left";
        }
        const zoneFs = F.zone * s;
        ctx.font = `400 ${zoneFs}px ${SANS}`;
        ctx.fillStyle = "rgba(196,188,170,0.86)";
        const zoneText = this.clipText(ctx, c.zone, innerW);
        ctx.fillText(zoneText, left, cy + 8.7 * s);
        track(zoneText, left, cy + 8.7 * s, zoneFs, innerW);
        divider(cy + 10.2 * s);
        let gFs = F.gimmickStart;
        let gLines = [];
        let gTrunc = false;
        for (; gFs >= F.gimmickMin - 1e-6; gFs -= 0.03) {
          const gFont = `500 ${gFs * s}px ${SANS}`;
          const all = this.wrapTextWords(ctx, c.gimmick, gFont, innerW);
          if (all.length <= 2) {
            gLines = all;
            gTrunc = false;
            break;
          }
          gLines = this.wrapTextWords(ctx, c.gimmick, gFont, innerW, 2);
          gTrunc = true;
        }
        gFs = Math.max(F.gimmickMin, gFs);
        const gFontPx = gFs * s;
        ctx.font = `500 ${gFontPx}px ${SANS}`;
        ctx.fillStyle = isNext ? "#f0e2c8" : "#d6dcd0";
        for (let k = 0; k < Math.min(2, gLines.length); k++) {
          const gy = cy + (13.5 + k * F.gimmickLineStep) * s;
          ctx.fillText(gLines[k], left, gy);
          track(gLines[k], left, gy, gFontPx, innerW);
        }
        ctx.font = `600 ${F.monsterLabel * s}px ${SANS}`;
        ctx.fillStyle = "rgba(186,152,152,0.88)";
        ctx.fillText("\uAD34\uBB3C", left, cy + 20.5 * s);
        const nameX = left + 5.4 * s;
        const nameW = innerW - 5.4 * s;
        let mFs = F.monsterMax;
        ctx.font = `400 ${mFs * s}px ${SANS}`;
        while (mFs > F.monsterMin + 1e-6 && ctx.measureText(c.monster).width > nameW) {
          mFs -= 0.03;
          ctx.font = `400 ${mFs * s}px ${SANS}`;
        }
        ctx.fillStyle = "#d2a9a9";
        const monsterText = this.clipText(ctx, c.monster, nameW);
        ctx.fillText(monsterText, nameX, cy + 20.5 * s);
        track(monsterText, nameX, cy + 20.5 * s, mFs * s, nameW);
        divider(cy + 22 * s);
        ctx.font = `600 ${F.marta * s}px ${SANS}`;
        ctx.fillStyle = c.martaStage === "initial" ? "#b9b1a0" : c.martaStage === "cracked" ? "#c0a8e0" : "#ff9a5a";
        const martaText = `\uB9C8\uB974\uD0C0 ${MARTA_STAGE_META[c.martaStage].label}`;
        ctx.fillText(martaText, left, cy + 25.5 * s);
        track(martaText, left, cy + 25.5 * s, F.marta * s, innerW);
        ctx.font = `600 ${F.accumLabel * s}px ${SANS}`;
        ctx.fillStyle = "rgba(148,170,192,0.9)";
        ctx.fillText("\uB204\uC801", left, cy + 29 * s);
        const bonusW = innerW - 5.4 * s;
        let aFs = F.accumMax;
        ctx.font = `400 ${aFs * s}px ${SANS}`;
        let aTrunc = false;
        while (aFs > F.accumMin + 1e-6 && ctx.measureText(c.appearance).width > bonusW) {
          aFs -= 0.03;
          ctx.font = `400 ${aFs * s}px ${SANS}`;
        }
        if (ctx.measureText(c.appearance).width > bonusW) {
          aTrunc = true;
          ctx.font = `400 ${aFs * s}px ${SANS}`;
        }
        ctx.fillStyle = "rgba(208,200,184,0.86)";
        const appearanceText = this.clipText(ctx, c.appearance, bonusW);
        ctx.fillText(appearanceText, nameX, cy + 29 * s);
        track(appearanceText, nameX, cy + 29 * s, aFs * s, bonusW);
        let eLines = [];
        let eTrunc = false;
        const endingFs = F.ending * s;
        if (c.endingNote) {
          const eFont = `600 ${endingFs}px ${SANS}`;
          const all = this.wrapTextWords(ctx, c.endingNote, eFont, innerW);
          if (all.length > F.endingMaxLines) {
            eTrunc = true;
            eLines = this.wrapTextWords(ctx, c.endingNote, eFont, innerW, F.endingMaxLines);
          } else {
            eLines = all;
          }
          ctx.font = eFont;
          ctx.fillStyle = "rgba(170,212,242,0.94)";
          for (let k = 0; k < Math.min(F.endingMaxLines, eLines.length); k++) {
            const ey = cy + (32.5 + k * F.endingLineStep) * s;
            ctx.fillText(eLines[k], left, ey);
            track(eLines[k], left, ey, endingFs, innerW);
          }
        }
        const cardBottom = cy + ch;
        const bottomBaseline = metricLines.reduce((m, l) => Math.max(m, l.baseline), cy);
        const fontPxList = [titleFs, zoneFs, gFontPx, mFs * s, F.marta * s, aFs * s, endingFs];
        const minFontPx = Math.min(...fontPxList);
        const overflow = metricLines.some(
          (l) => l.baseline > cardBottom - 0.4 * s || l.width > l.maxWidth + 0.5
        );
        cardMetrics.push({
          chapter: c.chapter,
          title: c.title,
          card: { x: cx, y: cy, w: cw, h: ch },
          innerW,
          fonts: {
            title: titleFs,
            zone: zoneFs,
            gimmick: gFontPx,
            monster: mFs * s,
            marta: F.marta * s,
            appearance: aFs * s,
            ending: endingFs
          },
          minFontPx,
          gimmickLines: gLines,
          gimmickTruncated: gTrunc,
          endingLines: eLines,
          endingTruncated: eTrunc,
          appearanceTruncated: aTrunc,
          lines: metricLines,
          bottomBaseline,
          cardBottom,
          overflow
        });
      }
      devMetrics = {
        cardCount: cardMetrics.length,
        cards: cardMetrics,
        minFontPx: cardMetrics.reduce((m, c) => Math.min(m, c.minFontPx), Infinity),
        anyTruncated: cardMetrics.some((c) => c.gimmickTruncated || c.endingTruncated || c.appearanceTruncated),
        anyOverflow: cardMetrics.some((c) => c.overflow)
      };
      const btnW = 50 * s;
      const btnH = 7.4 * s;
      const btnX = W / 2 - btnW / 2;
      const btnY = 166.9 * s;
      ctx.fillStyle = "rgba(28,20,15,0.92)";
      ctx.fillRect(btnX, btnY, btnW, btnH);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = Math.max(1, 0.35 * s);
      ctx.strokeRect(btnX + 0.4, btnY + 0.4, btnW - 0.8, btnH - 0.8);
      ctx.textAlign = "center";
      ctx.font = `600 ${3.15 * s}px ${SANS}`;
      hs(ctx);
      ctx.fillStyle = GOLD_HI;
      ctx.fillText("[R] \uB2E4\uC2DC \uC2DC\uC791, [M] \uC18C\uB9AC " + (st.muted ? "\uB054" : "\uCF2C"), W / 2, btnY + 5 * s);
      ns(ctx);
      ctx.textAlign = "left";
      this.hitboxes.push({ id: "restart", x: btnX, y: btnY, w: btnW, h: btnH });
      ctx.font = `400 ${2.4 * s}px ${SANS}`;
      ctx.fillStyle = "rgba(190,182,166,0.66)";
      ctx.textAlign = "left";
      ctx.fillText("\uC81C1\uC7A5 MVP \uD504\uB85C\uD1A0\uD0C0\uC785, \uC624\uB974\uB378(Ordel)", 13 * s, 173.5 * s);
      ctx.textAlign = "right";
      ctx.fillText("\uCC55\uD130 2\uB294 \uC885\uB8E8 \uC9C0\uD558\uC5D0\uC11C \uC774\uC5B4\uC9C4\uB2E4", 308 * s, 173.5 * s);
      ctx.textAlign = "left";
      ctx.fillText = origFillText;
      this.setSettlementMetrics(texts, s, devMetrics);
    }
    /**
     * 클린 마감 왼쪽 기록 열 — 카드/기록 밀도를 높여 우측 일러스트와 좌우 균형을 맞춘다.
     * (수집 항목 카드 · 통계 카드 3장 · 장부 한 줄 · 기록 인장 스트립)
     */
    drawCleanRecordColumn(s, rows, stats, ledgerLine, seals) {
      const ctx = this.ctx;
      this.sectionTitle("\uAE30\uB85D \uD68C\uC218\uC728", 12, 30.5, s);
      const listTop = 39;
      const listBottom = 70.2;
      const step = (listBottom - listTop) / Math.max(1, rows.length);
      const cardH = Math.min(5.7, step - 0.7);
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const ry = listTop + i * step;
        const cy0 = (ry - 4.15) * s;
        ctx.fillStyle = r.ok ? "rgba(24,19,15,0.86)" : "rgba(17,15,15,0.62)";
        ctx.fillRect(12 * s, cy0, 134 * s, cardH * s);
        ctx.strokeStyle = r.ok ? "rgba(138,106,53,0.34)" : "rgba(110,96,70,0.20)";
        ctx.lineWidth = Math.max(1, 0.22 * s);
        ctx.strokeRect(12.2 * s, cy0 + 0.2 * s, 134 * s - 0.4 * s, cardH * s - 0.4 * s);
        if (r.ok) {
          ctx.fillStyle = "rgba(214,165,87,0.55)";
          ctx.fillRect(12 * s, cy0 + 0.8 * s, 0.7 * s, (cardH - 1.6) * s);
        }
        this.statCheck(r.label, r.ok, 15.2, ry, s, 143.5);
      }
      ctx.strokeStyle = "rgba(138,106,53,0.25)";
      ctx.lineWidth = Math.max(1, 0.22 * s);
      ctx.beginPath();
      ctx.moveTo(13 * s, 73.2 * s);
      ctx.lineTo(145 * s, 73.2 * s);
      ctx.stroke();
      const cardW = 42;
      const cardXs = [12, 57.5, 103];
      const cardY = 75.6;
      const cardHt = 18;
      for (let i = 0; i < stats.length && i < 3; i++) {
        const stt = stats[i];
        const cx = cardXs[i];
        const ccx = (cx + cardW / 2) * s;
        ctx.fillStyle = "rgba(22,18,16,0.78)";
        ctx.fillRect(cx * s, cardY * s, cardW * s, cardHt * s);
        ctx.strokeStyle = "rgba(138,106,53,0.36)";
        ctx.lineWidth = Math.max(1, 0.22 * s);
        ctx.strokeRect(cx * s + 0.2 * s, cardY * s + 0.2 * s, cardW * s - 0.4 * s, cardHt * s - 0.4 * s);
        ctx.fillStyle = "rgba(214,165,87,0.5)";
        ctx.fillRect(cx * s + 2 * s, cardY * s, 8 * s, 0.55 * s);
        ctx.textAlign = "center";
        ctx.font = `600 ${2.45 * s}px ${SANS}`;
        ctx.fillStyle = DIM;
        ctx.fillText(stt.label, ccx, (cardY + 6.2) * s);
        ctx.font = `700 ${4.15 * s}px ${SERIF}`;
        ctx.fillStyle = stt.accent ? GOLD_HI : CREAM;
        ctx.fillText(stt.value, ccx, (cardY + 14.2) * s);
        ctx.textAlign = "left";
      }
      const gbX = 12 * s;
      const gbY = 96.4 * s;
      const gbW = 134 * s;
      const gbH = 21.8 * s;
      ctx.fillStyle = "rgba(26,19,15,0.85)";
      ctx.fillRect(gbX, gbY, gbW, gbH);
      ctx.strokeStyle = "rgba(138,106,53,0.55)";
      ctx.lineWidth = Math.max(1, 0.28 * s);
      ctx.strokeRect(gbX + 0.3, gbY + 0.3, gbW - 0.6, gbH - 0.6);
      ctx.font = `700 ${3.7 * s}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      ctx.fillText("\uC7A5\uBD80 \uD55C \uC904", gbX + 4 * s, gbY + 6 * s);
      const noteFont = `400 ${3 * s}px ${SANS}`;
      ctx.font = noteFont;
      ctx.fillStyle = CREAM;
      const cleanNote = `${ledgerLine} \uC774 \uAE30\uB85D\uC740 \uB2E4\uC74C \uC7A5\uC73C\uB85C \uB118\uC5B4\uAC04\uB2E4.`;
      const noteLines = this.wrapTextWords(ctx, cleanNote, noteFont, gbW - 8 * s);
      for (let i = 0; i < Math.min(2, noteLines.length); i++) {
        ctx.fillText(noteLines[i], gbX + 4 * s, gbY + 12.6 * s + i * 4.3 * s);
      }
      const skX = 12 * s;
      const skY = 120.6 * s;
      const skW = 134 * s;
      const skH = 18.8 * s;
      ctx.fillStyle = "rgba(18,15,14,0.66)";
      ctx.fillRect(skX, skY, skW, skH);
      ctx.strokeStyle = "rgba(138,106,53,0.28)";
      ctx.lineWidth = Math.max(1, 0.22 * s);
      ctx.strokeRect(skX + 0.2, skY + 0.2, skW - 0.4, skH - 0.4);
      const cyS = skY + skH / 2;
      ctx.font = `700 ${2.9 * s}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      ctx.fillText("\uAE30\uB85D \uC778\uC7A5", 16 * s, cyS + 1.05 * s);
      const sealR = 4.15 * s;
      for (let i = 0; i < seals.length; i++) {
        const sl = seals[i];
        const scx = (52 + i * 13) * s;
        if (sl.on) {
          const g = ctx.createRadialGradient(scx - sealR * 0.3, cyS - sealR * 0.3, 0.3 * s, scx, cyS, sealR);
          g.addColorStop(0, "#d9b46c");
          g.addColorStop(0.55, "#9a7a3d");
          g.addColorStop(1, "#5a4522");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(scx, cyS, sealR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,226,164,0.55)";
          ctx.lineWidth = Math.max(1, 0.22 * s);
          ctx.beginPath();
          ctx.arc(scx, cyS, sealR - 0.7 * s, 0, Math.PI * 2);
          ctx.stroke();
          ctx.textAlign = "center";
          ctx.font = `700 ${3.1 * s}px ${SERIF}`;
          ctx.fillStyle = "#241809";
          ctx.fillText(sl.ch, scx, cyS + 1.05 * s);
          ctx.textAlign = "left";
        } else {
          ctx.fillStyle = "rgba(20,18,18,0.8)";
          ctx.beginPath();
          ctx.arc(scx, cyS, sealR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(130,120,108,0.42)";
          ctx.lineWidth = Math.max(1, 0.25 * s);
          ctx.beginPath();
          ctx.arc(scx, cyS, sealR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.textAlign = "center";
          ctx.font = `700 ${3.1 * s}px ${SERIF}`;
          ctx.fillStyle = "rgba(120,112,104,0.55)";
          ctx.fillText(sl.ch, scx, cyS + 1.05 * s);
          ctx.textAlign = "left";
        }
      }
      const okCount = rows.filter((r) => r.ok).length;
      ctx.textAlign = "right";
      ctx.font = `600 ${2.8 * s}px ${SANS}`;
      ctx.fillStyle = CREAM;
      ctx.fillText(`\uD68C\uC218 ${okCount} / ${rows.length}`, skX + skW - 4 * s, cyS + 1 * s);
      ctx.textAlign = "left";
    }
    /**
     * 제1장 기본 마감 — 「1단 압축 장부 인장 카드」
     * 긴 리포트·통계 표 없이 공포 여운과 수집 욕구만 남긴다:
     * 제1장 기록 인장 · 장부 한 줄 · 획득 인장 9칸(단서 A/B/C, 열쇠 1/2, 흔적 4종) · [ SPACE / 클릭 ] 제2장 잠긴 종루로
     */
    drawSettlementClean(st, s, texts) {
      const ctx = this.ctx;
      const summary = st.settlement;
      const story = st.story;
      const W = 320 * s;
      const H = 180 * s;
      ctx.fillStyle = "rgba(6,6,10,0.95)";
      ctx.fillRect(0, 0, W, H);
      const vg = ctx.createRadialGradient(W / 2, H / 2, 26 * s, W / 2, H / 2, 190 * s);
      vg.addColorStop(0, "rgba(58,40,26,0.42)");
      vg.addColorStop(0.55, "rgba(18,13,12,0.12)");
      vg.addColorStop(1, "rgba(1,1,3,0.86)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 5; i++) {
        const cx0 = (st.time * 4 + i * 83) % 340 * s;
        ctx.fillStyle = "rgba(120,130,150,0.032)";
        ctx.fillRect(cx0 - 50 * s, (24 + i * 33) * s, 100 * s, 20 * s);
      }
      for (let i = 0; i < 10; i++) {
        const dx = (i * 67 + st.time * (3 + i % 3)) % 300 + 10;
        const dy = 170 - (st.time * (5 + i % 4) + i * 41) % 150;
        ctx.fillStyle = `rgba(214,165,87,${0.05 + i % 3 * 0.02})`;
        const dp = Math.max(1, Math.round(0.28 * s));
        ctx.fillRect(Math.round(dx * s), Math.round(dy * s), dp, dp);
      }
      const cx = W / 2;
      const cardX = 44 * s;
      const cardY = 17 * s;
      const cardW = 232 * s;
      const cardH = 148 * s;
      ctx.fillStyle = "rgba(14,11,11,0.94)";
      ctx.fillRect(cardX, cardY, cardW, cardH);
      this.drawOrnateFrame(ctx, cardX, cardY, cardW, cardH, s, "rgba(11,8,8,0.98)", "#8a6a35", GOLD, 0.85);
      ctx.textAlign = "center";
      hs(ctx);
      ctx.font = `700 ${2.9 * s}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      ctx.fillText("ORDEL, CHAPTER 1", cx, 27.4 * s);
      ctx.font = `800 ${8 * s}px ${SERIF}`;
      ctx.fillStyle = CREAM;
      ctx.fillText("\uC81C1\uC7A5 \uAE30\uB85D \uC778\uC7A5", cx, 39.2 * s);
      ns(ctx);
      ctx.strokeStyle = "rgba(214,165,87,0.62)";
      ctx.lineWidth = Math.max(1, 0.25 * s);
      ctx.beginPath();
      ctx.moveTo(cx - 44 * s, 43.2 * s);
      ctx.lineTo(cx - 3.4 * s, 43.2 * s);
      ctx.moveTo(cx + 3.4 * s, 43.2 * s);
      ctx.lineTo(cx + 44 * s, 43.2 * s);
      ctx.stroke();
      ctx.fillStyle = GOLD_HI;
      ctx.beginPath();
      ctx.moveTo(cx, 41.6 * s);
      ctx.lineTo(cx + 2.2 * s, 43.2 * s);
      ctx.lineTo(cx, 44.8 * s);
      ctx.lineTo(cx - 2.2 * s, 43.2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.font = `700 ${2.85 * s}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      ctx.fillText("\uC7A5\uBD80 \uD55C \uC904", cx, 53.2 * s);
      const ledgerPx = summary.ledgerLine.length > 30 ? 3.5 : 4.1;
      const ledgerFont = `600 ${ledgerPx * s}px ${SERIF}`;
      ctx.font = ledgerFont;
      ctx.fillStyle = CREAM;
      const ledgerLines = this.wrapTextWords(ctx, summary.ledgerLine, ledgerFont, cardW - 24 * s);
      for (let i = 0; i < Math.min(2, ledgerLines.length); i++) {
        ctx.fillText(ledgerLines[i], cx, (64.4 + i * 5.2) * s);
      }
      ctx.strokeStyle = "rgba(138,106,53,0.34)";
      ctx.lineWidth = Math.max(1, 0.22 * s);
      ctx.beginPath();
      ctx.moveTo(cardX + 10 * s, 77.6 * s);
      ctx.lineTo(cardX + cardW - 10 * s, 77.6 * s);
      ctx.stroke();
      const clueCount = (story.clues.A ? 1 : 0) + (story.clues.B ? 1 : 0) + (story.clues.C ? 1 : 0);
      const keyCount = (story.keys.rustyGuardKey ? 1 : 0) + (story.keys.bellBarKey ? 1 : 0);
      const traceCount = (story.traces.clawMarks ? 1 : 0) + (story.traces.dragTrail ? 1 : 0) + (story.traces.tornLog ? 1 : 0) + (story.traces.crushedHelmet ? 1 : 0);
      ctx.textAlign = "left";
      ctx.font = `700 ${3 * s}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      ctx.fillText("\uD68D\uB4DD \uC778\uC7A5", cardX + 12 * s, 86.4 * s);
      ctx.textAlign = "right";
      ctx.font = `600 ${2.55 * s}px ${SANS}`;
      ctx.fillStyle = CREAM;
      ctx.fillText(`\uB2E8\uC11C ${clueCount} / 3   \uC5F4\uC1E0 ${keyCount} / 2   \uD754\uC801 ${traceCount} / 4`, cardX + cardW - 12 * s, 86.4 * s);
      ctx.textAlign = "left";
      const badgeSize = 14.4;
      const gap = 2.2;
      const groupGap = 6.2;
      const groups = [
        {
          caption: "\uB2E8\uC11C",
          items: [
            { label: "A", on: story.clues.A, big: true },
            { label: "B", on: story.clues.B, big: true },
            { label: "C", on: story.clues.C, big: true }
          ]
        },
        {
          caption: "\uC5F4\uC1E0",
          items: [
            { label: "1", on: story.keys.rustyGuardKey, big: true },
            { label: "2", on: story.keys.bellBarKey, big: true }
          ]
        },
        {
          caption: "\uD754\uC801",
          items: [
            { label: "\uACBD\uACE0", on: story.traces.clawMarks, big: false },
            { label: "\uD608\uD754", on: story.traces.dragTrail, big: false },
            { label: "\uC77C\uC9C0", on: story.traces.tornLog, big: false },
            { label: "\uD22C\uAD6C", on: story.traces.crushedHelmet, big: false }
          ]
        }
      ];
      const totalW = groups.reduce((n, g) => n + g.items.length, 0) * badgeSize + groups.reduce((n, g) => n + g.items.length - 1, 0) * gap + (groups.length - 1) * groupGap;
      const badgeCy = 99.4;
      let bx = 160 - totalW / 2;
      for (const g of groups) {
        const groupStart = bx;
        for (const it of g.items) {
          this.drawLedgerSeal(bx + badgeSize / 2, badgeCy, badgeSize, it.label, it.on, s, it.big);
          bx += badgeSize + gap;
        }
        const groupEnd = bx - gap;
        ctx.textAlign = "center";
        ctx.font = `600 ${2.35 * s}px ${SANS}`;
        ctx.fillStyle = "rgba(196,186,168,0.78)";
        ctx.fillText(g.caption, (groupStart + groupEnd) / 2 * s, 113.2 * s);
        bx = groupEnd + groupGap;
      }
      ctx.textAlign = "left";
      ctx.strokeStyle = "rgba(138,106,53,0.34)";
      ctx.lineWidth = Math.max(1, 0.22 * s);
      ctx.beginPath();
      ctx.moveTo(cardX + 10 * s, 118.4 * s);
      ctx.lineTo(cardX + cardW - 10 * s, 118.4 * s);
      ctx.stroke();
      const nxW = 196 * s;
      const nxH = 13.4 * s;
      const nxX = cx - nxW / 2;
      const nxY = 123.2 * s;
      const pulse = 0.72 + 0.28 * Math.sin(st.time * 2.6);
      ctx.fillStyle = "rgba(48,32,17,0.96)";
      ctx.fillRect(nxX, nxY, nxW, nxH);
      ctx.strokeStyle = `rgba(240,205,138,${pulse.toFixed(3)})`;
      ctx.lineWidth = Math.max(1, 0.42 * s);
      ctx.strokeRect(nxX + 0.5 * s, nxY + 0.5 * s, nxW - 1 * s, nxH - 1 * s);
      ctx.textAlign = "center";
      hs(ctx);
      ctx.font = `800 ${3.85 * s}px ${SERIF}`;
      ctx.fillStyle = GOLD_HI;
      ctx.fillText("[ SPACE / \uD074\uB9AD ] \uC81C2\uC7A5 \uC7A0\uAE34 \uC885\uB8E8\uB85C", cx, nxY + 8.9 * s);
      ns(ctx);
      this.hitboxes.push({ id: "nextChapter", x: nxX, y: nxY, w: nxW, h: nxH });
      const rsY = 144.4 * s;
      ctx.font = `600 ${2.7 * s}px ${SANS}`;
      ctx.fillStyle = "rgba(190,180,162,0.78)";
      ctx.fillText("[R] \uB2E4\uC2DC \uC2DC\uC791   [M] \uC18C\uB9AC " + (st.muted ? "\uB054" : "\uCF2C"), cx, 149.4 * s);
      this.hitboxes.push({ id: "restart", x: cx - 56 * s, y: rsY, w: 112 * s, h: 8.6 * s });
      ctx.textAlign = "left";
      this.setSettlementMetrics(texts, s, null);
    }
    /** 장부 인장 배지 — 획득하면 황동 픽셀 도장, 아니면 빈 자리 */
    drawLedgerSeal(cx, cy, size, label, on, s, big) {
      const ctx = this.ctx;
      const x = cx - size / 2;
      const y = cy - size / 2;
      if (on) {
        ctx.fillStyle = "#2a1c0e";
        ctx.fillRect(x * s, y * s, size * s, size * s);
        const g = ctx.createLinearGradient(x * s, y * s, x * s, (y + size) * s);
        g.addColorStop(0, "#e2bb72");
        g.addColorStop(0.5, "#b88a47");
        g.addColorStop(1, "#7d5c2c");
        ctx.fillStyle = g;
        ctx.fillRect((x + 1.1) * s, (y + 1.1) * s, (size - 2.2) * s, (size - 2.2) * s);
        ctx.strokeStyle = "rgba(46,29,12,0.85)";
        ctx.lineWidth = Math.max(1, 0.3 * s);
        ctx.strokeRect((x + 2) * s, (y + 2) * s, (size - 4) * s, (size - 4) * s);
        ctx.fillStyle = "#17110c";
        const nc = 1.5;
        for (const [ox, oy] of [[0, 0], [size - nc, 0], [0, size - nc], [size - nc, size - nc]]) {
          ctx.fillRect((x + ox) * s, (y + oy) * s, nc * s, nc * s);
        }
        ctx.textAlign = "center";
        ctx.font = big ? `800 ${6.2 * s}px ${SERIF}` : `800 ${2.62 * s}px ${SANS}`;
        ctx.fillStyle = "#241709";
        ctx.fillText(label, cx * s, (cy + (big ? 2.2 : 0.95)) * s);
        ctx.textAlign = "left";
        return;
      }
      ctx.fillStyle = "rgba(16,14,14,0.9)";
      ctx.fillRect(x * s, y * s, size * s, size * s);
      ctx.strokeStyle = "rgba(128,116,98,0.36)";
      ctx.lineWidth = Math.max(1, 0.28 * s);
      ctx.strokeRect((x + 0.9) * s, (y + 0.9) * s, (size - 1.8) * s, (size - 1.8) * s);
      ctx.textAlign = "center";
      ctx.font = big ? `800 ${6.2 * s}px ${SERIF}` : `600 ${2.62 * s}px ${SANS}`;
      ctx.fillStyle = "rgba(122,112,100,0.55)";
      ctx.fillText(label, cx * s, (cy + (big ? 2.2 : 0.95)) * s);
      ctx.textAlign = "left";
    }
    /**
     * 제2장 「잠긴 종루」 마감 — 종료 보고서·마감 표·감찰관 외형 일러스트를 없애고
     * 차분한 종소리와 함께 암전으로 잦아드는 최소한의 마감 화면만 남긴다.
     * (제1장도 보고서 없이 페이드 아웃으로 끝나는 흐름과 일관 · 모자 없는 후드 노인 일러스트 미표시)
     */
    drawCh2SettlementClean(st, s, texts) {
      const ctx = this.ctx;
      const summary = st.settlement;
      const W = 320 * s;
      const H = 180 * s;
      const age = Math.max(0, st.settlementAge ?? 2);
      const fade = Math.min(1, age / 0.9);
      const eased = 1 - Math.pow(1 - fade, 3);
      const cx = W / 2;
      ctx.fillStyle = `rgba(3,3,6,${(0.3 + 0.69 * eased).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
      const pulse = 0.5 + 0.5 * Math.sin(st.time * 0.6);
      const gy = 74 * s;
      const vg = ctx.createRadialGradient(cx, gy, 6 * s, cx, gy, 150 * s);
      vg.addColorStop(0, `rgba(82,104,96,${((0.16 + 0.04 * pulse) * eased).toFixed(3)})`);
      vg.addColorStop(0.45, `rgba(36,50,46,${(0.1 * eased).toFixed(3)})`);
      vg.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
      if (age < 2.6) {
        ctx.save();
        for (let i = 0; i < 2; i++) {
          const rr = (age - i * 0.32) * 46 * s;
          if (rr <= 0) continue;
          const a = Math.max(0, 0.14 * (1 - rr / (150 * s)));
          if (a <= 4e-3) continue;
          ctx.strokeStyle = `rgba(170,150,104,${a.toFixed(3)})`;
          ctx.lineWidth = Math.max(1, 0.35 * s);
          ctx.beginPath();
          ctx.arc(cx, gy, rr, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, Math.max(0, (age - 0.08) / 0.5));
      ctx.textAlign = "center";
      hs(ctx);
      ctx.font = `500 ${2.4 * s}px ${SERIF}`;
      ctx.fillStyle = "rgba(170,140,88,0.85)";
      ctx.fillText("ORDEL", cx, 58 * s);
      ns(ctx);
      ctx.font = `700 ${6.4 * s}px ${SERIF}`;
      ctx.fillStyle = CREAM;
      ctx.fillText("2\uC7A5 \uC7A0\uAE34 \uC885\uB8E8", cx, 71 * s);
      ctx.strokeStyle = "rgba(138,106,53,0.65)";
      ctx.lineWidth = Math.max(1, 0.3 * s);
      ctx.beginPath();
      ctx.moveTo(cx - 26 * s, 78 * s);
      ctx.lineTo(cx + 26 * s, 78 * s);
      ctx.stroke();
      ctx.font = `500 ${3.1 * s}px ${SANS}`;
      ctx.fillStyle = "rgba(226,216,196,0.92)";
      ctx.fillText(summary.ledgerLine, cx, 93 * s);
      ctx.font = `400 ${2.75 * s}px ${SANS}`;
      ctx.fillStyle = "rgba(176,166,148,0.72)";
      ctx.fillText("\uB2E4\uC74C \uAE30\uB85D\uC740 \uC544\uC9C1 \uC7A0\uACA8 \uC788\uC2B5\uB2C8\uB2E4.", cx, 108 * s);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = Math.min(1, Math.max(0, (age - 0.38) / 0.42));
      const btnW = 112 * s;
      const btnH = 9 * s;
      const btnX = cx - btnW / 2;
      const btnY = 138 * s;
      ctx.fillStyle = "rgba(14,13,15,0.72)";
      ctx.fillRect(btnX, btnY, btnW, btnH);
      ctx.strokeStyle = "rgba(138,106,53,0.85)";
      ctx.lineWidth = Math.max(1, 0.3 * s);
      ctx.strokeRect(btnX + 0.4, btnY + 0.4, btnW - 0.8, btnH - 0.8);
      ctx.font = `600 ${2.9 * s}px ${SANS}`;
      ctx.fillStyle = GOLD_HI;
      ctx.textAlign = "center";
      hs(ctx);
      ctx.fillText("[R] \uB2E4\uC2DC \uC2DC\uC791, [T] \uD0C0\uC774\uD2C0\uB85C, [M] \uC18C\uB9AC " + (st.muted ? "\uB054" : "\uCF2C"), cx, btnY + 5.9 * s);
      ns(ctx);
      ctx.textAlign = "left";
      this.hitboxes.push({ id: "restart", x: btnX, y: btnY, w: btnW * 0.42, h: btnH });
      this.hitboxes.push({ id: "settleTitle", x: btnX + btnW * 0.42, y: btnY, w: btnW * 0.58, h: btnH });
      ctx.restore();
      this.setSettlementMetrics(texts, s, null, END_SCREEN_SPOILER_PATTERNS_CH2);
    }
    /** 제2장 개발자 뷰(?spoiler=1 · ?debug=1) — Ch.3 이후 상세·후반 스포일러·내부 수치를 노출 */
    drawCh2SettlementDev(st, s, texts) {
      const ctx = this.ctx;
      const summary = st.settlement;
      const story = st.story;
      const W = 320 * s;
      const H = 180 * s;
      ctx.fillStyle = "rgba(6,6,10,0.95)";
      ctx.fillRect(0, 0, W, H);
      this.drawOrnateFrame(ctx, 6 * s, 4.5 * s, 308 * s, 171 * s, s, "rgba(12,9,8,0.95)", "#8a6a35", GOLD, 0.8);
      ctx.textAlign = "left";
      hs(ctx);
      ctx.font = `700 ${3.4 * s}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      ctx.fillText("ORDEL, CHAPTER 2, DEV LEDGER", 13 * s, 11.2 * s);
      ctx.font = `700 ${6 * s}px ${SERIF}`;
      ctx.fillStyle = CREAM;
      ctx.fillText("2\uC7A5 \uC7A0\uAE34 \uC885\uB8E8 \uAE30\uB85D \uD655\uC815 (\uAC1C\uBC1C\uC790 \uBDF0)", 13 * s, 19.4 * s);
      ns(ctx);
      ctx.font = `500 ${3.2 * s}px ${SANS}`;
      ctx.fillStyle = GOLD_HI;
      ctx.fillText(
        `\uB2E8\uC11C ${summary.clueCount}/3, \uC5F4\uC1E0 ${summary.keyCount}/1, \uC740\uC2E0 ${summary.hideSuccesses}, \uBD99\uC7A1\uD798 ${summary.caughtCount}, ${summary.elapsedText}`,
        13 * s,
        28.5 * s
      );
      ctx.fillStyle = CREAM;
      ctx.fillText(
        `waistGear ${story.appearance.waistGear} (start ${story.ch2.waistGearStart}), reflectionWarp ${story.appearance.reflectionWarp} (start ${story.ch2.reflectionWarpStart}), cloakStage ${story.cloakStage}, cloakTear ${story.appearance.cloakTear}, handShadow ${story.appearance.handShadow}`,
        13 * s,
        34.5 * s
      );
      ctx.fillStyle = "#ff9a8a";
      ctx.fillText("\uC81C7\uC7A5 \uAD34\uBB3C\uD654, \uD654\uB355 \uC735\uD569, \uB9C8\uB974\uD0C0 3\uB2E8\uACC4(\uCD08\uC0C1 3\uB2E8\uACC4), \uC5D4\uB529\uBA85: \uC9C4\uC5D4\uB529 \u300C\uAC70\uC6B8\uC758 \uC815\uC0B0\u300D, \uACF5\uBC94 \u300C\uBD09\uC778\uB41C \uC7A5\uBD80\u300D, \uBD95\uAD34 \u300C\uBAA9\uC18C\uB9AC\uB9CC \uB0A8\uC740 \uAC10\uCC30\uAD00\u300D", 13 * s, 41.5 * s);
      ctx.fillStyle = DIM;
      ctx.fillText("\uB2E4\uC74C \uC7A5 \uC0C1\uC138(\uAC1C\uBC1C\uC790 \uBDF0):", 13 * s, 49.5 * s);
      const lines = [
        "Ch.3 \uBE75\uC9D1\uC758 \uC7AC, \uBCC0\uC774 \uAC1C\uCCB4 \uCC98\uB9AC \uB77C\uC778, \uD654\uB355\uC758 \uC7AC\uC640 \uC18C\uAC01 \uC21C\uC11C, cloakTear +1",
        "Ch.4 \uACE0\uD574\uC18C\uC758 \uC785, \uBD84\uB958\uD45C, \uACE0\uD574\uC2E4 \uCE78\uB9C9\uC774\uB85C \uC2DC\uC120\uC744 \uB04A\uB294\uB2E4, handShadow +1",
        "Ch.5 \uC57D\uC81C\uC18C \uC9C0\uD558, \uCD09\uC9C4\uC81C \uBC30\uD569\uD45C, \uCC98\uBC29 \uC870\uD569, waistGear +1",
        "Ch.6 \uD654\uB355\uC758 \uC131\uCC2C, \uB9C8\uB974\uD0C0 \uC735\uD569\uACFC \uD638\uCE6D \uBD95\uAD34, fused, cloakTear +1",
        "Ch.7 \uC5B4\uAE0B\uB09C \uBC18\uC0AC, \uBC18\uC0AC\uC0C1 \uBC18\uC804, \uD754\uC801\uACFC \uBCF4\uD3ED \uC77C\uCE58, monsterForm, \uC9C4\uC5D4\uB529 \u300C\uAC70\uC6B8\uC758 \uC815\uC0B0\u300D",
        "Ch.8 \uB9C8\uC9C0\uB9C9 \uC7A5\uBD80, \uB0A8\uBB38\uACFC \uAD11\uC7A5 \uC7AC\uC0AC\uC6A9, \uD544\uD130 \uD574\uC81C \uC644\uACB0\uACFC \uCD5C\uC885 \uC11C\uBA85, \uC138 \uC5D4\uB529 \uD655\uC815"
      ];
      ctx.font = `500 ${3 * s}px ${SANS}`;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillStyle = i >= 4 ? "#ffb0a0" : CREAM;
        ctx.fillText(lines[i], 13 * s, 56.5 * s + i * 6.4 * s);
      }
      ctx.fillStyle = "rgba(200,192,176,0.75)";
      ctx.fillText("\uCC55\uD130 2~8 \uD655\uC7A5 \uACE8\uACA9 \uCE74\uB4DC, Ch.2 \uC7A0\uAE34 \uC885\uB8E8\uB294 \uD50C\uB808\uC774 \uAC00\uB2A5", 13 * s, 100 * s);
      ctx.textAlign = "center";
      const btnW = 72 * s;
      const btnH = 8.2 * s;
      const btnX = W / 2 - btnW / 2;
      const btnY = 160.2 * s;
      ctx.fillStyle = "rgba(28,20,15,0.92)";
      ctx.fillRect(btnX, btnY, btnW, btnH);
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = Math.max(1, 0.35 * s);
      ctx.strokeRect(btnX + 0.4, btnY + 0.4, btnW - 0.8, btnH - 0.8);
      ctx.font = `600 ${3.2 * s}px ${SANS}`;
      ctx.fillStyle = GOLD_HI;
      ctx.fillText("[R] \uB2E4\uC2DC \uC2DC\uC791, [M] \uC18C\uB9AC " + (st.muted ? "\uB054" : "\uCF2C"), W / 2, btnY + 5.4 * s);
      ns(ctx);
      ctx.textAlign = "left";
      this.hitboxes.push({ id: "restart", x: btnX, y: btnY, w: btnW, h: btnH });
      this.setSettlementMetrics(texts, s, { cardCount: 0, cards: [], minFontPx: 0, anyTruncated: false, anyOverflow: false }, END_SCREEN_SPOILER_PATTERNS_CH2);
    }
    /** 프레임 텍스트 수집 결과로 마감 메트릭을 확정한다(기본 숨김/개발자 노출 자동 검증용). */
    setSettlementMetrics(texts, s, dev, patterns = END_SCREEN_SPOILER_PATTERNS) {
      const spoilerTexts = [...new Set(patterns.filter((p) => texts.some((t) => t.includes(p))))];
      if (!dev) {
        this.settlementMetrics = {
          s,
          view: "clean",
          spoilerHidden: true,
          spoilerTexts,
          texts,
          cardCount: 0,
          cards: [],
          minFontPx: 0,
          anyTruncated: false,
          anyOverflow: false
        };
        return;
      }
      this.settlementMetrics = {
        s,
        view: "dev",
        spoilerHidden: false,
        spoilerTexts,
        texts,
        ...dev
      };
    }
    sectionTitle(txt, x, y, s) {
      const ctx = this.ctx;
      ctx.font = `700 ${4 * s}px ${SERIF}`;
      ctx.fillStyle = GOLD;
      hs(ctx);
      ctx.fillText(txt, x * s, y * s);
      ns(ctx);
      px(ctx, x * s, (y + 1.2) * s, 16 * s, 0.5 * s, "rgba(214,165,87,0.55)");
    }
    statCheck(label, ok, x, y, s, rightX = 102) {
      const ctx = this.ctx;
      const bx = x * s;
      const by = (y - 3.1) * s;
      ctx.fillStyle = ok ? "rgba(214,165,87,0.9)" : "rgba(60,56,58,0.8)";
      ctx.fillRect(bx, by, 3.2 * s, 3.2 * s);
      ctx.strokeStyle = ok ? GOLD_HI : "rgba(140,130,120,0.55)";
      ctx.lineWidth = Math.max(1, 0.25 * s);
      ctx.strokeRect(bx + 0.2, by + 0.2, 3.2 * s - 0.4, 3.2 * s - 0.4);
      ctx.font = `500 ${3.25 * s}px ${SANS}`;
      ctx.fillStyle = ok ? CREAM : "rgba(150,143,132,0.72)";
      ctx.fillText(label, bx + 4.8 * s, y * s);
      ctx.font = `600 ${2.7 * s}px ${SANS}`;
      ctx.textAlign = "right";
      ctx.fillStyle = ok ? GOLD_HI : "rgba(140,130,120,0.6)";
      ctx.fillText(ok ? "\uD68D\uB4DD" : "\uBBF8\uD68D\uB4DD", rightX * s, y * s);
      ctx.textAlign = "left";
    }
    statText(label, value, x, y, s, valueColor, rightX = 102) {
      const ctx = this.ctx;
      ctx.font = `500 ${3.25 * s}px ${SANS}`;
      ctx.fillStyle = DIM;
      ctx.fillText(label, x * s, y * s);
      ctx.font = `700 ${3.3 * s}px ${SANS}`;
      ctx.fillStyle = valueColor;
      ctx.textAlign = "right";
      ctx.fillText(value, rightX * s, y * s);
      ctx.textAlign = "left";
    }
    clipText(ctx, text, maxWidth) {
      if (ctx.measureText(text).width <= maxWidth) return text;
      let out = text;
      while (out.length > 1 && ctx.measureText(out + "...").width > maxWidth) out = out.slice(0, -1);
      return out + "...";
    }
  };

  // client/src/audio/soundMixer.ts
  var MONSTER_SFX_NAMES = ["mon_step", "mon_breath", "scare_slam", "scare_whisper"];
  var MONSTER_AUDIO_FILES = {
    mon_step: "mon_step.mp3",
    mon_breath: "mon_breath.mp3",
    scare_slam: "scare_slam.mp3",
    scare_whisper: "scare_whisper.mp3"
  };
  var MONSTER_AUDIO_RANGE = 260;
  function monsterDistanceGain(distance) {
    if (!Number.isFinite(distance) || distance >= MONSTER_AUDIO_RANGE) return 0;
    const att = Math.max(0, 1 - Math.max(0, distance) / MONSTER_AUDIO_RANGE);
    return Math.round((0.25 + 0.75 * Math.pow(att, 1.5)) * 1e3) / 1e3;
  }
  function monsterStepInterval(distance) {
    const att = Math.max(0, Math.min(1, 1 - Math.max(0, distance) / MONSTER_AUDIO_RANGE));
    return Math.round((0.72 - 0.28 * att) * 1e3) / 1e3;
  }
  var AUDIO_DIR = "./assets/audio/";
  var BGM_FILE = "bgm_ordel.mp3";
  var RAIN_FILE = "amb_rain.mp3";
  var STEP_FILES = {
    wet: ["step_wet_1.mp3", "step_wet_2.mp3", "step_wet_3.mp3"],
    stone: ["step_stone_1.mp3", "step_stone_2.mp3", "step_stone_3.mp3"]
  };
  var RAIN_OUTDOOR_FREQ = 2e4;
  var RAIN_INDOOR_FREQ = 620;
  var RAIN_OUTDOOR_GAIN = 0.5;
  var RAIN_INDOOR_GAIN = 0.14;
  var BGM_TRACK_GAIN = 0.85;
  var STEP_WALK_GAIN = 0.75;
  var STEP_RUN_MULT = 1.45;
  var SoundMixer = class {
    constructor() {
      __publicField(this, "ctx", null);
      __publicField(this, "master", null);
      /** BGM·빗소리 앰비언스 전용 버스 (설정 bgmVolume) */
      __publicField(this, "bgmGain", null);
      /** SE(효과음·심장박동·발걸음) 전용 버스 (설정 seVolume) */
      __publicField(this, "seGain", null);
      __publicField(this, "bgmVol", 0.7);
      __publicField(this, "seVol", 0.8);
      __publicField(this, "noiseBuffer", null);
      __publicField(this, "ambientStarted", false);
      __publicField(this, "muted", false);
      __publicField(this, "heartbeatTimer", 0);
      __publicField(this, "failed", false);
      /* ── iOS / iPadOS Safari 오디오 잠금 해제 진단 ── */
      __publicField(this, "unlockCount", 0);
      __publicField(this, "resumeCount", 0);
      __publicField(this, "silentPulseCount", 0);
      __publicField(this, "audioSessionType", null);
      /** 화면 밖 아쿠스매틱 사운드 스케줄러 상태 */
      __publicField(this, "ambienceTimer", 1.8);
      __publicField(this, "ambienceEvents", []);
      __publicField(this, "heartbeatCount", 0);
      /* ── 파일 오디오(BGM · 빗소리 · 발걸음) ── */
      /** 기존 절차적 드론·바람 폴백 버스 — 파일 BGM 이 로드되면 조용히 0 으로 내린다 */
      __publicField(this, "synthBus", null);
      __publicField(this, "bgmSource", null);
      __publicField(this, "bgmTrackGain", null);
      __publicField(this, "bgmBuffer", null);
      __publicField(this, "rainSource", null);
      __publicField(this, "rainFilter", null);
      __publicField(this, "rainGain", null);
      __publicField(this, "rainBuffer", null);
      __publicField(this, "stepBuffers", { wet: [], stone: [] });
      __publicField(this, "preloaded", /* @__PURE__ */ new Map());
      __publicField(this, "loadStarted", false);
      __publicField(this, "decodeStarted", false);
      __publicField(this, "bgmLoaded", false);
      __publicField(this, "rainLoaded", false);
      __publicField(this, "stepsLoaded", 0);
      __publicField(this, "bgmPlaying", false);
      __publicField(this, "rainPlaying", false);
      __publicField(this, "loadError", null);
      /** 빗소리 야외/실내 상태 */
      __publicField(this, "rainIndoor", false);
      __publicField(this, "rainFilterTarget", RAIN_OUTDOOR_FREQ);
      __publicField(this, "rainGainTarget", RAIN_OUTDOOR_GAIN);
      /** 발걸음 검증/디버그 기록 */
      __publicField(this, "stepLastVariant", { wet: -1, stone: -1 });
      __publicField(this, "stepTriggers", 0);
      __publicField(this, "stepTriggersBySurface", { wet: 0, stone: 0 });
      __publicField(this, "stepLog", []);
      __publicField(this, "lastStep", null);
      /* ── 제1장 v4 괴물 사운드(거리 감쇠) · 타이핑 틱 ── */
      __publicField(this, "monsterBuffers", {});
      __publicField(this, "monsterLoadedCount", 0);
      __publicField(this, "monsterSfxLog", []);
      __publicField(this, "lastMonsterSfx", null);
      __publicField(this, "monsterStepTimer", 0);
      __publicField(this, "monsterBreathTimer", 1.4);
      __publicField(this, "monsterProximity", { active: false, distance: 999, gain: 0, state: "idle" });
      __publicField(this, "monsterStepCount", 0);
      __publicField(this, "monsterBreathCount", 0);
      __publicField(this, "typeTicks", 0);
      __publicField(this, "lastTypeTick", null);
      /* ── 장치 퍼즐 해결 문 열림음(gate_open · 절차 합성, seGain 버스) ── */
      __publicField(this, "gateOpenCount", 0);
      __publicField(this, "gateOpenLog", []);
      __publicField(this, "lastGateOpen", null);
      __publicField(this, "doorCreakCount", 0);
      __publicField(this, "lastDoorCreak", null);
      /* ── 제2장 괴물 전용 사운드 시그니처 — 무거운 쇠/갑옷 끌림 + 희미한 청동 종 저역 공명(절차 합성, seGain 버스) ── */
      __publicField(this, "ch2DragGain", null);
      __publicField(this, "ch2DragFilter", null);
      __publicField(this, "ch2BellGain", null);
      __publicField(this, "ch2BellTrem", null);
      __publicField(this, "ch2SigBuilt", false);
      __publicField(this, "ch2SigTarget", { drag: 0, bell: 0 });
      __publicField(this, "ch2SigState", { active: false, state: "idle", distance: 999, moving: false, drag: 0, bell: 0 });
      /* ── 제2장 감정 훅 — 잠긴 문 너머 노크 · 종지기 잔재의 낮은 속삭임 · 마감 종소리 ── */
      __publicField(this, "doorKnockCount", 0);
      __publicField(this, "lastDoorKnock", null);
      __publicField(this, "relicMurmurCount", 0);
      __publicField(this, "endTollCount", 0);
      __publicField(this, "lastEndToll", null);
      try {
        this.preload();
      } catch {
      }
    }
    /** 오디오 파일 목록 — 키: bgm / rain / wet:0.. / stone:0.. */
    audioEntries() {
      const out = [
        { key: "bgm", url: AUDIO_DIR + BGM_FILE },
        { key: "rain", url: AUDIO_DIR + RAIN_FILE }
      ];
      for (const surface of ["wet", "stone"]) {
        STEP_FILES[surface].forEach((f, i) => out.push({ key: `${surface}:${i}`, url: AUDIO_DIR + f }));
      }
      for (const nm of MONSTER_SFX_NAMES) out.push({ key: `mon:${nm}`, url: AUDIO_DIR + MONSTER_AUDIO_FILES[nm] });
      return out;
    }
    preload() {
      if (this.loadStarted) return;
      if (typeof fetch !== "function") return;
      this.loadStarted = true;
      for (const { key, url } of this.audioEntries()) {
        try {
          const p = fetch(url).then((r) => r.ok ? r.arrayBuffer() : null).catch(() => null);
          this.preloaded.set(key, p);
        } catch {
          this.preloaded.set(key, Promise.resolve(null));
        }
      }
    }
    /** iOS 17+ Safari Audio Session — 'playback' 이면 무음 스위치(무음 모드)와 무관하게 웹 오디오가 재생된다 */
    applyIosAudioSession() {
      try {
        const nav = navigator;
        if (nav.audioSession && typeof nav.audioSession === "object") {
          nav.audioSession.type = "playback";
          this.audioSessionType = typeof nav.audioSession.type === "string" ? nav.audioSession.type : "playback";
        }
      } catch {
      }
    }
    hasIosAudioSession() {
      try {
        const nav = navigator;
        return !!nav.audioSession && typeof nav.audioSession === "object";
      } catch {
        return false;
      }
    }
    /** 1-샘플 무음 버퍼를 destination 으로 한 번 재생 — iOS Safari 구버전·특정 WebKit 에서 오디오 잠금을 확실히 푼다 */
    playSilentPulse() {
      if (!this.ctx || this.silentPulseCount > 0) return;
      try {
        const ctx = this.ctx;
        const buf = ctx.createBuffer(1, 1, ctx.sampleRate || 44100);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.onended = () => {
          try {
            src.disconnect();
          } catch {
          }
        };
        src.start(0);
        this.silentPulseCount++;
      } catch {
      }
    }
    /** ctx.state 가 running 이 아니면 항상 resume() — 'suspended' 뿐 아니라 iOS 의 'interrupted' 상태도 복구한다 */
    resumeContext() {
      if (!this.ctx) return;
      try {
        if (this.ctx.state !== "running") {
          void this.ctx.resume().catch(() => void 0);
          this.resumeCount++;
        }
      } catch {
      }
    }
    /** 백그라운드·탭 전환에서 돌아왔을 때(resumeIfNeeded) — iOS 'interrupted' 포함, running 이 아니면 항상 resume() */
    resumeIfNeeded() {
      if (this.failed) return;
      this.applyIosAudioSession();
      this.resumeContext();
    }
    /** 첫 사용자 입력 때 호출 — AudioContext 생성 + resume + 앰비언트 시작 + 파일 디코딩 시작 */
    unlock() {
      this.unlockCount++;
      if (this.failed) return;
      if (this.ctx) {
        if (this.ctx.state !== "running") {
          this.applyIosAudioSession();
          this.resumeContext();
        }
        if (this.silentPulseCount === 0) this.playSilentPulse();
        if (!this.decodeStarted) void this.tryDecodeLoaded();
        return;
      }
      try {
        const Ctor = window.AudioContext ?? window.webkitAudioContext;
        if (!Ctor) {
          this.failed = true;
          return;
        }
        this.applyIosAudioSession();
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.5;
        this.master.connect(this.ctx.destination);
        this.bgmGain = this.ctx.createGain();
        try {
          const now = this.ctx.currentTime;
          this.bgmGain.gain.setValueAtTime(1e-4, now);
          this.bgmGain.gain.linearRampToValueAtTime(Math.max(1e-4, this.bgmVol), now + 1.2);
        } catch {
          this.bgmGain.gain.value = this.bgmVol;
        }
        this.bgmGain.connect(this.master);
        this.seGain = this.ctx.createGain();
        this.seGain.gain.value = this.seVol;
        this.seGain.connect(this.master);
        this.noiseBuffer = this.makeNoise(this.ctx);
        this.startAmbient();
        this.ensureCh2MonsterSignature();
        this.resumeContext();
        this.playSilentPulse();
        void this.tryDecodeLoaded();
      } catch {
        this.failed = true;
        this.ctx = null;
        this.master = null;
      }
    }
    /** 응답·디코딩이 오래 걸려도 영원히 멈추지 않도록 제한 시간 뒤 폴백값으로 넘긴다 */
    waitOr(p, ms, fallback) {
      return new Promise((resolve) => {
        let done = false;
        const finish = (v) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(v);
        };
        const timer = setTimeout(() => finish(fallback), ms);
        p.then((v) => finish(v), () => finish(fallback));
      });
    }
    /** decodeAudioData — Promise 형·콜백 형(구형 WebKit) 모두 지원, 8초를 넘기면 포기하고 기존 합성음 폴백 유지 */
    decodeBuffer(ctx, ab, key) {
      return new Promise((resolve) => {
        let done = false;
        const finish = (buf) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(buf);
        };
        const timer = setTimeout(() => {
          this.loadError = `${key}: decode timeout`;
          finish(null);
        }, 8e3);
        try {
          const ret = ctx.decodeAudioData(
            ab,
            (buf) => finish(buf ?? null),
            (err) => {
              this.loadError = `${key}: ${String(err)}`;
              finish(null);
            }
          );
          if (ret && typeof ret.then === "function") {
            ret.then(
              (buf) => finish(buf ?? null),
              (err) => {
                this.loadError = `${key}: ${String(err)}`;
                finish(null);
              }
            );
          }
        } catch (err) {
          this.loadError = `${key}: ${String(err)}`;
          finish(null);
        }
      });
    }
    /** 미리 받아 둔 ArrayBuffer 들을 decodeAudioData → 준비된 트랙부터 바로 연결·페이드인 */
    async tryDecodeLoaded() {
      if (this.decodeStarted || !this.ctx) return;
      this.decodeStarted = true;
      try {
        this.preload();
        const ctx = this.ctx;
        const entries = this.audioEntries();
        const raw = await Promise.all(
          entries.map(async (e) => ({
            key: e.key,
            ab: await this.waitOr(this.preloaded.get(e.key) ?? Promise.resolve(null), 8e3, null)
          }))
        );
        for (const { key, ab } of raw) {
          if (!ab || !this.ctx) continue;
          const buf = await this.decodeBuffer(ctx, ab.slice(0), key);
          if (buf) this.onDecoded(key, buf);
        }
      } catch (err) {
        this.loadError = String(err);
      }
      this.postDecode();
    }
    onDecoded(key, buf) {
      if (key === "bgm") {
        this.bgmBuffer = buf;
      } else if (key === "rain") {
        this.rainBuffer = buf;
      } else if (key.startsWith("wet:") || key.startsWith("stone:")) {
        const [surface, idxStr] = key.split(":");
        const s = surface;
        const idx = parseInt(idxStr, 10);
        if (!Number.isFinite(idx)) return;
        this.stepBuffers[s][idx] = buf;
      } else if (key.startsWith("mon:")) {
        const nm = key.slice(4);
        if (MONSTER_AUDIO_FILES[nm]) this.monsterBuffers[nm] = buf;
      }
    }
    postDecode() {
      this.stepsLoaded = this.stepBuffers.wet.filter((b) => !!b).length + this.stepBuffers.stone.filter((b) => !!b).length;
      this.monsterLoadedCount = MONSTER_SFX_NAMES.filter((n) => !!this.monsterBuffers[n]).length;
      if (this.bgmBuffer && !this.bgmSource) this.startBgmTrack();
      if (this.rainBuffer && !this.rainSource) this.startRainTrack();
    }
    /** 로드된 BGM 트랙 시작 — 1.4초 페이드인, 기존 합성 드론·바람은 조용히 내린다 */
    startBgmTrack() {
      if (!this.ctx || !this.bgmGain || !this.bgmBuffer || this.bgmSource) return;
      try {
        const ctx = this.ctx;
        const src = ctx.createBufferSource();
        src.buffer = this.bgmBuffer;
        src.loop = true;
        const g = ctx.createGain();
        const now = ctx.currentTime;
        g.gain.setValueAtTime(1e-4, now);
        g.gain.linearRampToValueAtTime(BGM_TRACK_GAIN, now + 1.4);
        src.connect(g);
        g.connect(this.bgmGain);
        src.start(now);
        this.bgmSource = src;
        this.bgmTrackGain = g;
        this.bgmPlaying = true;
        this.bgmLoaded = true;
        if (this.synthBus) {
          try {
            this.synthBus.gain.setTargetAtTime(1e-4, now, 0.3);
          } catch {
          }
        }
      } catch (err) {
        this.loadError = `bgm-start: ${String(err)}`;
      }
    }
    /** 로드된 빗소리 트랙 시작 — lowpass 필터 + 1.2초 페이드인 */
    startRainTrack() {
      if (!this.ctx || !this.bgmGain || !this.rainBuffer || this.rainSource) return;
      try {
        const ctx = this.ctx;
        const src = ctx.createBufferSource();
        src.buffer = this.rainBuffer;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = this.rainFilterTarget;
        filter.Q.value = 0.6;
        const g = ctx.createGain();
        const now = ctx.currentTime;
        g.gain.setValueAtTime(1e-4, now);
        g.gain.linearRampToValueAtTime(Math.max(2e-4, this.rainGainTarget), now + 1.2);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.bgmGain);
        src.start(now);
        this.rainSource = src;
        this.rainFilter = filter;
        this.rainGain = g;
        this.rainPlaying = true;
        this.rainLoaded = true;
      } catch (err) {
        this.loadError = `rain-start: ${String(err)}`;
      }
    }
    /**
     * 실내/야외 빗소리 반응 — 실내(경비실·종루 지하)면 lowpass 620 Hz + 낮은 이득으로 먹먹하게,
     * 야외(광장·성문)면 lowpass 20 kHz + 이득 0.50 으로 선명하게. main 이 매 프레임 호출(변화 없으면 무시).
     */
    setIndoor(indoor) {
      if (this.rainIndoor === indoor) return;
      this.rainIndoor = indoor;
      this.rainFilterTarget = indoor ? RAIN_INDOOR_FREQ : RAIN_OUTDOOR_FREQ;
      this.rainGainTarget = indoor ? RAIN_INDOOR_GAIN : RAIN_OUTDOOR_GAIN;
      if (this.ctx) {
        try {
          const now = this.ctx.currentTime;
          if (this.rainFilter) this.rainFilter.frequency.setTargetAtTime(this.rainFilterTarget, now, 0.14);
          if (this.rainGain) this.rainGain.gain.setTargetAtTime(this.rainGainTarget, now, 0.14);
        } catch {
        }
      }
    }
    setMuted(m) {
      this.muted = m;
      if (this.master && this.ctx) {
        try {
          this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.03);
        } catch {
        }
      }
    }
    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }
    /** 설정 메뉴 — BGM 음량(BGM + 빗소리)과 SE 음량(발걸음 + 기존 SFX)을 0..1 로 따로 조절한다. */
    setVolumes(bgm, se) {
      this.bgmVol = Math.min(1, Math.max(0, bgm));
      this.seVol = Math.min(1, Math.max(0, se));
      try {
        if (this.ctx && this.bgmGain) this.bgmGain.gain.setTargetAtTime(this.bgmVol, this.ctx.currentTime, 0.03);
        if (this.ctx && this.seGain) this.seGain.gain.setTargetAtTime(this.seVol, this.ctx.currentTime, 0.03);
      } catch {
      }
    }
    getVolumes() {
      return { bgm: this.bgmVol, se: this.seVol };
    }
    makeNoise(ctx) {
      const len = Math.floor(ctx.sampleRate * 2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
      }
      return buf;
    }
    /** 기존 절차적 앰비언트(드론+바람) — 파일 BGM 로드 전/실패 시 폴백으로 synthBus 에 연결 */
    startAmbient() {
      if (!this.ctx || !this.master || this.ambientStarted) return;
      this.ambientStarted = true;
      try {
        const ctx = this.ctx;
        const bgmBus = this.bgmGain ?? this.master;
        const synthBus = ctx.createGain();
        synthBus.gain.value = 1;
        synthBus.connect(bgmBus);
        this.synthBus = synthBus;
        const droneGain = ctx.createGain();
        droneGain.gain.value = 0.05;
        droneGain.connect(synthBus);
        const osc1 = ctx.createOscillator();
        osc1.type = "sine";
        osc1.frequency.value = 55;
        const osc2 = ctx.createOscillator();
        osc2.type = "triangle";
        osc2.frequency.value = 82.4;
        const osc2Gain = ctx.createGain();
        osc2Gain.gain.value = 0.35;
        osc1.connect(droneGain);
        osc2.connect(osc2Gain);
        osc2Gain.connect(droneGain);
        osc1.start();
        osc2.start();
        const lfo = ctx.createOscillator();
        lfo.type = "sine";
        lfo.frequency.value = 0.07;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.022;
        lfo.connect(lfoGain);
        lfoGain.connect(droneGain.gain);
        lfo.start();
        if (this.noiseBuffer) {
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          src.loop = true;
          const filter = ctx.createBiquadFilter();
          filter.type = "bandpass";
          filter.frequency.value = 340;
          filter.Q.value = 0.6;
          const windGain = ctx.createGain();
          windGain.gain.value = 0.06;
          src.connect(filter);
          filter.connect(windGain);
          windGain.connect(synthBus);
          src.start();
        }
      } catch {
      }
    }
    tone(freq, dur, type, vol, slideTo, delay = 0) {
      if (!this.ctx || !this.master) return;
      try {
        const ctx = this.ctx;
        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (slideTo !== void 0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
        g.gain.setValueAtTime(1e-4, now);
        g.gain.exponentialRampToValueAtTime(vol, now + 8e-3);
        g.gain.exponentialRampToValueAtTime(1e-4, now + dur);
        osc.connect(g);
        g.connect(this.seGain ?? this.master);
        osc.start(now);
        osc.stop(now + dur + 0.03);
      } catch {
      }
    }
    noiseBurst(dur, vol, filterFreq, delay = 0) {
      if (!this.ctx || !this.master || !this.noiseBuffer) return;
      try {
        const ctx = this.ctx;
        const now = ctx.currentTime + delay;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = filterFreq;
        filter.Q.value = 1.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(1e-4, now);
        g.gain.exponentialRampToValueAtTime(vol, now + 6e-3);
        g.gain.exponentialRampToValueAtTime(1e-4, now + dur);
        src.connect(filter);
        filter.connect(g);
        g.connect(this.seGain ?? this.master);
        src.start(now);
        src.stop(now + dur + 0.03);
      } catch {
      }
    }
    /**
     * 발걸음 재생 — 걷기 접촉 프레임(col 1 / col 3 전환)마다 정확히 1회 호출된다.
     * 변형을 번갈아 고르고 ±7% 랜덤 피치, 달리기는 ×1.45 음량 + 4% 빠르게.
     * 클립이 없으면 기존 합성 'step' 노이즈 버스트로 폴백하고 기록은 그대로 남긴다.
     */
    playStep(surface = "wet", running = false) {
      const buffers = (this.stepBuffers[surface] ?? []).filter((b) => !!b);
      const now = this.ctx ? this.ctx.currentTime : 0;
      let event;
      if (this.ctx && !this.muted && buffers.length > 0) {
        try {
          const ctx = this.ctx;
          let idx;
          if (buffers.length === 1) {
            idx = 0;
          } else {
            const last = this.stepLastVariant[surface];
            if (last < 0) idx = Math.floor(Math.random() * buffers.length);
            else idx = (last + 1 + Math.floor(Math.random() * (buffers.length - 1))) % buffers.length;
          }
          this.stepLastVariant[surface] = idx;
          const src = ctx.createBufferSource();
          src.buffer = buffers[idx];
          const rate = 1 + (Math.random() * 2 - 1) * 0.07 + (running ? 0.04 : 0);
          src.playbackRate.value = rate;
          const g = ctx.createGain();
          const gain = STEP_WALK_GAIN * (running ? STEP_RUN_MULT : 1);
          g.gain.value = gain;
          src.connect(g);
          g.connect(this.seGain ?? this.master);
          src.start(now);
          event = {
            surface,
            variant: idx + 1,
            rate: Math.round(rate * 1e3) / 1e3,
            running,
            gain: Math.round(gain * 1e3) / 1e3,
            t: Math.round(now * 1e3) / 1e3,
            fallback: false
          };
        } catch {
          this.play("step");
          event = {
            surface,
            variant: 0,
            rate: 1,
            running,
            gain: 0,
            t: Math.round(now * 1e3) / 1e3,
            fallback: true
          };
        }
      } else {
        this.play("step");
        event = {
          surface,
          variant: 0,
          rate: 1,
          running,
          gain: 0,
          t: Math.round(now * 1e3) / 1e3,
          fallback: true
        };
      }
      this.stepTriggers++;
      this.stepTriggersBySurface[surface] = (this.stepTriggersBySurface[surface] ?? 0) + 1;
      this.lastStep = event;
      this.stepLog.push(event);
      if (this.stepLog.length > 16) this.stepLog.shift();
    }
    /**
     * 괴물 사운드 재생 — seGain 버스로 라우팅(seVolume 연동).
     * 버퍼가 없으면(오디오 차단·로드 실패) 기존 절차 합성음으로 조용히 폴백한다.
     */
    playMonsterSfx(name, opts = {}) {
      const gain = Math.max(0, Math.min(2, opts.gain ?? 1));
      const distance = opts.distance ?? 0;
      const now = this.ctx ? this.ctx.currentTime : 0;
      let event;
      const buf = this.monsterBuffers[name];
      if (this.ctx && !this.muted && buf) {
        try {
          const ctx = this.ctx;
          const src = ctx.createBufferSource();
          src.buffer = buf;
          const rate = opts.rate ?? 1 + (Math.random() * 2 - 1) * 0.03;
          src.playbackRate.value = rate;
          const g = ctx.createGain();
          g.gain.value = gain;
          src.connect(g);
          g.connect(this.seGain ?? this.master);
          src.start(now);
          event = {
            name,
            gain: Math.round(gain * 1e3) / 1e3,
            distance: Math.round(distance),
            scare: !!opts.scare,
            fallback: false,
            t: Math.round(now * 1e3) / 1e3
          };
        } catch {
          this.playMonsterFallback(name, gain);
          event = { name, gain: Math.round(gain * 1e3) / 1e3, distance: Math.round(distance), scare: !!opts.scare, fallback: true, t: Math.round(now * 1e3) / 1e3 };
        }
      } else {
        if (this.ctx && !this.muted) this.playMonsterFallback(name, gain);
        event = { name, gain: Math.round(gain * 1e3) / 1e3, distance: Math.round(distance), scare: !!opts.scare, fallback: true, t: Math.round(now * 1e3) / 1e3 };
      }
      this.lastMonsterSfx = event;
      this.monsterSfxLog.push(event);
      if (this.monsterSfxLog.length > 24) this.monsterSfxLog.shift();
      return event;
    }
    /** 파일이 없을 때의 절차 합성 폴백 — 기존 tone/noiseBurst(seGain 라우팅) 재사용 */
    playMonsterFallback(name, gain) {
      if (name === "mon_step") {
        this.tone(58, 0.2, "sine", 0.16 * gain, 36);
        this.noiseBurst(0.12, 0.07 * gain, 1400);
      } else if (name === "mon_breath") {
        this.tone(52, 1.3, "sawtooth", 0.1 * gain, 44);
        this.noiseBurst(0.9, 0.06 * gain, 340);
      } else if (name === "scare_slam") {
        this.noiseBurst(0.3, 0.28 * gain, 900);
        this.tone(46, 0.7, "sine", 0.22 * gain, 30);
        this.tone(150, 0.9, "triangle", 0.06 * gain, 132);
      } else {
        this.noiseBurst(0.14, 0.07 * gain, 1900);
        this.noiseBurst(0.18, 0.05 * gain, 2600, 0.16);
        this.tone(1870, 0.6, "sine", 0.03 * gain);
      }
    }
    /**
     * 괴물 거리 감쇠 앰비언트 — main 이 매 프레임 호출.
     * · 무겁고 쇠 끌리는 발소리(mon_step): 움직일 때 거리에 비례한 간격·음량으로
     * · 낮은 금속성 호흡/으르렁(mon_breath): 가까울수록 자주, 추격/수색 중에는 더 잦게
     * 거리가 MONSTER_AUDIO_RANGE(260px) 밖이면 전혀 들리지 않는다.
     */
    updateMonsterAudio(dt, opts) {
      if (!opts.active) {
        this.monsterProximity = { active: false, distance: Math.round(opts.distance), gain: 0, state: opts.state };
        this.monsterStepTimer = 0;
        this.monsterBreathTimer = Math.min(this.monsterBreathTimer, 1.2);
        this.updateCh2MonsterSignature(opts, 0);
        return;
      }
      const gain = monsterDistanceGain(opts.distance);
      this.monsterProximity = { active: true, distance: Math.round(opts.distance), gain, state: opts.state };
      this.updateCh2MonsterSignature(opts, gain);
      if (!this.ctx || this.muted || gain <= 0) return;
      if (opts.moving) {
        this.monsterStepTimer -= dt;
        if (this.monsterStepTimer <= 0) {
          this.monsterStepTimer = monsterStepInterval(opts.distance);
          this.monsterStepCount++;
          this.playMonsterSfx("mon_step", {
            gain: Math.round(gain * 0.82 * 1e3) / 1e3,
            rate: 0.9 + 0.12 * gain,
            distance: opts.distance,
            scare: false
          });
        }
      } else {
        this.monsterStepTimer = Math.min(this.monsterStepTimer, 0.1);
      }
      this.monsterBreathTimer -= dt;
      if (this.monsterBreathTimer <= 0) {
        const tense = opts.state === "chase" || opts.state === "search" || opts.state === "suspicious";
        this.monsterBreathTimer = tense ? 1.7 + Math.random() * 1.5 : 3.6 + Math.random() * 3;
        this.monsterBreathCount++;
        this.playMonsterSfx("mon_breath", {
          gain: Math.round((0.2 + 0.62 * Math.pow(gain, 1.35)) * (tense ? 1 : 0.82) * 1e3) / 1e3,
          rate: 0.94 + 0.08 * gain,
          distance: opts.distance,
          scare: false
        });
      }
    }
    /**
     * 대화 타이핑 틱 — 화자별 기본 톤(tone, Hz)을 살짝 흔들어 아주 작게 찍는다.
     * seGain 버스로 라우팅되어 설정의 효과음(SE) 음량에 그대로 반응한다.
     */
    playTypeTick(tone) {
      if (!this.ctx || this.muted) return;
      const freq = tone * (0.93 + Math.random() * 0.14);
      this.tone(freq, 0.024, "triangle", 0.032);
      this.typeTicks++;
      this.lastTypeTick = { tone, freq: Math.round(freq * 10) / 10, gain: 0.032, t: Math.round(this.ctx.currentTime * 1e3) / 1e3 };
    }
    play(name) {
      if (!this.ctx || this.muted) return;
      switch (name) {
        case "step":
          this.noiseBurst(0.07, 0.07, 420 + Math.random() * 120);
          break;
        case "ui":
          this.tone(520, 0.05, "square", 0.05);
          break;
        case "clue":
          this.tone(660, 0.09, "triangle", 0.12);
          this.tone(880, 0.14, "triangle", 0.1, void 0, 0.08);
          break;
        case "key":
          this.tone(740, 0.08, "square", 0.07);
          this.tone(1100, 0.16, "triangle", 0.11, void 0, 0.07);
          this.tone(1480, 0.2, "sine", 0.06, void 0, 0.14);
          break;
        case "lever":
          this.noiseBurst(0.08, 0.16, 900);
          this.tone(160, 0.14, "square", 0.12, 90);
          break;
        case "lantern":
          this.noiseBurst(0.05, 0.1, 2200);
          this.tone(420, 0.06, "triangle", 0.06);
          break;
        case "shutter":
          this.noiseBurst(0.06, 0.12, 1500);
          this.tone(240, 0.08, "square", 0.07, 160);
          break;
        case "chime":
          this.tone(392, 0.5, "sine", 0.12);
          this.tone(523.25, 0.6, "sine", 0.1, void 0, 0.12);
          this.tone(659.25, 0.8, "sine", 0.08, void 0, 0.24);
          break;
        case "stinger":
          this.tone(110, 0.8, "sawtooth", 0.14, 55);
          this.tone(233, 0.7, "sawtooth", 0.08, 116);
          this.noiseBurst(0.5, 0.14, 180);
          break;
        case "caught":
          this.tone(90, 0.5, "sawtooth", 0.2, 40);
          this.noiseBurst(0.35, 0.22, 260);
          break;
        case "hide":
          this.noiseBurst(0.18, 0.1, 300);
          this.tone(180, 0.16, "sine", 0.07, 120);
          break;
        case "unhide":
          this.noiseBurst(0.12, 0.08, 360);
          break;
        case "bell":
          this.tone(196, 1.2, "sine", 0.16);
          this.tone(392, 1, "sine", 0.07);
          this.tone(587, 0.8, "sine", 0.04, void 0, 0.02);
          break;
        case "bellDrop":
          this.tone(73.4, 2, "sine", 0.24, 65);
          this.tone(146.8, 1.85, "sine", 0.12, 138, 0.01);
          this.tone(220.5, 1.6, "triangle", 0.06, 208, 0.02);
          this.tone(293.7, 1.2, "sine", 0.035, void 0, 0.03);
          this.noiseBurst(0.35, 0.09, 180);
          this.noiseBurst(0.5, 0.05, 95, 0.08);
          break;
        case "tinnitus":
          this.tone(4200, 0.55, "sine", 0.035, 3600);
          this.tone(6200, 0.35, "sine", 0.016, 5400, 0.03);
          break;
        case "settle":
          this.tone(220, 0.9, "sine", 0.12);
          this.tone(329.6, 0.9, "sine", 0.08, void 0, 0.18);
          this.tone(440, 1.2, "sine", 0.07, void 0, 0.36);
          break;
        case "lanternIgnite":
          this.noiseBurst(0.05, 0.12, 2400);
          this.tone(420, 0.06, "triangle", 0.07);
          this.tone(680, 0.1, "sine", 0.055, 860, 0.03);
          this.tone(1180, 0.12, "sine", 0.03, 980, 0.08);
          break;
        case "death":
          this.tone(74, 1.1, "sawtooth", 0.22, 28);
          this.tone(37, 1.3, "sine", 0.2, 22, 0.02);
          this.noiseBurst(0.5, 0.24, 170);
          this.noiseBurst(0.3, 0.1, 90, 0.08);
          break;
        case "save":
          this.tone(523.25, 0.4, "sine", 0.07);
          this.tone(783.99, 0.55, "sine", 0.05, void 0, 0.1);
          break;
        case "titleBell":
          this.tone(98, 1.5, "sine", 0.16, 92);
          this.tone(196, 1.2, "sine", 0.07, void 0, 0.03);
          this.tone(392, 0.8, "triangle", 0.03, void 0, 0.05);
          break;
        case "endToll":
          this.tone(73.4, 3.6, "sine", 0.13, 68);
          this.tone(146.8, 3, "sine", 0.07, 140, 0.02);
          this.tone(220, 2.3, "triangle", 0.036, 214, 0.045);
          this.tone(293.7, 1.5, "sine", 0.018, void 0, 0.07);
          this.noiseBurst(0.45, 0.045, 150, 0.02);
          this.endTollCount++;
          this.lastEndToll = { t: Math.round((this.ctx ? this.ctx.currentTime : 0) * 1e3) / 1e3, freq: 73.4, gain: 0.13, bus: "seGain", synth: true };
          break;
        case "doorKnock":
          for (const d of [0, 0.44, 0.92]) {
            this.tone(62, 0.24, "sine", 0.16, 36, d);
            this.noiseBurst(0.17, 0.085, 130, d);
            this.tone(122, 0.1, "triangle", 0.032, 68, d + 5e-3);
          }
          this.noiseBurst(0.5, 0.022, 310, 1.32);
          this.doorKnockCount++;
          this.lastDoorKnock = { t: Math.round((this.ctx ? this.ctx.currentTime : 0) * 1e3) / 1e3, knocks: 3, bus: "seGain", synth: true, gain: 0.16 };
          break;
        case "relicMurmur":
          this.noiseBurst(0.2, 0.032, 420);
          this.tone(118, 0.24, "sine", 0.042, 94);
          this.noiseBurst(0.16, 0.026, 520, 0.26);
          this.tone(103, 0.22, "sine", 0.034, 86, 0.26);
          this.relicMurmurCount++;
          break;
        case "scratch":
          this.noiseBurst(0.06, 0.055, 2600 + Math.random() * 900);
          this.noiseBurst(0.11, 0.04, 3400 + Math.random() * 700, 0.035);
          break;
        case "distantStep":
          this.tone(58, 0.16, "sine", 0.055, 40);
          this.noiseBurst(0.09, 0.035, 190);
          this.tone(54, 0.14, "sine", 0.04, 38, 0.22);
          break;
        case "windGust":
          this.noiseBurst(1.1, 0.045, 310);
          this.noiseBurst(0.85, 0.03, 520, 0.18);
          break;
        case "recordStamp":
          this.noiseBurst(0.045, 0.16, 1400);
          this.tone(196, 0.09, "triangle", 0.11, 150);
          this.tone(392, 0.26, "sine", 0.07, 384, 0.01);
          this.tone(587.3, 0.32, "sine", 0.04, void 0, 0.035);
          break;
        case "reverseInk":
          this.tone(329.6, 0.42, "triangle", 0.09, 233.1);
          this.tone(466.2, 0.36, "sawtooth", 0.035, 329.6, 0.04);
          this.tone(110, 0.5, "sine", 0.1, 146.8, 0.02);
          this.noiseBurst(0.3, 0.085, 620, 0);
          this.noiseBurst(0.22, 0.05, 880, 0.09);
          break;
        case "reclaim":
          this.tone(233.1, 0.3, "triangle", 0.07, 329.6);
          this.tone(329.6, 0.34, "sine", 0.075, 440, 0.05);
          this.tone(659.25, 0.5, "sine", 0.05, void 0, 0.12);
          this.noiseBurst(0.05, 0.09, 1800, 0.02);
          break;
        case "caughtGrace":
          this.tone(58, 0.16, "sine", 0.18, 40);
          this.noiseBurst(0.1, 0.07, 120);
          this.tone(52, 0.18, "sine", 0.14, 36, 0.2);
          this.noiseBurst(0.1, 0.055, 110, 0.2);
          break;
        default:
          break;
      }
    }
    /**
     * 제2장 괴물 전용 사운드 시그니처 노드 구축 — 첫 unlock 때 한 번만.
     *  · 쇠/갑옷 끌림: 갈색 잡음 → lowpass(180~260Hz) → ch2DragGain → seGain
     *  · 청동 종 저역 공명: 65.4 · 98.1 · 130.8Hz 사인 배음 → 느린 0.23Hz 트레몰로 → ch2BellGain → seGain
     * 두 레이어 모두 기본 이득 0으로 두고 updateCh2MonsterSignature 가 거리·상태로만 올린다(클리핑 없음).
     */
    ensureCh2MonsterSignature() {
      if (this.ch2SigBuilt || !this.ctx || !this.noiseBuffer) return;
      try {
        const ctx = this.ctx;
        const bus = this.seGain ?? this.master;
        if (!bus) return;
        const dragGain = ctx.createGain();
        dragGain.gain.value = 0;
        dragGain.connect(bus);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 190;
        filter.Q.value = 0.8;
        const nsrc = ctx.createBufferSource();
        nsrc.buffer = this.noiseBuffer;
        nsrc.loop = true;
        nsrc.connect(filter);
        filter.connect(dragGain);
        nsrc.start();
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = 47;
        const oscLp = ctx.createBiquadFilter();
        oscLp.type = "lowpass";
        oscLp.frequency.value = 130;
        const oscG = ctx.createGain();
        oscG.gain.value = 0.3;
        osc.connect(oscLp);
        oscLp.connect(oscG);
        oscG.connect(dragGain);
        osc.start();
        const bellGain = ctx.createGain();
        bellGain.gain.value = 0;
        bellGain.connect(bus);
        const trem = ctx.createGain();
        trem.gain.value = 0.7;
        trem.connect(bellGain);
        for (const [f, g] of [
          [65.4, 0.5],
          [98.1, 0.27],
          [130.8, 0.15]
        ]) {
          const o = ctx.createOscillator();
          o.type = "sine";
          o.frequency.value = f;
          const og = ctx.createGain();
          og.gain.value = g;
          o.connect(og);
          og.connect(trem);
          o.start();
        }
        const lfo = ctx.createOscillator();
        lfo.type = "sine";
        lfo.frequency.value = 0.23;
        const lfoG = ctx.createGain();
        lfoG.gain.value = 0.25;
        lfo.connect(lfoG);
        lfoG.connect(trem.gain);
        lfo.start();
        this.ch2DragGain = dragGain;
        this.ch2DragFilter = filter;
        this.ch2BellGain = bellGain;
        this.ch2BellTrem = trem;
        this.ch2SigBuilt = true;
      } catch {
        this.ch2SigBuilt = false;
      }
    }
    /**
     * 제2장 괴물 시그니처 레이어 갱신 — main 이 매 프레임 호출(updateMonsterAudio 내부).
     * 순찰은 아주 옅게, 의심·수색에서 오르고 추격에서 가장 묵직하다. 거리가 260px 밖이면 0.
     * 두 레이어 합산 최대 0.28(끌림) + 0.18(공명) = 0.46 을 넘지 않아 seGain·master 를 거쳐도 클리핑이 없다.
     */
    updateCh2MonsterSignature(opts, proximity) {
      const st = opts.active ? opts.state : "idle";
      const mult = st === "chase" ? 1 : st === "search" ? 0.72 : st === "suspicious" ? 0.6 : st === "patrol" ? 0.45 : 0;
      const g = opts.active ? proximity : 0;
      const drag = Math.round(g * mult * 0.28 * (opts.moving ? 1 : 0.5) * 1e3) / 1e3;
      const bell = Math.round(g * mult * 0.18 * 1e3) / 1e3;
      this.ch2SigTarget = { drag, bell };
      this.ch2SigState = {
        active: opts.active,
        state: st,
        distance: Math.round(opts.distance),
        moving: !!opts.moving,
        drag: this.ch2DragGain ? Math.round(this.ch2DragGain.gain.value * 1e3) / 1e3 : 0,
        bell: this.ch2BellGain ? Math.round(this.ch2BellGain.gain.value * 1e3) / 1e3 : 0
      };
      if (!this.ctx || !this.ch2SigBuilt || this.muted) return;
      try {
        const now = this.ctx.currentTime;
        const tc = opts.active ? 0.22 : 0.5;
        if (this.ch2DragGain) this.ch2DragGain.gain.setTargetAtTime(drag, now, tc);
        if (this.ch2BellGain) this.ch2BellGain.gain.setTargetAtTime(bell, now, tc);
        if (this.ch2DragFilter) {
          const f = 160 + 70 * g + (st === "chase" ? 40 : 0);
          this.ch2DragFilter.frequency.setTargetAtTime(f, now, 0.3);
        }
      } catch {
      }
    }
    /**
     * 괴물 경계 수치에 따라 심장 박동음을 울린다. main 이 매 프레임 호출.
     * 추격/은신 중에는 간격이 짧아지고 박동이 더 무겁게 두드린다.
     */
    updateHeartbeat(dt, alert, chase, opts = {}) {
      if (!this.ctx || this.muted) {
        this.heartbeatTimer = 0;
        return;
      }
      if (alert < 0.35) {
        this.heartbeatTimer = 0;
        return;
      }
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        const tense = chase || !!opts.hidden;
        const interval = chase ? 0.36 : opts.hidden ? 0.55 : 0.75;
        const vol = tense ? 0.22 : 0.16;
        this.heartbeatTimer = interval;
        this.heartbeatCount++;
        this.tone(58, 0.12, "sine", vol, 42);
        this.tone(50, 0.1, "sine", vol * 0.66, 38, 0.14);
        if (tense) this.tone(84, 0.07, "triangle", 0.05, 64, 0.02);
      }
    }
    /**
     * 화면 밖 아쿠스매틱 앰비언스 — 긁힘, 바람, 멀리서 들리는 발소리를 무작위 간격으로 울린다.
     * main 이 매 프레임 호출한다(탐색 중일 때만 active=true).
     */
    updateAmbience(dt, opts) {
      if (!this.ctx || this.muted || !opts.active) return;
      this.ambienceTimer -= dt;
      if (this.ambienceTimer > 0) return;
      const tense = opts.chase || opts.hidden || opts.alert > 0.35;
      this.ambienceTimer = tense ? 1.5 + Math.random() * 2.2 : 2.8 + Math.random() * 3.8;
      const roll = Math.random();
      let name;
      if (opts.chase) name = roll < 0.5 ? "distantStep" : roll < 0.8 ? "scratch" : "windGust";
      else if (opts.outdoor) name = roll < 0.42 ? "windGust" : roll < 0.72 ? "scratch" : "distantStep";
      else name = roll < 0.5 ? "scratch" : roll < 0.84 ? "distantStep" : "windGust";
      this.play(name);
      this.ambienceEvents.push(name);
      if (this.ambienceEvents.length > 8) this.ambienceEvents.shift();
    }
    /**
     * 장치 퍼즐 해결 — 묵직하지만 과하게 시끄럽지 않은 철문/석문 개방음(절차 합성, seGain 버스).
     *  · chain_latch: 쇠사슬 풀리는 짧은 금속 탈칵
     *  · gear_ratchet: 기계 톱니/쇠사슬이 감기는 낮은 규칙적 딸깍(점점 높아짐)
     *  · stone_grind: 돌/철문이 마찰하며 올라가는 낮은 잡음 + 저음
     *  · wood_creak(withWood): 뒤따라 벌컥 열리는 나무문 경첩 삐걱 + 짧은 탁
     */
    playGateOpen(opts = {}) {
      const withWood = !!opts.withWood;
      const now = this.ctx ? this.ctx.currentTime : 0;
      const parts = [];
      if (this.ctx && !this.muted) {
        this.tone(186, 0.12, "square", 0.05, 122);
        this.noiseBurst(0.055, 0.045, 1700);
        parts.push("chain_latch");
        for (let i = 0; i < 8; i++) {
          const d = 0.12 + i * 0.125;
          const f = 205 + i * 15;
          this.tone(f, 0.05, "square", 0.024, f * 0.9, d);
          this.noiseBurst(0.04, 0.022, 880 + i * 46, d);
        }
        parts.push("gear_ratchet");
        this.noiseBurst(0.5, 0.05, 150, 0.1);
        this.noiseBurst(0.55, 0.046, 190, 0.6);
        this.tone(58, 1.25, "sawtooth", 0.03, 44, 0.12);
        parts.push("stone_grind");
        if (withWood) {
          this.tone(316, 0.09, "triangle", 0.05, 236, 0.77);
          this.noiseBurst(0.12, 0.042, 520, 0.8);
          this.tone(94, 0.14, "sine", 0.055, 68, 1);
          parts.push("wood_creak");
        }
      } else if (!this.ctx || this.muted) {
        parts.push("muted");
      }
      const ev = {
        target: opts.target ?? "door",
        withWood,
        parts,
        bus: "seGain",
        synth: true,
        t: Math.round(now * 1e3) / 1e3
      };
      this.lastGateOpen = ev;
      this.gateOpenCount++;
      this.gateOpenLog.push(ev);
      if (this.gateOpenLog.length > 8) this.gateOpenLog.shift();
      return ev;
    }
    /** 나무문 경첩 삐걱 + 짧은 탁 — seGain 버스, 컷신이 나무문 스윙을 그릴 때 함께 호출 */
    playDoorCreak() {
      const now = this.ctx ? this.ctx.currentTime : 0;
      if (this.ctx && !this.muted) {
        this.tone(330, 0.08, "triangle", 0.05, 250);
        this.noiseBurst(0.11, 0.04, 540);
        this.tone(98, 0.13, "sine", 0.055, 70, 0.16);
      }
      const ev = { parts: ["wood_creak", "thud"], bus: "seGain", t: Math.round(now * 1e3) / 1e3 };
      this.lastDoorCreak = ev;
      this.doorCreakCount++;
      return ev;
    }
    /** 검증/디버그용 — 로드 상태·빗소리 로우패스·발걸음 트리거 기록 */
    debugInfo() {
      const round3 = (v) => Math.round(v * 1e3) / 1e3;
      const filterFreq = this.rainFilter ? Math.round(this.rainFilter.frequency.value) : null;
      return {
        unlocked: !!this.ctx,
        ambienceEvents: [...this.ambienceEvents],
        heartbeatCount: this.heartbeatCount,
        ambienceTimer: Math.round(this.ambienceTimer * 100) / 100,
        bgmVolume: this.bgmVol,
        seVolume: this.seVol,
        /* 버스 라우팅 — bgmVolume → BGM + 빗소리 · seVolume → 발걸음 + 기존 SFX */
        routing: { bgm: "bgmGain", rain: "bgmGain", sfx: "seGain", steps: "seGain" },
        // 제1장 v4 추가 버스 매핑 — 괴물 사운드· 타이핑 틱도 seVolume 버스(seGain)
        routingV4: { monsterSfx: "seGain", typing: "seGain", scare: "seGain" },
        /* 파일 오디오 로드 상태 */
        bgmLoaded: this.bgmLoaded,
        rainLoaded: this.rainLoaded,
        stepsLoaded: this.stepsLoaded,
        stepClips: {
          wet: this.stepBuffers.wet.filter((b) => !!b).length,
          stone: this.stepBuffers.stone.filter((b) => !!b).length
        },
        bgmDuration: this.bgmBuffer ? round3(this.bgmBuffer.duration) : 0,
        rainDuration: this.rainBuffer ? round3(this.rainBuffer.duration) : 0,
        bgmPlaying: this.bgmPlaying,
        rainPlaying: this.rainPlaying,
        /* 폴백/버스 상태 */
        synthAmbientActive: !this.bgmLoaded && this.ambientStarted,
        synthAmbientGain: this.synthBus ? round3(this.synthBus.gain.value) : null,
        bgmTrackGain: this.bgmTrackGain ? round3(this.bgmTrackGain.gain.value) : null,
        bgmBusGain: this.bgmGain ? round3(this.bgmGain.gain.value) : null,
        seBusGain: this.seGain ? round3(this.seGain.gain.value) : null,
        contextState: this.ctx ? this.ctx.state : "none",
        /* iOS / iPadOS Safari 오디오 잠금 해제 진단 — state('interrupted' 포함) · audioSession.type · unlock 호출 수 */
        iosUnlock: {
          state: this.ctx ? this.ctx.state : "none",
          audioSessionType: this.audioSessionType,
          hasAudioSession: this.hasIosAudioSession(),
          unlockCount: this.unlockCount,
          resumeCount: this.resumeCount,
          silentPulsePlayed: this.silentPulseCount > 0
        },
        loadError: this.loadError,
        /* 실내/야외 빗소리 로우패스 */
        rainIndoor: this.rainIndoor,
        rainLowpassActive: this.rainIndoor && this.rainFilterTarget <= 1e3,
        rainFilterFreq: filterFreq,
        rainFilterTarget: this.rainFilterTarget,
        rainGain: this.rainGain ? round3(this.rainGain.gain.value) : null,
        rainGainTarget: this.rainGainTarget,
        /* 발걸음 트리거 기록 */
        stepTriggers: this.stepTriggers,
        stepTriggersBySurface: { ...this.stepTriggersBySurface },
        lastStep: this.lastStep ? { ...this.lastStep } : null,
        stepLog: this.stepLog.slice(-16).map((e) => ({ ...e })),
        /* 제1장 v4 괴물 사운드 로드 상태 · 거리 감쇠 · 타이핑 틱 */
        monsterSfxLoaded: {
          mon_step: !!this.monsterBuffers.mon_step,
          mon_breath: !!this.monsterBuffers.mon_breath,
          scare_slam: !!this.monsterBuffers.scare_slam,
          scare_whisper: !!this.monsterBuffers.scare_whisper
        },
        monsterSfxLoadedCount: this.monsterLoadedCount,
        monsterSfx: {
          range: MONSTER_AUDIO_RANGE,
          proximity: { ...this.monsterProximity },
          stepCount: this.monsterStepCount,
          breathCount: this.monsterBreathCount,
          last: this.lastMonsterSfx ? { ...this.lastMonsterSfx } : null,
          log: this.monsterSfxLog.slice(-8).map((e) => ({ ...e })),
          durations: {
            mon_step: this.monsterBuffers.mon_step ? round3(this.monsterBuffers.mon_step.duration) : 0,
            mon_breath: this.monsterBuffers.mon_breath ? round3(this.monsterBuffers.mon_breath.duration) : 0,
            scare_slam: this.monsterBuffers.scare_slam ? round3(this.monsterBuffers.scare_slam.duration) : 0,
            scare_whisper: this.monsterBuffers.scare_whisper ? round3(this.monsterBuffers.scare_whisper.duration) : 0
          }
        },
        typing: {
          ticks: this.typeTicks,
          lastTick: this.lastTypeTick ? { ...this.lastTypeTick } : null
        },
        /* 장치 퍼즐 해결 문 열림음(절차 합성 · seGain 버스 · 파일 추가 0) */
        gateOpen: {
          count: this.gateOpenCount,
          last: this.lastGateOpen ? { ...this.lastGateOpen, parts: [...this.lastGateOpen.parts] } : null,
          log: this.gateOpenLog.slice(-4).map((e) => ({ ...e, parts: [...e.parts] })),
          doorCreakCount: this.doorCreakCount,
          lastCreak: this.lastDoorCreak ? { ...this.lastDoorCreak, parts: [...this.lastDoorCreak.parts] } : null,
          bus: "seGain",
          synth: true,
          audioFiles: 12
        },
        routingV6: { gateOpen: "seGain", doorCreak: "seGain" },
        /* 제2장 괴물 전용 사운드 시그니처 — 무거운 쇠 끌림 + 청동 종 저역 공명 (절차 합성 · seGain 버스) */
        ch2MonsterSignature: {
          synth: true,
          bus: "seGain",
          built: this.ch2SigBuilt,
          active: this.ch2SigState.active,
          state: this.ch2SigState.state,
          distance: this.ch2SigState.distance,
          moving: this.ch2SigState.moving,
          dragGain: this.ch2SigState.drag,
          bellGain: this.ch2SigState.bell,
          targetDrag: this.ch2SigTarget.drag,
          targetBell: this.ch2SigTarget.bell,
          maxLayerGain: { drag: 0.28, bell: 0.18 },
          muted: this.muted,
          busGain: this.seGain ? round3(this.seGain.gain.value) : null
        },
        /* 제2장 감정 훅 — 문 너머 노크 · 종지기 잔재의 속삭임 · 마감 종소리 */
        ch2Hooks: {
          doorKnockCount: this.doorKnockCount,
          lastDoorKnock: this.lastDoorKnock ? { ...this.lastDoorKnock } : null,
          relicMurmurCount: this.relicMurmurCount,
          endTollCount: this.endTollCount,
          lastEndToll: this.lastEndToll ? { ...this.lastEndToll } : null
        }
      };
    }
  };

  // client/src/story/save.ts
  var SAVE_ZONE_META = {
    ch1_gate: { id: "ch1_gate", chapter: 1, label: "\uC548\uAC1C \uAD11\uC7A5 \uB0A8\uBB38", mapId: "village" },
    ch1_plaza: { id: "ch1_plaza", chapter: 1, label: "\uAD11\uC7A5 \uB9C8\uB974\uD0C0 \uC55E", mapId: "village" },
    ch1_guard_entry: { id: "ch1_guard_entry", chapter: 1, label: "\uACBD\uBE44\uC2E4 \uC785\uAD6C", mapId: "guardhouse" },
    ch1_guard_solved: { id: "ch1_guard_solved", chapter: 1, label: "\uACBD\uBE44\uC2E4 \uC548\uCABD", mapId: "guardhouse" },
    ch2_entry: { id: "ch2_entry", chapter: 2, label: "\uC885\uB8E8 \uC9C0\uD558 \uC785\uAD6C", mapId: "belltower" },
    ch2_corridor: { id: "ch2_corridor", chapter: 2, label: "\uC885\uB8E8 \uC678\uACFD \uD68C\uB791", mapId: "belltower" },
    ch2_bell_room: { id: "ch2_bell_room", chapter: 2, label: "\uC911\uC559 \uC885\uC2E4 \uC55E", mapId: "belltower" },
    ch1_manual: { id: "ch1_manual", chapter: 1, label: "\uC548\uAC1C \uAD11\uC7A5", mapId: "village" },
    ch2_manual: { id: "ch2_manual", chapter: 2, label: "\uC7A0\uAE34 \uC885\uB8E8", mapId: "belltower" }
  };
  var SAVE_STORAGE_KEY = "ordel.save.v1";
  var SAVE_VERSION = 2;
  function isPlainObject(v) {
    return typeof v === "object" && v !== null && !Array.isArray(v);
  }
  function isSafeKey(k) {
    return k !== "__proto__" && k !== "constructor" && k !== "prototype";
  }
  function cloneJson(v) {
    return JSON.parse(JSON.stringify(v));
  }
  function cloneStory(state) {
    return cloneJson(state);
  }
  function sanitizeNumberTuple(defaults, raw) {
    if (!Array.isArray(raw)) return defaults.slice();
    return defaults.map((d, i) => {
      const v = raw[i];
      return typeof v === "number" && Number.isFinite(v) ? v : d;
    });
  }
  function fillDefaults(defaults, raw) {
    if (Array.isArray(defaults)) {
      const allNumbers = defaults.length > 0 && defaults.every((d) => typeof d === "number");
      if (allNumbers) return sanitizeNumberTuple(defaults, raw);
      return Array.isArray(raw) ? raw.slice() : cloneJson(defaults);
    }
    if (isPlainObject(defaults)) {
      const rawObj = isPlainObject(raw) ? raw : null;
      const out = {};
      if (rawObj) {
        for (const k of Object.keys(rawObj)) {
          if (isSafeKey(k)) out[k] = rawObj[k];
        }
      }
      for (const k of Object.keys(defaults)) {
        if (!isSafeKey(k)) continue;
        const dv = defaults[k];
        const rv = rawObj ? rawObj[k] : void 0;
        if (isPlainObject(dv)) {
          out[k] = fillDefaults(dv, rv);
        } else if (Array.isArray(dv)) {
          out[k] = fillDefaults(dv, rv);
        } else if (typeof dv === "number") {
          out[k] = typeof rv === "number" && Number.isFinite(rv) ? rv : dv;
        } else if (typeof dv === "boolean") {
          if (typeof rv === "boolean") out[k] = rv;
          else if (typeof rv === "number") out[k] = rv !== 0;
          else out[k] = dv;
        } else if (typeof dv === "string") {
          out[k] = typeof rv === "string" ? rv : dv;
        } else if (dv === null) {
          out[k] = rv === void 0 ? null : rv;
        } else {
          out[k] = rv === void 0 ? dv : rv;
        }
      }
      return out;
    }
    return raw === void 0 ? defaults : raw;
  }
  function normalizeStory(raw, chapter, now) {
    const base = createInitialStory(now);
    const out = fillDefaults(base, isPlainObject(raw) ? raw : {});
    out.chapter = chapter;
    out.mode = "explore";
    if (out.martaStage !== "initial" && out.martaStage !== "cracked" && out.martaStage !== "fused") out.martaStage = "initial";
    if (out.openingChoice !== "move" && out.openingChoice !== "still") out.openingChoice = null;
    if (out.ch1LedgerChoice !== "close" && out.ch1LedgerChoice !== "open") out.ch1LedgerChoice = null;
    if (out.ch1TenthLine !== "date" && out.ch1TenthLine !== "weight") out.ch1TenthLine = null;
    if (typeof out.shadowDepth !== "number" || !Number.isFinite(out.shadowDepth) || out.shadowDepth < 0) out.shadowDepth = 0;
    if (!isPlainObject(out.recordedClues)) out.recordedClues = { notice: false, roster: false, frame: false, wall: false };
    const ch2 = isPlainObject(out.ch2) ? out.ch2 : {};
    if (ch2.lastFilterDropSource !== null && typeof ch2.lastFilterDropSource !== "string") ch2.lastFilterDropSource = null;
    const clueIds = ["clueD", "clueE", "clueF"];
    const cleanClueList = (raw2) => Array.isArray(raw2) ? raw2.filter((v) => typeof v === "string" && clueIds.includes(v)) : [];
    ch2.reversedClues = cleanClueList(ch2.reversedClues);
    ch2.confirmedClues = cleanClueList(ch2.confirmedClues);
    if (typeof ch2.reversedRecordCount !== "number" || !Number.isFinite(ch2.reversedRecordCount) || ch2.reversedRecordCount < 0) {
      ch2.reversedRecordCount = 0;
    }
    if (typeof ch2.monsterPulls !== "number" || !Number.isFinite(ch2.monsterPulls) || ch2.monsterPulls < 0) {
      ch2.monsterPulls = 0;
    }
    if (typeof ch2.doorKnockSeen !== "boolean") ch2.doorKnockSeen = false;
    if (typeof ch2.doorKnockCount !== "number" || !Number.isFinite(ch2.doorKnockCount) || ch2.doorKnockCount < 0) {
      ch2.doorKnockCount = 0;
    }
    if (typeof ch2.ringerRelicSeen !== "boolean") ch2.ringerRelicSeen = false;
    out.ch2 = ch2;
    if (chapter === 2) {
      ch2.filterRemaining = 0;
      ch2.noiseMasked = false;
      ch2.ropeCooldown = 0;
    }
    return out;
  }
  function ensureCh1V4Fields(state) {
    if (!isPlainObject(state)) return createInitialStory(Date.now());
    const chapter = state.chapter === 2 ? 2 : 1;
    const normalized = normalizeStory(state, chapter, Date.now());
    Object.assign(state, normalized);
    return state;
  }
  function makeSnapshot(zoneId, player, mapId, story, savedAt = Date.now()) {
    const meta = SAVE_ZONE_META[zoneId];
    const copy = cloneStory(story);
    copy.mode = "explore";
    if (copy.chapter === 2) {
      copy.ch2.filterRemaining = 0;
      copy.ch2.noiseMasked = false;
      copy.ch2.ropeCooldown = 0;
    }
    return {
      version: SAVE_VERSION,
      zoneId,
      label: meta.label,
      chapter: meta.chapter,
      mapId,
      x: Math.round(player.x * 10) / 10,
      y: Math.round(player.y * 10) / 10,
      dir: player.dir,
      story: copy,
      savedAt
    };
  }
  function isValidZone(v) {
    return typeof v === "string" && Object.prototype.hasOwnProperty.call(SAVE_ZONE_META, v);
  }
  var V0_NPCS = { thomas: false, agnes: false, wellVillager: false, eavesDweller: false };
  var V0_TRACES = { clawMarks: false, dragTrail: false, tornLog: false, crushedHelmet: false };
  var V0_SCARES = { slam: false, guardBreath: false, whisper: false };
  var SAVE_MIGRATIONS = [
    {
      from: 0,
      to: 1,
      note: "\uC81C1\uC7A5 v4 \uC774\uC804(\uBC84\uC804 \uD544\uB4DC \uC5C6\uC74C) \u2014 npcs \xB7 traces \xB7 scares \uCEE8\uD14C\uC774\uB108 \uBCF4\uAC15",
      up: (draft) => {
        if (!isPlainObject(draft.story)) draft.story = {};
        const story = draft.story;
        if (!isPlainObject(story.npcs)) story.npcs = { ...V0_NPCS };
        if (!isPlainObject(story.traces)) story.traces = { ...V0_TRACES };
        if (!isPlainObject(story.scares)) story.scares = { ...V0_SCARES };
        draft.version = 1;
      }
    },
    {
      from: 1,
      to: 2,
      note: "v1 \u2014 ch1LedgerChoice \xB7 \uC81C2\uC7A5(ch2) \uC0C1\uD0DC \uAE30\uBCF8\uAC12 \uBCF4\uAC15, \uB204\uB77D \uD544\uB4DC\uB294 \uAE30\uBCF8\uAC12\uB9CC \uCC44\uC6C0",
      up: (draft) => {
        const story = isPlainObject(draft.story) ? draft.story : null;
        if (story) {
          if (story.ch1LedgerChoice === void 0) story.ch1LedgerChoice = null;
          if (!isPlainObject(story.ch2)) story.ch2 = {};
        }
        draft.version = 2;
      }
    }
  ];
  function normalizeMapId(raw, chapter, fallback) {
    let mapId = raw === "village" || raw === "guardhouse" || raw === "belltower" ? raw : null;
    if (!mapId) mapId = fallback ?? (chapter === 2 ? "belltower" : "village");
    if (chapter === 2 && mapId !== "belltower") mapId = "belltower";
    if (chapter === 1 && mapId === "belltower") mapId = "village";
    return mapId;
  }
  function inferZoneId(chapter, mapId) {
    if (chapter === 2) return "ch2_manual";
    return mapId === "guardhouse" ? "ch1_guard_entry" : "ch1_manual";
  }
  function defaultPosition(chapter, mapId) {
    if (chapter === 2) return { x: 200, y: 588 };
    if (mapId === "guardhouse") return { x: 672, y: 312 };
    return { x: 448, y: 578 };
  }
  function isValidDir(v) {
    return v === "up" || v === "down" || v === "left" || v === "right";
  }
  function normalizeSnapshot(obj) {
    const rawStory = isPlainObject(obj.story) ? obj.story : {};
    const rawZone = isValidZone(obj.zoneId) ? obj.zoneId : null;
    const storyChapter = rawStory.chapter === 2 ? 2 : rawStory.chapter === 1 ? 1 : null;
    const snapChapter = obj.chapter === 2 ? 2 : obj.chapter === 1 ? 1 : null;
    const zoneChapter = rawZone ? SAVE_ZONE_META[rawZone].chapter : null;
    const chapter = storyChapter ?? snapChapter ?? zoneChapter ?? 1;
    const zoneForChapter = rawZone && SAVE_ZONE_META[rawZone].chapter === chapter ? rawZone : null;
    const mapId = normalizeMapId(obj.mapId, chapter, zoneForChapter ? SAVE_ZONE_META[zoneForChapter].mapId : null);
    const zoneId = zoneForChapter ?? inferZoneId(chapter, mapId);
    const meta = SAVE_ZONE_META[zoneId];
    const defPos = defaultPosition(chapter, mapId);
    const x = typeof obj.x === "number" && Number.isFinite(obj.x) ? obj.x : defPos.x;
    const y = typeof obj.y === "number" && Number.isFinite(obj.y) ? obj.y : defPos.y;
    const dir = isValidDir(obj.dir) ? obj.dir : "down";
    const savedAt = typeof obj.savedAt === "number" && Number.isFinite(obj.savedAt) ? obj.savedAt : Date.now();
    const story = normalizeStory(rawStory, chapter, savedAt);
    const out = {};
    for (const k of Object.keys(obj)) {
      if (isSafeKey(k)) out[k] = obj[k];
    }
    out.version = SAVE_VERSION;
    out.zoneId = zoneId;
    out.label = meta.label;
    out.chapter = chapter;
    out.mapId = mapId;
    out.x = x;
    out.y = y;
    out.dir = dir;
    out.story = story;
    out.savedAt = savedAt;
    return out;
  }
  function migrateSave(input) {
    let parsed = input;
    if (typeof parsed === "string") {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        return null;
      }
    }
    if (!isPlainObject(parsed)) return null;
    const working = cloneJson(parsed);
    const rawVersion = typeof working.version === "number" && Number.isFinite(working.version) ? Math.floor(working.version) : 0;
    let version = Math.max(0, Math.min(rawVersion, SAVE_VERSION));
    for (const step of SAVE_MIGRATIONS) {
      if (version >= SAVE_VERSION) break;
      if (version >= step.from && version < step.to) {
        step.up(working);
        version = step.to;
      }
    }
    return normalizeSnapshot(working);
  }
  function parseSave(raw) {
    if (typeof raw !== "string" || raw.trim() === "") return null;
    return migrateSave(raw);
  }
  function readSave() {
    try {
      const ls = window.localStorage;
      if (!ls) return null;
      return parseSave(ls.getItem(SAVE_STORAGE_KEY));
    } catch {
      return null;
    }
  }
  function writeSave(snap) {
    try {
      const ls = window.localStorage;
      if (!ls) return false;
      let out = snap;
      try {
        const prevRaw = ls.getItem(SAVE_STORAGE_KEY);
        if (prevRaw) {
          const prev = JSON.parse(prevRaw);
          if (isPlainObject(prev)) {
            const merged = {};
            for (const k of Object.keys(prev)) if (isSafeKey(k)) merged[k] = prev[k];
            for (const k of Object.keys(snap)) {
              if (isSafeKey(k)) merged[k] = snap[k];
            }
            out = merged;
          }
        }
      } catch {
      }
      ls.setItem(SAVE_STORAGE_KEY, JSON.stringify(out));
      return true;
    } catch {
      return false;
    }
  }
  function syncAutosaveLedgerChoice(choice) {
    try {
      const snap = readSave();
      if (!snap) return;
      snap.story.ch1LedgerChoice = choice;
      writeSave(snap);
    } catch {
    }
  }
  function clearSave() {
    try {
      window.localStorage?.removeItem(SAVE_STORAGE_KEY);
    } catch {
    }
  }
  function saveSummaryText(snap) {
    const clues = snap.chapter === 2 ? (snap.story.clues.D ? 1 : 0) + (snap.story.clues.E ? 1 : 0) + (snap.story.clues.F ? 1 : 0) : (snap.story.clues.A ? 1 : 0) + (snap.story.clues.B ? 1 : 0) + (snap.story.clues.C ? 1 : 0);
    const keys = snap.chapter === 2 ? snap.story.keys.bellKeyBundle ? 1 : 0 : (snap.story.keys.rustyGuardKey ? 1 : 0) + (snap.story.keys.bellBarKey ? 1 : 0);
    const keyTotal = snap.chapter === 2 ? 1 : 2;
    return `${snap.chapter}\uC7A5, ${snap.label}, \uB2E8\uC11C ${clues}/3, \uC5F4\uC1E0 ${keys}/${keyTotal}`;
  }
  var SLOT_COUNT = 3;
  var SLOT_STORAGE_KEYS = ["ordel.save.slot1", "ordel.save.slot2", "ordel.save.slot3"];
  function readSlot(index) {
    try {
      const key = SLOT_STORAGE_KEYS[index];
      if (!key) return null;
      return parseSave(window.localStorage?.getItem(key) ?? null);
    } catch {
      return null;
    }
  }
  function writeSlot(index, snap) {
    try {
      const key = SLOT_STORAGE_KEYS[index];
      if (!key) return false;
      let out = snap;
      try {
        const prevRaw = window.localStorage.getItem(key);
        if (prevRaw) {
          const prev = JSON.parse(prevRaw);
          if (isPlainObject(prev)) {
            const merged = {};
            for (const k of Object.keys(prev)) if (isSafeKey(k)) merged[k] = prev[k];
            for (const k of Object.keys(snap)) {
              if (isSafeKey(k)) merged[k] = snap[k];
            }
            out = merged;
          }
        }
      } catch {
      }
      window.localStorage.setItem(key, JSON.stringify(out));
      return true;
    } catch {
      return false;
    }
  }
  function readAllSlots() {
    return Array.from({ length: SLOT_COUNT }, (_, i) => readSlot(i));
  }
  function latestSave() {
    const list = [];
    const auto = readSave();
    if (auto) list.push(auto);
    for (const s of readAllSlots()) if (s) list.push(s);
    if (list.length === 0) return null;
    list.sort((a, b) => b.savedAt - a.savedAt);
    return list[0];
  }
  function formatSavedAt(ts) {
    try {
      const d = new Date(ts);
      const hh = String(d.getHours()).padStart(2, "0");
      const mm = String(d.getMinutes()).padStart(2, "0");
      return `${hh}:${mm}`;
    } catch {
      return "--:--";
    }
  }

  // client/src/main.ts
  var ZONE_LABELS = {
    ordel_gate: "\uC548\uAC1C \uAD11\uC7A5 \uB0A8\uBB38",
    ordel_plaza: "\uC548\uAC1C \uAD11\uC7A5",
    ordel_guardhouse: "\uACBD\uBE44\uC2E4 \uB0B4\uBD80",
    ch2_belltower: "\uC885\uB8E8 \uC9C0\uD558 \uC785\uAD6C"
  };
  var GUARD_WAYPOINTS = [
    { x: 64, y: 142 },
    { x: 64, y: 86 },
    { x: 116, y: 100 },
    { x: 160, y: 104 },
    { x: 212, y: 88 },
    { x: 248, y: 112 },
    { x: 244, y: 150 },
    { x: 190, y: 150 },
    { x: 150, y: 122 }
  ];
  var LEVER_SOLUTION = [0, 1, 0];
  var CH2_REVERSED_TOAST = "\uAE30\uB85D\uC774 \uB4A4\uC9D1\uD600 \uC801\uD614\uB2E4. \uC885\uC774 \uBA4E\uC5C8\uC744 \uB54C \uB2E4\uC2DC \uC801\uC5B4\uC57C \uD55C\uB2E4.";
  var CH2_FIXED_TOAST = "\uB4A4\uC9D1\uD78C \uAE30\uB85D\uC744 \uBC14\uB85C\uC7A1\uC558\uB2E4.";
  var CH2_SCRATCH_TOTAL_SECONDS = 11;
  var CH2_SCRATCH_FADE_SECONDS = 9;
  var CH2_CAUGHT_GRACE_SECONDS = 1.25;
  var FILTER_SUBTITLE_LINE_SECONDS = 4;
  var ROPE_PAN_PX = 26;
  var ROPE_PAN_DURATION = 1.35;
  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }
  var SPEAKER_TICK_TONE = {
    \uAC10\uCC30\uAD00: 286,
    \uB9C8\uB974\uD0C0: 430,
    \uD1A0\uB9C8\uC2A4: 214,
    \uC544\uADF8\uB124\uC2A4: 548
  };
  var TYPE_TICK_EVERY = 3;
  var OPENING_START = { x: 448, y: 606 };
  var OPENING_STOP = { x: 448, y: 578 };
  var OPENING_WALK_SPEED = 13;
  var OPENING_LEAD_IN = 0.45;
  var OPENING_LINE_GAP = 0.15;
  var OPENING_LINES = [
    { text: "\uD608\uD654\uBCD1\uC73C\uB85C \uBD09\uC1C4\uB41C \uB9C8\uC744, \uC624\uB974\uB378. \uC885\uACB0 \uC11C\uB958\uC5D0 \uC11C\uBA85\uB9CC \uD558\uACE0 \uD558\uB8E8 \uB9CC\uC5D0 \uB3CC\uC544\uC624\uB77C\uB294 \uBA85\uB839\uC774\uC5C8\uB2E4.", dur: 4.6 },
    { text: "\uC131\uBB38 \uC55E\uC5D0\uC11C \uC218\uCCA9\uC744 \uD3C8\uB2E4. \uC55E\uC11C \uD30C\uACAC\uB41C \uAC10\uCC30\uAD00 \uC544\uD649 \uBA85\uC758 \uAE30\uB85D\uC740 \uAC70\uAE30\uC11C \uB04A\uACBC\uB2E4. \uB3CC\uC544\uC654\uB2E4\uB294 \uAE30\uB85D\uC774 \uC5C6\uB2E4.", dur: 4.4 },
    { text: "\uC5F4 \uBC88\uC9F8 \uC904\uC740 \uBE44\uC5B4 \uC788\uB2E4. \uB0B4 \uC774\uB984\uC774 \uB4E4\uC5B4\uAC08 \uC790\uB9AC\uB2E4. \uBC1C\uB839 \uC11C\uBA85\uC740 \uBE57\uBB3C\uC5D0 \uBC88\uC838 \uC77D\uC744 \uC218 \uC5C6\uB2E4.", dur: 4.2 },
    { text: "\uC7A5\uBD80\uB97C \uB300\uC870\uD574 \uBD09\uC778 \uBC88\uD638\uB97C \uB9DE\uCD94\uAE30 \uC804\uC5D0\uB294 \uB0A8\uBB38 \uCCA0\uBB38\uC774 \uC5F4\uB9AC\uC9C0 \uC54A\uB294\uB2E4. \uADF8 \uC7A5\uBD80\uB294 \uC774 \uC548\uC5D0 \uC788\uB2E4.", dur: 4 },
    { text: "\uB3CC\uC544\uAC08 \uC218 \uC5C6\uB2E4. \uC816\uC740 \uC790\uAC08\uC744 \uBC1F\uACE0 \uC544\uCE58 \uC548\uC73C\uB85C \uB4E4\uC5B4\uAC04\uB2E4.", dur: 3.1 },
    { text: "\uADF8\uB7F0\uB370 \uC131\uBB38 \uC548\uCABD\uC5D0\uC11C \uBE75 \uAD7D\uB294 \uB0C4\uC0C8\uAC00 \uB09C\uB2E4.", dur: 2.9 }
  ];
  var OPENING_TOTAL = OPENING_LEAD_IN + OPENING_LINES.reduce((a, l) => a + l.dur + OPENING_LINE_GAP, 0);
  var CONTROL_STORAGE_KEY = "ordel.controls";
  var KAKAO_BANNER_KEY = "ordel.kakaoBannerDismissed";
  var DEFAULT_CONTROLS = { joystickAlpha: 0.28, controlMode: "floating" };
  var JOY_DEADZONE = 0.2;
  var SETTINGS_KEY = "ordel.settings";
  var DEFAULT_SETTINGS = { bgm: 0.7, se: 0.8, brightness: 1 };
  var MENU_IDS = /* @__PURE__ */ new Set([
    "titleNew",
    "titleContinue",
    "titleSettings",
    "pauseResume",
    "pauseSave",
    "pauseSettings",
    "pauseTitle",
    "slotSave1",
    "slotSave2",
    "slotSave3",
    "slotLoad1",
    "slotLoad2",
    "slotLoad3",
    "setBgmDec",
    "setBgmInc",
    "setSeDec",
    "setSeInc",
    "setBrightDec",
    "setBrightInc",
    "menuBack"
  ]);
  var OrdelGame = class {
    constructor() {
      __publicField(this, "worldCanvas");
      __publicField(this, "uiCanvas");
      __publicField(this, "stageEl");
      __publicField(this, "renderer");
      __publicField(this, "ui");
      __publicField(this, "audio", new SoundMixer());
      __publicField(this, "maps");
      __publicField(this, "scenes");
      __publicField(this, "player", new Player());
      __publicField(this, "monster", new LocalMonster());
      __publicField(this, "dialogue");
      __publicField(this, "loop");
      __publicField(this, "story");
      __publicField(this, "mapId", "village");
      __publicField(this, "zoneId", "ordel_gate");
      __publicField(this, "input", { up: false, down: false, left: false, right: false });
      /** 모바일 터치 조작 입력 — 키보드 입력과 OR 로 합쳐진다 */
      __publicField(this, "touchDirs", { up: false, down: false, left: false, right: false });
      __publicField(this, "dpadButtons", {});
      __publicField(this, "controls", { ...DEFAULT_CONTROLS });
      __publicField(this, "joystickRelease", null);
      __publicField(this, "iconButtons", []);
      __publicField(this, "touchUiLocked", false);
      __publicField(this, "keys", /* @__PURE__ */ new Set());
      __publicField(this, "choiceIndex", 0);
      __publicField(this, "currentInteract", null);
      __publicField(this, "currentHideSpot", null);
      /** 조사 가능한 사물 근처에서 발광시키는 황동 깜빡임 마커(렌더러 전달용) */
      __publicField(this, "interactMarkers", []);
      /** ?spoiler=1 · ?debug=1 이면 기존 개발자 대시보드/문구를 노출한다. 기본값 false */
      __publicField(this, "devSpoilers", false);
      /** Shift 달리기 — 키보드 전용(모바일 기본은 걷기) */
      __publicField(this, "wantRun", false);
      __publicField(this, "pendingAfterDialogue", null);
      __publicField(this, "toasts", []);
      __publicField(this, "settlement", null);
      /** 제2장 마감 화면이 열린 뒤 흐른 시간(초) — 느린 암전·종소리 여운 페이드인용 */
      __publicField(this, "settlementAge", 0);
      __publicField(this, "timeMs", 0);
      /** 검증용 결정적 스텝 — null 이면 실제 시계(performance.now), 값이 있으면 고정 60Hz 가상 시계 */
      __publicField(this, "virtualClockMs", null);
      __publicField(this, "stageScale", 4);
      __publicField(this, "stageCssW", 1280);
      __publicField(this, "stageCssH", 720);
      /** 모바일 가로 3단 폴백: 1단=nativeLandscape(전체화면+orientation.lock) · 2단=cssLandscape(CSS 90° 회전) · 3단=세로 유지 */
      __publicField(this, "cssLandscape", false);
      __publicField(this, "nativeLandscape", false);
      __publicField(this, "overlayDismissed", false);
      __publicField(this, "viewToggleEl", null);
      __publicField(this, "orientOverlayEl", null);
      /** 앰비언트 배경 캔버스 — 16:9 스테이지 바깥 여백을 월드 장면의 블러 빛으로 채운다 */
      __publicField(this, "backdropCanvas", null);
      __publicField(this, "backdropCtx", null);
      __publicField(this, "backdropVisible", false);
      __publicField(this, "backdropLastMs", -1);
      /** KakaoTalk 인앱 브라우저에서만 뜨는 Safari 원터치 열기 안내 상태 */
      __publicField(this, "kakaoBannerShown", false);
      /** 카톡 Safari 열기 버튼으로 마지막에 시도한 URL (검증용) */
      __publicField(this, "kakaoLastOpenUrl", "");
      __publicField(this, "fade", 0);
      __publicField(this, "flash", 0);
      __publicField(this, "openingShown", false);
      __publicField(this, "wasInPuddle", false);
      __publicField(this, "puddleWarpShown", false);
      __publicField(this, "exitBlockToastAt", -10);
      /* ── 「기록 확정」 홀드 · 반사 유예 · 전환 연출 ── */
      /** 상호작용 키를 길게 누르는 동안의 홀드 상태 (0.65초 이상이면 확정 기록) */
      __publicField(this, "hold", null);
      /** 봉쇄 명령서 조작 안내 토스트("길게 눌러 확정 기록을 남긴다") 최초 1회 표시 여부 */
      __publicField(this, "noticeRecordHintShown", false);
      /** 제2장 「거꾸로 기록」으로 추적 개체를 당긴 마지막 결과(검증용) */
      __publicField(this, "lastCh2Pull", null);
      /** 기록 확정 직후 무자막 연출 — 광장 램프 1회 점멸 + 성문 그림자 스침 */
      __publicField(this, "recordFx", null);
      /** 「기록 확정」 잉크 도장 파동(0.5초) · 미세 히트스탑(0.08초) */
      __publicField(this, "recordStampFx", null);
      __publicField(this, "recordHitstop", 0);
      /** 거꾸로 기록(암적색 잉크 맥동) / 바로잡기(옅은 황동) 전용 피드백 */
      __publicField(this, "recordInkFx", null);
      /** 제2장 spotted → 사망 판정 사이 유예 구간 */
      __publicField(this, "caughtGrace", null);
      /** 제2장 종줄 당김 직후 레버 벽 긁힘 자국 여운 남은 시간(초) */
      __publicField(this, "ch2ScratchAfterglow", 0);
      /** 종줄 당김 순간 카메라를 레버 벽 쪽으로 살짝 올리는 패닝 */
      __publicField(this, "ropePan", null);
      __publicField(this, "cameraPanYNow", 0);
      /** 필터 종료 자동 독백 — 이동을 막지 않는 비차단 자막(2줄 페어를 순차로 4초씩) */
      __publicField(this, "filterSubtitle", null);
      /** 상단 HUD 페이드(오프닝 독백 중 0 → 본 조작 시작 시 서서히 1) */
      __publicField(this, "hudFade", 1);
      /** 물웅덩이에 길게 눌러 기록을 시도했을 때의 고개 젓는 흔들림(무자막) */
      __publicField(this, "headShake", null);
      /** 2장 진입 첫 프레임 — 종루 계단 난간에 먼저 서 있는 감찰관 모자 그림자 */
      __publicField(this, "ch2HatShadow", null);
      /** 장부 선택에 따른 전환 종소리 — 덮으면 1회, 펼치면 2회 */
      __publicField(this, "transitionBell2", null);
      __publicField(this, "tenthLineBellPlan", 0);
      __publicField(this, "tenthLineBellsPlayed", 0);
      /** 1장 종료 → 2장 전환 때 장부 열 번째 줄에 남길 기록 (close → date · open → weight) */
      __publicField(this, "pendingTenthLine", null);
      /* ── 제2장 「잠긴 종루」 ── */
      __publicField(this, "ch2Data", null);
      __publicField(this, "ch2Hooks", null);
      __publicField(this, "ch2DataPromise", Promise.resolve());
      __publicField(this, "ch2DataError", null);
      __publicField(this, "startInCh2", false);
      __publicField(this, "ch2Entered", false);
      __publicField(this, "ch2Area", "entrance");
      __publicField(this, "pendingCh2FilterMonologue", null);
      /* ── 야외/실내 랜턴 · 세이브 존 · 즉시 사망 · Ch.2 전환 ── */
      /** 야외(마을)에서는 감찰관이 랜턴을 들지 않는다(맨손). 실내에서만 자동으로 꺼내 든다 */
      __publicField(this, "outdoorNoLantern", true);
      /** 마지막 체크포인트(세이브 존) 스냅샷. 사망 시 이 시점으로 복원한다 */
      __publicField(this, "checkpoint", null);
      __publicField(this, "deathInfo", null);
      /* ── 타이틀 · 일시정지 · 설정 · 수동 세이브 슬롯 ── */
      /** title = 타이틀 화면 · playing = 본편 */
      __publicField(this, "phase", "title");
      /** 열려 있는 메뉴 화면(없으면 null). title 은 phase === 'title' 일 때만 */
      __publicField(this, "menuScreen", null);
      /** 현재 메뉴에서 선택된 히트박스 일련번호 */
      __publicField(this, "menuIndex", 0);
      __publicField(this, "settings", { ...DEFAULT_SETTINGS });
      __publicField(this, "slots", [null, null, null]);
      /** 일시정지 중에는 게임 진행(이동·괴물·타이머)을 멈춘다 */
      __publicField(this, "paused", false);
      /** 실제 터치 입력이 한 번이라도 들어왔는지(데스크톱에서 모바일 UI를 숨기기 위한 감지) */
      __publicField(this, "touchDetected", false);
      /* ── 첫 5분: 작은 이상 현상(가로등 꺼짐 + 문 틈 그림자, 점프스케어 아님) ── */
      __publicField(this, "anomaly", {
        state: "idle",
        t: 0,
        delay: 0
      });
      __publicField(this, "noteSubtitle", null);
      __publicField(this, "lastNoTargetAt", -10);
      __publicField(this, "lastNoTargetText", "");
      /** 1장 오프닝 자동 걸음 + 혼자 독백 자막 상태 */
      __publicField(this, "opening", { active: false, t: 0, lineIndex: -1, arrived: false, stepTimer: 0, skipped: false });
      __publicField(this, "ch2CpFlags", { corridor: false, bell_room: false });
      __publicField(this, "cpInside", {});
      /** Ch.1 → Ch.2 심리스 전환 상태(페이드 아웃 → 타이틀 카드 1.2초 → 페이드 인) */
      __publicField(this, "transition", null);
      __publicField(this, "chapterTitleCard", null);
      /* ── 제1장 v4: 절제된 심리 공포 1회성 연출(깜짝 포인트 3곳) · 타이핑 틱 ── */
      __publicField(this, "scare", { active: null, t: 0, dur: 0, silPos: null, breathPlayed: false });
      __publicField(this, "pendingScare", null);
      /** 제2장 장부 펼침 잔향 scare_whisper 재생 횟수(검증용) */
      __publicField(this, "ch2LedgerEchoCount", 0);
      /** 열쇠 2 획득 직후 등 뒤 숨소리(guardBreath) 뒤에 추격 경고 대화를 여는 대기 타이머(초). 대화·컷신 중에는 멈춘다. */
      __publicField(this, "pendingChaseIntro", null);
      __publicField(this, "typeTickChars", 0);
      __publicField(this, "typeTickLineKey", "");
      /* ── 장치 퍼즐 해결 컷신 — 문 열림 연출(철문 아래→위 수직 · 1장 나무문 30° 스윙) ── */
      __publicField(this, "doorCutscene", null);
      /* ───────────────────────────── 레이아웃 ───────────────────────────── */
      __publicField(this, "layout", () => {
        const rotated = this.cssLandscape;
        const vw = rotated ? window.innerHeight : window.innerWidth;
        const vh = rotated ? window.innerWidth : window.innerHeight;
        const intScale = Math.max(1, Math.min(Math.floor(vw / 320), Math.floor(vh / 180)));
        const fit = Math.min(vw / 320, vh / 180);
        const touchLandscape = this.isTouchUi() && vw > vh && fit > 1;
        const scale = touchLandscape ? Math.round(fit * 1e4) / 1e4 : intScale >= 2 ? intScale : Math.max(1, Math.round(fit * 1e4) / 1e4);
        this.stageScale = scale;
        const w = 320 * scale;
        const h = 180 * scale;
        this.stageCssW = w;
        this.stageCssH = h;
        this.stageEl.style.width = `${w}px`;
        this.stageEl.style.height = `${h}px`;
        this.stageEl.style.setProperty("--u", `${scale}px`);
        this.stageEl.classList.toggle("stage-flush-y", h >= vh - 1.5);
        this.worldCanvas.style.width = `${w}px`;
        this.worldCanvas.style.height = `${h}px`;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        this.ui.resize(scale, dpr);
        this.renderer.snapCamera(this.player, this.currentMap);
        this.updateBackdropLayout(w < vw - 1.5 || h < vh - 1.5, vw, vh);
      });
      __publicField(this, "onFirstTouch", () => {
        if (this.touchDetected) return;
        this.touchDetected = true;
        this.refreshViewModeUi();
        this.layout();
      });
      __publicField(this, "onViewportChange", () => {
        if (this.cssLandscape && !this.isPortraitViewport()) {
          this.cssLandscape = false;
          this.stageEl.classList.remove("css-landscape");
          this.joystickRelease?.();
        }
        this.layout();
        this.refreshViewModeUi();
      });
      __publicField(this, "onFullscreenChange", () => {
        if (!document.fullscreenElement && this.nativeLandscape) {
          this.nativeLandscape = false;
          this.layout();
          this.refreshViewModeUi();
        }
      });
      __publicField(this, "onKeyDown", (e) => {
        const handled = [
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
          "Space",
          "KeyE",
          "KeyF",
          "KeyR",
          "KeyM",
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "Enter",
          "Tab",
          "Escape",
          "KeyZ",
          "Digit1",
          "Digit2",
          "Digit3",
          "Digit4"
        ];
        if (handled.includes(e.code)) e.preventDefault();
        this.audio.unlock();
        if (e.repeat) {
          this.syncMoveInput();
          return;
        }
        this.keys.add(e.code);
        this.syncMoveInput();
        this.pressKey(e.code);
      });
      __publicField(this, "onKeyUp", (e) => {
        this.keys.delete(e.code);
        this.syncMoveInput();
        if (e.code === "KeyE" || e.code === "Enter" || e.code === "Space" || e.code === "KeyZ") this.onInteractUp(e.code);
      });
      const stage = document.getElementById("stage");
      const world = document.getElementById("world");
      const uiC = document.getElementById("ui");
      if (!stage || !world || !uiC) throw new Error("missing stage/canvas elements");
      try {
        const initParams = new URLSearchParams(window.location.search);
        const sp = initParams.get("spoiler");
        const dbg = initParams.get("debug");
        this.devSpoilers = sp === "1" || sp === "true" || dbg === "1" || dbg === "true";
        const ch = initParams.get("ch");
        this.startInCh2 = ch === "2";
      } catch {
        this.devSpoilers = false;
        this.startInCh2 = false;
      }
      this.stageEl = stage;
      this.worldCanvas = world;
      this.uiCanvas = uiC;
      this.viewToggleEl = document.getElementById("view-toggle");
      this.orientOverlayEl = document.getElementById("orient-overlay");
      this.backdropCanvas = document.getElementById("backdrop");
      try {
        this.backdropCtx = this.backdropCanvas ? this.backdropCanvas.getContext("2d") : null;
      } catch {
        this.backdropCtx = null;
      }
      this.maps = {
        village: buildVillageMap(),
        guardhouse: buildGuardhouseMap(),
        belltower: buildBelltowerMap()
      };
      this.scenes = {
        village: createVillageScene(),
        guardhouse: createGuardhouseScene(),
        belltower: createBelltowerScene()
      };
      applySceneSolids(this.maps.village, this.scenes.village);
      applySceneSolids(this.maps.guardhouse, this.scenes.guardhouse);
      applySceneSolids(this.maps.belltower, this.scenes.belltower);
      this.renderer = new WorldRenderer(this.worldCanvas);
      this.ui = new UiOverlay(this.uiCanvas);
      this.ui.bindAssets(this.renderer.assets);
      this.story = createInitialStory(performance.now());
      this.dialogue = new DialogueController({
        applyEffect: (id) => this.applyEffect(id),
        onNodeEnter: (node) => this.onNodeEnter(node),
        onDialogueEnd: (endId) => this.onDialogueEnd(endId)
      });
      this.controls = this.loadControlSettings();
      this.bindViewMode();
      this.bindEvents();
      this.initKakaoBanner();
      this.applyControlSettings();
      this.applyMapLantern(false);
      this.settings = this.loadSettings();
      this.audio.setVolumes(this.settings.bgm, this.settings.se);
      this.audio.setIndoor(this.mapId !== "village");
      let bootFresh = false;
      try {
        const bootParams = new URLSearchParams(window.location.search);
        bootFresh = bootParams.get("fresh") === "1";
        if (bootFresh) clearSave();
      } catch {
        bootFresh = false;
      }
      try {
        const params = new URLSearchParams(window.location.search);
        const atlasParam = params.get("atlas");
        if (atlasParam !== "0") {
          const manifestUrl = atlasParam && atlasParam !== "1" ? atlasParam : "./assets/manifest.json";
          void this.renderer.loadExternalAssets(manifestUrl, "./assets");
        }
      } catch {
      }
      try {
        const fonts = document.fonts;
        if (fonts && typeof fonts.load === "function") {
          void fonts.load('400 12px "Gowun Batang"').catch(() => void 0);
          void fonts.load('700 12px "Gowun Batang"').catch(() => void 0);
          void fonts.load('800 12px "Cinzel"').catch(() => void 0);
        }
      } catch {
      }
      this.ch2DataPromise = Promise.all([
        loadChapter2Data(),
        loadChapter2Hooks().catch(() => CH2_RINGER_HOOKS_FALLBACK)
      ]).then(([d, h]) => {
        this.ch2Data = d;
        this.ch2Hooks = h;
        if (this.startInCh2 && !this.ch2Entered && this.story.chapter === 1) {
          this.enterChapter2(true);
        }
      }).catch((err) => {
        this.ch2DataError = String(err);
      });
      this.loop = new GameLoop({
        fixedUpdate: (dt) => this.update(dt),
        render: () => this.render()
      });
      this.layout();
      this.renderer.snapCamera(this.player, this.currentMap);
      this.refreshTitleData();
      if (this.startInCh2 || this.devSpoilers) {
        this.phase = "playing";
        this.menuScreen = null;
      } else if (bootFresh) {
        this.phase = "playing";
        this.menuScreen = null;
        this.overlayDismissed = true;
        this.startOpeningIntro();
      } else {
        this.phase = "title";
        this.menuScreen = "title";
        this.menuIndex = 0;
        this.overlayDismissed = false;
      }
      this.refreshViewModeUi();
      this.loop.start();
      window.__ORDEL__ = {
        version: "0.1.0",
        getState: () => this.debugState(),
        getCanvasInfo: () => ({
          worldW: this.renderer.canvas.width,
          worldH: this.renderer.canvas.height,
          worldCssW: this.worldCanvas.clientWidth,
          worldCssH: this.worldCanvas.clientHeight,
          smoothing: this.renderer.ctx.imageSmoothingEnabled,
          scale: this.stageScale,
          uiCssW: this.ui.cssW,
          uiCssH: this.ui.cssH,
          dpr: this.ui.dpr,
          fps: this.loop.fps,
          audio: this.audio.muted ? "muted" : "on"
        }),
        teleport: (x, y) => {
          this.player.x = x;
          this.player.y = y;
          this.renderer.snapCamera(this.player, this.currentMap);
        },
        interact: (id) => {
          if (id) this.performPoint(id);
          else this.onInteractPressed();
        },
        /** 기록 확정 API — 길게 누르기 완료와 같은 효과 (id 생략 시 현재 상호작용 대상) */
        confirmRecord: (id) => this.confirmRecord(id ?? this.currentInteract?.id ?? ""),
        /** 확인용: 반사 유예(물웅덩이 지연 반사상) 현재 상태 */
        puddleReflectionInfo: () => ({ ...this.renderer.puddleReflectionInfo, lagDelay: this.renderer.puddleLagDelay }),
        /** 순수 싱글 플레이: 원격/목 유저 캐릭터는 항상 0명 */
        debugPeers: () => [],
        debugStory: () => this.story,
        hitboxes: () => this.ui.hitboxes.map((h) => ({ ...h })),
        moveInput: () => ({ ...this.input, touch: { ...this.touchDirs } }),
        getControlSettings: () => ({ ...this.controls }),
        setControlSettings: (patch) => this.applyControlSettings(patch),
        atlasInfo: () => this.renderer.assets.debugInfo(),
        /** 현재 장면 지오메트리(건물·문·상호작용 지점·충돌 박스) — 정렬 검증용 읽기 전용 */
        sceneInfo: () => ({
          mapId: this.mapId,
          buildings: this.currentScene.buildings.map((b) => ({
            id: b.id,
            kind: b.kind,
            x: b.x,
            y: b.y,
            w: b.w,
            h: b.h,
            cx: b.x + b.w / 2,
            bottom: b.y + b.h + 2,
            door: b.door ? { x: b.door.x, y: b.door.y } : null
          })),
          interactPoints: this.currentScene.interactPoints.map((p) => ({ id: p.id, x: p.x, y: p.y, radius: p.radius })),
          // v8: 소품(상자·통·흔적 등) 배치 읽기 전용 — 물웅덩이 위 상자/통 제거 검증용
          props: this.currentScene.props.map((p) => ({
            id: p.id,
            kind: p.kind,
            x: p.x,
            y: p.y,
            w: p.w,
            h: p.h,
            variant: p.variant ?? 0,
            solid: p.solid ? { x: p.solid.x, y: p.solid.y, w: p.solid.w, h: p.solid.h } : null
          })),
          solids: this.currentMap.solids.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h }))
        }),
        /** 중세 세리프 폰트(Gowun Batang 본문 · Cinzel 로고) 로드 확인 */
        fontInfo: () => {
          const hasFonts = typeof document !== "undefined" && "fonts" in document;
          const bodyLoaded = hasFonts ? document.fonts.check('12px "Gowun Batang"') : false;
          const logoLoaded = hasFonts ? document.fonts.check('12px "Cinzel"') : false;
          const faces = [];
          try {
            document.fonts.forEach((f) => {
              const fam = f.family.replace(/["']/g, "");
              if (fam === "Gowun Batang" || fam === "Cinzel") faces.push(`${f.family}:${f.weight}:${f.status}`);
            });
          } catch {
          }
          return { family: "Gowun Batang", logoFamily: "Cinzel", loaded: bodyLoaded && logoLoaded, bodyLoaded, logoLoaded, faces, stack: PIXEL_FONT };
        },
        assetsReady: () => this.renderer.whenAssetsReady(),
        loadExternalAtlas: (manifestUrl, baseUrl) => this.renderer.assets.loadExternal(manifestUrl, baseUrl),
        /** 모바일 가로 3단 폴백 상태(검증용 읽기 전용) */
        getViewState: () => ({
          cssLandscape: this.cssLandscape,
          rotationDeg: this.cssLandscape ? 90 : 0,
          overlayVisible: !!this.orientOverlayEl && this.orientOverlayEl.classList.contains("show"),
          toggleVisible: this.stageEl.classList.contains("show-view-toggle"),
          toggleLabel: this.viewToggleEl?.querySelector("#view-toggle-label")?.textContent ?? "",
          toggleMode: this.viewToggleEl?.dataset.mode ?? "",
          nativeLandscape: this.nativeLandscape,
          fullscreen: !!document.fullscreenElement,
          portrait: window.innerHeight > window.innerWidth,
          touchUi: this.isTouchUi(),
          stageCssW: this.stageCssW,
          stageCssH: this.stageCssH,
          innerW: window.innerWidth,
          innerH: window.innerHeight,
          backdropVisible: this.backdropVisible,
          backdropCssW: this.backdropCanvas ? this.backdropCanvas.clientWidth : 0,
          backdropCssH: this.backdropCanvas ? this.backdropCanvas.clientHeight : 0,
          kakaoBannerVisible: this.kakaoBannerShown,
          kakaoUa: (navigator.userAgent || "").indexOf("KAKAOTALK") >= 0,
          kakaoLastOpenUrl: this.kakaoLastOpenUrl
        }),
        /** 클라이언트(물리 화면) 좌표 → 스테이지 로컬 CSS 좌표 (CSS 회전 보정 포함) */
        clientPoint: (clientX, clientY) => this.clientToStagePoint(clientX, clientY),
        hitTestClient: (clientX, clientY) => {
          const p = this.clientToStagePoint(clientX, clientY);
          return this.ui.hitTest(p.x / this.stageCssW * this.ui.cssW, p.y / this.stageCssH * this.ui.cssH);
        },
        settlementMetrics: () => this.ui.settlementMetrics,
        /** HUD 에 그려진 텍스트(개발자 문구 숨김 검증용) */
        hudTexts: () => [...this.ui.hudTexts],
        /** ?spoiler=1 · ?debug=1 개발자 뷰 활성화 여부(검증용) */
        spoilerMode: () => this.devSpoilers,
        /** 조사 마커와 청각 감지 반경 규칙 검증용 */
        interactMarkers: () => this.interactMarkers.map((m) => ({ ...m })),
        debugHearingRadius: (shutterClosed, running) => hearingRadius(shutterClosed, running),
        debugEnterSettlement: () => {
          if (this.story.mode !== "settlement") this.enterSettlement();
        },
        /* ── 제2장 「잠긴 종루」 검증/디버그 API ── */
        chapter2Ready: () => this.ch2DataPromise,
        chapter2Data: () => this.ch2Data ? Object.assign({ source: "fetch", url: CHAPTER2_DATA_URL }, JSON.parse(JSON.stringify(this.ch2Data))) : null,
        chapter2Hooks: () => this.ch2Hooks ? Object.assign({ source: "fetch", url: CHAPTER2_HOOKS_URL }, JSON.parse(JSON.stringify(this.ch2Hooks))) : null,
        ch2Info: () => ({
          dataLoaded: !!this.ch2Data,
          dataError: this.ch2DataError,
          area: this.ch2Area,
          areaLabel: ch2AreaLabel(this.ch2Area),
          leverOrder: [...CH2_LEVER_ORDER],
          filterFxActive: this.renderer.filterFxActive,
          phantomActive: this.renderer.ch2PhantomActive,
          sequenceOverlayRemoved: true,
          hintOverlayRemoved: true,
          filterOff: this.story.chapter === 2 && this.story.ch2.filterRemaining > 0,
          ledgerChoice: this.story.ch1LedgerChoice,
          ledgerEchoPlayed: this.story.ch2.ledgerEchoPlayed,
          ledgerEchoCount: this.ch2LedgerEchoCount,
          ledgerPuddleBoost: this.renderer.ledgerPuddleAmp === 1.55,
          ledgerPuddleAmp: Math.round(this.renderer.ledgerPuddleAmp * 100) / 100,
          filterDistortionBoost: Math.round(this.renderer.filterDistortionBoost * 100) / 100,
          reversedClues: reversedCluesOf(this.story),
          confirmedClues: confirmedCluesOf(this.story),
          lastMonsterPull: this.lastCh2Pull ? { ...this.lastCh2Pull } : null,
          hideSpots: this.currentScene.hideSpots.map((h) => ({ id: h.id, label: h.label, x: h.interact.x, y: h.interact.y })),
          interactPoints: this.currentScene.interactPoints.map((p) => ({ id: p.id, x: p.x, y: p.y, radius: p.radius })),
          entranceWall: { ...CH2_ENTRANCE_WALL },
          barDoor: this.currentScene.props.filter((p) => p.kind === "barDoor").map((p) => ({ x: p.x, y: p.y, w: p.w, h: p.h, bottom: p.y + p.h, centerX: p.x + p.w / 2 }))[0] ?? null,
          puddles: (this.currentScene.puddles ?? []).map((p) => ({ x: p.x, y: p.y, w: p.w, h: p.h, glass: !!p.glass })),
          // 제2장 거대 종(종틀) · 종줄 · 종지기 잔재 · 종루 소품 메트릭
          bellTower: this.currentScene.props.filter((q) => q.kind === "bell" || q.kind === "bellRope" || q.kind === "ringerRelic").map((q) => ({ id: q.id, kind: q.kind, x: q.x, y: q.y, w: q.w, h: q.h, bottom: q.y + q.h })),
          ch2DecoCount: this.currentScene.props.filter((q) => q.kind === "ch2Deco").length,
          ch2DecoFloorCount: this.currentScene.props.filter((q) => q.kind === "ch2Deco" && (q.variant ?? 0) >= 7).length,
          renderBell: this.renderer.lastBell ? { ...this.renderer.lastBell } : null,
          doorKnockSeen: !!this.story.ch2.doorKnockSeen,
          doorKnockCount: this.story.ch2.doorKnockCount || 0,
          ringerRelicSeen: !!this.story.ch2.ringerRelicSeen,
          hooksLoaded: !!this.ch2Hooks,
          scratchAfterglow: Math.round(this.ch2ScratchAfterglow * 100) / 100,
          scratchAlphaApplied: Math.round(this.renderer.ch2ScratchAlphaApplied * 100) / 100,
          ropePanActive: !!this.ropePan,
          cameraPanY: Math.round(this.renderer.cameraPanY * 10) / 10,
          caughtGrace: this.caughtGrace ? { active: true, t: Math.round(this.caughtGrace.t * 1e3) / 1e3, dur: this.caughtGrace.dur } : null,
          filterSubtitleActive: !!this.filterSubtitle,
          recordInkFx: this.recordInkFx ? { kind: this.recordInkFx.kind, t: Math.round(this.recordInkFx.t * 1e3) / 1e3, dur: this.recordInkFx.dur } : null
        }),
        debugTriggerBell: (source) => this.triggerBell(source || "debug"),
        debugEnterChapter2: () => this.enterChapter2(true),
        debugPlaceMonster: (x, y, facing) => this.monster.debugPlace(x, y, facing),
        /** 검증용: 경비 껍질을 지정한 순찰 경로로 결정적으로 걷게 한다(모션 증빙) */
        debugMonsterPatrol: (pts, face = "down") => {
          if (!pts.length) return this.monster.debugSnapshot();
          this.monster.activate({ ...pts[0] }, pts.map((p) => ({ ...p })), { ...pts[0] });
          this.monster.state = "patrol";
          this.monster.dir = face;
          return this.monster.debugSnapshot();
        },
        debugMonsterHalt: () => {
          this.monster.waypoints = [];
          return this.monster.debugSnapshot();
        },
        debugClearToasts: () => {
          this.toasts = [];
        },
        openingInfo: () => this.openingInfo(),
        debugSkipOpening: () => this.skipOpeningIntro(),
        /** 검증용: 루프를 얼려 고정 60Hz 스텝으로 한 프레임씩 정확히 재생한다(모션 증빙 캡처) */
        debugFreeze: (freeze) => {
          if (freeze) {
            this.loop.stop();
            if (this.virtualClockMs === null) this.virtualClockMs = this.timeMs;
          } else {
            this.virtualClockMs = null;
            if (!this.loop.isRunning) this.loop.start();
          }
        },
        debugStep: (steps) => {
          const n = Math.max(0, Math.min(900, Math.floor(steps)));
          for (let i = 0; i < n; i++) {
            this.virtualClockMs = (this.virtualClockMs ?? this.timeMs) + 1e3 / 60;
            this.update(1 / 60);
          }
          this.render();
          return this.debugState();
        },
        debugResetCh2Monster: () => {
          this.monster.deactivate();
          this.monster.activate(CH2_MONSTER_SPAWN, CH2_MONSTER_WAYPOINTS, CH2_MONSTER_SPAWN);
        },
        /* ── 스팀급 대패치 검증 API ── */
        motionInfo: () => ({
          dir: this.player.dir,
          anim: this.player.anim,
          frame: this.player.anim === "walk" ? this.player.animFrame : 0,
          animFrame: this.player.animFrame,
          stepPhase: Math.round(this.player.stepPhase * 1e3) / 1e3,
          bobPx: this.player.bobPx,
          cloakSway: Math.round(this.player.cloakSway * 100) / 100,
          lanternSway: Math.round(this.player.lanternSway * 100) / 100,
          cloakLagX: Math.round(this.player.cloakLagX * 100) / 100,
          cloakLagY: Math.round(this.player.cloakLagY * 100) / 100,
          lanternLagX: Math.round(this.player.lanternLagX * 100) / 100,
          lanternLagY: Math.round(this.player.lanternLagY * 100) / 100,
          settleTime: Math.round(this.player.settleTime * 1e3) / 1e3,
          cornerSlides: this.player.cornerSlides,
          hasLantern: this.player.hasLantern,
          outdoorNoLantern: this.outdoorNoLantern,
          lastSprite: this.renderer.lastPlayerSprite ? { ...this.renderer.lastPlayerSprite } : null,
          lastMonsterSprite: this.renderer.lastMonsterSprite ? { ...this.renderer.lastMonsterSprite } : null
        }),
        saveInfo: () => ({
          checkpoint: this.checkpoint ? {
            zoneId: this.checkpoint.zoneId,
            label: this.checkpoint.label,
            chapter: this.checkpoint.chapter,
            mapId: this.checkpoint.mapId,
            x: this.checkpoint.x,
            y: this.checkpoint.y,
            savedAt: this.checkpoint.savedAt
          } : null,
          stored: readSave() !== null,
          ledgerChoice: readSave()?.story.ch1LedgerChoice ?? null,
          latest: latestSave() ? saveSummaryText(latestSave()) : null,
          slots: this.slots.map(
            (sl) => sl ? { chapter: sl.chapter, label: sl.label, summary: saveSummaryText(sl), savedAt: sl.savedAt, zoneId: sl.zoneId } : null
          )
        }),
        debugCaptureCheckpoint: (zoneId) => this.captureCheckpoint(zoneId),
        debugContinue: () => this.continueFromTitle(),
        debugNewGame: () => this.startNewGame(),
        debugClearSave: () => {
          clearSave();
          this.checkpoint = null;
          this.refreshTitleData();
        },
        /* ── 타이틀 · 일시정지 · 설정 · 슬롯 검증 API ── */
        titleInfo: () => this.titleInfo(),
        titleLayout: () => this.ui.titleLayout ? JSON.parse(JSON.stringify(this.ui.titleLayout)) : null,
        menuHitboxes: () => this.menuHitboxes().map((h) => ({ ...h })),
        activateMenu: (id) => this.activateMenu(id),
        debugOpenPause: () => this.openPause(),
        debugClosePause: () => this.closePause(),
        debugSaveSlot: (i) => this.saveToSlot(i),
        debugLoadSlot: (i) => this.loadSlot(i),
        debugSetSetting: (key, value) => this.changeSetting(key, value),
        debugTriggerAnomaly: (delay = 0) => this.startAnomaly(delay),
        setTouchDetected: () => {
          this.touchDetected = true;
          this.refreshViewModeUi();
        },
        debugRetry: () => this.retryFromCheckpoint(),
        debugKill: () => {
          if (this.story.mode === "explore" && !this.dialogue.active) {
            if (this.story.chapter === 2) this.monster.debugPlace(this.player.x + 4, this.player.y, 0);
            else {
              this.monster.debugPlace(this.player.x + 4, this.player.y, 0);
              this.story.chaseTriggered = true;
              this.story.stage = "chase";
            }
            this.monster.activate(
              { x: this.player.x + 4, y: this.player.y },
              [],
              { x: this.player.x + 4, y: this.player.y },
              { x: this.player.x, y: this.player.y }
            );
            this.monster.debugPlace(this.player.x + 4, this.player.y, 0);
            this.monster.state = "chase";
          }
        },
        deathInfo: () => this.deathInfo ? { ...this.deathInfo } : null,
        uiTexts: () => ({
          death: [...this.ui.deathTexts],
          continue: [...this.ui.continueTexts],
          titleCard: [...this.ui.titleCardTexts],
          opening: [...this.ui.openingTexts],
          title: [...this.ui.titleTexts],
          pause: [...this.ui.pauseTexts],
          prompt: [...this.ui.promptTexts],
          note: [...this.ui.noteTexts],
          filterSub: [...this.ui.filterTexts],
          dialogue: [...this.ui.dialogueTexts]
        }),
        /** 검증용: 제2장 붙잡힘 유예를 바로 시작한다 */
        debugStartCaughtGrace: () => this.startCaughtGrace(),
        /** 검증용: 현재 단서·열쇠 상태의 마감 결손 문장 */
        debugMissingLedgerLine: () => this.story.chapter === 2 ? ch2MissingLedgerLine(this.story) : "",
        /** 검증용: 지정한 구역 기준 제2장 목표 문구(상태 변화 없이 계산만) */
        debugCh2Objective: (area) => this.story.chapter === 2 ? getCh2Objective(this.story, this.ch2Data, area) : "",
        /** 대화창·선택지 UI 메트릭(검증용) — 픽셀 폰트·각진 황동 이중 테두리·초상 정렬·선택지 여유 패딩·말줄임 0 */
        dialogueMetrics: () => this.ui.dialogueMetrics ? JSON.parse(JSON.stringify(this.ui.dialogueMetrics)) : null,
        /* ── 제1장 v4: NPC · 괴물 흔적 · 깜짝 연출 · 괴물 사운드 검증 API ── */
        ch1V4Info: () => this.ch1V4Info(),
        /** 부드러운 1D 노이즈 조명 플리커 파형 표본(검증용) — 결정적·연속 */
        flickerWave: (time, seed = 1) => smoothFlickerWave(time, seed),
        debugTriggerScare: (kind, silPos) => {
          if (kind !== "slam" && kind !== "guardBreath" && kind !== "whisper") return false;
          this.story.scares[kind] = false;
          this.fireScare(kind, silPos ?? null);
          return true;
        },
        debugClearScare: () => {
          this.scare = { active: null, t: 0, dur: 0, silPos: null, breathPlayed: false };
          this.pendingScare = null;
          this.pendingChaseIntro = null;
        },
        /** 거리 감쇠 함수 미리보기(검증용) — 0px·130px·260px 각각의 이득/걸음 간격 */
        debugMonsterAudioAt: (distance) => ({
          distance,
          gain: monsterDistanceGain(distance),
          stepInterval: monsterStepInterval(distance)
        }),
        transitionInfo: () => ({
          active: !!this.transition,
          phase: this.transition?.phase ?? null,
          titleCard: this.chapterTitleCard ? { ...this.chapterTitleCard } : null,
          fade: Math.round(this.fade * 1e3) / 1e3
        }),
        /** 장치 퍼즐 해결 문 열림 컷신 상태(활성·대상·progress 0..1·카메라 좌표) */
        doorCutsceneInfo: () => this.doorCutsceneInfo(),
        audioInfo: () => this.audio.debugInfo()
      };
    }
    get currentMap() {
      return this.maps[this.mapId];
    }
    get currentScene() {
      return this.scenes[this.mapId];
    }
    /** 바깥 여백 앰비언트 배경 레이아웃 — 스테이지 뒤에 월드 화면을 cover 로 그릴 캔버스 크기·회전을 잡는다 */
    updateBackdropLayout(show, vw, vh) {
      const el = this.backdropCanvas;
      this.backdropVisible = show && !!el && !!this.backdropCtx;
      if (!el) return;
      if (!this.backdropVisible) {
        el.classList.remove("show");
        el.classList.remove("css-landscape");
        return;
      }
      const long = 320;
      const bw = vw >= vh ? long : Math.max(48, Math.round(long * vw / Math.max(1, vh)));
      const bh = vw >= vh ? Math.max(48, Math.round(long * vh / Math.max(1, vw))) : long;
      if (el.width !== bw) el.width = bw;
      if (el.height !== bh) el.height = bh;
      el.style.width = `${vw}px`;
      el.style.height = `${vh}px`;
      el.classList.toggle("css-landscape", this.cssLandscape);
      el.classList.add("show");
      this.backdropLastMs = -1;
    }
    /** 앰비언트 배경 갱신 — 월드 캔버스를 cover 로 확대해 그린다(약 7fps, 블러라 느린 갱신으로 충분) */
    renderBackdrop() {
      if (!this.backdropVisible || !this.backdropCtx || !this.backdropCanvas) return;
      if (this.backdropLastMs >= 0 && this.timeMs - this.backdropLastMs < 140) return;
      this.backdropLastMs = this.timeMs;
      try {
        const cv = this.backdropCanvas;
        const bw = cv.width;
        const bh = cv.height;
        const sw = this.worldCanvas.width || 320;
        const sh = this.worldCanvas.height || 180;
        if (!bw || !bh) return;
        const k = Math.max(bw / sw, bh / sh);
        const dw = sw * k;
        const dh = sh * k;
        this.backdropCtx.imageSmoothingEnabled = true;
        this.backdropCtx.globalAlpha = 1;
        this.backdropCtx.drawImage(this.worldCanvas, (bw - dw) / 2, (bh - dh) / 2, dw, dh);
      } catch {
      }
    }
    /** KakaoTalk 인앱 브라우저 전용 — Safari 원터치 열기 안내 배너. KAKAOTALK UA 가 아니면 완전 숨김 */
    initKakaoBanner() {
      try {
        const ua = navigator.userAgent || "";
        if (ua.indexOf("KAKAOTALK") < 0) return;
        const el = document.getElementById("kakao-open-banner");
        if (!el) return;
        let dismissed = false;
        try {
          dismissed = window.sessionStorage.getItem(KAKAO_BANNER_KEY) === "1";
        } catch {
          dismissed = false;
        }
        if (dismissed) return;
        const openBtn = document.getElementById("kakao-open-safari");
        openBtn?.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          try {
            this.kakaoLastOpenUrl = "kakaotalk://web/openExternal?url=" + encodeURIComponent(window.location.href);
            window.location.href = this.kakaoLastOpenUrl;
          } catch {
          }
        });
        const closeBtn = document.getElementById("kakao-open-close");
        closeBtn?.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          el.classList.remove("show");
          this.kakaoBannerShown = false;
          try {
            window.sessionStorage.setItem(KAKAO_BANNER_KEY, "1");
          } catch {
          }
        });
        el.classList.add("show");
        this.kakaoBannerShown = true;
      } catch {
      }
    }
    /* ───────────────────────────── 모바일 가로 3단 폴백 ───────────────────────────── */
    /** 입력 방식 감지 — coarse pointer 이거나 실제 터치/터치 포인터가 한 번이라도 들어오면 터치 UI */
    isTouchUi() {
      try {
        if (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) return true;
      } catch {
      }
      return this.touchDetected;
    }
    isPortraitViewport() {
      return window.innerHeight > window.innerWidth;
    }
    /** 클라이언트(물리 화면) 좌표 → #stage 로컬 CSS 좌표. CSS 90° 회전 상태에서도 축이 어긋나지 않게 보정한다. */
    clientToStagePoint(clientX, clientY) {
      const r = this.stageEl.getBoundingClientRect();
      if (this.cssLandscape) {
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        return { x: this.stageCssW / 2 + (clientY - cy), y: this.stageCssH / 2 - (clientX - cx) };
      }
      return { x: clientX - r.left, y: clientY - r.top };
    }
    bindViewMode() {
      const fsBtn = document.getElementById("orient-fullscreen");
      const cssBtn = document.getElementById("orient-css");
      const contBtn = document.getElementById("orient-continue");
      fsBtn?.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        void this.enterNativeLandscape();
      });
      cssBtn?.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        this.overlayDismissed = true;
        this.setCssLandscape(true);
      });
      contBtn?.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.overlayDismissed = true;
        this.refreshViewModeUi();
        this.toast("\uC138\uB85C \uD654\uBA74 \uADF8\uB300\uB85C \uD50C\uB808\uC774\uD569\uB2C8\uB2E4. \uC6B0\uC0C1\uB2E8 [\uAC00\uB85C \uBCF4\uAE30]\uB85C \uC5B8\uC81C\uB4E0 \uC804\uD658\uD560 \uC218 \uC788\uC5B4\uC694");
      });
      const pauseBtn = document.getElementById("btn-pause");
      pauseBtn?.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        this.openPause();
      });
      this.viewToggleEl?.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.audio.unlock();
        if (this.cssLandscape) {
          this.overlayDismissed = false;
          this.setCssLandscape(false);
        } else {
          this.overlayDismissed = true;
          this.setCssLandscape(true);
        }
      });
    }
    refreshViewModeUi() {
      const portrait = this.isPortraitViewport();
      const touchUi = this.isTouchUi();
      this.stageEl.classList.toggle("touch-ui", touchUi);
      const showOverlay = this.phase === "title" && touchUi && portrait && !this.cssLandscape && !this.overlayDismissed;
      this.orientOverlayEl?.classList.toggle("show", showOverlay);
      const showToggle = touchUi && (portrait && !this.cssLandscape || this.cssLandscape);
      this.stageEl.classList.toggle("show-view-toggle", showToggle);
      const toggle = this.viewToggleEl;
      if (toggle) {
        const label = toggle.querySelector("#view-toggle-label");
        if (label) label.textContent = this.cssLandscape ? "\uD68C\uC804 \uD574\uC81C" : "\uAC00\uB85C \uBCF4\uAE30";
        toggle.dataset.mode = this.cssLandscape ? "release" : "enter";
        toggle.setAttribute("aria-label", this.cssLandscape ? "\uAC00\uB85C \uBCF4\uAE30 \uD68C\uC804 \uD574\uC81C" : "\uAC00\uB85C \uBCF4\uAE30\uB85C \uD68C\uC804");
        toggle.setAttribute("aria-pressed", this.cssLandscape ? "true" : "false");
      }
      this.stageEl.dataset.orientation = this.cssLandscape ? "css-landscape" : "normal";
    }
    setCssLandscape(on) {
      if (this.cssLandscape !== on) {
        this.cssLandscape = on;
        this.stageEl.classList.toggle("css-landscape", on);
        this.joystickRelease?.();
        this.setTouchDirs({ up: false, down: false, left: false, right: false });
        this.layout();
      }
      this.refreshViewModeUi();
    }
    /** 1단(네이티브): 클릭 제스처 안에서 requestFullscreen → screen.orientation.lock('landscape') 시도.
     *  미지원·차단(iOS·카톡 인앱 등)이면 2단 CSS 가로 회전으로 자동 폴백한다. */
    async enterNativeLandscape() {
      let ok = false;
      try {
        const target = document.documentElement;
        const req = target.requestFullscreen;
        if (typeof req === "function") {
          try {
            await req.call(target, { navigationUI: "hide" });
          } catch {
            await req.call(target);
          }
        }
        const so = screen.orientation;
        if (so && typeof so.lock === "function") {
          await so.lock("landscape");
        }
        await new Promise((r) => setTimeout(r, 140));
        const landscapeType = !!so && typeof so.type === "string" && so.type.indexOf("landscape") === 0;
        ok = !!document.fullscreenElement && (landscapeType || window.innerWidth > window.innerHeight);
      } catch {
        ok = false;
      }
      if (ok) {
        this.nativeLandscape = true;
        this.overlayDismissed = true;
        if (this.cssLandscape) {
          this.cssLandscape = false;
          this.stageEl.classList.remove("css-landscape");
        }
        this.layout();
        this.refreshViewModeUi();
        this.toast("\uAC00\uB85C \uC804\uCCB4\uD654\uBA74\uC73C\uB85C \uC804\uD658\uD588\uC5B4\uC694");
        return;
      }
      this.nativeLandscape = false;
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
        }
      }
      this.overlayDismissed = true;
      this.setCssLandscape(true);
      this.toast("\uC804\uCCB4\uD654\uBA74 \uAC00\uB85C \uACE0\uC815\uC774 \uB9C9\uD600 \uC788\uC5B4 \uAC00\uB85C \uBCF4\uAE30\uB85C \uC804\uD658\uD588\uC5B4\uC694");
    }
    /* ───────────────────────────── 입력 ───────────────────────────── */
    bindEvents() {
      window.addEventListener("resize", this.onViewportChange);
      window.addEventListener("orientationchange", this.onViewportChange);
      document.addEventListener("fullscreenchange", this.onFullscreenChange);
      window.addEventListener("keydown", this.onKeyDown);
      window.addEventListener("keyup", this.onKeyUp);
      window.addEventListener("touchstart", this.onFirstTouch, { passive: true });
      window.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "touch") this.onFirstTouch();
      }, true);
      window.addEventListener("touchend", () => this.audio.unlock(), { passive: true });
      window.addEventListener("click", () => this.audio.unlock(), { passive: true });
      window.addEventListener("touchstart", () => this.audio.unlock(), { passive: true });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") this.audio.resumeIfNeeded();
      });
      window.addEventListener("pageshow", () => {
        this.audio.resumeIfNeeded();
        this.layout();
      });
      this.uiCanvas.addEventListener("pointermove", (e) => {
        if (!this.dialogue.active || !this.dialogue.waitingChoice) return;
        const p = this.toUiPoint(e);
        const hit = this.ui.hitTest(p.x, p.y);
        if (hit && hit.id === "choice" && hit.index !== void 0) this.choiceIndex = hit.index;
      });
      this.uiCanvas.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.audio.unlock();
        const p = this.toUiPoint(e);
        const hit = this.ui.hitTest(p.x, p.y);
        if (this.phase === "title" || this.menuScreen) {
          if (hit && MENU_IDS.has(hit.id)) {
            this.menuIndex = this.menuHitboxes().findIndex((h) => h.id === hit.id);
            this.activateMenu(hit.id);
          } else if (hit && hit.id === "titleStart" && this.phase === "title" && this.menuScreen === "title") {
            this.menuIndex = 0;
            this.activateMenu("titleNew");
          }
          return;
        }
        if (this.opening.active) {
          this.skipOpeningIntro();
          return;
        }
        if (this.transition) return;
        if (this.story.mode === "dead") {
          if (hit?.id === "retry") this.retryFromCheckpoint();
          return;
        }
        if (this.story.mode === "settlement") {
          if (hit?.id === "restart") this.restart();
          else if (hit?.id === "settleTitle") this.toTitle();
          else if (hit?.id === "nextChapter") this.enterChapter2(false);
          return;
        }
        if (this.dialogue.active) {
          if (hit && hit.id === "choice" && hit.index !== void 0) {
            this.audio.play("ui");
            this.dialogue.choose(hit.index);
            this.choiceIndex = 0;
          } else if (!this.dialogue.waitingChoice) {
            this.audio.play("ui");
            this.dialogue.advance();
          }
          return;
        }
        this.onInteractPressed();
      });
      this.worldCanvas.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.audio.unlock();
        if (this.phase !== "playing" || this.paused || this.menuScreen) return;
        if (this.opening.active) {
          this.skipOpeningIntro();
          return;
        }
        if (this.transition || this.story.mode === "dead") return;
        if (this.dialogue.active) {
          this.advanceByTap();
        } else if (this.story.mode === "explore") {
          this.onInteractPressed();
        }
      });
      const btnE = document.getElementById("btn-interact");
      const btnF = document.getElementById("btn-lantern");
      for (const [el, code] of [
        [btnE, "KeyE"],
        [btnF, "KeyF"]
      ]) {
        if (!el) continue;
        this.iconButtons.push(el);
        el.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          this.audio.unlock();
          if (this.touchUiLocked || this.phase !== "playing" || this.paused || this.menuScreen) return;
          el.classList.add("active");
          try {
            el.setPointerCapture(e.pointerId);
          } catch {
          }
          this.pressKey(code);
        });
        const release = () => {
          el.classList.remove("active");
          this.onInteractUp(code);
        };
        el.addEventListener("pointerup", release);
        el.addEventListener("pointercancel", release);
        el.addEventListener("lostpointercapture", release);
        el.addEventListener("contextmenu", (e) => e.preventDefault());
      }
      this.bindJoystick();
      this.bindDpad();
    }
    /* ───────────────────────────── 모바일 조작 설정 훅 ───────────────────────────── */
    loadControlSettings() {
      const out = { ...DEFAULT_CONTROLS };
      try {
        const ls = window.localStorage;
        const raw = ls.getItem(CONTROL_STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved && typeof saved === "object") {
            if (typeof saved.joystickAlpha === "number" && Number.isFinite(saved.joystickAlpha)) {
              out.joystickAlpha = Math.min(1, Math.max(0.05, saved.joystickAlpha));
            }
            if (saved.controlMode === "floating" || saved.controlMode === "dpad") out.controlMode = saved.controlMode;
          }
        } else {
          const flatAlpha = ls.getItem("joystickAlpha");
          if (flatAlpha !== null && flatAlpha !== "" && Number.isFinite(Number(flatAlpha))) {
            out.joystickAlpha = Math.min(1, Math.max(0.05, Number(flatAlpha)));
          }
          const flatMode = ls.getItem("controlMode");
          if (flatMode === "floating" || flatMode === "dpad") out.controlMode = flatMode;
        }
      } catch {
      }
      return out;
    }
    /** 설정을 적용하고 localStorage 에 저장한다. Capacitor/WebView 전환용 가벼운 훅. */
    applyControlSettings(patch) {
      let changed = false;
      let modeChanged = false;
      if (patch && typeof patch === "object") {
        if (typeof patch.joystickAlpha === "number" && Number.isFinite(patch.joystickAlpha)) {
          const next = Math.min(1, Math.max(0.05, patch.joystickAlpha));
          if (next !== this.controls.joystickAlpha) {
            this.controls.joystickAlpha = next;
            changed = true;
          }
        }
        if (patch.controlMode === "floating" || patch.controlMode === "dpad") {
          if (patch.controlMode !== this.controls.controlMode) {
            this.controls.controlMode = patch.controlMode;
            changed = true;
            modeChanged = true;
          }
        }
        if (changed) {
          try {
            window.localStorage.setItem(CONTROL_STORAGE_KEY, JSON.stringify(this.controls));
            window.localStorage.setItem("joystickAlpha", String(this.controls.joystickAlpha));
            window.localStorage.setItem("controlMode", this.controls.controlMode);
          } catch {
          }
        }
      }
      const alpha = this.controls.joystickAlpha;
      const activeAlpha = Math.min(1, alpha * (0.65 / 0.28));
      this.stageEl.style.setProperty("--joy-alpha", alpha.toFixed(3));
      this.stageEl.style.setProperty("--joy-active-alpha", activeAlpha.toFixed(3));
      this.stageEl.dataset.controlMode = this.controls.controlMode;
      if (modeChanged) this.joystickRelease?.();
      return { ...this.controls };
    }
    /** 좌하단 플로팅 조이스틱 — 터치한 위치로 베이스가 따라오고, 상대 벡터(데드존 0.20)를 이동 입력으로 연결한다. */
    bindJoystick() {
      const zone = document.getElementById("joystick-zone");
      const joy = document.getElementById("joystick");
      if (!zone || !joy) return;
      const knob = joy.querySelector(".joy-knob");
      let activePointer = null;
      let baseX = 0;
      let baseY = 0;
      let radius = 36;
      const stagePoint = (e) => {
        return this.clientToStagePoint(e.clientX, e.clientY);
      };
      const applyVector = (dx, dy) => {
        let nx = dx / radius;
        let ny = dy / radius;
        const len = Math.hypot(nx, ny);
        if (len > 1) {
          nx /= len;
          ny /= len;
        }
        const travel = radius * 0.62;
        if (knob) knob.style.transform = `translate(${(nx * travel).toFixed(1)}px, ${(ny * travel).toFixed(1)}px)`;
        this.setTouchDirs({
          up: ny < -JOY_DEADZONE,
          down: ny > JOY_DEADZONE,
          left: nx < -JOY_DEADZONE,
          right: nx > JOY_DEADZONE
        });
      };
      const placeBase = (x, y) => {
        const w = this.stageCssW;
        const h = this.stageCssH;
        const size = joy.offsetWidth || w * 0.2;
        radius = Math.max(8, size / 2);
        baseX = Math.min(w - radius, Math.max(radius, x));
        baseY = Math.min(h - radius, Math.max(radius, y));
        joy.style.left = `${Math.round(baseX - radius)}px`;
        joy.style.top = `${Math.round(baseY - radius)}px`;
        joy.style.bottom = "auto";
      };
      const release = (e) => {
        if (e && activePointer !== null && e.pointerId !== activePointer) return;
        if (activePointer === null) return;
        activePointer = null;
        joy.classList.remove("active");
        joy.style.left = "";
        joy.style.top = "";
        joy.style.bottom = "";
        if (knob) knob.style.transform = "translate(0px, 0px)";
        this.setTouchDirs({ up: false, down: false, left: false, right: false });
      };
      this.joystickRelease = () => release();
      zone.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.audio.unlock();
        if (this.touchUiLocked || this.phase !== "playing" || this.paused || this.menuScreen) return;
        activePointer = e.pointerId;
        try {
          zone.setPointerCapture(e.pointerId);
        } catch {
        }
        const p = stagePoint(e);
        joy.classList.add("active");
        placeBase(p.x, p.y);
        applyVector(0, 0);
      });
      zone.addEventListener("pointermove", (e) => {
        if (activePointer === null || e.pointerId !== activePointer) return;
        e.preventDefault();
        const p = stagePoint(e);
        applyVector(p.x - baseX, p.y - baseY);
      });
      zone.addEventListener("pointerup", (e) => release(e));
      zone.addEventListener("pointercancel", (e) => release(e));
      zone.addEventListener("lostpointercapture", (e) => release(e));
      zone.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    /** 고정 십자키(D-pad) — controlMode='dpad' 선택 시에만 표시된다(기본은 플로팅 조이스틱). */
    bindDpad() {
      const dpad = document.getElementById("dpad");
      if (!dpad) return;
      const btns = ["up", "down", "left", "right"];
      for (const k of btns) this.dpadButtons[k] = dpad.querySelector(`.dpad-${k}`);
      let activePointer = null;
      const applyFromPointer = (e) => {
        const p = this.clientToStagePoint(e.clientX, e.clientY);
        const left = dpad.offsetLeft;
        const top = dpad.offsetTop;
        const width = dpad.offsetWidth;
        const height = dpad.offsetHeight;
        if (width <= 0 || height <= 0) return;
        const nx = (p.x - (left + width / 2)) / (width / 2);
        const ny = (p.y - (top + height / 2)) / (height / 2);
        const dead = JOY_DEADZONE;
        this.setTouchDirs({ up: ny < -dead, down: ny > dead, left: nx < -dead, right: nx > dead });
      };
      const release = (e) => {
        if (e && activePointer !== null && e.pointerId !== activePointer) return;
        activePointer = null;
        this.setTouchDirs({ up: false, down: false, left: false, right: false });
      };
      dpad.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.audio.unlock();
        if (this.touchUiLocked || this.phase !== "playing" || this.paused || this.menuScreen) return;
        activePointer = e.pointerId;
        try {
          dpad.setPointerCapture(e.pointerId);
        } catch {
        }
        applyFromPointer(e);
      });
      dpad.addEventListener("pointermove", (e) => {
        if (activePointer === null || e.pointerId !== activePointer) return;
        e.preventDefault();
        applyFromPointer(e);
      });
      dpad.addEventListener("pointerup", (e) => release(e));
      dpad.addEventListener("pointercancel", (e) => release(e));
      dpad.addEventListener("lostpointercapture", (e) => release(e));
      dpad.addEventListener("contextmenu", (e) => e.preventDefault());
    }
    setTouchDirs(next) {
      const changed = next.up !== this.touchDirs.up || next.down !== this.touchDirs.down || next.left !== this.touchDirs.left || next.right !== this.touchDirs.right;
      this.touchDirs = { ...next };
      for (const k of ["up", "down", "left", "right"]) {
        this.dpadButtons[k]?.classList.toggle("active", next[k]);
      }
      if (changed) this.syncMoveInput();
    }
    toUiPoint(e) {
      const p = this.clientToStagePoint(e.clientX, e.clientY);
      return { x: p.x / this.stageCssW * this.ui.cssW, y: p.y / this.stageCssH * this.ui.cssH };
    }
    syncMoveInput() {
      this.input.up = this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.touchDirs.up;
      this.input.down = this.keys.has("ArrowDown") || this.keys.has("KeyS") || this.touchDirs.down;
      this.input.left = this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.touchDirs.left;
      this.input.right = this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.touchDirs.right;
      this.wantRun = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
    }
    advanceByTap() {
      if (!this.dialogue.active) return;
      if (this.dialogue.waitingChoice) return;
      this.audio.play("ui");
      this.dialogue.advance();
    }
    pressKey(code) {
      if (this.phase === "title" || this.menuScreen) {
        if (code === "ArrowUp" || code === "KeyW") this.menuNav(-1);
        else if (code === "ArrowDown" || code === "KeyS" || code === "Tab") this.menuNav(1);
        else if (code === "ArrowLeft" || code === "KeyA") this.menuSide(-1);
        else if (code === "ArrowRight" || code === "KeyD") this.menuSide(1);
        else if (code === "Enter" || code === "Space" || code === "KeyE" || code === "KeyZ") this.menuActivate();
        else if (code === "Escape") this.menuBack();
        else if (code === "KeyM") this.toggleMute();
        else if (code === "KeyR" && this.phase === "title" && this.menuScreen === "title") this.startNewGame();
        return;
      }
      if (this.opening.active) {
        if (code === "Enter" || code === "Space" || code === "KeyE" || code === "KeyZ") this.skipOpeningIntro();
        else if (code === "KeyM") this.toggleMute();
        return;
      }
      if (this.story.mode === "dead") {
        if (code === "KeyR" || code === "Enter" || code === "Space" || code === "KeyE") this.retryFromCheckpoint();
        else if (code === "KeyM") this.toggleMute();
        return;
      }
      if (this.transition) return;
      if (this.story.mode === "settlement") {
        if (code === "KeyR") this.restart();
        else if (code === "KeyT") this.toTitle();
        else if (this.story.chapter === 1 && (code === "Space" || code === "Enter" || code === "KeyN")) this.enterChapter2(false);
        else if (this.story.chapter === 2 && (code === "Enter" || code === "Space")) this.restart();
        else if (code === "Escape") this.openPause();
        else if (code === "KeyM") this.toggleMute();
        return;
      }
      if (this.dialogue.active) {
        if (this.dialogue.waitingChoice) {
          const opts = this.dialogue.options;
          if (code === "ArrowUp" || code === "KeyW") {
            this.choiceIndex = (this.choiceIndex - 1 + opts.length) % opts.length;
            this.audio.play("ui");
          } else if (code === "ArrowDown" || code === "KeyS" || code === "Tab") {
            this.choiceIndex = (this.choiceIndex + 1) % opts.length;
            this.audio.play("ui");
          } else if (code === "Enter" || code === "Space" || code === "KeyE" || code === "KeyZ") {
            this.audio.play("ui");
            const idx = this.choiceIndex;
            this.choiceIndex = 0;
            this.dialogue.choose(idx);
          } else if (/^Digit[1-9]$/.test(code)) {
            const idx = parseInt(code.slice(5), 10) - 1;
            if (idx < opts.length) {
              this.audio.play("ui");
              this.choiceIndex = 0;
              this.dialogue.choose(idx);
            }
          }
        } else if (code === "Enter" || code === "Space" || code === "KeyE" || code === "KeyZ") {
          this.audio.play("ui");
          this.dialogue.advance();
        }
        if (code === "KeyM") this.toggleMute();
        else if (code === "Escape") this.openPause();
        return;
      }
      if (this.story.mode !== "explore") return;
      if (code === "Enter" || code === "KeyE" || code === "Space" || code === "KeyZ") this.onInteractDown(code);
      else if (code === "KeyF") this.toggleShutter();
      else if (code === "KeyM") this.toggleMute();
      else if (code === "Escape") this.openPause();
    }
    toggleMute() {
      const m = this.audio.toggleMute();
      this.toast(`\uC18C\uB9AC ${m ? "\uB054" : "\uCF2C"}`);
    }
    toggleShutter() {
      if (this.player.hidden) return;
      if (this.outdoorNoLantern || !this.player.hasLantern) {
        this.audio.play("shutter");
        this.toast("\uC2E4\uB0B4\uC5D0\uC11C\uB9CC \uB79C\uD134\uC744 \uCF24 \uC218 \uC788\uB2E4. \uAD11\uC7A5\uC740 \uAC00\uB85C\uB4F1\uACFC \uD654\uB355 \uBD88\uBE5B\uBFD0\uC774\uB2E4");
        return;
      }
      const closed = this.player.toggleShutter();
      this.audio.play(closed ? "shutter" : "lantern");
      this.toast(
        closed ? "\uC154\uD130\uB97C \uB2EB\uC558\uB2E4. \uC5B4\uB461\uC9C0\uB9CC \uACBD\uBE44 \uAECD\uC9C8\uC758 \uB208\uC744 \uD53C\uD55C\uB2E4. \uBCBD\uBA74\uACFC \uB2E8\uC11C\uB294 \uB79C\uD134\uC744 \uCF1C\uC57C \uBCF4\uC778\uB2E4" : "\uC154\uD130\uB97C \uC5F4\uC5C8\uB2E4. \uB79C\uD134 \uBD88\uBE5B\uC73C\uB85C \uC2DC\uC57C\uC640 \uBCBD\uBA74\uC758 \uB2E8\uC11C\uAC00 \uBCF4\uC778\uB2E4"
      );
    }
    restart() {
      clearSave();
      this.refreshTitleData();
      this.startNewGame();
    }
    /* ───────────────────────────── 야외/실내 랜턴 ───────────────────────────── */
    /** 지도에 맞춰 랜턴을 맞춘다. 야외는 맨손(랜턴 없음), 실내는 자동으로 랜턴을 꺼내 든다. */
    applyMapLantern(announce) {
      const outdoor = this.mapId === "village";
      this.outdoorNoLantern = outdoor;
      this.player.setLanternForMap(!outdoor);
      this.audio.setIndoor(!outdoor);
      if (!outdoor) {
        this.player.shutterClosed = false;
        if (announce) {
          this.audio.play("lanternIgnite");
          this.toast("\uCC30\uCE75, \uB79C\uD134\uC744 \uAEBC\uB0B4 \uB4E0\uB2E4");
        }
      }
    }
    /* ───────────────────────────── 세이브 존 · 즉시 사망 · 이어하기 ───────────────────────────── */
    /** 세이브 존 체크포인트 기록 + localStorage 자동 저장 */
    captureCheckpoint(zoneId, quiet = false) {
      if (!SAVE_ZONE_META[zoneId]) return;
      const snap = makeSnapshot(
        zoneId,
        { x: this.player.x, y: this.player.y, dir: this.player.dir },
        this.mapId,
        this.story
      );
      this.checkpoint = snap;
      writeSave(snap);
      this.audio.play("save");
      if (quiet) return;
      this.toast(zoneId === "ch1_guard_solved" ? "\uC7A0\uAE08\uC1E0\uAC00 \uD480\uB838\uB2E4. \uAE30\uB85D\uC744 \uB0A8\uACBC\uB2E4" : `\uAE30\uB85D\uC744 \uB0A8\uACBC\uB2E4. ${snap.label}`);
    }
    /** 탐색 중 세이브 존 진입 판정 */
    updateCheckpoints() {
      if (this.story.mode !== "explore" || this.dialogue.active) return;
      if (this.story.chapter === 1 && this.mapId === "village" && this.story.stage !== "gate") {
        const m = this.currentScene.interactPoints.find((p) => p.id === "marta");
        const inside = !!m && Math.hypot(this.player.x - m.x, this.player.y - m.y) < 68;
        if (inside && !this.cpInside.ch1_plaza) {
          this.cpInside.ch1_plaza = true;
          this.captureCheckpoint("ch1_plaza");
        } else if (!inside) {
          this.cpInside.ch1_plaza = false;
        }
      }
      if (this.story.chapter === 2 && this.mapId === "belltower") {
        const area = this.ch2Area;
        const inCorridor = area === "corridor" || area === "bellchamber" || area === "lookout";
        if (inCorridor && !this.ch2CpFlags.corridor) {
          this.ch2CpFlags.corridor = true;
          this.captureCheckpoint("ch2_corridor");
        }
        if (area === "bellchamber" && !this.ch2CpFlags.bell_room) {
          this.ch2CpFlags.bell_room = true;
          this.captureCheckpoint("ch2_bell_room");
        }
      }
    }
    /** 사망 시 직전 세이브 존 스냅샷으로 복원한다 */
    restoreCheckpoint(snap) {
      const st = ensureCh1V4Fields(JSON.parse(JSON.stringify(snap.story)));
      st.mode = "explore";
      if (st.chapter === 2) {
        st.ch2.filterRemaining = 0;
        st.ch2.noiseMasked = false;
        st.ch2.ropeCooldown = 0;
        st.ch2.nextPeriodicIn = CH2_PERIODIC_BELL_SECONDS;
      }
      this.story = st;
      this.dialogue.forceClose();
      this.pendingAfterDialogue = null;
      this.pendingCh2FilterMonologue = null;
      this.opening.active = false;
      this.hold = null;
      this.recordFx = null;
      this.recordStampFx = null;
      this.recordInkFx = null;
      this.recordHitstop = 0;
      this.caughtGrace = null;
      this.ch2ScratchAfterglow = 0;
      this.ropePan = null;
      this.cameraPanYNow = 0;
      this.filterSubtitle = null;
      this.hudFade = 1;
      this.headShake = null;
      this.ch2HatShadow = null;
      this.transitionBell2 = null;
      this.currentHideSpot = null;
      this.currentInteract = null;
      this.interactMarkers = [];
      this.mapId = snap.mapId;
      this.zoneId = zoneFor(snap.mapId, snap.y);
      this.player.resetTo(snap.x, snap.y, snap.dir);
      this.player.hidden = false;
      this.player.hideSpotId = null;
      this.applyMapLantern(false);
      this.renderer.snapCamera(this.player, this.currentMap);
      this.fade = 1;
      this.flash = 0;
      this.deathInfo = null;
      this.openingShown = st.chapter === 1;
      this.wasInPuddle = true;
      this.puddleWarpShown = st.puddleSeen;
      this.cpInside = {};
      this.pendingScare = null;
      this.pendingChaseIntro = null;
      this.scare = { active: null, t: 0, dur: 0, silPos: null, breathPlayed: false };
      this.monster.deactivate();
      if (st.chapter === 2) {
        this.ch2Entered = true;
        this.ch2Area = ch2AreaAt(snap.x, snap.y);
        this.ch2CpFlags = {
          corridor: this.ch2Area !== "entrance",
          bell_room: this.ch2Area === "bellchamber" || this.ch2Area === "lookout"
        };
        for (const [gx, gy] of BELL_GATE_TILES) this.maps.belltower.setSolidCell(gx, gy, !st.ch2.topSealOpen);
        this.monster.activate(CH2_MONSTER_SPAWN, CH2_MONSTER_WAYPOINTS, CH2_MONSTER_SPAWN);
      } else if (snap.zoneId === "ch1_guard_solved" || st.chaseTriggered && !st.chaseEvaded) {
        st.stage = "chase";
        st.chaseTriggered = true;
        st.chaseEvaded = false;
        this.ch2Entered = false;
        this.monster.activate(
          { x: 160, y: 168 },
          GUARD_WAYPOINTS,
          { x: 160, y: 168 },
          { x: this.player.x, y: this.player.y }
        );
      } else {
        this.ch2Entered = false;
        if (snap.zoneId === "ch1_plaza") this.cpInside.ch1_plaza = true;
      }
      this.anomaly.state = st.anomalySeen ? "done" : "idle";
      this.noteSubtitle = null;
      this.audio.play("unhide");
      this.toast(`\uC9C1\uC804 \uAE30\uB85D\uC73C\uB85C \uB3CC\uC544\uC654\uB2E4. ${snap.label}`);
    }
    retryFromCheckpoint() {
      const snap = this.checkpoint ?? readSave();
      if (!snap) {
        this.restart();
        return;
      }
      this.restoreCheckpoint(snap);
      this.audio.play("save");
    }
    /* ───────────────────────────── 타이틀 · 일시정지 · 설정 · 기록 슬롯 ───────────────────────────── */
    loadSettings() {
      const out = { ...DEFAULT_SETTINGS };
      try {
        const raw = window.localStorage?.getItem(SETTINGS_KEY);
        if (raw) {
          const o = JSON.parse(raw);
          if (o && typeof o === "object") {
            if (typeof o.bgm === "number" && Number.isFinite(o.bgm)) out.bgm = Math.min(1, Math.max(0, o.bgm));
            if (typeof o.se === "number" && Number.isFinite(o.se)) out.se = Math.min(1, Math.max(0, o.se));
            if (typeof o.brightness === "number" && Number.isFinite(o.brightness)) {
              out.brightness = Math.min(1.4, Math.max(0.6, o.brightness));
            }
          }
        }
      } catch {
      }
      return out;
    }
    persistSettings() {
      try {
        window.localStorage?.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
      } catch {
      }
    }
    /** 설정 변경 — key: bgm | se | brightness, value 로 직접 지정(0..1 · 밝기 0.6..1.4 로 클램프) */
    changeSetting(key, value) {
      const v = Number.isFinite(value) ? value : 0;
      if (key === "bgm") this.settings.bgm = Math.min(1, Math.max(0, Math.round(v * 20) / 20));
      else if (key === "se") this.settings.se = Math.min(1, Math.max(0, Math.round(v * 20) / 20));
      else if (key === "brightness") this.settings.brightness = Math.min(1.4, Math.max(0.6, Math.round(v * 20) / 20));
      this.audio.setVolumes(this.settings.bgm, this.settings.se);
      this.persistSettings();
      this.audio.play("ui");
    }
    stepSetting(key, dir) {
      const step = key === "brightness" ? 0.1 : 0.1;
      this.changeSetting(key, this.settings[key] + dir * step);
    }
    refreshTitleData() {
      this.slots = readAllSlots();
      this.checkpoint = this.checkpoint ?? readSave();
    }
    /** 타이틀·일시정지 화면의 포커스 가능한 메뉴 버튼 목록(렌더 순서 = 히트박스 순서) */
    menuHitboxes() {
      return this.ui.hitboxes.filter((h) => MENU_IDS.has(h.id));
    }
    menuNav(dir) {
      const hs2 = this.menuHitboxes();
      if (hs2.length === 0) return;
      const cur = hs2[Math.min(this.menuIndex, hs2.length - 1)];
      const rows = [];
      for (const h of hs2) {
        const r = h.row ?? 0;
        if (!rows.includes(r)) rows.push(r);
      }
      const ci = Math.max(0, rows.indexOf(cur.row ?? 0));
      const nextRow = rows[(ci + dir + rows.length) % rows.length];
      const ni = hs2.findIndex((h) => (h.row ?? 0) === nextRow);
      if (ni >= 0) this.menuIndex = ni;
      this.audio.play("ui");
    }
    menuSide(dir) {
      const hs2 = this.menuHitboxes();
      if (hs2.length === 0) return;
      const cur = hs2[Math.min(this.menuIndex, hs2.length - 1)];
      if (cur.id.startsWith("set")) {
        const id = dir < 0 ? cur.id.replace("Inc", "Dec") : cur.id.replace("Dec", "Inc");
        this.activateMenu(id);
        return;
      }
      const sameRow = hs2.filter((h) => (h.row ?? 0) === (cur.row ?? 0));
      if (sameRow.length > 1) {
        const ci = sameRow.findIndex((h) => h.id === cur.id);
        const next = sameRow[(ci + dir + sameRow.length) % sameRow.length];
        const ni = hs2.findIndex((h) => h.id === next.id);
        if (ni >= 0) this.menuIndex = ni;
        this.audio.play("ui");
        return;
      }
      this.menuNav(dir);
    }
    menuActivate() {
      const hs2 = this.menuHitboxes();
      const h = hs2[Math.min(this.menuIndex, Math.max(0, hs2.length - 1))];
      if (h) this.activateMenu(h.id);
    }
    menuBack() {
      if (this.phase === "title") {
        if (this.menuScreen === "titleSettings") {
          this.menuScreen = "title";
          this.menuIndex = 0;
          this.audio.play("ui");
        }
        return;
      }
      if (this.menuScreen === "pause") {
        this.closePause();
        return;
      }
      if (this.menuScreen === "titleSettings") {
        this.menuScreen = "title";
        this.menuIndex = 0;
        this.audio.play("ui");
        return;
      }
      if (this.menuScreen) {
        this.menuScreen = this.paused ? "pause" : "title";
        this.menuIndex = 0;
        this.audio.play("ui");
      }
    }
    /** 메뉴 버튼 실행 — 타이틀·일시정지·기록 슬롯·설정 */
    activateMenu(id) {
      this.audio.unlock();
      switch (id) {
        case "titleNew":
          this.startNewGame();
          break;
        case "titleContinue":
          this.continueFromTitle();
          break;
        case "titleSettings":
          this.menuScreen = "titleSettings";
          this.menuIndex = 0;
          break;
        case "pauseResume":
          this.closePause();
          break;
        case "pauseSave":
          this.refreshTitleData();
          this.menuScreen = "slots";
          this.menuIndex = 0;
          break;
        case "pauseSettings":
          this.menuScreen = "pauseSettings";
          this.menuIndex = 0;
          break;
        case "pauseTitle":
          this.toTitle();
          break;
        case "settleTitle":
          this.toTitle();
          break;
        case "slotSave1":
        case "slotSave2":
        case "slotSave3":
          this.saveToSlot(parseInt(id.slice(8), 10) - 1);
          break;
        case "slotLoad1":
        case "slotLoad2":
        case "slotLoad3":
          this.loadSlot(parseInt(id.slice(8), 10) - 1);
          break;
        case "setBgmDec":
          this.stepSetting("bgm", -1);
          break;
        case "setBgmInc":
          this.stepSetting("bgm", 1);
          break;
        case "setSeDec":
          this.stepSetting("se", -1);
          break;
        case "setSeInc":
          this.stepSetting("se", 1);
          break;
        case "setBrightDec":
          this.stepSetting("brightness", -1);
          break;
        case "setBrightInc":
          this.stepSetting("brightness", 1);
          break;
        case "menuBack":
          this.menuBack();
          break;
        default:
          break;
      }
    }
    /** 타이틀 → 새 게임: 자동 저장을 지우고 1장 오프닝(자동 걸음·독백)부터 시작한다 */
    startNewGame() {
      clearSave();
      this.checkpoint = null;
      this.story = createInitialStory(performance.now());
      this.mapId = "village";
      this.zoneId = "ordel_gate";
      this.player.resetTo(OPENING_STOP.x, OPENING_STOP.y, "up");
      this.applyMapLantern(false);
      this.renderer.snapCamera(this.player, this.currentMap);
      this.openingShown = false;
      this.wasInPuddle = false;
      this.puddleWarpShown = false;
      this.monster.deactivate();
      this.cpInside = {};
      this.fade = 1;
      this.flash = 0;
      this.deathInfo = null;
      this.anomaly = { state: "idle", t: 0, delay: 0 };
      this.noteSubtitle = null;
      this.pendingScare = null;
      this.pendingChaseIntro = null;
      this.hold = null;
      this.recordFx = null;
      this.headShake = null;
      this.ch2HatShadow = null;
      this.pendingTenthLine = null;
      this.transitionBell2 = null;
      this.tenthLineBellPlan = 0;
      this.tenthLineBellsPlayed = 0;
      this.ch2LedgerEchoCount = 0;
      this.scare = { active: null, t: 0, dur: 0, silPos: null, breathPlayed: false };
      this.pendingCh2FilterMonologue = null;
      this.noticeRecordHintShown = false;
      this.lastCh2Pull = null;
      this.transition = null;
      this.chapterTitleCard = null;
      this.toasts = [];
      this.phase = "playing";
      this.paused = false;
      this.menuScreen = null;
      this.menuIndex = 0;
      this.overlayDismissed = true;
      this.refreshViewModeUi();
      this.audio.play("ui");
      this.startOpeningIntro();
    }
    /** 타이틀 → 이어하기: 자동 저장·수동 슬롯 중 가장 최근 기록에서 복원 */
    continueFromTitle() {
      const snap = latestSave() ?? this.checkpoint;
      if (!snap) {
        this.toast("\uBD88\uB7EC\uC62C \uAE30\uB85D\uC774 \uC544\uC9C1 \uC5C6\uB2E4");
        return;
      }
      this.applySnapshot(snap);
      this.audio.play("save");
    }
    applySnapshot(snap) {
      if (snap.chapter === 2 && !this.ch2Data) {
        void this.ch2DataPromise.then(() => this.applySnapshot(snap));
        return;
      }
      this.phase = "playing";
      this.paused = false;
      this.menuScreen = null;
      this.menuIndex = 0;
      this.overlayDismissed = true;
      this.refreshViewModeUi();
      this.restoreCheckpoint(snap);
    }
    /** 일시정지(Esc) 열기 — 본편 탐색 중에만 */
    openPause() {
      if (this.phase !== "playing" || this.paused || this.menuScreen || this.transition) return;
      if (this.opening.active) return;
      this.paused = true;
      this.menuScreen = "pause";
      this.menuIndex = 0;
      this.keys.clear();
      this.syncMoveInput();
      this.joystickRelease?.();
      this.setTouchDirs({ up: false, down: false, left: false, right: false });
      this.audio.play("ui");
    }
    closePause() {
      if (!this.paused) return;
      this.paused = false;
      this.menuScreen = null;
      this.menuIndex = 0;
      this.audio.play("ui");
    }
    /** 일시정지 → 타이틀로: 현재 진행을 자동 저장(가능하면) 후 타이틀 화면으로 돌아간다 */
    toTitle() {
      this.paused = false;
      this.menuScreen = "title";
      this.menuIndex = 0;
      this.phase = "title";
      this.overlayDismissed = false;
      this.keys.clear();
      this.syncMoveInput();
      this.joystickRelease?.();
      this.dialogue.forceClose();
      this.pendingAfterDialogue = null;
      this.pendingScare = null;
      this.pendingChaseIntro = null;
      this.scare = { active: null, t: 0, dur: 0, silPos: null, breathPlayed: false };
      this.opening.active = false;
      this.filterSubtitle = null;
      this.caughtGrace = null;
      this.ropePan = null;
      this.cameraPanYNow = 0;
      this.recordHitstop = 0;
      this.transition = null;
      this.chapterTitleCard = null;
      this.checkpoint = this.checkpoint ?? readSave();
      this.refreshTitleData();
      this.refreshViewModeUi();
      this.audio.setIndoor(false);
      this.audio.play("ui");
    }
    /** 현재 상태를 수동 슬롯(0..2)에 기록한다 */
    saveToSlot(index) {
      if (index < 0 || index >= 3) return;
      if (this.phase !== "playing" || this.story.mode === "dialogue" || this.story.mode === "dead") {
        this.toast("\uC9C0\uAE08\uC740 \uAE30\uB85D\uD560 \uC218 \uC5C6\uB2E4");
        return;
      }
      const zoneId = this.story.chapter === 2 ? "ch2_manual" : this.mapId === "village" ? "ch1_manual" : "ch1_manual";
      const snap = makeSnapshot(zoneId, { x: this.player.x, y: this.player.y, dir: this.player.dir }, this.mapId, this.story);
      writeSlot(index, snap);
      this.slots = readAllSlots();
      this.audio.play("save");
      this.toast(`\uAE30\uB85D ${index + 1}\uC5D0 \uC800\uC7A5\uD588\uB2E4`);
    }
    zoneLabelForSave() {
      if (this.story.chapter === 2) return ch2AreaLabel(this.ch2Area);
      return ZONE_LABELS[this.zoneId] ?? "\uC548\uAC1C \uAD11\uC7A5";
    }
    loadSlot(index) {
      const snap = this.slots[index];
      if (!snap) {
        this.toast("\uBE48 \uAE30\uB85D\uC774\uB2E4");
        return;
      }
      this.applySnapshot(snap);
      this.audio.play("save");
    }
    /** 타이틀·일시정지 화면 렌더/검증용 상태 */
    titleInfo() {
      const latest = latestSave();
      return {
        phase: this.phase,
        menuScreen: this.menuScreen,
        menuIndex: this.menuIndex,
        paused: this.paused,
        hasSave: !!latest,
        saveSummary: latest ? saveSummaryText(latest) : null,
        slots: this.slots.map(
          (sl) => sl ? { chapter: sl.chapter, label: sl.label, summary: saveSummaryText(sl), time: formatSavedAt(sl.savedAt) } : null
        ),
        settings: { ...this.settings },
        touchUi: this.isTouchUi(),
        overlayVisible: !!this.orientOverlayEl && this.orientOverlayEl.classList.contains("show")
      };
    }
    /* ───────────────────────────── 1장 오프닝 컷신 ───────────────────────────── */
    /** 오프닝을 시작한다 — 남쪽 성문 밖 어둠에서 천천히 걸어와 성문 앞 남쪽 바닥에 선다. */
    startOpeningIntro() {
      this.mapId = "village";
      this.zoneId = "ordel_gate";
      this.hudFade = 0;
      this.player.resetTo(OPENING_START.x, OPENING_START.y, "up");
      this.player.anim = "walk";
      this.player.animFrame = 1;
      this.opening = { active: true, t: 0, lineIndex: -1, arrived: false, stepTimer: 0, skipped: false };
      this.fade = Math.max(this.fade, 0.82);
      this.currentInteract = null;
      this.interactMarkers = [];
      this.toasts = [];
      this.renderer.snapCamera(this.player, this.currentMap);
    }
    /** 즉시 스킵 — 남은 자막을 닫고 성문 앞 바닥에 선 채로 조작을 연다. */
    skipOpeningIntro() {
      if (!this.opening.active) return;
      this.finishOpeningIntro(true);
    }
    finishOpeningIntro(skipped) {
      if (!this.opening.active) return;
      this.opening.active = false;
      this.opening.skipped = skipped;
      const p = this.player;
      p.x = OPENING_STOP.x;
      p.y = OPENING_STOP.y;
      p.dir = "up";
      p.anim = "idle";
      p.animTime = 0;
      p.animFrame = 0;
      p.stepPhase = 0;
      p.cloakSway = 0;
      p.lanternSway = 0;
      p.bobPx = 0;
      p.resetFollowThrough();
      this.renderer.snapCamera(p, this.currentMap);
    }
    /** 오프닝 자막 타임라인 — t 시점에 보여 줄 줄과 페이드 알파(0..1) */
    openingLineAt(t) {
      let cur = OPENING_LEAD_IN;
      for (let i = 0; i < OPENING_LINES.length; i++) {
        const ln = OPENING_LINES[i];
        if (t >= cur && t < cur + ln.dur) {
          const local = t - cur;
          const fadeIn = Math.min(1, local / 0.36);
          const fadeOut = Math.min(1, (ln.dur - local) / 0.55);
          const a = Math.max(0, Math.min(fadeIn, fadeOut));
          return { index: i, text: ln.text, alpha: a * a * (3 - 2 * a) };
        }
        cur += ln.dur + OPENING_LINE_GAP;
      }
      return { index: -1, text: "", alpha: 0 };
    }
    updateOpeningIntro(dt) {
      const o = this.opening;
      if (!o.active) return;
      o.t += dt;
      const p = this.player;
      if (!o.arrived) {
        p.anim = "walk";
        p.dir = "up";
        p.animTime += dt;
        const remaining = p.y - OPENING_STOP.y;
        const stepDist = OPENING_WALK_SPEED * dt;
        if (remaining <= stepDist + 1e-3) {
          p.y = OPENING_STOP.y;
          o.arrived = true;
          p.anim = "idle";
          p.animFrame = 0;
          p.stepPhase = 0;
          p.cloakSway = 0;
          p.bobPx = 0;
          p.applyFollowThrough(dt, 0, 0, false);
        } else {
          p.y -= stepDist;
          const stepInterval = 0.42;
          o.stepTimer += dt;
          if (o.stepTimer >= stepInterval) {
            o.stepTimer -= stepInterval;
            this.audio.playStep("wet", false);
          }
          p.stepPhase = Math.max(0, Math.min(1, o.stepTimer / stepInterval));
          const cyc = o.stepTimer / stepInterval * 2 % 4;
          p.animFrame = Math.min(4, Math.floor(cyc) + 1);
          p.walkPhase = cyc / 4;
          p.cloakSway = Math.sin(p.stepPhase * Math.PI * 2);
          p.lanternSway = 0;
          p.bobPx = p.animFrame === 2 || p.animFrame === 4 ? -1 : 0;
          p.applyFollowThrough(dt, 0, -OPENING_WALK_SPEED, true);
        }
      } else {
        p.anim = "idle";
        p.dir = "up";
        p.animFrame = 0;
        p.stepPhase = 0;
        p.cloakSway = 0;
        p.bobPx = 0;
        p.applyFollowThrough(dt, 0, 0, false);
      }
      o.lineIndex = this.openingLineAt(o.t).index;
      if (o.t >= OPENING_TOTAL && o.arrived) this.finishOpeningIntro(false);
    }
    /** 컷신 바 알파 — 오프닝은 천천히 열리고 닫히며, 장 전환과 문 열림은 짧게 유지한다 */
    cinematicBarsAlpha() {
      if (this.opening.active) {
        const fadeIn = clamp01(this.opening.t / 0.8);
        const fadeOut = clamp01((OPENING_TOTAL - this.opening.t) / 0.9);
        return Math.min(fadeIn, fadeOut);
      }
      if (this.transition) return this.transition.phase === "in" ? clamp01(1 - this.transition.t / this.transition.dur) : 1;
      if (this.doorCutscene) {
        const fadeIn = clamp01(this.doorCutscene.t / 0.3);
        const fadeOut = clamp01((this.doorCutscene.total - this.doorCutscene.t) / 0.45);
        return Math.min(fadeIn, fadeOut);
      }
      return 0;
    }
    openingInfo() {
      const o = this.opening;
      const line = o.active ? this.openingLineAt(o.t) : { index: -1, text: "", alpha: 0 };
      return {
        active: o.active,
        t: Math.round(o.t * 100) / 100,
        arrived: o.arrived,
        lineIndex: line.index,
        line: line.text,
        alpha: Math.round(line.alpha * 100) / 100,
        lines: OPENING_LINES.map((l) => l.text),
        skipped: o.skipped
      };
    }
    /* ───────────────────────────── Ch.1 → Ch.2 심리스 전환 ───────────────────────────── */
    updateTransition(dt) {
      const tr = this.transition;
      if (!tr) return;
      tr.t += dt;
      if (tr.phase === "out") {
        const u = Math.min(1, tr.t / tr.dur);
        this.fade = Math.max(this.fade, u);
        if (tr.t >= tr.dur) {
          this.fade = 1;
          this.performEnterChapter2();
          this.transition = { phase: "title", t: 0, dur: 2.2 };
          this.chapterTitleCard = {
            alpha: 1,
            title: "2\uC7A5 \uC7A0\uAE34 \uC885\uB8E8",
            subtitle: this.story.ch1TenthLine === "weight" ? "\uC885\uC774 \uB450 \uBC88 \uC6B8\uB9AC\uACE0, \uBB34\uAC8C\uAC00 \uB0A8\uC558\uB2E4" : "\uC885\uC774 \uD55C \uBC88 \uC6B8\uB9AC\uACE0, \uB0A0\uC9DC\uB9CC \uB0A8\uC558\uB2E4"
          };
          const plan = this.story.ch1TenthLine === "weight" ? 2 : 1;
          this.tenthLineBellPlan = plan;
          this.tenthLineBellsPlayed = 1;
          this.transitionBell2 = plan >= 2 ? 0.72 : null;
          this.audio.play("titleBell");
        }
      } else if (tr.phase === "title") {
        this.fade = 1;
        if (this.chapterTitleCard) this.chapterTitleCard.alpha = 1;
        if (this.transitionBell2 !== null) {
          this.transitionBell2 -= dt;
          if (this.transitionBell2 <= 0) {
            this.transitionBell2 = null;
            this.audio.play("titleBell");
            this.tenthLineBellsPlayed = Math.min(this.tenthLineBellPlan, this.tenthLineBellsPlayed + 1);
          }
        }
        if (tr.t >= tr.dur) {
          this.transition = { phase: "in", t: 0, dur: 0.5 };
          if (this.story.ch1TenthLine === "weight") this.ch2HatShadow = { t: 0, dur: 1.15 };
        }
      } else {
        const u = Math.min(1, tr.t / tr.dur);
        this.fade = Math.max(0, 1 - u);
        if (this.chapterTitleCard) this.chapterTitleCard.alpha = Math.max(0, 1 - u);
        if (tr.t >= tr.dur) {
          this.transition = null;
          this.chapterTitleCard = null;
          this.fade = 0;
        }
      }
    }
    /* ───────────────────────────── 업데이트 루프 ───────────────────────────── */
    update(dt) {
      const now = performance.now();
      this.timeMs = this.virtualClockMs !== null ? this.virtualClockMs : now;
      if (this.phase !== "playing" || this.paused) {
        for (const t of this.toasts) t.age += dt;
        if (this.toasts.length > 0) this.toasts = this.toasts.filter((t) => t.age < 2.6);
        if (this.noteSubtitle) {
          this.noteSubtitle.t += dt;
          if (this.noteSubtitle.t > this.noteSubtitle.dur) this.noteSubtitle = null;
        }
        this.renderer.cameraPanY = this.cameraPanYNow;
        if (this.doorCutscene) this.renderer.updateCutsceneCamera(dt, this.doorCutscene.focus, this.currentMap, false);
        else this.renderer.updateCamera(dt, this.player, this.currentMap, false);
        return;
      }
      if (this.transition) this.updateTransition(dt);
      if (!this.transition && this.fade > 0) this.fade = Math.max(0, this.fade - dt * 2.6);
      if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.8);
      if (this.story.mode === "settlement") this.settlementAge += dt;
      for (const t of this.toasts) t.age += dt;
      if (this.toasts.length > 0) this.toasts = this.toasts.filter((t) => t.age < 2.6);
      if (this.noteSubtitle) {
        this.noteSubtitle.t += dt;
        if (this.noteSubtitle.t > this.noteSubtitle.dur) this.noteSubtitle = null;
      }
      if (this.recordFx) {
        this.recordFx.t += dt;
        if (this.recordFx.t >= this.recordFx.dur) this.recordFx = null;
      }
      if (this.headShake) {
        this.headShake.t += dt;
        if (this.headShake.t >= this.headShake.dur) this.headShake = null;
      }
      if (this.ch2HatShadow) {
        this.ch2HatShadow.t += dt;
        if (this.ch2HatShadow.t >= this.ch2HatShadow.dur) this.ch2HatShadow = null;
      }
      if (this.recordStampFx) {
        this.recordStampFx.t += dt;
        if (this.recordStampFx.t >= this.recordStampFx.dur) this.recordStampFx = null;
      }
      if (this.recordInkFx) {
        this.recordInkFx.t += dt;
        if (this.recordInkFx.t >= this.recordInkFx.dur) this.recordInkFx = null;
      }
      if (this.ch2ScratchAfterglow > 0) this.ch2ScratchAfterglow = Math.max(0, this.ch2ScratchAfterglow - dt);
      if (this.recordHitstop > 0) this.recordHitstop = Math.max(0, this.recordHitstop - dt);
      if (this.filterSubtitle) {
        const fs = this.filterSubtitle;
        fs.t += dt;
        if (fs.t >= fs.lineDur) {
          fs.t -= fs.lineDur;
          fs.index += 1;
          if (fs.index >= fs.lines.length) this.filterSubtitle = null;
        }
      }
      {
        const target = this.opening.active ? 0 : 1;
        const k = 1 - Math.exp(-dt * 5.5);
        this.hudFade += (target - this.hudFade) * k;
        if (Math.abs(target - this.hudFade) < 0.01) this.hudFade = target;
      }
      this.updateRopePan(dt);
      this.updateAnomaly(dt);
      this.updateScare(dt);
      if (this.pendingChaseIntro !== null) {
        if (!this.dialogue.active && !this.opening.active && !this.transition && !this.doorCutscene) {
          this.pendingChaseIntro -= dt;
          if (this.pendingChaseIntro <= 0) {
            this.pendingChaseIntro = null;
            this.openChaseWarning();
          }
        }
      }
      if (this.doorCutscene) this.updateDoorCutscene(dt);
      if (this.story.mode === "explore" && !this.dialogue.active && !this.opening.active) {
        this.story.playMs += dt * 1e3;
      }
      if (this.dialogue.active) {
        this.dialogue.update(dt);
        this.updateTypingTicks();
      }
      if (this.story.chapter === 2 && this.story.mode !== "settlement" && this.story.mode !== "dead" && !this.transition) {
        const ch2 = this.story.ch2;
        ch2.noiseMasked = ch2.filterRemaining > 0;
        if (ch2.filterRemaining > 0) {
          ch2.filterRemaining = Math.max(0, ch2.filterRemaining - dt);
          if (ch2.filterRemaining <= 0) this.onFilterDropEnd();
        }
        if (ch2.ropeCooldown > 0) ch2.ropeCooldown = Math.max(0, ch2.ropeCooldown - dt);
        const exploring = this.story.mode === "explore" && !this.dialogue.active && !this.doorCutscene;
        const monsterAlerted = this.monster.active && (this.monster.state === "suspicious" || this.monster.state === "chase" || this.monster.state === "search");
        if (exploring && !monsterAlerted && this.mapId === "belltower" && ch2.filterRemaining <= 0) {
          ch2.nextPeriodicIn -= dt;
          if (ch2.nextPeriodicIn <= 0) this.triggerBell("periodic");
        }
        this.ch2Area = ch2AreaAt(this.player.x, this.player.y);
        if (exploring) {
          advanceCh2Stage(this.story, this.player.x, this.player.y);
          if (!ch2.doorKnockSeen && this.mapId === "belltower") {
            const dDoor = Math.hypot(this.player.x - 168, this.player.y - 632);
            if (dDoor <= 46) {
              ch2.doorKnockSeen = true;
              ch2.doorKnockCount = (ch2.doorKnockCount || 0) + 1;
              this.audio.play("doorKnock");
            }
          }
          if (this.pendingCh2FilterMonologue && !this.dialogue.active && !this.doorCutscene) {
            const kind = this.pendingCh2FilterMonologue;
            this.pendingCh2FilterMonologue = null;
            this.showCh2FilterMonologue(kind);
          }
        }
      }
      const map = this.currentMap;
      this.zoneId = zoneFor(this.mapId, this.player.y);
      this.audio.setIndoor(this.mapId !== "village");
      const canControl = this.story.mode === "explore" && !this.dialogue.active && !this.transition && !this.opening.active && !this.paused && !this.menuScreen && !this.doorCutscene && this.recordHitstop <= 0;
      let step = { moved: false, stepped: false };
      if (this.opening.active) {
        this.updateOpeningIntro(dt);
      } else {
        step = this.player.update(dt, this.input, map, canControl, this.wantRun);
      }
      if (step.stepped) this.audio.playStep(this.mapId === "village" ? "wet" : "stone", this.player.running);
      if (this.story.chapter === 2 && canControl && this.mapId === "belltower" && step.moved && this.player.running && !this.story.ch2.sprintWarned && this.ch2Data) {
        this.story.ch2.sprintWarned = true;
        this.toast(this.ch2Data.monologues.sprint_warning[0]);
      }
      if (canControl) {
        this.checkAutoTriggers();
        this.updateInteractTarget();
        this.updateHold(dt);
        if (this.story.mode === "explore" && !this.dialogue.active) this.updateCheckpoints();
        if (this.monster.active) {
          this.monster.update(
            dt,
            {
              x: this.player.x,
              y: this.player.y,
              hidden: this.player.hidden,
              shutterClosed: this.player.shutterClosed,
              moving: step.moved,
              running: step.moved && this.player.running,
              noiseMasked: this.story.chapter === 2 && this.story.ch2.filterRemaining > 0
            },
            map,
            {
              onSpotted: () => {
                this.audio.play("stinger");
                this.toast("\uB4E4\uCF30\uB2E4! \uC228\uC5B4\uB77C!");
              },
              onCaught: () => {
                if (this.story.chapter === 2) this.startCaughtGrace();
                else this.handleCaught();
              },
              onEvaded: () => this.handleEvaded()
            }
          );
          if (this.story.chapter === 2) this.updateCaughtGrace(dt);
          this.audio.updateMonsterAudio(dt, {
            active: true,
            distance: Math.hypot(this.monster.x - this.player.x, this.monster.y - this.player.y),
            state: this.monster.state,
            moving: !!this.monster.moving,
            alert: this.monster.alertLevel
          });
        } else {
          this.audio.updateMonsterAudio(dt, { active: false, distance: 999, state: "dormant", moving: false });
        }
        this.audio.updateHeartbeat(
          dt,
          this.monster.active ? this.monster.alertLevel : 0,
          this.monster.state === "chase",
          { hidden: this.player.hidden }
        );
        this.audio.updateAmbience(dt, {
          active: true,
          outdoor: this.mapId === "village",
          alert: this.monster.active ? this.monster.alertLevel : 0,
          hidden: this.player.hidden,
          chase: this.monster.active && this.monster.state === "chase"
        });
      } else {
        this.audio.updateHeartbeat(dt, 0, false, { hidden: false });
        this.audio.updateMonsterAudio(dt, { active: false, distance: 999, state: "paused", moving: false });
        const introAmbient = this.opening.active;
        this.audio.updateAmbience(dt, {
          active: introAmbient,
          outdoor: introAmbient,
          alert: 0,
          hidden: false,
          chase: false
        });
        if (!this.dialogue.active) this.currentInteract = null;
      }
      this.renderer.cameraPanY = this.cameraPanYNow;
      if (this.doorCutscene) {
        this.renderer.updateCutsceneCamera(dt, this.doorCutscene.focus, map, false);
      } else {
        this.renderer.updateCamera(dt, this.player, map, false);
      }
    }
    /* ───────────────────────────── 첫 5분: 작은 이상 현상 ───────────────────────────── */
    /** 첫 이상 현상 예약 — delay(초) 후 또는 delay<0 이면 광장(성문 안쪽)에 들어서면 발동 */
    startAnomaly(delay) {
      if (this.story.chapter !== 1 || this.story.anomalySeen) return;
      this.anomaly = { state: "arming", t: 0, delay, announced: false };
    }
    updateAnomaly(dt) {
      const a = this.anomaly;
      if (this.story.chapter !== 1 || this.mapId !== "village") return;
      if (a.state === "idle" && !this.story.anomalySeen && this.story.stage !== "gate" && this.player.y < 500 && !this.dialogue.active && !this.opening.active) {
        this.startAnomaly(0.3);
      }
      if (a.state === "idle" || a.state === "done") return;
      if (a.state === "arming") {
        if (a.delay < 0) {
          if (this.player.y < 500 && !this.opening.active && !this.dialogue.active) {
            a.state = "running";
            a.t = 0;
          }
        } else {
          a.t += dt;
          if (a.t >= a.delay) {
            a.state = "running";
            a.t = 0;
          }
        }
        return;
      }
      a.t += dt;
      if (a.t > 0.05) this.story.anomalySeen = true;
      if (!a.announced) {
        a.announced = true;
        this.audio.play("windGust");
        this.audio.play("distantStep");
      }
      if (a.t >= 2.6) {
        a.state = "done";
      }
    }
    /** 이번 프레임 가로등 꺼짐 강도(0..1) */
    get anomalyLampOut() {
      const a = this.anomaly;
      if (a.state !== "running") return 0;
      const t = a.t;
      if (t < 0.5) return t / 0.5;
      if (t < 1.5) return 1;
      if (t < 2.2) return Math.max(0, 1 - (t - 1.5) / 0.7);
      return 0;
    }
    /** 이번 프레임 성문 틈 그림자 진행도(0..1) — Slow Burn: 첫 진입에는 괴물 그림자를 비추지 않는다 */
    get anomalyShadow() {
      return 0;
    }
    /** 기록 확정 직후 광장 램프 1회 점멸 강도(0..1) — 무자막 */
    get recordLampOut() {
      const f = this.recordFx;
      if (!f) return 0;
      const t = f.t;
      if (t < 0.14) return t / 0.14;
      if (t < 0.34) return 1;
      if (t < 0.92) return Math.max(0, 1 - (t - 0.34) / 0.58);
      return 0;
    }
    /** 기록 확정 직후 성문 아치를 스쳐 지나가는 그림자 진행도(0..1) — 무자막 */
    get recordGateShadow() {
      const f = this.recordFx;
      if (!f) return 0;
      const u = (f.t - 0.28) / 0.95;
      return u > 0 && u < 1 ? u : 0;
    }
    /** 물웅덩이에 기록을 시도한 뒤 고개 젓는 흔들림 강도(0..1) — 무자막 */
    get headShakeAmp() {
      const h = this.headShake;
      if (!h) return 0;
      const k = clamp01(h.t / h.dur);
      return Math.sin(k * Math.PI) * (1 - k * 0.25);
    }
    /** 2장 진입 첫 프레임 모자 그림자 알파(0..1) */
    get ch2HatShadowAlpha() {
      const h = this.ch2HatShadow;
      if (!h) return 0;
      const k = clamp01(h.t / h.dur);
      if (k < 0.6) return 1;
      return Math.max(0, 1 - (k - 0.6) / 0.4);
    }
    buildInteractMarkers() {
      this.interactMarkers = [];
      if (this.story.mode !== "explore" || this.dialogue.active || this.player.hidden) return this.interactMarkers;
      const scene = this.currentScene;
      const out = [];
      for (const pt of scene.interactPoints) {
        if (!this.isPointEnabled(pt.id)) continue;
        const d = Math.hypot(this.player.x - pt.x, this.player.y - pt.y);
        const reach = pt.radius + 16;
        if (d <= reach) {
          const strength = Math.max(0.28, Math.min(1, 1 - (d - pt.radius * 0.5) / (reach - pt.radius * 0.5)));
          out.push({ x: pt.x, y: pt.y - (pt.id === "marta" ? 22 : 7), strength });
        }
      }
      for (const h of scene.hideSpots) {
        const d = Math.hypot(this.player.x - h.interact.x, this.player.y - h.interact.y);
        const reach = h.radius + 14;
        if (d <= reach) {
          const strength = Math.max(0.28, Math.min(1, 1 - (d - h.radius * 0.5) / (reach - h.radius * 0.5)));
          out.push({ x: h.interact.x, y: h.interact.y - 12, strength });
        }
      }
      this.interactMarkers = out;
      return out;
    }
    checkAutoTriggers() {
      if (this.mapId === "belltower") {
        this.checkCh2AutoTriggers();
        return;
      }
      if (this.mapId === "village" && this.story.stage === "gate" && !this.openingShown && this.player.y < 552) {
        this.openingShown = true;
        this.player.dir = "up";
        this.openDialogue(buildOpeningTree(), "start");
        return;
      }
      if (this.mapId === "village" && this.currentScene.puddle) {
        const p = this.currentScene.puddle;
        const inPuddle = this.player.x > p.x + 2 && this.player.x < p.x + p.w - 2 && this.player.y > p.y + 4 && this.player.y < p.y + p.h + 2;
        this.wasInPuddle = inPuddle;
      }
      if (this.mapId === "guardhouse" && this.player.y >= 176 && this.player.x > 136 && this.player.x < 184) {
        if (this.monster.active && !this.story.chaseEvaded) {
          this.player.y = 173;
          if (this.timeMs - this.exitBlockToastAt > 1500) {
            this.exitBlockToastAt = this.timeMs;
            this.toast("\uBB38\uC774 \uBC16\uC5D0\uC11C \uB9C9\uD600 \uC788\uB2E4. \uBA3C\uC800 \uADF8\uB9BC\uC790\uC5D0 \uBAB8\uC744 \uC228\uAE30\uC790");
          }
        } else {
          this.leaveGuardhouse();
          return;
        }
      }
      if (this.mapId === "guardhouse" && !this.player.shutterClosed && !this.player.hidden) {
        const d = Math.hypot(this.player.x - 288, this.player.y - 82);
        if (d < 100 && !this.story.wallHintRevealed) {
          this.applyEffect("hintWall");
          this.audio.play("chime");
          this.toast("\uBCBD\uBA74\uC5D0 \uAE01\uD78C \uC790\uAD6D\uC774 \uB4DC\uB7EC\uB09C\uB2E4. \uB0AE\uC740 \uC790\uAD6D\uACFC \uB192\uC740 \uC790\uAD6D\uC774 \uBC88\uAC08\uC544 \uC774\uC5B4\uC9C4\uB2E4");
        }
      }
    }
    /** 제2장 자동 트리거: 입구 물웅덩이 튜토리얼 종소리(피격 없음) */
    checkCh2AutoTriggers() {
      const ch2 = this.story.ch2;
      const inEntrancePuddle = this.player.x > 98 && this.player.x < 158 && this.player.y > 546 && this.player.y < 574;
      if (inEntrancePuddle && !ch2.tutorialPuddleTriggered) {
        ch2.tutorialPuddleTriggered = true;
        this.triggerBell("puddle");
        this.toast("\uBB3C\uC6C5\uB369\uC774\uB97C \uB514\uB514\uC790 \uC704\uCABD \uC885\uC774 \uC6B8\uB9B0\uB2E4. \uBCF4\uC774\uC9C0 \uC54A\uB358 \uAC83\uC774 \uB4DC\uB7EC\uB09C\uB2E4");
      }
    }
    updateInteractTarget() {
      if (this.player.hidden) {
        this.currentInteract = {
          id: "unhide",
          label: "\uB098\uC624\uAE30",
          kind: "unhide",
          dist: 0
        };
        return;
      }
      let best = null;
      const scene = this.currentScene;
      for (const pt of scene.interactPoints) {
        if (!this.isPointEnabled(pt.id)) continue;
        const d = Math.hypot(this.player.x - pt.x, this.player.y - pt.y);
        if (d <= pt.radius && (!best || d < best.dist)) {
          best = { id: pt.id, label: this.getPointLabel(pt.id), kind: "point", dist: d };
        }
      }
      for (const h of scene.hideSpots) {
        const d = Math.hypot(this.player.x - h.interact.x, this.player.y - h.interact.y);
        if (d <= h.radius && (!best || d < best.dist)) {
          best = { id: h.id, label: `${h.label}\uC5D0 \uC228\uB294\uB2E4`, kind: "hide", dist: d };
        }
      }
      this.currentInteract = best;
    }
    isPointEnabled(id) {
      if (this.mapId === "guardhouse") {
        if (id === "lever1" || id === "lever2" || id === "lever3") return !this.story.leverPuzzleSolved;
      }
      if (this.mapId === "belltower") {
        if (id === "ch2KeyBundle" && this.story.ch2.keyBundleTaken) return false;
      }
      return true;
    }
    getPointLabel(id) {
      switch (id) {
        case "ch2MartaNote":
          return this.story.ch2.martaNoteRead ? "\uB9C8\uB974\uD0C0\uC758 \uCABD\uC9C0\uB97C \uB2E4\uC2DC \uC77D\uB294\uB2E4" : "\uCABD\uC9C0\uB97C \uC0B4\uD3B4\uBCF8\uB2E4";
        case "ch2ClueD":
          return this.story.clues.D ? "\uC885\uC18C\uB9AC \uD1B5\uC81C\uD45C\uB97C \uB2E4\uC2DC \uBCF8\uB2E4" : "\uAC8C\uC2DC\uD310\uC758 \uC885\uC18C\uB9AC \uD1B5\uC81C\uD45C\uB97C \uC0B4\uD540\uB2E4";
        case "ch2BellRope":
          return "\uC885\uC904\uC744 \uB2F9\uAE34\uB2E4 (\uC885\uC18C\uB9AC)";
        case "ch2RingerRelic":
          return this.story.ch2.ringerRelicSeen ? "\uC885\uC9C0\uAE30\uC758 \uC190\uC885\uC744 \uB2E4\uC2DC \uBCF8\uB2E4" : "\uB0A1\uC740 \uC885\uC9C0\uAE30\uC758 \uC794\uC7AC\uB97C \uC0B4\uD3B4\uBCF8\uB2E4";
        case "ch2Lever1":
          return "\uC885\uB8E8 \uB808\uBC84 I \uB2F9\uAE34\uB2E4";
        case "ch2Lever2":
          return "\uC885\uB8E8 \uB808\uBC84 II \uB2F9\uAE34\uB2E4";
        case "ch2Lever3":
          return "\uC885\uB8E8 \uB808\uBC84 III \uB2F9\uAE34\uB2E4";
        case "ch2ClueE":
          return this.story.clues.E ? "\uCC22\uC5B4\uC9C4 \uC885\uC9C0\uAE30 \uC77C\uC9C0\uB97C \uB2E4\uC2DC \uBCF8\uB2E4" : "\uCC22\uC5B4\uC9C4 \uC77C\uC9C0\uB97C \uC0B4\uD540\uB2E4";
        case "ch2ClueF":
          return this.story.clues.F ? "\uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8 \uAE30\uB85D\uC744 \uB2E4\uC2DC \uBCF8\uB2E4" : "\uBD09\uC778\uB41C \uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8 \uAE30\uB85D\uC744 \uC0B4\uD540\uB2E4";
        case "ch2KeyBundle":
          return this.story.ch2.keyBundleTaken ? "\uBE48 \uC5F4\uC1E0 \uAC78\uC774" : "\uC885\uB8E8 \uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8\uB97C \uCC59\uAE34\uB2E4";
        case "ch2Exit":
          return this.story.ch2.keyBundleTaken ? "\uC804\uB9DD\uBB38\uC73C\uB85C \uB098\uAC04\uB2E4" : "\uC804\uB9DD\uBB38\uC744 \uC0B4\uD540\uB2E4";
        default:
          break;
      }
      switch (id) {
        case "notice":
          return this.story.clues.A ? "\uBD09\uC1C4 \uBA85\uB839\uC11C\uB97C \uB2E4\uC2DC \uC0B4\uD540\uB2E4" : "\uBD09\uC1C4 \uBA85\uB839\uC11C\uB97C \uC0B4\uD540\uB2E4";
        case "puddle":
          return "\uBB3C\uC6C5\uB369\uC774\uB97C \uC0B4\uD3B4\uBCF8\uB2E4";
        case "clueCart":
          return this.story.clues.B ? "\uD54F\uBE5B \uC218\uB808 \uC7A5\uBD80\uB97C \uB2E4\uC2DC \uC0B4\uD540\uB2E4" : "\uC218\uB808 \uC7A5\uBD80\uB97C \uC0B4\uD540\uB2E4";
        case "cluePrescription":
          return this.story.clues.C ? "\uC57D\uC81C\uC18C \uCC98\uBC29\uC804\uC744 \uB2E4\uC2DC \uC0B4\uD540\uB2E4" : "\uC57D\uC81C\uC18C \uCC98\uBC29\uC804\uC744 \uC0B4\uD540\uB2E4";
        case "marta":
          if (this.story.martaTalkCount === 0) return "\uB9C8\uB974\uD0C0\uC5D0\uAC8C \uB9D0\uC744 \uAC74\uB2E4";
          if (this.story.checkpointRecorded && !this.story.endingHookArmed) return "\uB9C8\uB974\uD0C0\uC5D0\uAC8C \uB3CC\uC544\uAC04\uB2E4";
          return "\uB9C8\uB974\uD0C0\uC640 \uC774\uC57C\uAE30\uD55C\uB2E4";
        case "guardDoor":
          return this.story.keys.rustyGuardKey ? "\uACBD\uBE44\uC2E4 \uCCA0\uBB38\uC744 \uC5F0\uB2E4" : "\uACBD\uBE44\uC2E4 \uCCA0\uBB38\uC744 \uC0B4\uD540\uB2E4";
        case "chapelDoor":
          return "\uC608\uBC30\uB2F9 \uBB38\uC744 \uC0B4\uD3B4\uBCF8\uB2E4";
        case "thomas":
          return this.story.npcs.thomas ? "\uD1A0\uB9C8\uC2A4\uC640 \uB2E4\uC2DC \uC774\uC57C\uAE30\uD55C\uB2E4" : "\uD1A0\uB9C8\uC2A4\uC5D0\uAC8C \uB9D0\uC744 \uAC74\uB2E4";
        case "agnes":
          return this.story.npcs.agnes ? "\uC544\uADF8\uB124\uC2A4\uC640 \uB2E4\uC2DC \uC774\uC57C\uAE30\uD55C\uB2E4" : "\uC544\uADF8\uB124\uC2A4\uC5D0\uAC8C \uB9D0\uC744 \uAC74\uB2E4";
        case "wellVillager":
          return "\uC6B0\uBB3C\uAC00 \uC8FC\uBBFC\uC744 \uC0B4\uD3B4\uBCF8\uB2E4";
        case "eavesDweller":
          return "\uCC98\uB9C8 \uC544\uB798 \uC8FC\uBBFC\uC744 \uC0B4\uD3B4\uBCF8\uB2E4";
        case "traceClaw":
          return this.story.traces.clawMarks ? "\uCC22\uC5B4\uC9C4 \uACBD\uACE0\uC7A5\uC744 \uB2E4\uC2DC \uBCF8\uB2E4" : "\uCC22\uC5B4\uC9C4 \uACBD\uACE0\uC7A5\uC744 \uC0B4\uD3B4\uBCF8\uB2E4";
        case "traceDrag":
          return this.story.traces.dragTrail ? "\uD53C \uC6C5\uB369\uC774\uB97C \uB2E4\uC2DC \uBCF8\uB2E4" : "\uACBD\uBE44\uC2E4 \uC55E \uD53C \uC6C5\uB369\uC774\uB97C \uC0B4\uD3B4\uBCF8\uB2E4";
        case "traceLog":
          return this.story.traces.tornLog ? "\uCC22\uC5B4\uC9C4 \uC77C\uC9C0\uB97C \uB2E4\uC2DC \uBCF8\uB2E4" : "\uCC22\uC5B4\uC9C4 \uC21C\uCC30 \uC77C\uC9C0 \uC870\uAC01\uC744 \uC0B4\uD3B4\uBCF8\uB2E4";
        case "traceHelmet":
          return this.story.traces.crushedHelmet ? "\uCC0C\uADF8\uB7EC\uC9C4 \uD22C\uAD6C\uB97C \uB2E4\uC2DC \uBCF8\uB2E4" : "\uCC0C\uADF8\uB7EC\uC9C4 \uD22C\uAD6C \uC870\uAC01\uC744 \uC0B4\uD3B4\uBCF8\uB2E4";
        case "bellStair":
          return this.story.keys.bellBarKey && this.story.chaseEvaded && !this.story.checkpointRecorded ? "\uC7A5\uBD80\uC5D0 \uAE30\uB85D\uC744 \uB0A8\uAE34\uB2E4" : "\uC885\uB8E8 \uC9C0\uD558 \uACC4\uB2E8\uC744 \uC0B4\uD540\uB2E4";
        case "lever1":
          return "\uB808\uBC84 I \uB2F9\uAE34\uB2E4";
        case "lever2":
          return "\uB808\uBC84 II \uB2F9\uAE34\uB2E4";
        case "lever3":
          return "\uB808\uBC84 III \uB2F9\uAE34\uB2E4";
        case "roster":
          return "\uADFC\uBB34\uD45C\uB97C \uC0B4\uD540\uB2E4";
        case "frame":
          return "\uBE48 \uC561\uC790\uB97C \uC0B4\uD540\uB2E4";
        case "hintWall":
          return this.player.shutterClosed ? "\uBCBD\uBA74\uC744 \uC0B4\uD540\uB2E4 (\uB79C\uD134\uC744 \uCF1C\uC57C \uBCF4\uC778\uB2E4)" : "\uBCBD\uBA74\uC758 \uD754\uC801\uC744 \uC0B4\uD540\uB2E4";
        case "guardExit":
          return "\uACBD\uBE44\uC2E4 \uBC16\uC73C\uB85C \uB098\uAC04\uB2E4";
        default:
          return "\uC0B4\uD540\uB2E4";
      }
    }
    /* ───────────────────────────── 상호작용 ───────────────────────────── */
    /** 기록 확정 대상인가 — 봉쇄 명령서 · 근무표 · 빈 액자 · 벽면 자국, 물웅덩이(기록 불가), 제2장 단서 D/E/F */
    isRecordablePoint(id) {
      if (this.mapId === "village") return id === "notice";
      if (this.mapId === "guardhouse") return id === "roster" || id === "frame" || id === "hintWall";
      if (this.mapId === "belltower" && this.story.chapter === 2) return Object.prototype.hasOwnProperty.call(CH2_RECORDABLE_POINTS, id);
      return false;
    }
    /** 상호작용 키 눌림 — 기록 확정 대상이면 홀드를 시작하고, 아니면 바로 상호작용한다 */
    onInteractDown(code) {
      if (this.phase !== "playing" || this.paused || this.menuScreen) return;
      if (this.player.hidden) {
        this.onInteractPressed();
        return;
      }
      const target = this.currentInteract;
      if (target && target.kind === "point" && this.isRecordablePoint(target.id)) {
        this.hold = { code, id: target.id, t: 0, dur: RECORD_HOLD_SECONDS, done: false };
        return;
      }
      this.onInteractPressed();
    }
    /** 상호작용 키를 뗐을 때 — 아직 0.65초를 넘기지 않았으면 짧게 누른 것으로 보고 조사/읽기 */
    onInteractUp(code) {
      const h = this.hold;
      if (!h || h.code !== code) return;
      this.hold = null;
      if (h.done) return;
      this.onInteractPressed();
    }
    /** 홀드 진행 — 0.65초에 도달하면 기록 확정을 실행한다 */
    updateHold(dt) {
      const h = this.hold;
      if (!h) return;
      if (this.story.mode !== "explore" || this.dialogue.active || this.opening.active || this.transition || this.doorCutscene) {
        this.hold = null;
        return;
      }
      if (!this.currentInteract || this.currentInteract.id !== h.id || this.player.hidden) {
        this.hold = null;
        return;
      }
      if (h.done) return;
      h.t += dt;
      if (h.t >= h.dur) {
        h.done = true;
        this.confirmRecord(h.id);
      }
    }
    /** 기록 확정 완료 — 기록을 확정하고 shadowDepth 를 1 올린다. 물웅덩이는 기록할 수 없다(무자막). */
    confirmRecord(id) {
      if (this.story.chapter === 2) return this.confirmCh2Record(id);
      if (this.story.chapter !== 1) return false;
      if (id === "puddle") {
        this.headShake = { t: 0, dur: 0.55 };
        return false;
      }
      const keyMap = {
        notice: { key: "notice", effect: "recordNotice" },
        roster: { key: "roster", effect: "recordRoster" },
        frame: { key: "frame", effect: "recordFrame" },
        hintWall: { key: "wall", effect: "recordWall" }
      };
      const def = keyMap[id];
      if (!def) return false;
      if (isRecorded(this.story, def.key)) {
        this.toast("\uC774\uBBF8 \uD655\uC815\uD55C \uAE30\uB85D\uC774\uB2E4.");
        this.audio.play("ui");
        return false;
      }
      const beforeMismatch = guardMismatchRecorded(this.story);
      this.applyEffect(def.effect);
      this.toast(RECORD_CONFIRM_TOAST);
      this.audio.play("recordStamp");
      this.recordStampFx = { t: 0, dur: 0.5 };
      this.recordHitstop = 0.08;
      if (def.key === "notice") {
        this.recordFx = { t: 0, dur: 1.7 };
        this.audio.play("windGust");
        this.audio.play("distantStep");
      }
      if (def.key !== "notice" && !beforeMismatch && guardMismatchRecorded(this.story)) {
        this.toast(RECORD_MISMATCH_LINE);
        this.audio.play("chime");
      }
      return true;
    }
    /**
     * 제2장 기록 확정 — 「종소리 중 거꾸로 기록」.
     * - 종소리로 정상성 필터가 풀린 동안 기록하면 문장이 거꾸로 적힌다(독백·자막 없음).
     *   이때는 shadowDepth 가 오르지 않고 잔류 개체를 한 구역 가깝게 당긴다.
     * - 종소리가 멎은 뒤 다시 기록하면 정상 문장으로 바로잡히고 shadowDepth 가 1 오른다(단서당 1회).
     */
    confirmCh2Record(id) {
      if (this.story.chapter !== 2) return false;
      const def = CH2_RECORDABLE_POINTS[id];
      if (!def) return false;
      const st = this.story;
      const filterOff = st.ch2.filterRemaining > 0;
      const res = recordCh2Clue(st, def.clueId, filterOff);
      if (res.already) {
        this.toast("\uC774\uBBF8 \uD655\uC815\uD55C \uAE30\uB85D\uC774\uB2E4.");
        this.audio.play("ui");
        return false;
      }
      if (!res.changed && res.reversed) {
        this.audio.play("ui");
        return false;
      }
      if (res.changed && !st.clues[def.letter]) {
        this.applyEffect(def.effect);
      }
      this.recordHitstop = 0.08;
      this.recordStampFx = { t: 0, dur: 0.5 };
      if (res.reversed) {
        this.toast(CH2_REVERSED_TOAST, "reversed");
        this.audio.play("reverseInk");
        this.audio.play("distantStep");
        this.recordInkFx = { kind: "reversed", t: 0, dur: 1.5 };
        if (res.pullMonster) this.approachCh2MonsterOneZone();
      } else if (res.fixed) {
        this.toast(CH2_FIXED_TOAST);
        this.audio.play("reclaim");
        this.recordInkFx = { kind: "fixed", t: 0, dur: 0.9 };
      } else if (res.changed) {
        this.toast(RECORD_CONFIRM_TOAST);
        this.audio.play("recordStamp");
        this.audio.play("chime");
      }
      return res.changed;
    }
    /** 제2장 「거꾸로 기록」 — 잔류 개체를 순찰 경로 한 구역 플레이어 쪽으로 안전하게 당긴다(추격 전환 없음). */
    approachCh2MonsterOneZone() {
      if (this.story.chapter !== 2) return;
      const res = this.monster.advanceAlongPatrolToward(this.player.x, this.player.y, 96);
      this.lastCh2Pull = res;
      if (res.moved) {
        const prev = typeof this.story.ch2.monsterPulls === "number" && Number.isFinite(this.story.ch2.monsterPulls) ? this.story.ch2.monsterPulls : 0;
        this.story.ch2.monsterPulls = prev + 1;
      }
    }
    onInteractPressed() {
      if (this.phase !== "playing" || this.paused || this.menuScreen) return;
      if (!this.currentInteract) {
        this.giveNoTargetFeedback();
        return;
      }
      const target = this.currentInteract;
      if (target.kind === "unhide" || this.player.hidden) {
        this.leaveHide();
        return;
      }
      if (target.kind === "hide") {
        const spot = this.currentScene.hideSpots.find((h) => h.id === target.id);
        if (spot) this.enterHide(spot);
        return;
      }
      this.performPoint(target.id);
    }
    /** 상호작용 대상이 없을 때의 맥락 피드백 — 문·아치 앞이면 그 문에 맞는 안내를 띄운다 */
    giveNoTargetFeedback() {
      const p = this.player;
      let msg = "\uAC00\uAE4C\uC774\uC5D0 \uC0B4\uD3B4\uBCFC \uAC83\uC774 \uC5C6\uB2E4";
      if (this.mapId === "village") {
        if (Math.abs(p.x - 448) <= 34 && p.y >= 496 && p.y <= 570) {
          msg = "\uB0A8\uBB38 \uC544\uCE58\uB2E4. \uC704\uCABD \uC548\uAC1C \uAD11\uC7A5\uC73C\uB85C \uC774\uC5B4\uC9C4\uB2E4";
        } else if (Math.hypot(p.x - 128, p.y - 368) <= 34) {
          msg = "\uC608\uBC30\uB2F9 \uBB38\uC740 \uAD73\uAC8C \uB2EB\uD600 \uC788\uB2E4. \uC9C0\uAE08\uC740 \uC5F4 \uC218 \uC5C6\uB2E4";
        } else if (Math.hypot(p.x - 448, p.y - 156) <= 40) {
          msg = "\uC885\uB8E8 \uACC4\uB2E8\uC740 \uC544\uC9C1 \uC0B4\uD3B4\uBCFC \uC218 \uC5C6\uB2E4";
        }
      } else if (this.mapId === "guardhouse") {
        msg = "\uAC00\uAE4C\uC774\uC5D0 \uC0B4\uD3B4\uBCFC \uAC83\uC774 \uC5C6\uB2E4";
      }
      if (msg === this.lastNoTargetText && this.timeMs - this.lastNoTargetAt < 900) return;
      this.lastNoTargetText = msg;
      this.lastNoTargetAt = this.timeMs;
      this.toast(msg);
      this.audio.play("ui");
    }
    performPoint(id) {
      if (this.dialogue.active) return;
      switch (id) {
        case "notice":
          if (!this.noticeRecordHintShown && !isRecorded(this.story, "notice")) {
            this.noticeRecordHintShown = true;
            this.toast("\uAE38\uAC8C \uB20C\uB7EC \uAE30\uB85D\uC744 \uD655\uC815\uD55C\uB2E4");
          }
          this.openDialogue(buildNoticeTree(this.story.clues.A), "notice");
          break;
        case "puddle":
          this.openDialogue(buildPuddleTree(this.story), "puddle");
          break;
        case "clueCart":
          this.openDialogue(buildCartLedgerTree(this.story.clues.B), "cartLedger");
          break;
        case "cluePrescription":
          this.openDialogue(buildPrescriptionTree(this.story.clues.C), "prescription");
          break;
        case "marta":
          this.talkToMarta();
          break;
        case "guardDoor":
          if (!this.story.keys.rustyGuardKey) {
            this.toast("\uCCA0\uBB38\uC774 \uC7A0\uACA8 \uC788\uB2E4. \uB179\uC2A8 \uCD08\uC18C \uC5F4\uC1E0\uAC00 \uD544\uC694\uD558\uB2E4.");
            this.audio.play("ui");
            this.openDialogue(buildGuardLockedTree(), "locked");
          } else {
            this.openDialogue(buildGuardUnlockTree(), "unlock", { pending: () => this.enterGuardhouse() });
          }
          break;
        case "chapelDoor":
          this.toast("\uC608\uBC30\uB2F9 \uBB38\uC740 \uAD73\uAC8C \uB2EB\uD600 \uC788\uB2E4. \uC9C0\uAE08\uC740 \uC5F4 \uC218 \uC5C6\uB2E4");
          this.audio.play("ui");
          break;
        case "thomas":
          this.openDialogue(buildThomasTree(this.story), "start");
          break;
        case "agnes":
          this.openDialogue(buildAgnesTree(this.story), "start");
          break;
        case "wellVillager": {
          const seen = this.story.npcs.wellVillager;
          this.toast(silentNpcReply("wellVillager", seen));
          this.audio.play("ui");
          applyStoryEffect(this.story, "npcWellVillager");
          break;
        }
        case "eavesDweller": {
          const seen = this.story.npcs.eavesDweller;
          this.toast(silentNpcReply("eavesDweller", seen));
          this.audio.play("ui");
          applyStoryEffect(this.story, "npcEavesDweller");
          break;
        }
        case "traceClaw":
          this.openDialogue(buildTraceTree("clawMarks", this.story.traces.clawMarks), "clawMarks");
          break;
        case "traceDrag":
          this.openDialogue(buildTraceTree("dragTrail", this.story.traces.dragTrail), "dragTrail");
          break;
        case "traceLog":
          this.openDialogue(buildTraceTree("tornLog", this.story.traces.tornLog), "tornLog");
          break;
        case "traceHelmet":
          this.openDialogue(buildTraceTree("crushedHelmet", this.story.traces.crushedHelmet), "crushedHelmet");
          break;
        case "bellStair": {
          const startId = getBellStairStartId(this.story);
          this.openDialogue(buildBellStairTree(), startId);
          break;
        }
        case "lever1":
          this.pullLever(0);
          break;
        case "lever2":
          this.pullLever(1);
          break;
        case "lever3":
          this.pullLever(2);
          break;
        case "roster":
          this.openDialogue(buildHintTree("roster", this.story), "roster");
          break;
        case "frame":
          this.openDialogue(buildHintTree("frame", this.story), "frame");
          break;
        case "hintWall":
          this.openDialogue(buildHintTree("hintWall", this.story, { lanternOn: !this.player.shutterClosed }), "hintWall");
          break;
        case "ch2MartaNote":
          if (this.ch2Data) {
            this.openDialogue(
              buildCh2MartaNoteTree(this.ch2Data, this.story.ch2.martaNoteRead),
              "marta_note"
            );
          }
          break;
        case "ch2ClueD":
          if (this.ch2Data) {
            this.openDialogue(
              buildCh2ClueTree(
                this.ch2Data,
                "clue_d_schedule",
                "ch2ClueD",
                "D",
                this.story.clues.D,
                isCh2ClueReversed(this.story, "clueD")
              ),
              "clue_d_schedule"
            );
          }
          break;
        case "ch2ClueE":
          if (this.ch2Data) {
            this.openDialogue(
              buildCh2ClueTree(
                this.ch2Data,
                "clue_e_warden_log",
                "ch2ClueE",
                "E",
                this.story.clues.E,
                isCh2ClueReversed(this.story, "clueE")
              ),
              "clue_e_warden_log"
            );
          }
          break;
        case "ch2ClueF":
          if (this.ch2Data) {
            this.openDialogue(
              buildCh2ClueTree(
                this.ch2Data,
                "clue_f_key_ledger",
                "ch2ClueF",
                "F",
                this.story.clues.F,
                isCh2ClueReversed(this.story, "clueF")
              ),
              "clue_f_key_ledger"
            );
          }
          break;
        case "ch2BellRope":
          this.pullBellRope();
          break;
        case "ch2Lever1":
          this.pullCh2Lever(0);
          break;
        case "ch2Lever2":
          this.pullCh2Lever(1);
          break;
        case "ch2Lever3":
          this.pullCh2Lever(2);
          break;
        case "ch2KeyBundle":
          this.openDialogue(buildCh2KeyBundleTree(this.story.ch2.keyBundleTaken), "key_bundle");
          break;
        case "ch2Exit":
          if (!this.story.ch2.keyBundleTaken) {
            this.openDialogue(buildCh2ExitLockedTree(), "exit_locked");
          } else if (this.ch2Data) {
            this.openDialogue(buildCh2ExitTree(this.ch2Data), "exit_to_ch3", {
              pending: () => this.enterSettlement()
            });
          }
          break;
        case "ch2RingerRelic":
          if (this.ch2Hooks) {
            const seen = !!this.story.ch2.ringerRelicSeen;
            if (!seen) {
              this.story.ch2.ringerRelicSeen = true;
              this.audio.play("relicMurmur");
            }
            this.openDialogue(buildCh2RingerRelicTree(this.ch2Hooks, seen), "ringer_relic");
          }
          break;
        default:
          break;
      }
    }
    /* ───────────────────────────── 제2장 「잠긴 종루」 ───────────────────────────── */
    /**
     * 제2장 진입 — 제1장 누적 외형을 그대로 계승한다.
     * immediate=true(?ch=2 직접 진입·디버그)는 즉시 전환, false(마감 버튼·N 키)는
     * 페이드 아웃 → "2장 잠긴 종루" 타이틀 카드 1.2초 → 페이드 인 심리스 전환을 거친다.
     */
    enterChapter2(immediate = false) {
      if (!this.ch2Data) {
        this.toast("\uC885\uB8E8 \uAE30\uB85D\uC744 \uBD88\uB7EC\uC635\uB2C8\uB2E4");
        void this.ch2DataPromise.then(() => {
          if (this.ch2Data && this.story.chapter !== 2) this.enterChapter2(immediate);
        });
        return;
      }
      if (this.ch2Entered && this.story.chapter === 2 && this.story.mode !== "settlement") return;
      if (immediate) {
        this.transition = null;
        this.chapterTitleCard = null;
        this.performEnterChapter2();
        this.fade = 1;
        return;
      }
      if (this.transition) return;
      this.dialogue.forceClose();
      this.pendingAfterDialogue = null;
      this.currentInteract = null;
      this.interactMarkers = [];
      this.hold = null;
      this.transition = { phase: "out", t: 0, dur: 0.45 };
      this.audio.play("shutter");
    }
    /** 실제 제2장 상태·맵·플레이어 전환(전환 연출의 검은 화면 순간에 호출된다) */
    performEnterChapter2() {
      if (this.ch2Entered && this.story.chapter === 2 && this.story.mode !== "settlement") return;
      this.opening.active = false;
      this.ch2Entered = true;
      let base = this.story;
      if (base.chapter !== 1) base = createInitialStory(performance.now());
      base.appearance.cloakTear = Math.max(1, base.appearance.cloakTear);
      base.appearance.handShadow = Math.max(1, base.appearance.handShadow);
      base.appearance.reflectionWarp = Math.max(1, base.appearance.reflectionWarp);
      base.appearance.waistGear = Math.max(2, base.appearance.waistGear);
      base.cloakStage = Math.min(1, base.cloakStage);
      const tenth = base.ch1TenthLine ?? this.pendingTenthLine ?? (base.ch1LedgerChoice === "open" ? "weight" : base.ch1LedgerChoice === "close" ? "date" : null);
      base.ch1TenthLine = tenth;
      this.pendingTenthLine = null;
      this.story = createChapter2State(base, performance.now());
      this.ch2HatShadow = null;
      this.mapId = "belltower";
      this.zoneId = "ch2_belltower";
      this.ch2Area = "entrance";
      this.pendingCh2FilterMonologue = null;
      this.pendingAfterDialogue = null;
      this.currentHideSpot = null;
      this.currentInteract = null;
      this.interactMarkers = [];
      this.player.resetTo(CH2_START.x, CH2_START.y, "up");
      this.renderer.snapCamera(this.player, this.currentMap);
      this.fade = 1;
      this.wasInPuddle = false;
      this.deathInfo = null;
      this.ch2CpFlags = { corridor: false, bell_room: false };
      this.cpInside = {};
      this.applyMapLantern(true);
      this.captureCheckpoint("ch2_entry");
      this.monster.deactivate();
      this.monster.activate(CH2_MONSTER_SPAWN, CH2_MONSTER_WAYPOINTS, CH2_MONSTER_SPAWN);
      this.audio.play("bell");
      const ledgerChoice = this.story.ch1LedgerChoice;
      this.pendingScare = null;
      this.pendingChaseIntro = null;
      this.pendingCh2FilterMonologue = null;
      this.scare = { active: null, t: 0, dur: 0, silPos: null, breathPlayed: false };
      this.ch2LedgerEchoCount = 0;
      this.openDialogue(buildCh2EnterTree(this.ch2Data, ledgerChoice), "enter_tower", {
        pending: () => {
          this.story.ch2.enterMonologueShown = true;
          this.triggerBell("tutorial");
          this.toast("\uC885\uC774 \uC6B8\uB9B0\uB2E4. \uBCF4\uC774\uC9C0 \uC54A\uB358 \uAC83\uC774 \uB4DC\uB7EC\uB09C\uB2E4");
          if (ledgerChoice === "open" && !this.story.ch2.ledgerEchoPlayed) {
            this.pendingScare = { kind: "whisper", delay: 1.5, ch2Echo: true, gain: CH2_LEDGER_ECHO_GAIN };
          }
        }
      });
    }
    /** 종소리 트리거 — 정상성 필터를 정확히 2.0초간 해제한다. */
    triggerBell(source) {
      if (this.story.chapter !== 2) return;
      const ch2 = this.story.ch2;
      const dur = this.ch2Data?.filterDropSeconds ?? 2;
      ch2.filterRemaining = dur;
      ch2.filterDrops++;
      ch2.bellCount++;
      ch2.lastFilterDropSource = source;
      ch2.nextPeriodicIn = CH2_PERIODIC_BELL_SECONDS;
      this.audio.play("bellDrop");
    }
    /** 2.0초 필터 해제 종료 — 짧은 이명 후 첫/반복 독백을 띄운다. */
    onFilterDropEnd() {
      this.audio.play("tinnitus");
      if (this.story.chapter !== 2 || !this.ch2Data) return;
      const ch2 = this.story.ch2;
      let next = null;
      if (!ch2.filterFirstShown) next = "first";
      else if (!ch2.filterRepeatShown) next = "repeat";
      if (!next) return;
      if (this.dialogue.active || this.story.mode !== "explore") {
        this.pendingCh2FilterMonologue = next;
      } else {
        this.showCh2FilterMonologue(next);
      }
    }
    /**
     * 제2장 필터 종료 자동 독백(filter_drop_first/repeat) — 하단 모달 대화창 대신
     * 이동·상호작용을 항상 막지 않는 비차단 자막으로 2줄 페어를 순차로 보여 준다.
     */
    showCh2FilterMonologue(kind) {
      if (!this.ch2Data || this.story.mode !== "explore") {
        this.pendingCh2FilterMonologue = kind;
        return;
      }
      const ch2 = this.story.ch2;
      const key = kind === "first" ? "filter_drop_first" : "filter_drop_repeat";
      if (kind === "first") {
        if (ch2.filterFirstShown) return;
        ch2.filterFirstShown = true;
      } else {
        if (ch2.filterRepeatShown) return;
        ch2.filterRepeatShown = true;
      }
      const lines = this.ch2Data.monologues[key];
      this.filterSubtitle = { lines: [...lines], index: 0, t: 0, lineDur: FILTER_SUBTITLE_LINE_SECONDS };
    }
    /** 중앙 종실 종추(종줄) 당기기 — 종이 울려 2.0초간 벽면 레버 순서가 드러난다. */
    pullBellRope() {
      if (this.story.chapter !== 2 || !this.ch2Data) return;
      const ch2 = this.story.ch2;
      if (ch2.ropeCooldown > 0) return;
      ch2.ropeCooldown = 0.8;
      this.triggerBell("rope");
      this.ropePan = { t: 0, dur: ROPE_PAN_DURATION };
      this.ch2ScratchAfterglow = CH2_SCRATCH_TOTAL_SECONDS;
      ch2.puzzleMessage = this.ch2Data.puzzle.pull_bell_hint;
      this.toast(this.ch2Data.puzzle.pull_bell_hint);
    }
    /** 중앙 종실 3레버 — 올바른 순서(II → III → I)대로 조작해야 상단 봉인이 풀린다. */
    pullCh2Lever(index) {
      if (this.story.chapter !== 2 || !this.ch2Data) return;
      const ch2 = this.story.ch2;
      if (ch2.leverSolved) {
        this.toast("\uB808\uBC84\uB294 \uACE0\uC815\uB418\uC5B4 \uC788\uB2E4");
        return;
      }
      const up = ch2.leverStates[index] === 1;
      ch2.leverStates[index] = up ? 0 : 1;
      this.audio.play("lever");
      this.toast(ch2LeverToast(index, !up));
      const expected = CH2_LEVER_ORDER[ch2.leverProgress];
      if (index === expected) {
        ch2.leverProgress++;
        if (ch2.leverProgress >= 3) {
          applyCh2Effect(this.story, "ch2LeverSolved");
          for (const [gx, gy] of BELL_GATE_TILES) this.maps.belltower.setSolidCell(gx, gy, false);
          ch2.puzzleMessage = this.ch2Data.puzzle.lever_solved;
          this.toast(this.ch2Data.puzzle.lever_solved);
          this.startDoorCutscene("ch2_top_seal", () => {
            this.audio.play("chime");
            if (this.ch2Data) this.openDialogue(buildCh2SolvedTree(this.ch2Data), "lever_solved");
          });
        } else {
          ch2.puzzleMessage = this.ch2Data.puzzle.lever_progress;
          this.toast(this.ch2Data.puzzle.lever_progress);
        }
      } else {
        ch2.leverWrongCount++;
        ch2.puzzleMessage = this.ch2Data.puzzle.lever_wrong;
        ch2.leverProgress = index === CH2_LEVER_ORDER[0] ? 1 : 0;
        this.toast(this.ch2Data.puzzle.lever_wrong);
        this.audio.play("shutter");
      }
    }
    talkToMarta() {
      const st = this.story;
      if (st.checkpointRecorded && !st.endingHookArmed) {
        this.openDialogue(buildMartaRevisitTree(st), "start", { pending: () => this.enterSettlement() });
        return;
      }
      if (st.martaTalkCount === 0) {
        this.openDialogue(buildMartaFirstTree(st), "start");
        return;
      }
      if (st.endingHookArmed) {
        this.enterSettlement();
        return;
      }
      this.openDialogue(buildMartaWaitTree(), "martaWait");
    }
    pullLever(index) {
      const st = this.story;
      if (st.leverPuzzleSolved) {
        this.toast("\uB808\uBC84\uB294 \uACE0\uC815\uB418\uC5B4 \uC788\uB2E4");
        return;
      }
      if (!guardMismatchRecorded(st)) {
        this.toast("\uB808\uBC84\uAC00 \uAC78\uB824 \uC788\uB2E4. \uC544\uC9C1 \uB9DE\uCDB0 \uBCF4\uC9C0 \uC54A\uC740 \uAE30\uB85D\uC774 \uC788\uB2E4");
        this.audio.play("ui");
        return;
      }
      const up = st.levers[index] === 1;
      st.levers[index] = up ? 0 : 1;
      this.audio.play("lever");
      this.toast(buildLeverToast(index, !up));
      const [a, b, c] = st.levers;
      if (a === LEVER_SOLUTION[0] && b === LEVER_SOLUTION[1] && c === LEVER_SOLUTION[2]) {
        this.startDoorCutscene("ch1_guard_exit", () => {
          this.openDialogue(buildKey2Tree(), "key2", {
            pending: () => {
              if (this.story.chapter === 1 && !this.story.scares.guardBreath) {
                this.fireScare("guardBreath", null);
              }
              this.pendingChaseIntro = 2.45;
            }
          });
        });
      }
    }
    /* ────────────────── 장치 퍼즐 해결 문 열림 컷신(약 2초) ────────────────── */
    /**
     * 문 열림 컷신 시작 — 0.25s 대기 → 문 열림 소리 + 카메라가 문으로 이동 → 철문이 아래에서 위로
     * 상인방 슬롯 안으로 수직 슬라이드(1장은 뒤따라 나무문이 경힉을 축으로 30° 벌컥) → 바닥 먼지·약한 진동 → 복귀.
     */
    startDoorCutscene(target, done) {
      const isCh1 = target === "ch1_guard_exit";
      this.doorCutscene = {
        target,
        t: 0,
        delay: 0.45,
        total: isCh1 ? 2.25 : 2.15,
        openDur: 1.3,
        woodStart: 0.45 + 0.72,
        woodDur: 0.68,
        focus: isCh1 ? { x: 160, y: 150 } : { x: 688, y: 112 },
        soundPlayed: false,
        woodSoundPlayed: false,
        done
      };
      this.currentInteract = null;
      this.interactMarkers = [];
    }
    updateDoorCutscene(dt) {
      const dc = this.doorCutscene;
      if (!dc) return;
      dc.t += dt;
      const openT = dc.t - dc.delay;
      if (!dc.soundPlayed && openT >= 0) {
        dc.soundPlayed = true;
        this.audio.playGateOpen({ target: dc.target, withWood: dc.target === "ch1_guard_exit" });
      }
      if (dc.target === "ch1_guard_exit" && !dc.woodSoundPlayed && dc.t >= dc.woodStart) {
        dc.woodSoundPlayed = true;
        this.audio.playDoorCreak();
      }
      if (dc.t >= dc.total) {
        this.doorCutscene = null;
        dc.done();
      }
    }
    /** 철문(철격자) 아래→위 수직 열림 0..1 — smoothstep */
    doorCutsceneGate() {
      const dc = this.doorCutscene;
      if (!dc) return 0;
      const u = clamp01((dc.t - dc.delay) / dc.openDur);
      return u * u * (3 - 2 * u);
    }
    /** 1장 나무문 경힉 스윙 각도 0..30° — 빠르게 벌컥(살짝 넘었다가 30° 에서 유지) */
    doorCutsceneWoodAngle() {
      const dc = this.doorCutscene;
      if (!dc || dc.target !== "ch1_guard_exit") return 0;
      const u = clamp01((dc.t - dc.woodStart) / dc.woodDur);
      const base = 30 * (1 - Math.pow(1 - u, 3));
      const bounce = u < 1 ? 2.6 * Math.sin(u * Math.PI) * u : 0;
      return Math.min(32, base + bounce);
    }
    /** 바닥 먼지 연기 강도 0..1 — 문이 움직이는 동안 피어오르고 잠기면 잦아든다 */
    doorCutsceneDust() {
      const dc = this.doorCutscene;
      if (!dc) return 0;
      const openT = dc.t - dc.delay;
      if (openT < 0) return 0;
      const rise = clamp01(openT / 0.18);
      const fade = clamp01((dc.total - 0.05 - dc.t) / 0.45);
      return rise * fade;
    }
    /** 문이 올라가는 동안의 약한 화면 진동(월드 px) */
    doorCutsceneShake() {
      const dc = this.doorCutscene;
      if (!dc) return { x: 0, y: 0 };
      const openT = dc.t - dc.delay;
      if (openT < 0 || openT > dc.openDur + 0.15) return { x: 0, y: 0 };
      const env = Math.sin(Math.min(1, openT / (dc.openDur + 0.15)) * Math.PI);
      const amp = 1.15 * env;
      if (amp <= 0.02) return { x: 0, y: 0 };
      return { x: Math.round(Math.sin(dc.t * 88) * amp), y: Math.round(Math.cos(dc.t * 67) * amp * 0.75) };
    }
    /** 검증용 — 문 열림 컷신 상태(활성 여부·대상·progress 0..1·카메라 좌표 등) */
    doorCutsceneInfo() {
      const dc = this.doorCutscene;
      return {
        active: !!dc,
        target: dc ? dc.target : null,
        progress: dc ? Math.round(clamp01(dc.t / dc.total) * 1e3) / 1e3 : 0,
        t: dc ? Math.round(dc.t * 1e3) / 1e3 : 0,
        total: dc ? dc.total : 0,
        delay: dc ? dc.delay : 0,
        gateOpen: Math.round(this.doorCutsceneGate() * 1e3) / 1e3,
        woodAngle: Math.round(this.doorCutsceneWoodAngle() * 10) / 10,
        dust: Math.round(this.doorCutsceneDust() * 100) / 100,
        camera: { x: Math.round(this.renderer.camera.x * 10) / 10, y: Math.round(this.renderer.camera.y * 10) / 10 },
        focus: dc ? { ...dc.focus } : null,
        shake: this.doorCutsceneShake(),
        soundPlayed: dc ? dc.soundPlayed : false,
        woodSoundPlayed: dc ? dc.woodSoundPlayed : false,
        controlsLocked: !!dc,
        /** 재질별 문 열림 모션: 철문·감옥문 = 아래→위 수직, 나무문 = 경힉 30° 스윙 */
        motions: dc ? dc.target === "ch1_guard_exit" ? { ironGate: "vertical_bottom_to_top", woodDoor: "hinge_swing_30deg" } : { ironGate: "vertical_bottom_to_top", woodDoor: null } : null
      };
    }
    openChaseWarning() {
      this.toast("\uC228\uC744 \uACF3\uC744 \uCC3E\uB294\uB2E4. \uBE5B\uB3C4 \uC904\uC5EC\uC57C \uD55C\uB2E4");
      this.openDialogue(buildChaseWarningTree(), "chaseWarning", { pending: () => this.spawnChase() });
    }
    spawnChase() {
      this.story.chaseTriggered = true;
      this.story.stage = "chase";
      this.monster.activate(
        { x: 160, y: 168 },
        GUARD_WAYPOINTS,
        { x: 160, y: 168 },
        { x: this.player.x, y: this.player.y }
      );
      this.audio.play("stinger");
      this.toast("\uBB34\uAC70\uC6B4 \uBC1C\uC18C\uB9AC\uAC00 \uB2E4\uAC00\uC628\uB2E4");
    }
    /** 제2장 spotted → 사망 판정 사이 유예 시작 — 화면 테두리 암적색 맥동 + 심장박동 SE */
    startCaughtGrace() {
      if (this.story.chapter !== 2 || this.story.mode !== "explore") return;
      if (this.caughtGrace) return;
      this.caughtGrace = { t: 0, dur: CH2_CAUGHT_GRACE_SECONDS };
      this.audio.play("caughtGrace");
      this.audio.play("stinger");
    }
    /** 제2장 붙잡힘 유예 — 도망치거나 숨으면 취소, 버티면 유예가 끝날 때 사망 */
    updateCaughtGrace(dt) {
      const g = this.caughtGrace;
      if (!g) return;
      if (this.story.mode !== "explore" || !this.monster.active) {
        this.caughtGrace = null;
        return;
      }
      const dist = Math.hypot(this.monster.x - this.player.x, this.monster.y - this.player.y);
      if (this.player.hidden || this.player.shutterClosed || dist > 30) {
        this.caughtGrace = null;
        return;
      }
      g.t += dt;
      if (g.t >= g.dur) {
        this.caughtGrace = null;
        this.handleCaught();
      }
    }
    /** 종줄 당김 카메라 패닝 — 0.28초 올라가 0.95초 유지 뒤 1.35초에 복귀 */
    updateRopePan(dt) {
      const p = this.ropePan;
      if (!p) {
        this.cameraPanYNow = 0;
        return;
      }
      p.t += dt;
      let e = 0;
      if (p.t < 0.28) {
        const u = p.t / 0.28;
        e = u * u * (3 - 2 * u);
      } else if (p.t < 0.95) {
        e = 1;
      } else if (p.t < p.dur) {
        const u = (p.t - 0.95) / (p.dur - 0.95);
        e = 1 - u * u * (3 - 2 * u);
      } else {
        this.ropePan = null;
      }
      this.cameraPanYNow = ROPE_PAN_PX * e;
    }
    /** 1회 붙잡힘 즉시 사망 — 붉은 플래시 + 사망 화면("붙잡혔다") + [R / 터치] 직전 기록으로 */
    handleCaught() {
      if (!this.monster.active || this.monster.state === "dormant") return;
      if (this.story.mode === "dead" || this.story.mode === "settlement") return;
      this.caughtGrace = null;
      this.recordHitstop = 0;
      this.currentHideSpot = null;
      this.player.hidden = false;
      this.player.hideSpotId = null;
      this.currentInteract = null;
      this.interactMarkers = [];
      if (this.story.chapter === 2) applyCh2Effect(this.story, "ch2Caught");
      else applyStoryEffect(this.story, "caught");
      this.story.mode = "dead";
      this.flash = 1;
      this.monster.deactivate();
      this.audio.play("death");
      this.audio.play("caught");
      this.deathInfo = { zoneLabel: this.checkpoint?.label ?? "\uC9C1\uC804 \uAE30\uB85D" };
    }
    handleEvaded() {
      if (this.story.chapter === 2) {
        if (this.player.hidden || this.player.shutterClosed) this.story.hideSuccesses++;
        this.audio.play("chime");
        this.toast("\uBC1C\uC18C\uB9AC\uAC00 \uBA40\uC5B4\uC84C\uB2E4. \uC885\uC18C\uB9AC\uAC00 \uB2E4\uC2DC \uB4E4\uB9AC\uAE30 \uC2DC\uC791\uD55C\uB2E4.");
        return;
      }
      this.story.chaseEvaded = true;
      if (this.story.stage !== "revisit" && this.story.stage !== "settlement") this.story.stage = "evaded";
      if (this.player.hidden || this.player.shutterClosed) this.story.hideSuccesses++;
      this.audio.play("chime");
      this.toast("\uBC1C\uC18C\uB9AC\uAC00 \uBA40\uC5B4\uC84C\uB2E4. \uC228\uC744 \uACE0\uB978\uB2E4.");
    }
    enterHide(spot) {
      if (this.dialogue.active) return;
      this.currentHideSpot = spot;
      this.player.enterHide(spot.id, spot.hide.x, spot.hide.y);
      this.audio.play("hide");
      this.toast("\uBAB8\uC744 \uC228\uACBC\uB2E4");
    }
    leaveHide() {
      const spot = this.currentHideSpot;
      this.currentHideSpot = null;
      if (spot) {
        this.player.leaveHide(spot.exit.x, spot.exit.y);
        this.audio.play("unhide");
        this.toast("\uC740\uC2E0\uCC98\uC5D0\uC11C \uB098\uC654\uB2E4");
      } else {
        this.player.hidden = false;
        this.player.hideSpotId = null;
      }
    }
    /* ───────────────────────────── 맵 전환 ───────────────────────────── */
    enterGuardhouse() {
      this.mapId = "guardhouse";
      this.player.resetTo(160, 150, "up");
      this.fade = 1;
      this.renderer.snapCamera(this.player, this.currentMap);
      this.zoneId = "ordel_guardhouse";
      this.story.stage = this.story.chaseTriggered && !this.story.chaseEvaded ? "chase" : "puzzle";
      this.applyMapLantern(false);
      this.audio.play("lanternIgnite");
      this.audio.play("shutter");
      this.captureCheckpoint("ch1_guard_entry", true);
      this.toast("\uCC30\uCE75, \uB79C\uD134\uC744 \uAEBC\uB0B4 \uB4E0\uB2E4. \uBA3C\uC9C0 \uB0C4\uC0C8\uAC00 \uBAA9\uC744 \uAE01\uB294\uB2E4");
    }
    leaveGuardhouse() {
      this.mapId = "village";
      this.player.resetTo(672, 312, "down");
      this.fade = 1;
      this.renderer.snapCamera(this.player, this.currentMap);
      this.zoneId = "ordel_plaza";
      this.applyMapLantern(false);
      if (this.story.stage !== "revisit" && this.story.stage !== "settlement") {
        this.story.stage = this.story.chaseEvaded ? "evaded" : "puzzle";
      }
      this.audio.play("shutter");
      this.toast(this.story.chaseEvaded ? "\uACBD\uBE44\uC2E4 \uBC16\uC774\uB2E4. \uC885\uB8E8 \uCABD\uC73C\uB85C \uD5A5\uD55C\uB2E4" : "\uACBD\uBE44\uC2E4 \uBC16\uC774\uB2E4. \uC544\uC9C1 \uD480\uB9AC\uC9C0 \uC54A\uC740 \uC7A0\uAE08\uC1E0\uAC00 \uC788\uB2E4");
    }
    /* ───────────────────────────── 대화·효과 ───────────────────────────── */
    openDialogue(tree, startId, opts) {
      if (this.dialogue.active) return;
      this.hold = null;
      this.story.mode = "dialogue";
      this.pendingAfterDialogue = opts?.pending ?? null;
      this.choiceIndex = 0;
      this.currentInteract = null;
      this.dialogue.open(tree, startId);
      this.audio.play("ui");
    }
    applyEffect(id) {
      if (id.startsWith("ch2")) {
        const hadD = this.story.clues.D;
        const hadE = this.story.clues.E;
        const hadF = this.story.clues.F;
        const hadKey = this.story.keys.bellKeyBundle;
        applyCh2Effect(this.story, id);
        switch (id) {
          case "ch2ClueD":
            if (!hadD) {
              this.audio.play("clue");
              this.toast(`${this.ch2Data?.clues.clue_d_schedule.title ?? "\uC885\uC18C\uB9AC \uD1B5\uC81C\uD45C"}\uB97C \uAE30\uB85D\uD588\uB2E4`);
            }
            break;
          case "ch2ClueE":
            if (!hadE) {
              this.audio.play("clue");
              this.toast(`${this.ch2Data?.clues.clue_e_warden_log.title ?? "\uCC22\uC5B4\uC9C4 \uC885\uC9C0\uAE30 \uC77C\uC9C0"}\uB97C \uAE30\uB85D\uD588\uB2E4`);
            }
            break;
          case "ch2ClueF":
            if (!hadF) {
              this.audio.play("clue");
              this.toast(`${this.ch2Data?.clues.clue_f_key_ledger.title ?? "\uBD09\uC778\uB41C \uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8 \uAE30\uB85D"}\uC744 \uAE30\uB85D\uD588\uB2E4`);
            }
            break;
          case "ch2KeyBundle":
            if (!hadKey) {
              this.audio.play("key");
              this.toast("\uC5F4\uC1E0 \uAFB8\uB7EC\uBBF8\uB97C \uD5C8\uB9AC\uC5D0 \uCC3C\uB2E4");
            }
            break;
          case "ch2Exit":
            this.audio.play("bell");
            break;
          default:
            break;
        }
        return;
      }
      const hadKey1 = this.story.keys.rustyGuardKey;
      const hadKey2 = this.story.keys.bellBarKey;
      const hadClueA = this.story.clues.A;
      const hadTraces = { ...this.story.traces };
      applyStoryEffect(this.story, id);
      switch (id) {
        case "clueA":
          this.audio.play("clue");
          this.toast("\uBD09\uC1C4 \uBA85\uB839\uC11C\uB97C \uAE30\uB85D\uD588\uB2E4");
          break;
        case "clueB":
          this.audio.play("clue");
          this.toast("\uC218\uB808 \uC7A5\uBD80\uB97C \uAE30\uB85D\uD588\uB2E4");
          break;
        case "clueC":
          this.audio.play("clue");
          this.toast("\uC57D\uC81C\uC18C \uCC98\uBC29\uC804\uC744 \uAE30\uB85D\uD588\uB2E4");
          break;
        case "martaFarewell":
          if (!hadKey1 && this.story.keys.rustyGuardKey) {
            this.audio.play("key");
            this.toast("\uB179\uC2A8 \uCD08\uC18C \uC5F4\uC1E0\uB97C \uBC1B\uC558\uB2E4");
          }
          break;
        case "key2":
          if (!hadKey2 && this.story.keys.bellBarKey) {
            this.audio.play("key");
            this.toast("\uC885\uB8E8 \uC9C0\uD558 \uBE57\uC7A5\uC1E0\uB97C \uCC59\uACBC\uB2E4");
          }
          this.captureCheckpoint("ch1_guard_solved");
          break;
        case "recordCheckpoint":
          this.audio.play("bell");
          this.toast("\uC810\uAC80 \uAE30\uB85D\uC744 \uB0A8\uACBC\uB2E4. \uB9C8\uB974\uD0C0\uC5D0\uAC8C \uB3CC\uC544\uAC04\uB2E4");
          break;
        case "puddle":
          if (this.story.appearance.reflectionWarp > 0) {
            this.audio.play("stinger");
          }
          break;
        case "traceClaw":
          if (!hadTraces.clawMarks) {
            this.audio.play("scratch");
            this.toast("\uCC22\uC5B4\uC9C4 \uACBD\uACE0\uC7A5\uC744 \uAE30\uB85D\uD588\uB2E4");
          }
          break;
        case "traceDrag":
          if (!hadTraces.dragTrail) {
            this.audio.play("scratch");
            this.toast("\uACBD\uBE44\uC2E4 \uBB38 \uC55E\uC758 \uD53C \uC6C5\uB369\uC774\uB97C \uAE30\uB85D\uD588\uB2E4");
          }
          break;
        case "traceLog":
          if (!hadTraces.tornLog) {
            this.audio.play("scratch");
            this.toast("\uCC22\uC5B4\uC9C4 \uC21C\uCC30 \uC77C\uC9C0\uB97C \uAE30\uB85D\uD588\uB2E4");
          }
          break;
        case "traceHelmet":
          if (!hadTraces.crushedHelmet) {
            this.audio.play("scratch");
            this.toast("\uC11C\uCABD \uACE8\uBAA9\uC758 \uCC0C\uADF8\uB7EC\uC9C4 \uCCA0\uD22C\uAD6C\uB97C \uAE30\uB85D\uD588\uB2E4");
          }
          break;
        case "ledgerClose":
        case "ledgerOpen": {
          const choice = this.story.ch1LedgerChoice;
          syncAutosaveLedgerChoice(choice);
          if (this.checkpoint) this.checkpoint.story.ch1LedgerChoice = choice;
          this.toast(choice === "open" ? "\uC7A5\uBD80\uB97C \uD3BC\uCCE4\uB2E4. \uBE48 \uC904\uC774 \uC544\uC9C1 \uB728\uAC81\uB2E4" : "\uC7A5\uBD80\uB97C \uB36E\uC5C8\uB2E4. \uBB34\uAC8C\uAC00 \uD488\uC5D0 \uB0A8\uB294\uB2E4");
          break;
        }
        case "recordNotice":
          this.audio.play("clue");
          break;
        case "recordRoster":
        case "recordFrame":
        case "recordWall":
          this.audio.play("scratch");
          break;
        default:
          break;
      }
    }
    /* ───────────────────────────── 제1장 v4: 깜짝 연출 · 타이핑 틱 ───────────────────────────── */
    /** 1회성 깜짝 연출 예약 — 대화 중이거나 오프닝·전환 중이면 그동안 타이머가 멈춘다 */
    queueScare(kind, delay, silPos) {
      if (this.story.chapter !== 1) return;
      if (this.story.scares[kind]) return;
      if (this.pendingScare || this.scare.active) return;
      this.pendingScare = { kind, delay, silPos };
    }
    updateScare(dt) {
      if (this.pendingScare && this.story.mode === "explore" && !this.dialogue.active && !this.opening.active && !this.transition && !this.paused && !this.doorCutscene && this.anomaly.state !== "running") {
        this.pendingScare.delay -= dt;
        if (this.pendingScare.delay <= 0) {
          const p = this.pendingScare;
          this.pendingScare = null;
          this.fireScare(p.kind, p.silPos ?? null, { ch2Echo: p.ch2Echo, gain: p.gain });
        }
      }
      if (this.scare.active) {
        const sc = this.scare;
        sc.t += dt;
        if (sc.active === "guardBreath" && !sc.breathPlayed && sc.t >= 0.6) {
          sc.breathPlayed = true;
          this.audio.playMonsterSfx("mon_breath", { gain: 0.95, rate: 0.96, distance: 0, scare: true });
        }
        if (sc.t >= sc.dur) {
          this.scare = { active: null, t: 0, dur: 0, silPos: null, breathPlayed: false };
        }
      }
    }
    fireScare(kind, silPos, opts) {
      if (opts?.ch2Echo) {
        if (this.story.chapter !== 2 || this.story.ch2.ledgerEchoPlayed) return;
        this.story.ch2.ledgerEchoPlayed = true;
        this.ch2LedgerEchoCount++;
        this.scare = { active: "whisper", t: 0, dur: 1.4, silPos: null, breathPlayed: true };
        this.audio.playMonsterSfx("scare_whisper", { gain: opts.gain ?? CH2_LEDGER_ECHO_GAIN, rate: 0.94, distance: 0, scare: true });
        return;
      }
      if (this.story.chapter !== 1) return;
      const sc = this.story.scares;
      if (kind === "slam") {
        sc.slam = true;
        this.scare = { active: "slam", t: 0, dur: 1.7, silPos: null, breathPlayed: true };
        this.audio.playMonsterSfx("scare_slam", { gain: 0.95, scare: true });
      } else if (kind === "guardBreath") {
        sc.guardBreath = true;
        this.scare = { active: "guardBreath", t: 0, dur: 2.1, silPos: null, breathPlayed: false };
      } else {
        sc.whisper = true;
        this.scare = { active: "whisper", t: 0, dur: 1.6, silPos: silPos ?? { x: 152, y: 366 }, breathPlayed: true };
        this.audio.playMonsterSfx("scare_whisper", { gain: 0.85, scare: true });
      }
    }
    /** 이번 프레임 성문 틈 그림자 진행도(0..1) — 철문 쾅 연출 */
    get scareSlamShadow() {
      const sc = this.scare;
      if (sc.active !== "slam") return 0;
      const t = sc.t;
      if (t < 0.3 || t > 1.55) return 0;
      return Math.max(0, Math.min(1, (t - 0.3) / 1.25));
    }
    /** 랜턴 2회 짧은 점멸 강도(0..1) — 경비실 진입 직후 */
    get scareFlicker() {
      const sc = this.scare;
      if (sc.active !== "guardBreath") return 0;
      const t = sc.t;
      let v = 0;
      for (const [a, b] of [
        [0.14, 0.34],
        [0.56, 0.78]
      ]) {
        if (t >= a && t <= b) v = Math.max(v, Math.sin((t - a) / (b - a) * Math.PI));
      }
      return Math.max(0, Math.min(1, v));
    }
    /** 어둠 속 실루엣 알파(0..1) — 짧게 떠올랐다 사라진다 */
    get scareSilAlpha() {
      const sc = this.scare;
      if (sc.active !== "whisper" || !sc.silPos) return 0;
      const k = Math.max(0, Math.min(1, sc.t / sc.dur));
      return Math.max(0, Math.min(1, Math.sin(k * Math.PI)));
    }
    /** 화면 미세 셰이크(월드 px) — 철문 쾅 · 등 뒤 숨소리 */
    get scareShake() {
      const sc = this.scare;
      if (!sc.active) return { x: 0, y: 0 };
      let amp = 0;
      if (sc.active === "slam" && sc.t < 0.42) amp = (1 - sc.t / 0.42) * 2 * 1.1;
      else if (sc.active === "guardBreath") {
        const t = sc.t;
        if (t >= 0.56 && t < 0.9) amp = (1 - (t - 0.56) / 0.34) * 1.5;
      }
      if (amp <= 0.01) return { x: 0, y: 0 };
      return { x: Math.round(Math.sin(sc.t * 93) * amp), y: Math.round(Math.cos(sc.t * 71) * amp * 0.7) };
    }
    /** 대화 타이핑 틱 — 3글자마다 화자별 톤으로 아주 작게 "톡" (seVolume 버스) */
    updateTypingTicks() {
      const d = this.dialogue;
      if (!d.active || !d.node) {
        this.typeTickChars = 0;
        this.typeTickLineKey = "";
        return;
      }
      const key = `${d.nodeId}:${d.lineIndex}`;
      if (key !== this.typeTickLineKey) {
        this.typeTickLineKey = key;
        this.typeTickChars = 0;
      }
      const vis = Math.floor(d.typed);
      if (d.isLineComplete) {
        this.typeTickChars = vis;
        return;
      }
      if (vis - this.typeTickChars >= TYPE_TICK_EVERY) {
        this.typeTickChars = vis;
        const tone = SPEAKER_TICK_TONE[d.node.speaker] ?? 340;
        this.audio.playTypeTick(tone);
      }
    }
    /** 제1장 v4 검증용 정보 — NPC · 흔적 · 깜짝 연출 · 괴물 사운드 로드 상태 */
    ch1V4Info() {
      const aud = this.audio.debugInfo();
      const msfx = aud.monsterSfx;
      return {
        npcs: VILLAGE_NPCS.map((n) => ({ id: n.id, name: n.name, x: n.x, y: n.y, talkable: n.talkable, sprite: n.sprite })),
        traces: VILLAGE_TRACES.map((t) => ({ id: t.id, propId: t.propId, x: t.x, y: t.y, w: t.w, h: t.h, slot: t.slot, interactId: t.interactId })),
        flags: {
          npcs: { ...this.story.npcs },
          traces: { ...this.story.traces },
          scares: { ...this.story.scares },
          ch1LedgerChoice: this.story.ch1LedgerChoice
        },
        scare: {
          active: this.scare.active,
          t: Math.round(this.scare.t * 1e3) / 1e3,
          dur: this.scare.dur,
          flicker: Math.round(this.scareFlicker * 100) / 100,
          slamShadow: Math.round(this.scareSlamShadow * 100) / 100,
          silAlpha: Math.round(this.scareSilAlpha * 100) / 100,
          silPos: this.scare.silPos ? { ...this.scare.silPos } : null,
          shake: this.scareShake,
          breathPlayed: this.scare.breathPlayed
        },
        pendingScare: this.pendingScare ? { ...this.pendingScare } : null,
        renderer: {
          lanternFlickerApplied: Math.round(this.renderer.lanternFlickerApplied * 100) / 100,
          scareSilActive: this.renderer.scareSilActive,
          scareShadowActive: this.renderer.scareShadowActive,
          fogTone: this.renderer.fogTone,
          lastNpcSprites: this.renderer.lastNpcSprites.map((n) => ({ ...n })),
          lights: this.currentScene.lights.map((l) => ({ id: l.id, x: l.x, y: l.y, radius: l.radius, color: l.color, flicker: l.flicker }))
        },
        audio: {
          monsterSfxLoaded: aud.monsterSfxLoaded,
          monsterSfxLoadedCount: aud.monsterSfxLoadedCount,
          monsterSfx: msfx,
          typing: aud.typing
        }
      };
    }
    onNodeEnter(node) {
      if (node.setMartaStage) this.story.martaStage = node.setMartaStage;
    }
    onDialogueEnd(_endId) {
      this.dialogue.active = false;
      if (this.story.mode === "dialogue") this.story.mode = "explore";
      this.choiceIndex = 0;
      this.currentInteract = null;
      const cb = this.pendingAfterDialogue;
      this.pendingAfterDialogue = null;
      if (cb) cb();
      this.armFirstAnomalyAfterGateDialogue();
    }
    /** 성문 도입 선택지 뒤 첫 이상 현상을 예약한다 — 선택에 따라 발동 시점이 다르다 */
    armFirstAnomalyAfterGateDialogue() {
      if (this.story.chapter !== 1 || this.mapId !== "village" || this.story.anomalySeen) return;
      if (this.anomaly.state !== "idle") return;
      if (this.story.openingChoice === "still") {
        this.startAnomaly(0.35);
      } else if (this.story.openingChoice === "move") {
        this.startAnomaly(-1);
      }
    }
    enterSettlement() {
      if (this.story.chapter === 1) {
        this.pendingTenthLine = this.story.ch1LedgerChoice === "open" ? "weight" : "date";
        this.enterChapter2(false);
        return;
      }
      finalizeChapter2(this.story);
      this.settlement = buildCh2Settlement(this.story);
      this.settlementAge = 0;
      this.currentInteract = null;
      this.audio.play("endToll");
    }
    toast(text, tone) {
      if (this.toasts.some((t) => t.text === text && t.age < 1.2)) return;
      this.toasts.push(tone ? { text, age: 0, tone } : { text, age: 0 });
      if (this.toasts.length > 5) this.toasts.shift();
    }
    /** 일시정지 기록 요약 — 수집한 제2장 단서 D/E/F 의 현재 문장(거꾸로 적힌 상태면 역문) */
    pauseClueEntries() {
      if (this.story.chapter !== 2 || !this.ch2Data) return [];
      const out = [];
      const defs = [
        ["D", "clueD", "clue_d_schedule"],
        ["E", "clueE", "clue_e_warden_log"],
        ["F", "clueF", "clue_f_key_ledger"]
      ];
      for (const [letter, clueId, key] of defs) {
        if (!this.story.clues[letter]) continue;
        const c = this.ch2Data.clues[key];
        const reversed = isCh2ClueReversed(this.story, clueId);
        const lines = reversed ? c.lines.map((l) => Array.from(l).reverse().join("")) : [...c.lines];
        out.push({ letter, title: c.title, lines, reversed });
      }
      return out;
    }
    /* ───────────────────────────── 렌더 ───────────────────────────── */
    render() {
      const st = this.story;
      const inTitle = this.phase === "title";
      const lockTouch = this.dialogue.active || st.mode === "settlement" || inTitle || !!this.menuScreen;
      if (lockTouch !== this.touchUiLocked) {
        this.touchUiLocked = lockTouch;
        this.stageEl.classList.toggle("ui-locked", lockTouch);
        if (lockTouch) {
          this.joystickRelease?.();
          for (const btn of this.iconButtons) btn.classList.remove("active");
          this.setTouchDirs({ up: false, down: false, left: false, right: false });
        }
      }
      const filterOff = st.chapter === 2 && st.ch2.filterRemaining > 0;
      const scareShk = this.phase === "playing" && !this.menuScreen ? this.scareShake : { x: 0, y: 0 };
      const cutShk = this.phase === "playing" && !this.menuScreen ? this.doorCutsceneShake() : { x: 0, y: 0 };
      const shake = { x: scareShk.x + cutShk.x, y: scareShk.y + cutShk.y };
      const dc = this.doorCutscene;
      const doorCutscene = dc ? {
        active: true,
        target: dc.target,
        t: dc.t,
        progress: clamp01(dc.t / dc.total),
        gateOpen: this.doorCutsceneGate(),
        woodAngle: this.doorCutsceneWoodAngle(),
        dust: this.doorCutsceneDust()
      } : null;
      this.renderer.render({
        time: this.timeMs / 1e3,
        mapId: this.mapId,
        map: this.currentMap,
        scene: this.currentScene,
        story: st,
        player: this.player,
        monster: this.monster,
        hidden: this.player.hidden,
        fade: this.fade,
        flash: this.flash,
        dialogueOpen: this.dialogue.active,
        interactMarkers: inTitle || this.menuScreen ? [] : this.buildInteractMarkers(),
        filterOff,
        outdoorNoLantern: this.mapId === "village" || this.outdoorNoLantern,
        brightness: this.settings.brightness,
        lampOut: Math.max(this.anomalyLampOut, this.recordLampOut),
        gateShadow: Math.max(this.anomalyShadow, this.recordGateShadow),
        lanternFlicker: this.scareFlicker,
        scareShadow: this.scareSlamShadow,
        playerShake: this.headShakeAmp,
        ch2HatShadow: this.ch2HatShadow && this.ch2HatShadowAlpha > 0.01 ? { alpha: this.ch2HatShadowAlpha } : null,
        scareSil: this.scare.active === "whisper" && this.scare.silPos && this.scareSilAlpha > 0.01 ? { x: this.scare.silPos.x, y: this.scare.silPos.y, alpha: this.scareSilAlpha } : null,
        shakeX: shake.x,
        shakeY: shake.y,
        doorCutscene,
        recordStampK: this.recordStampFx ? clamp01(this.recordStampFx.t / this.recordStampFx.dur) : null,
        recordInkFx: this.recordInkFx ? { kind: this.recordInkFx.kind, k: clamp01(this.recordInkFx.t / this.recordInkFx.dur) } : null,
        ch2ScratchAlpha: st.chapter === 2 && this.mapId === "belltower" && this.ch2ScratchAfterglow > 0 ? filterOff ? 1 : clamp01(this.ch2ScratchAfterglow / CH2_SCRATCH_FADE_SECONDS) : 0,
        caughtGraceK: this.caughtGrace ? clamp01(this.caughtGrace.t / this.caughtGrace.dur) : null
      });
      const prompt = !inTitle && !this.menuScreen && st.mode === "explore" && !this.dialogue.active && !this.opening.active && this.currentInteract ? this.currentInteract.label : null;
      const promptRecordable = !!(prompt && this.currentInteract && this.currentInteract.kind === "point" && this.isRecordablePoint(this.currentInteract.id));
      const holdProgress = this.hold ? Math.min(1, this.hold.t / this.hold.dur) : 0;
      const btnInteract = document.getElementById("btn-interact");
      if (btnInteract) btnInteract.classList.toggle("ready", !!prompt);
      const zoneLabel = st.chapter === 2 ? ch2AreaLabel(this.ch2Area) : ZONE_LABELS[this.zoneId];
      const openingLine = this.opening.active ? this.openingLineAt(this.opening.t) : null;
      const openingSubtitle = openingLine && openingLine.text && openingLine.alpha > 0.01 ? { text: openingLine.text, alpha: openingLine.alpha } : null;
      let noteSubtitle = null;
      if (this.noteSubtitle) {
        const ns2 = this.noteSubtitle;
        const fin = Math.min(1, ns2.t / 0.3);
        const fout = Math.min(1, (ns2.dur - ns2.t) / 0.5);
        const a = Math.max(0, Math.min(fin, fout));
        if (a > 0.01) noteSubtitle = { text: ns2.text, alpha: a };
      }
      const ch2MonsterNear = st.chapter !== 2 || this.monster.active;
      let monsterDir = null;
      if (st.chapter === 2 && this.monster.active) {
        const mdx = this.monster.x - this.player.x;
        const mdy = this.monster.y - this.player.y;
        monsterDir = Math.abs(mdx) > Math.abs(mdy) * 1.15 ? mdx < 0 ? "\u25C0 \uC67C\uCABD" : "\u25B6 \uC624\uB978\uCABD" : mdy < 0 ? "\u25B2 \uC704" : "\u25BC \uC544\uB798";
      }
      let filterSubView = null;
      if (this.filterSubtitle) {
        const fsb = this.filterSubtitle;
        const line = fsb.lines[fsb.index] ?? "";
        const fin = Math.min(1, fsb.t / 0.35);
        const fout = Math.min(1, (fsb.lineDur - fsb.t) / 0.55);
        const fa = Math.max(0, Math.min(fin, fout));
        if (fa > 0.01) filterSubView = { text: line, alpha: fa, index: fsb.index, count: fsb.lines.length };
      }
      const compactMobile = this.isTouchUi() && this.stageScale < 3;
      const settingsView = { bgm: this.settings.bgm, se: this.settings.se, brightness: this.settings.brightness };
      const latest = inTitle ? latestSave() : null;
      const titleScreen = inTitle ? {
        screen: this.menuScreen === "titleSettings" ? "settings" : "root",
        selected: this.menuIndex,
        hasSave: !!latest,
        saveSummary: latest ? saveSummaryText(latest) : null,
        settings: settingsView
      } : null;
      const pauseMenu = !inTitle && this.menuScreen ? {
        screen: this.menuScreen === "slots" ? "slots" : this.menuScreen === "pauseSettings" ? "settings" : "root",
        selected: this.menuIndex,
        slots: this.slots.map(
          (sl) => sl ? { chapter: sl.chapter, label: sl.label, summary: saveSummaryText(sl), time: formatSavedAt(sl.savedAt) } : null
        ),
        settings: settingsView,
        zoneLabel
      } : null;
      this.ui.render({
        time: this.timeMs / 1e3,
        scale: this.stageScale,
        story: st,
        dialogue: this.dialogue.active ? this.dialogue : null,
        dialogueActive: this.dialogue.active,
        choiceIndex: this.choiceIndex,
        objective: st.chapter === 2 ? getCh2Objective(st, this.ch2Data, this.mapId === "belltower" ? this.ch2Area : null) : getObjective(st),
        zoneLabel,
        interactPrompt: prompt,
        interactRecordable: promptRecordable,
        interactHold: holdProgress,
        toasts: inTitle ? [] : this.toasts,
        hidden: this.player.hidden,
        monsterActive: this.monster.active && ch2MonsterNear,
        monsterState: this.monster.state,
        monsterAlert: this.monster.alertLevel,
        settlement: st.mode === "settlement" ? this.settlement : null,
        settlementAge: st.mode === "settlement" ? this.settlementAge : 0,
        muted: this.audio.muted,
        devSpoilers: this.devSpoilers,
        outdoorNoLantern: this.mapId === "village",
        lanternAvailable: this.player.hasLantern,
        lanternOff: this.player.shutterClosed,
        continuePrompt: null,
        chapterTitleCard: this.chapterTitleCard ? { ...this.chapterTitleCard } : null,
        cinematicBars: this.cinematicBarsAlpha(),
        deathInfo: this.deathInfo ? { ...this.deathInfo } : null,
        openingSubtitle,
        filterSubtitle: filterSubView,
        hudAlpha: this.hudFade,
        compactMobile,
        monsterDir,
        titleScreen,
        pauseMenu: pauseMenu ? {
          ...pauseMenu,
          clues: !inTitle && this.menuScreen === "pause" ? this.pauseClueEntries() : null
        } : null,
        noteSubtitle
      });
      if (this.phase === "title" || this.menuScreen) {
        const n = this.menuHitboxes().length;
        if (n > 0 && this.menuIndex >= n) this.menuIndex = 0;
      }
      this.renderBackdrop();
    }
    /* ───────────────────────────── 디버그 ───────────────────────────── */
    debugState() {
      const st = this.story;
      const d = this.dialogue;
      return {
        timeMs: Math.round(this.timeMs),
        phase: this.phase,
        menuScreen: this.menuScreen,
        menuIndex: this.menuIndex,
        paused: this.paused,
        settings: { ...this.settings },
        anomaly: { state: this.anomaly.state, t: Math.round(this.anomaly.t * 100) / 100, seen: st.anomalySeen, lampOut: Math.round(this.anomalyLampOut * 100) / 100, shadow: Math.round(this.anomalyShadow * 100) / 100 },
        openingChoice: st.openingChoice,
        touchUi: this.isTouchUi(),
        chapter: st.chapter,
        mode: st.mode,
        stage: st.stage,
        mapId: this.mapId,
        zoneId: this.zoneId,
        player: {
          x: Math.round(this.player.x * 10) / 10,
          y: Math.round(this.player.y * 10) / 10,
          dir: this.player.dir,
          anim: this.player.anim,
          shutterClosed: this.player.shutterClosed,
          lanternOn: this.player.lanternOn,
          hasLantern: this.player.hasLantern,
          hidden: this.player.hidden,
          hideSpotId: this.player.hideSpotId,
          animFrame: this.player.animFrame,
          stepPhase: Math.round(this.player.stepPhase * 1e3) / 1e3,
          cornerSlides: this.player.cornerSlides
        },
        outdoorNoLantern: this.outdoorNoLantern,
        lanternAvailable: this.player.hasLantern,
        checkpointZone: this.checkpoint?.zoneId ?? null,
        checkpointLabel: this.checkpoint?.label ?? null,
        checkpointChapter: this.checkpoint?.chapter ?? null,
        savedInStorage: readSave() !== null,
        continuePrompt: null,
        transitionPhase: this.transition?.phase ?? null,
        titleCard: this.chapterTitleCard ? { ...this.chapterTitleCard } : null,
        death: this.deathInfo ? { ...this.deathInfo } : null,
        motion: {
          dir: this.player.dir,
          anim: this.player.anim,
          frame: this.player.anim === "walk" ? this.player.animFrame : 0,
          animFrame: this.player.animFrame,
          walkPhase: Math.round(this.player.walkPhase * 1e3) / 1e3,
          lastMoveDir: this.player.lastMoveDir,
          bobPx: this.player.bobPx,
          cloakSway: Math.round(this.player.cloakSway * 100) / 100,
          lanternSway: Math.round(this.player.lanternSway * 100) / 100,
          cloakLagX: Math.round(this.player.cloakLagX * 100) / 100,
          cloakLagY: Math.round(this.player.cloakLagY * 100) / 100,
          lanternLagX: Math.round(this.player.lanternLagX * 100) / 100,
          lanternLagY: Math.round(this.player.lanternLagY * 100) / 100,
          settleTime: Math.round(this.player.settleTime * 1e3) / 1e3,
          lastSprite: this.renderer.lastPlayerSprite ? { ...this.renderer.lastPlayerSprite } : null,
          lastMonsterSprite: this.renderer.lastMonsterSprite ? { ...this.renderer.lastMonsterSprite } : null
        },
        audio: this.audio.debugInfo(),
        camera: {
          x: Math.round(this.renderer.camera.x * 10) / 10,
          y: Math.round(this.renderer.camera.y * 10) / 10
        },
        doorCutscene: this.doorCutsceneInfo(),
        clues: { ...st.clues },
        keys: { ...st.keys },
        filterOff: st.chapter === 2 && st.ch2.filterRemaining > 0,
        filterRemaining: st.chapter === 2 ? Math.round(st.ch2.filterRemaining * 1e3) / 1e3 : 0,
        ch2: { ...st.ch2, leverStates: [...st.ch2.leverStates] },
        ch2Area: this.ch2Area,
        ch2AreaLabel: ch2AreaLabel(this.ch2Area),
        filterFxActive: this.renderer.filterFxActive,
        hintOverlayRemoved: true,
        phantomActive: this.renderer.ch2PhantomActive,
        chapter2: { loaded: !!this.ch2Data, error: this.ch2DataError },
        opening: this.openingInfo(),
        levers: [...st.levers],
        leverPuzzleSolved: st.leverPuzzleSolved,
        checkpointRecorded: st.checkpointRecorded,
        chaseTriggered: st.chaseTriggered,
        chaseEvaded: st.chaseEvaded,
        caughtCount: st.caughtCount,
        hideSuccesses: st.hideSuccesses,
        martaStage: st.martaStage,
        martaTalkCount: st.martaTalkCount,
        appearance: { ...st.appearance },
        cloakStage: st.cloakStage,
        spoilerMode: this.devSpoilers,
        running: this.player.running,
        playerSpeed: Math.round(this.player.speedNow * 10) / 10,
        interactMarkers: this.interactMarkers.map((m) => ({ x: m.x, y: m.y, strength: Math.round(m.strength * 100) / 100 })),
        hintWallLit: this.renderer.hintWallLit,
        monsterEyesVisible: this.renderer.monsterEyesVisible,
        endingHookArmed: st.endingHookArmed,
        puddleSeen: st.puddleSeen,
        hintsRead: { ...st.hintsRead },
        wallHintRevealed: st.wallHintRevealed,
        npcs: { ...st.npcs },
        traces: { ...st.traces },
        scares: { ...st.scares },
        ch1LedgerChoice: st.ch1LedgerChoice ?? null,
        shadowDepth: shadowDepthOf(st),
        recordedClues: recordedCluesOf(st),
        ch1TenthLine: st.ch1TenthLine ?? null,
        guardMismatch: guardMismatchRecorded(st),
        noticeRecordHintShown: this.noticeRecordHintShown,
        ch2ReversedClues: st.chapter === 2 ? reversedCluesOf(st) : [],
        ch2ConfirmedClues: st.chapter === 2 ? confirmedCluesOf(st) : [],
        lastCh2Pull: this.lastCh2Pull ? { ...this.lastCh2Pull } : null,
        hold: this.hold ? {
          id: this.hold.id,
          code: this.hold.code,
          t: Math.round(this.hold.t * 1e3) / 1e3,
          dur: this.hold.dur,
          progress: Math.round(Math.min(1, this.hold.t / this.hold.dur) * 1e3) / 1e3,
          done: this.hold.done
        } : null,
        interactRecordable: !!(this.currentInteract && this.currentInteract.kind === "point" && this.isRecordablePoint(this.currentInteract.id)),
        playerShake: Math.round(this.headShakeAmp * 1e3) / 1e3,
        recordFx: this.recordFx ? { t: Math.round(this.recordFx.t * 1e3) / 1e3, dur: this.recordFx.dur, lampOut: Math.round(this.recordLampOut * 100) / 100, gateShadow: Math.round(this.recordGateShadow * 100) / 100 } : null,
        recordStampFx: this.recordStampFx ? { t: Math.round(this.recordStampFx.t * 1e3) / 1e3, dur: this.recordStampFx.dur } : null,
        recordInkFx: this.recordInkFx ? { kind: this.recordInkFx.kind, t: Math.round(this.recordInkFx.t * 1e3) / 1e3, dur: this.recordInkFx.dur } : null,
        recordHitstop: Math.round(this.recordHitstop * 1e3) / 1e3,
        caughtGrace: this.caughtGrace ? { active: true, t: Math.round(this.caughtGrace.t * 1e3) / 1e3, dur: this.caughtGrace.dur } : null,
        ch2ScratchAfterglow: Math.round(this.ch2ScratchAfterglow * 100) / 100,
        ch2ScratchAlphaApplied: Math.round(this.renderer.ch2ScratchAlphaApplied * 100) / 100,
        gatePlayerInside: this.renderer.gatePlayerInside,
        ropePan: this.ropePan ? { t: Math.round(this.ropePan.t * 1e3) / 1e3, dur: this.ropePan.dur } : null,
        cameraPanY: Math.round(this.renderer.cameraPanY * 10) / 10,
        hudAlpha: Math.round(this.hudFade * 100) / 100,
        compactMobile: this.isTouchUi() && this.stageScale < 3,
        filterSubtitle: this.filterSubtitle ? {
          active: true,
          index: this.filterSubtitle.index,
          count: this.filterSubtitle.lines.length,
          line: this.filterSubtitle.lines[this.filterSubtitle.index] ?? "",
          lines: [...this.filterSubtitle.lines],
          t: Math.round(this.filterSubtitle.t * 1e3) / 1e3,
          lineDur: this.filterSubtitle.lineDur
        } : null,
        ch2HatShadow: this.ch2HatShadow ? { active: this.renderer.ch2HatShadowActive, alpha: Math.round(this.ch2HatShadowAlpha * 100) / 100 } : null,
        tenthLineBells: { plan: this.tenthLineBellPlan, played: this.tenthLineBellsPlayed },
        puddleReflection: {
          ...this.renderer.puddleReflectionInfo,
          lagDelay: this.renderer.puddleLagDelay,
          active: this.renderer.puddleReflectionInfo.active
        },
        ch2LedgerEchoCount: this.ch2LedgerEchoCount,
        scare: { active: this.scare.active, t: Math.round(this.scare.t * 100) / 100, dur: this.scare.dur },
        dialogue: {
          active: d.active,
          nodeId: d.active ? d.nodeId : null,
          speaker: d.active ? d.node?.speaker ?? null : null,
          lineIndex: d.lineIndex,
          linesCount: d.resolvedLines.length,
          lineComplete: d.isLineComplete,
          waitingChoice: d.waitingChoice,
          options: d.resolvedOptions.map((o) => o.label),
          choiceIndex: this.choiceIndex,
          visibleText: d.active ? d.visibleText : "",
          currentLine: d.active ? d.currentLine : "",
          lines: d.active ? [...d.resolvedLines] : [],
          reversedLineIndices: d.active ? [...d.resolvedReversedLineIndices] : [],
          martaStage: d.active ? d.node?.martaStage ?? null : null
        },
        interact: this.currentInteract ? { ...this.currentInteract } : null,
        monster: this.monster.debugSnapshot(),
        peers: [],
        net: { mode: "single", status: "single", live: false, ws: 0 },
        settlement: this.settlement ? { ...this.settlement } : null,
        toasts: this.toasts.map((t) => t.text)
      };
    }
  };
  function boot() {
    try {
      new OrdelGame();
    } catch (err) {
      const el = document.getElementById("stage");
      if (el) {
        el.innerHTML = `<pre style="color:#e8a64a;padding:16px;font:14px monospace;white-space:pre-wrap">\uC624\uB974\uB378 \uBD80\uD2B8 \uC2E4\uD328
${String(err)}</pre>`;
      }
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
