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
    // 雪頂
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.5, 0.55, d + 0.5),
      new THREE.MeshLambertMaterial({ color: PALETTE.roofSnow })
    );
    roof.position.y = h + 0.25;
    g.add(roof);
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
    return g;
  },

  // 雪松(一般)
  makePine(scale = 1, withLights = false) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.35, 1.2, 8),
      new THREE.MeshLambertMaterial({ color: 0x6b4a3a })
    );
    trunk.position.y = 0.6;
    g.add(trunk);
    const layers = [
      [1.9, 1.6, 1.4], [1.5, 1.4, 2.6], [1.1, 1.2, 3.6],
    ];
    for (const [r, h, y] of layers) {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 9),
        new THREE.MeshLambertMaterial({ color: 0x2a6e4f })
      );
      cone.position.y = y + h / 2 - 0.3;
      cone.castShadow = true;
      g.add(cone);
      //  Each layer snow cap
      const snowCap = new THREE.Mesh(
        new THREE.ConeGeometry(r * 0.82, h * 0.5, 9),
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

  // 路燈(暖光)
  makeLamp() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.12, 4.6, 8),
      new THREE.MeshLambertMaterial({ color: 0x3a3a4a })
    );
    pole.position.y = 2.3;
    g.add(pole);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0 })
    );
    orb.position.y = 4.7;
    g.add(orb);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.circleTex, color: 0xffc97a, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(2.4, 2.4, 1);
    glow.position.y = 4.7;
    g.add(glow);
    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.35, 8),
      new THREE.MeshLambertMaterial({ color: 0xffffff })
    );
    cap.position.y = 5.05;
    g.add(cap);
    return g;
  },

  // 裝飾拱門(橫跨鐵軌,花環+星星)
  makeArch() {
    const g = new THREE.Group();
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(9.5, 0.45, 8, 24, Math.PI),
      new THREE.MeshLambertMaterial({ color: 0x2a6e4f })
    );
    arc.position.y = 4.2;
    g.add(arc);
    // 紅色裝飾球
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * Math.PI;
      const berry = new THREE.Mesh(
        new THREE.SphereGeometry(0.3, 8, 8),
        new THREE.MeshLambertMaterial({ color: 0xd7262c })
      );
      berry.position.set(Math.cos(a) * 9.5, 4.2 + Math.sin(a) * 9.5, 0);
      g.add(berry);
    }
    // 頂部星星
    const star = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe27a })
    );
    star.position.y = 14;
    g.add(star);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.circleTex, color: 0xffe27a, transparent: true, opacity: 0.6,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(4, 4, 1);
    glow.position.y = 14;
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

    // 兩側建築
    for (const side of [-1, 1]) {
      const count = randInt(2, 3);
      for (let i = 0; i < count; i++) {
        const w = rand(6, 11), h = rand(7, 18), d = rand(6, 10);
        const b = this.makeBuilding(w, h, d, pick(PALETTE.buildingColors), -side);
        b.position.set(side * rand(15, 26), 0, -L / 2 + (i + 0.5) * (L / count) + rand(-4, 4));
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

  // 飄雪
  makeSnow(scene) {
    const N = 1400;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const d = {
        x: rand(-45, 45),
        y: rand(0, 42),
        z: rand(-140, 15),
        vy: rand(1.8, 4.2),
        drift: rand(0.5, 1.5),
        phase: rand(0, Math.PI * 2),
      };
      this.snowData.push(d);
      pos[i * 3] = d.x; pos[i * 3 + 1] = d.y; pos[i * 3 + 2] = d.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.38,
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

    // 飄雪
    const pos = this.snowPts.geometry.attributes.position;
    const arr = pos.array;
    const time = performance.now() * 0.001;
    for (let i = 0; i < this.snowData.length; i++) {
      const d = this.snowData[i];
      d.y -= d.vy * (dist > 0 ? Math.min(0.05, dist / 30) : 0.016);
      d.z += dist * 0.6;
      d.x += Math.sin(time * d.drift + d.phase) * 0.02;
      if (d.y < 0) { d.y = 42; d.x = rand(-45, 45); }
      if (d.z > 15) { d.z = -140; d.x = rand(-45, 45); }
      arr[i * 3] = d.x; arr[i * 3 + 1] = d.y; arr[i * 3 + 2] = d.z;
    }
    pos.needsUpdate = true;
  },
};