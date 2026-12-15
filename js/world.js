// ============ 世界環境:天空、燈光、雪地、鐵軌、街景、Snow ============
const World = {
  scene: null,
  chunks: [],        // 可回收街景區塊
  chunkLen: 80,
  chunkCount: 6,
  ties: null,        // 枕木 InstancedMesh
  tieData: [],
  tieSpacing: 2.4,
  tieRange: 460,
  snowPts: null,
  snowData: [],
  circleTex: null,
  auroras: [],

  build(scene) {
    this.scene = scene;
    this.circleTex = makeCircleSprite();

    // --- 天空(漸層球) ---
    const skyC = document.createElement('canvas');
    skyC.width = 32; skyC.height = 256;
    const sctx = skyC.getContext('2d');
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#7d74bd');
    grad.addColorStop(0.45, '#b3a4dd');
    grad.addColorStop(0.72, '#e3c9e0');
    grad.addColorStop(0.88, '#ffd9b0');
    grad.addColorStop(1, '#ffe9c9');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 32, 256);
    const skyTex = new THREE.CanvasTexture(skyC);
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(560, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(sky);

    // 落日光暈
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeCircleSprite('rgba(255,236,190,1)', 'rgba(255,200,120,0)'),
      transparent: true, opacity: 0.9, fog: false,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    sun.scale.set(130, 130, 1);
    sun.position.set(-160, 55, -480);
    sun.material.opacity = 0.55;
    scene.add(sun);

    // --- 霧與燈光 ---
    scene.fog = new THREE.Fog(0xd8c7e4, 60, 330);
    const hemi = new THREE.HemisphereLight(0xcfc4ef, 0xfff2ea, 0.55);
    scene.add(hemi);
    const sunLight = new THREE.DirectionalLight(0xffe0b8, 0.95);
    sunLight.position.set(-45, 65, -25);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.left = -45;
    sunLight.shadow.camera.right = 45;
    sunLight.shadow.camera.top = 40;
    sunLight.shadow.camera.bottom = -60;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 200;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);
    const fill = new THREE.DirectionalLight(0xa8b8ff, 0.18);
    fill.position.set(30, 40, 50);
    scene.add(fill);

    // --- 雪地地面 ---
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(700, 900),
      new THREE.MeshLambertMaterial({ color: PALETTE.snow })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.02, -300);
    ground.receiveShadow = true;
    scene.add(ground);

    // 軌道床
    const bed = new THREE.Mesh(
      new THREE.BoxGeometry(15, 0.3, 880),
      new THREE.MeshLambertMaterial({ color: 0xe4ddf2 })
    );
    bed.position.set(0, 0.13, -320);
    bed.receiveShadow = true;
    scene.add(bed);

    // 軌道兩側雪堤
    [-8.6, 8.6].forEach(x => {
      const berm = new THREE.Mesh(
        new THREE.BoxGeometry(2.4, 0.7, 880),
        new THREE.MeshLambertMaterial({ color: 0xfaf6ff })
      );
      berm.position.set(x, 0.3, -320);
      berm.receiveShadow = true;
      scene.add(berm);
    });

    // 鋼軌(均勻長條,靜態即可)
    const railGeo = new THREE.BoxGeometry(0.18, 0.22, 880);
    const railMat = new THREE.MeshPhongMaterial({ color: PALETTE.rail, shininess: 80 });
    for (const laneX of LANES) {
      for (const off of [-1.05, 1.05]) {
        const rail = new THREE.Mesh(railGeo, railMat);
        rail.position.set(laneX + off, 0.4, -320);
        scene.add(rail);
      }
    }

    // 枕木(實例化,隨世界移動產生速度感)
    const tieCount = Math.floor(this.tieRange / this.tieSpacing);
    this.ties = new THREE.InstancedMesh(
      new THREE.BoxGeometry(3.0, 0.16, 0.85),
      new THREE.MeshLambertMaterial({ color: PALETTE.tie }),
      tieCount * 3
    );
    this.ties.receiveShadow = true;
    let ti = 0;
    for (const laneX of LANES) {
      for (let i = 0; i < tieCount; i++) {
        this.tieData.push({ x: laneX, z: -this.tieRange + 60 + i * this.tieSpacing });
        ti++;
      }
    }
    this._tieMat4 = new THREE.Matrix4();
    scene.add(this.ties);
    this._updateTies(0);

    // --- 街景區塊池 ---
    for (let i = 0; i < this.chunkCount; i++) {
      const chunk = this.makeChunk();
      chunk.position.z = 40 - i * this.chunkLen;
      this.chunks.push(chunk);
      scene.add(chunk);
    }

    // --- 遠方天際線(靜態背景) ---
    scene.add(this.makeSkyline());

    // --- 遠方視差山脈(緩慢移動,製造深度) ---
    this.skylineFar = this.makeParallaxSkyline();
    scene.add(this.skylineFar);

    // --- 極光(天空光帶) ---
    this.makeAurora(scene);

    // --- 飄雪粒子 ---
    this.makeSnow(scene);
  },

  // 單棟建築(帶雪頂與發光窗)
  makeBuilding(w, h, d, color, faceDir) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color })
    );
    body.position.y = h / 2;
    g.add(body);
    // 屋頂積雪(多層次+厚度變化+邊緣雪堆)
    const roofBase = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.5, d + 0.5),
      new THREE.MeshLambertMaterial({ color: PALETTE.roofSnow })
    );
    roofBase.position.y = h + 0.22;
    g.add(roofBase);
    // 上層積雪(較薄、隨機大小與偏移,製造堆疊感)
    const roofTop = new THREE.Mesh(
      new THREE.BoxGeometry(w * rand(0.55, 0.85), rand(0.3, 0.65), d * rand(0.55, 0.85)),
      new THREE.MeshLambertMaterial({ color: 0xffffff })
    );
    roofTop.position.set(rand(-w * 0.1, w * 0.1), h + 0.55, rand(-d * 0.1, d * 0.1));
    g.add(roofTop);
    // 四角雪堆(壓扁的球,模擬積雪堆積)
    for (const [cx, cz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const drift = new THREE.Mesh(
        new THREE.SphereGeometry(rand(0.4, 0.7), 8, 6),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      drift.position.set(cx * (w / 2 + 0.15), h + 0.28, cz * (d / 2 + 0.15));
      drift.scale.y = 0.5;
      g.add(drift);
    }
    // 窗(發光面片)
    const litMat = new THREE.MeshBasicMaterial({ color: PALETTE.windowLit });
    const darkMat = new THREE.MeshBasicMaterial({ color: PALETTE.windowDark });
    const winGeo = new THREE.PlaneGeometry(0.9, 1.3);
    const floors = Math.max(1, Math.floor(h / 2.6));
    const cols = Math.max(1, Math.floor(w / 2.2));
    for (let f = 0; f < floors; f++) {
      for (let c = 0; c < cols; c++) {
        const lit = Math.random() < 0.6;
        const win = new THREE.Mesh(winGeo, lit ? litMat : darkMat);
        win.position.set(
          -w / 2 + (c + 0.5) * (w / cols),
          1.6 + f * 2.6,
          faceDir * (d / 2 + 0.03)
        );
        if (faceDir < 0) win.rotation.y = Math.PI;
        g.add(win);
      }
    }
    // 底層門拱
    if (Math.random() < 0.7) {
      const door = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 2.2),
        new THREE.MeshBasicMaterial({ color: 0x6b4a3a })
      );
      door.position.set(0, 1.1, faceDir * (d / 2 + 0.04));
      if (faceDir < 0) door.rotation.y = Math.PI;
      g.add(door);
    }
    // 節日燈飾(屋頂前緣彩燈,隨機出現)
    if (Math.random() < 0.5) {
      const lights = this.makeStringLights(w, h, d);
      if (faceDir < 0) lights.rotation.y = Math.PI;
      g.add(lights);
    }
    return g;
  },

  // 教堂(高聳尖頂+十字架+圓花窗)
  makeChurch() {
    const g = new THREE.Group();
    const w = rand(8, 10), h = rand(9, 12), d = rand(9, 11);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshLambertMaterial({ color: 0xd8cfe8 })
    );
    body.position.y = h / 2;
    body.castShadow = true;
    g.add(body);
    // 斜屋頂(四角金字塔)
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(w * 0.78, h * 0.55, 4),
      new THREE.MeshLambertMaterial({ color: 0x7a6fa8 })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = h + h * 0.27;
    g.add(roof);
    // 屋頂積雪
    const roofSnow = new THREE.Mesh(
      new THREE.ConeGeometry(w * 0.62, h * 0.4, 4),
      new THREE.MeshLambertMaterial({ color: 0xffffff })
    );
    roofSnow.rotation.y = Math.PI / 4;
    roofSnow.position.y = h + h * 0.42;
    g.add(roofSnow);
    // 前側鐘樓塔
    const towerW = w * 0.42;
    const tower = new THREE.Mesh(
      new THREE.BoxGeometry(towerW, h * 1.5, towerW),
      new THREE.MeshLambertMaterial({ color: 0xcfc4e2 })
    );
    tower.position.set(0, h * 0.75, d / 2 - towerW / 2 + 0.5);
    tower.castShadow = true;
    g.add(tower);
    // 塔尖頂
    const spire = new THREE.Mesh(
      new THREE.ConeGeometry(towerW * 0.75, h * 0.7, 4),
      new THREE.MeshLambertMaterial({ color: 0x5f5490 })
    );
    spire.rotation.y = Math.PI / 4;
    spire.position.set(0, h * 1.5 + h * 0.35, d / 2 - towerW / 2 + 0.5);
    g.add(spire);
    // 十字架
    const crossMat = new THREE.MeshLambertMaterial({ color: 0xffd27a });
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.4, 0.16), crossMat);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.16, 0.16), crossMat);
    const crossY = h * 1.5 + h * 0.7 + 0.9;
    crossV.position.set(0, crossY, d / 2 - towerW / 2 + 0.5);
    crossH.position.set(0, crossY + 0.2, d / 2 - towerW / 2 + 0.5);
    g.add(crossV, crossH);
    // 圓花窗(玫瑰窗)
    const rose = new THREE.Mesh(
      new THREE.CircleGeometry(1.3, 20),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0 })
    );
    rose.position.set(0, h * 0.72, d / 2 + 0.06);
    g.add(rose);
    const roseRing = new THREE.Mesh(
      new THREE.RingGeometry(1.3, 1.55, 20),
      new THREE.MeshLambertMaterial({ color: 0x8a7fb5 })
    );
    roseRing.position.set(0, h * 0.72, d / 2 + 0.07);
    g.add(roseRing);
    // 拱門(長條+半圓頂)
    const door = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 2.6),
      new THREE.MeshBasicMaterial({ color: 0x5f4636 })
    );
    door.position.set(0, 1.3, d / 2 + 0.05);
    g.add(door);
    const doorTop = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 16, 0, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x5f4636 })
    );
    doorTop.position.set(0, 2.6, d / 2 + 0.05);
    g.add(doorTop);
    // 側面高窗(發光)
    const winMat = new THREE.MeshBasicMaterial({ color: PALETTE.windowLit });
    for (let i = 0; i < 3; i++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.2), winMat);
      win.position.set(-w / 2 - 0.03, h * 0.55, -d / 2 + (i + 0.5) * (d / 3));
      win.rotation.y = -Math.PI / 2;
      g.add(win);
      const win2 = win.clone();
      win2.position.x = w / 2 + 0.03;
      win2.rotation.y = Math.PI / 2;
      g.add(win2);
    }
    return g;
  },

  // 鐘塔(細高塔+頂部鐘+四角尖)
  makeBellTower() {
    const g = new THREE.Group();
    const w = rand(4, 5.5), h = rand(14, 20);
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, w),
      new THREE.MeshLambertMaterial({ color: 0xc9bede })
    );
    body.position.y = h / 2;
    body.castShadow = true;
    g.add(body);
    // 層間裝飾線腳
    for (let i = 1; i < 4; i++) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.3, 0.3, w + 0.3),
        new THREE.MeshLambertMaterial({ color: 0xa99cc9 })
      );
      band.position.y = (h / 4) * i;
      g.add(band);
    }
    // 頂層鐘室(四邊拱形開口)
    const belfry = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.6, 2.6, w + 0.6),
      new THREE.MeshLambertMaterial({ color: 0xbcb0d6 })
    );
    belfry.position.y = h + 1.3;
    g.add(belfry);
    // 拱形開口(四面)
    const openMat = new THREE.MeshBasicMaterial({ color: 0x3a3352 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const open = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.55, 1.8), openMat);
      open.position.set(Math.sin(a) * (w / 2 + 0.32), h + 1.3, Math.cos(a) * (w / 2 + 0.32));
      open.rotation.y = a;
      g.add(open);
    }
    // 鐘
    const bell = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 1.1, 10),
      new THREE.MeshLambertMaterial({ color: 0xd9a53f })
    );
    bell.position.y = h + 1.1;
    g.add(bell);
    // 四角尖頂(金字塔)
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(w * 0.85, w * 1.1, 4),
      new THREE.MeshLambertMaterial({ color: 0x6a5f95 })
    );
    cap.rotation.y = Math.PI / 4;
    cap.position.y = h + 2.6 + w * 0.55;
    g.add(cap);
    // 積雪
    const snowCap = new THREE.Mesh(
      new THREE.ConeGeometry(w * 0.6, w * 0.7, 4),
      new THREE.MeshLambertMaterial({ color: 0xffffff })
    );
    snowCap.rotation.y = Math.PI / 4;
    snowCap.position.y = h + 2.6 + w * 0.85;
    g.add(snowCap);
    // 頂端小球
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0xffd27a })
    );
    orb.position.y = h + 2.6 + w * 1.1 + 0.3;
    g.add(orb);
    return g;
  },

  // 商店街(一排相連矮樓+遮雨棚+彩色招牌)
  makeShopRow() {
    const g = new THREE.Group();
    const shops = randInt(3, 4);
    const shopW = rand(4.5, 6), shopH = rand(4.5, 6.5), shopD = rand(6, 8);
    const awningColors = [0xd7262c, 0x2a7ad9, 0x2aa76a, 0xff8c1a, 0x7a3ad9];
    let x = 0;
    for (let i = 0; i < shops; i++) {
      const h = shopH + rand(-0.6, 0.8);
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(shopW, h, shopD),
        new THREE.MeshLambertMaterial({ color: pick(PALETTE.buildingColors) })
      );
      body.position.set(x, h / 2, 0);
      body.castShadow = true;
      g.add(body);
      // Snow roof
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(shopW + 0.4, 0.45, shopD + 0.4),
        new THREE.MeshLambertMaterial({ color: PALETTE.roofSnow })
      );
      roof.position.set(x, h + 0.2, 0);
      g.add(roof);
      // 遮雨棚(斜板)
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(shopW * 0.9, 0.12, 1.6),
        new THREE.MeshLambertMaterial({ color: pick(awningColors) })
      );
      awning.position.set(x, h * 0.62, shopD / 2 + 0.7);
      awning.rotation.x = -0.5;
      g.add(awning);
      // 大 Show window
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(shopW * 0.75, h * 0.4),
        new THREE.MeshBasicMaterial({ color: PALETTE.windowLit })
      );
      win.position.set(x, h * 0.38, shopD / 2 + 0.04);
      g.add(win);
      // 招牌
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(shopW * 0.7, 0.8, 0.15),
        new THREE.MeshLambertMaterial({ color: pick(awningColors) })
      );
      sign.position.set(x, h * 0.78, shopD / 2 + 0.1);
      g.add(sign);
      x += shopW + 0.15;
    }
    // 整排居中(把每個子物件往左移半個總寬,讓群組原點位於整排中心)
    const totalW = x - 0.15;
    g.children.forEach(ch => { ch.position.x -= totalW / 2; });
    return g;
  },

  // 雪松(一般,帶隨機變化:層數/色調/雪帽厚度)
  makePine(scale = 1, withLights = false) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.35, 1.2, 8),
      new THREE.MeshLambertMaterial({ color: 0x6b4a3a })
    );
    trunk.position.y = 0.6;
    g.add(trunk);
    // 樹針葉色調變化(深綠~藍綠)
    const greenTint = pick([0x2a6e4f, 0x1e5e44, 0x2f7a55, 0x256b52]);
    // 層數變化(2~4 層),每層半徑/高度隨機縮放
    const layerCount = randInt(2, 4);
    const layers = [];
    for (let i = 0; i < layerCount; i++) {
      const t = i / Math.max(1, layerCount - 1);
      layers.push([
        1.9 - t * 0.8 + rand(-0.1, 0.1),   // 半徑
        1.6 - t * 0.3 + rand(-0.1, 0.15),  // 高度
        1.0 + i * 1.0,                      // y
      ]);
    }
    for (const [r, h, y] of layers) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 9),
        new THREE.MeshLambertMaterial({ color: greenTint })
      );
      cone.position.y = y + h / 2 - 0.3;
      cone.castShadow = true;
      g.add(cone);
      //  Each layer snow cap(厚度隨機)
      const snowCap = new THREE.Mesh(
        new THREE.ConeGeometry(r * rand(0.7, 0.9), h * rand(0.4, 0.6), 9),
        new THREE.MeshLambertMaterial({ color: 0xffffff })
      );
      snowCap.position.y = y + h - 0.35;
      g.add(snowCap);
    }
    if (withLights) {
      const lightColors = [0xff5555, 0xffd27a, 0x7ad9ff, 0xff9de0];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const y = 1.6 + (i % 3) * 1.1;
        const rr = 1.5 - (i % 3) * 0.35;
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.12, 6, 6),
          new THREE.MeshBasicMaterial({ color: lightColors[i % 4] })
        );
        dot.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
        g.add(dot);
      }
      const star = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe27a })
      );
      star.position.y = 4.6;
      g.add(star);
    }
    g.scale.setScalar(scale);
    return g;
  },

  // 路燈(暖光,帶變化:高度/燈色/單雙燈臂)
  makeLamp() {
    const g = new THREE.Group();
    const poleH = rand(4.0, 5.4);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, poleH, 8),
      new THREE.MeshLambertMaterial({ color: 0x3a3a4a })
    );
    pole.position.y = poleH / 2;
    g.add(pole);
    // 燈色變化(暖黃/冷白/節日紅綠)
    const orbColor = pick([0xffd9a0, 0xfff2d9, 0xff8a7a, 0x9dffb0]);
    const glowColor = pick([0xffc97a, 0xfff0c9, 0xff9a8a, 0x8affc0]);
    const doubleArm = Math.random() < 0.35;
    const topY = poleH + 0.1;
    const addOrb = (ox, oy) => {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 10),
        new THREE.MeshBasicMaterial({ color: orbColor })
      );
      orb.position.set(ox, oy, 0);
      g.add(orb);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.circleTex, color: glowColor, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      glow.scale.set(2.4, 2.4, 1);
      glow.position.set(ox, oy, 0);
      g.add(glow);
    };
    if (doubleArm) {
      // 雙燈臂(橫桿兩側各一盞)
      const arm = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.1, 0.1),
        new THREE.MeshLambertMaterial({ color: 0x3a3a4a })
      );
      arm.position.y = topY;
      g.add(arm);
      addOrb(-0.8, topY + 0.1);
      addOrb(0.8, topY + 0.1);
    } else {
      addOrb(0, topY);
    }
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.35, 8),
      new THREE.MeshLambertMaterial({ color: 0xffffff })
    );
    cap.position.y = topY + 0.45;
    g.add(cap);
    return g;
  },

  // 裝飾拱門(橫跨鐵軌,帶變化:半徑/主色/裝飾樣式)
  makeArch() {
    const g = new THREE.Group();
    const R = rand(8.5, 10.5);
    const arcColor = pick([0x2a6e4f, 0x8a2a2a, 0x8a6a2a, 0x2a4a7a]);
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(R, 0.45, 8, 24, Math.PI),
      new THREE.MeshLambertMaterial({ color: arcColor })
    );
    arc.position.y = 4.2;
    g.add(arc);
    // 裝飾樣式變化:紅球 / 彩色燈 / 金色蝴蝶結
    const deco = randInt(0, 2);
    const decoColors = [0xd7262c, 0xffd27a, 0x7ad9ff, 0xff9de0, 0x9dffb0];
    const nDeco = randInt(7, 10);
    for (let i = 0; i <= nDeco; i++) {
      const a = (i / nDeco) * Math.PI;
      const px = Math.cos(a) * R, py = 4.2 + Math.sin(a) * R;
      if (deco === 0) {
        // 紅球
        const berry = new THREE.Mesh(
          new THREE.SphereGeometry(0.3, 8, 8),
          new THREE.MeshLambertMaterial({ color: 0xd7262c })
        );
        berry.position.set(px, py, 0);
        g.add(berry);
      } else if (deco === 1) {
        // 彩色燈(發光)
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 6, 6),
          new THREE.MeshBasicMaterial({ color: decoColors[i % decoColors.length] })
        );
        dot.position.set(px, py, 0);
        g.add(dot);
      } else {
        // 金色蝴蝶結(兩個交叉小方塊)
        const bow = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.5, 0.2),
          new THREE.MeshLambertMaterial({ color: 0xffc93c })
        );
        bow.position.set(px, py, 0);
        bow.rotation.z = a;
        g.add(bow);
      }
    }
    // 頂部星星
    const star = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe27a })
    );
    star.position.y = 4.2 + R + 0.3;
    g.add(star);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.circleTex, color: 0xffe27a, transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(4, 4, 1);
    glow.position.y = 4.2 + R + 0.3;
    g.add(glow);
    return g;
  },

  // 禮物堆
  makeGiftPile() {
    const g = new THREE.Group();
    const colors = [0xd7262c, 0x2a7ad9, 0x7a3ad9, 0x2aa76a, 0xff8c1a];
    const n = randInt(2, 4);
    for (let i = 0; i < n; i++) {
      const s = rand(0.6, 1.2);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(s, s, s),
        new THREE.MeshLambertMaterial({ color: pick(colors) })
      );
      box.position.set(rand(-1, 1), s / 2, rand(-1, 1));
      box.rotation.y = rand(0, Math.PI);
      box.castShadow = true;
      g.add(box);
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(s + 0.04, s * 0.25, s * 0.25),
        new THREE.MeshLambertMaterial({ color: 0xffe27a })
      );
      ribbon.position.copy(box.position);
      ribbon.position.y = s * 0.75;
      ribbon.rotation.y = box.rotation.y;
      g.add(ribbon);
    }
    return g;
  },

  // 生成一個街景區塊
  makeChunk() {
    const g = new THREE.Group();
    const L = this.chunkLen;

    // 兩側建築(一般樓房 + 隨機教堂/鐘塔/商店街)
    for (const side of [-1, 1]) {
      const count = randInt(2, 3);
      for (let i = 0; i < count; i++) {
        const z = -L / 2 + (i + 0.5) * (L / count) + rand(-4, 4);
        const x = side * rand(15, 26);
        const r = Math.random();
        let b;
        if (r < 0.12) {
          // 教堂(正面朝向鐵軌)
          b = this.makeChurch();
          b.position.set(x, 0, z);
          b.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        } else if (r < 0.2) {
          // 鐘塔
          b = this.makeBellTower();
          b.position.set(x, 0, z);
        } else if (r < 0.3) {
          // 商店街(正面朝向鐵軌)
          b = this.makeShopRow();
          b.position.set(x, 0, z);
          b.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        } else {
          const w = rand(6, 11), h = rand(7, 18), d = rand(6, 10);
          b = this.makeBuilding(w, h, d, pick(PALETTE.buildingColors), -side);
          b.position.set(x, 0, z);
        }
        g.add(b);
      }
      // 樹
      const treeCount = randInt(1, 3);
      for (let i = 0; i < treeCount; i++) {
        const tree = this.makePine(rand(0.8, 1.5), Math.random() < 0.4);
        tree.position.set(side * rand(10.5, 14), 0, rand(-L / 2, L / 2));
        g.add(tree);
      }
      // 路燈
      const lamp = this.makeLamp();
      lamp.position.set(side * 9.6, 0, rand(-L / 2, L / 2));
      g.add(lamp);
      // 禮物堆
      if (Math.random() < 0.5) {
        const pile = this.makeGiftPile();
        pile.position.set(side * rand(11, 13), 0, rand(-L / 2, L / 2));
        g.add(pile);
      }
    }

    // 每塊可能有裝飾拱門
    if (Math.random() < 0.4) {
      const arch = this.makeArch();
      arch.position.z = rand(-L / 3, L / 3);
      g.add(arch);
    }
    return g;
  },

  // 遠方天際線+遠站拱門
  makeSkyline() {
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0x8a7fae });
    for (let i = 0; i < 14; i++) {
      const w = rand(18, 40), h = rand(25, 70);
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 12), mat);
      b.position.set(-160 + i * 25 + rand(-6, 6), h / 2, rand(-15, 15));
      g.add(b);
      const snowCap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 1, 1.2, 13),
        new THREE.MeshLambertMaterial({ color: 0xcfc6e6 })
      );
      snowCap.position.set(b.position.x, h + 0.5, b.position.z);
      g.add(snowCap);
    }
    // 遠端發光拱門(車站)
    const archWall = new THREE.Mesh(
      new THREE.BoxGeometry(36, 26, 8),
      new THREE.MeshLambertMaterial({ color: 0x9a8fc0 })
    );
    archWall.position.set(0, 13, -6);
    g.add(archWall);
    const opening = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 16),
      new THREE.MeshBasicMaterial({ color: 0xffb060 })
    );
    opening.position.set(0, 8, -1.8);
    g.add(opening);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.circleTex, color: 0xffb060, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(50, 50, 1);
    glow.position.set(0, 10, 2);
    g.add(glow);
    g.position.set(0, 0, -360);
    return g;
  },

  // 遠方視差山脈層(比天際線更遠、移動更慢,製造深度視差)
  makeParallaxSkyline() {
    const g = new THREE.Group();
    const mountainMat = new THREE.MeshLambertMaterial({ color: 0x6a5f95 });
    const snowMat = new THREE.MeshLambertMaterial({ color: 0xcfc6e6 });
    for (let i = 0; i < 12; i++) {
      const w = rand(30, 60), h = rand(35, 75);
      const m = new THREE.Mesh(new THREE.ConeGeometry(w, h, 5), mountainMat);
      m.position.set(-220 + i * 40 + rand(-10, 10), h / 2 - 5, rand(-20, 20));
      g.add(m);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(w * 0.5, h * 0.4, 5), snowMat);
      cap.position.set(m.position.x, h - 5, m.position.z);
      g.add(cap);
    }
    g.position.set(0, 0, -330);
    return g;
  },

  // 極光(天空中的緩慢流動光帶,加法混合)
  makeAurora(scene) {
    this.auroras = [];
    const colors = [0x59f2a8, 0x7ad9ff, 0xc78bff];
    for (let k = 0; k < 3; k++) {
      // 漸層光帶貼圖
      const c = document.createElement('canvas');
      c.width = 64; c.height = 128;
      const ctx = c.getContext('2d');
      const grad = ctx.createLinearGradient(0, 0, 0, 128);
      const col = new THREE.Color(colors[k]);
      const rgb = `${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)}`;
      grad.addColorStop(0, `rgba(${rgb},0)`);
      grad.addColorStop(0.35, `rgba(${rgb},0.55)`);
      grad.addColorStop(0.7, `rgba(${rgb},0.25)`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 128);
      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: 0.35, fog: false,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide,
      });
      const band = new THREE.Mesh(new THREE.PlaneGeometry(120, 90), mat);
      band.position.set(-90 + k * 90, 95 + k * 12, -420 - k * 20);
      band.rotation.z = rand(-0.15, 0.15);
      scene.add(band);
      this.auroras.push({ mesh: band, phase: rand(0, Math.PI * 2), baseOpacity: rand(0.25, 0.4) });
    }
  },

  // 節日燈飾:沿屋頂邊緣掛一圈小彩燈
  makeStringLights(w, h, d) {
    const g = new THREE.Group();
    const bulbGeo = new THREE.SphereGeometry(0.14, 6, 6);
    const palette = [0xff5a5a, 0xffd27a, 0x7ad9ff, 0x9dffb0, 0xff9de0];
    const n = randInt(8, 12);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      // 沿屋頂前緣(面向鐵軌側)分佈,帶下垂弧線
      const x = -w / 2 + t * w;
      const sag = Math.sin(t * Math.PI) * 0.5;
      const bulb = new THREE.Mesh(
        bulbGeo,
        new THREE.MeshBasicMaterial({ color: palette[i % palette.length] })
      );
      bulb.position.set(x, h + 0.1 - sag, d / 2 + 0.3);
      g.add(bulb);
    }
    return g;
  },

  // 飄雪(密度提高+雙頻飄落軌跡)
  makeSnow(scene) {
    const N = 2200;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const d = {
        x: rand(-45, 45),
        y: rand(0, 42),
        z: rand(-140, 15),
        vy: rand(1.8, 4.2),
        drift: rand(0.5, 1.5),
        phase: rand(0, Math.PI * 2),
        swayAmp: rand(0.4, 1.4),   // 大擺盪振幅
        swayFreq: rand(0.4, 1.2),  // 大擺盪頻率
        jitterFreq: rand(2.0, 4.5),// 小抖動頻率
        jitterAmp: rand(0.01, 0.04),
      };
      this.snowData.push(d);
      pos[i * 3] = d.x; pos[i * 3 + 1] = d.y; pos[i * 3 + 2] = d.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.34,
      map: this.circleTex,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      sizeAttenuation: true,
      color: 0xffffff,
    });
    this.snowPts = new THREE.Points(geo, mat);
    scene.add(this.snowPts);
  },

  _updateTies(speed) {
    const m = this._tieMat4;
    for (let i = 0; i < this.tieData.length; i++) {
      const t = this.tieData[i];
      t.z += speed;
      if (t.z > 40) t.z -= this.tieRange;
      m.makeTranslation(t.x, 0.32, t.z);
      this.ties.setMatrixAt(i, m);
    }
    this.ties.instanceMatrix.needsUpdate = true;
  },

  // speed: 本幀世界移動距離(+z)
  update(dist) {
    // 街景區塊回收
    for (const c of this.chunks) {
      c.position.z += dist;
      if (c.position.z > 40 + this.chunkLen / 2) {
        c.position.z -= this.chunkLen * this.chunkCount;
      }
    }
    this._updateTies(dist);

    // 視差:遠山以較慢速度移動(比街景慢),並循環回收
    if (this.skylineFar) {
      this.skylineFar.position.z += dist * 0.05;
      if (this.skylineFar.position.z > -270) this.skylineFar.position.z -= 130;
    }

    // 極光:緩慢呼吸(透明度脈動)+輕微擺動
    const t = performance.now() * 0.001;
    for (const a of this.auroras) {
      a.mesh.material.opacity = a.baseOpacity * (0.7 + 0.3 * Math.sin(t * 0.4 + a.phase));
      a.mesh.rotation.z += Math.sin(t * 0.15 + a.phase) * 0.0004;
      a.mesh.position.x += Math.sin(t * 0.1 + a.phase) * 0.01;
    }

    // 飄雪
    const pos = this.snowPts.geometry.attributes.position;
    const arr = pos.array;
    const time = performance.now() * 0.001;
    for (let i = 0; i < this.snowData.length; i++) {
      const d = this.snowData[i];
      const dt = dist > 0 ? Math.min(0.05, dist / 30) : 0.016;
      d.y -= d.vy * dt;
      d.z += dist * 0.6;
      // 雙頻飄落軌跡:大擺盪(隨時間緩慢擺動) + 小抖動(細碎飄移)
      d.x += Math.sin(time * d.swayFreq + d.phase) * d.swayAmp * dt
           + Math.sin(time * d.jitterFreq + d.phase * 1.7) * d.jitterAmp;
      if (d.y < 0) { d.y = 42; d.x = rand(-45, 45); }
      if (d.z > 15) { d.z = -140; d.x = rand(-45, 45); }
      arr[i * 3] = d.x; arr[i * 3 + 1] = d.y; arr[i * 3 + 2] = d.z;
    }
    pos.needsUpdate = true;
  },
};