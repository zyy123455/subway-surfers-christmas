// ============ 障礙物(地鐵跑酷經典障礙 × 聖誕版本) ============
// 類型:
//  HURDLE   拐杖糖跨欄         → 跳過
//  GIFTS    禮物箱堆           → 跳過
//  GATE     花環橫桿門         → Roll 滾過去( Subway Surfers 的高欄杆)
//  TRAIN    聖誕列車           → 閃避或跳上火車車頂
//  FLAT     裝載禮物的低平板車 → 可直接跳上車頂
//  RAMP     雪坡               → 衝上去飛上火車
//  SNOWMAN  雪人               → 換道閃避
//  LIGHT    紅綠燈/路燈        → 換道閃避
//  CRATE    高禮物箱+斜坡      → 箱頂太高跳不上去,必須沿斜坡跑上箱頂
//  BARRICADE 條紋圍欄(SS木柵)  → 跳過
//  PYLON    拐杖糖交通錐       → 跳過
//  PILE     木箱堆(SS block pile)→ 換道閃避
//  SIGN     歪掉的路牌(SS bent sign)→ 換道閃避

const LANES = [-4.2, 0, 4.2];

const Obstacles = {
  candyTex: null,

  // 障礙物統一放大倍率(讓玩家更清楚看見障礙物)
  SCALE: 1.28,

  init() {
    this.candyTex = makeCandyTexture();
  },

  // 將障礙物整體放大:模型 scale + 所有碰撞/支撐尺寸同步放大
  scaleUp(ob) {
    const S = this.SCALE;
    ob.group.scale.setScalar(S);
    for (const k of ['halfLen', 'halfW', 'rampL', 'crateLen', 'rampH', 'roofY', 'clearY']) {
      if (typeof ob[k] === 'number') ob[k] *= S;
    }
    return ob;
  },

  candyMat(repX = 1, repY = 1) {
    const tex = this.candyTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(repX, repY);
    return new THREE.MeshPhongMaterial({ map: tex });
  },

  // --- 拐杖糖跨欄(低,跳過) ---
  makeHurdle() {
    const g = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(0.09, 0.09, 1.05, 8);
    for (const x of [-1.25, 1.25]) {
      const post = new THREE.Mesh(postGeo, this.candyMat(1, 2));
      post.position.set(x, 0.52, 0);
      g.add(post);
    }
    // 橫桿(拐杖糖條紋)
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.7, 8), this.candyMat(3, 1));
    bar.rotation.z = Math.PI / 2;
    bar.position.y = 0.92;
    g.add(bar);
    const bar2 = bar.clone();
    bar2.position.y = 0.55;
    g.add(bar2);
    // 頂端 Snow
    const snow = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.1, 0.24),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    snow.position.y = 1.05;
    g.add(snow);
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return { group: g, type: 'HURDLE', halfLen: 0.4, halfW: 1.45, pass: 'jump', clearY: 1.0 };
  },

  // --- 禮物箱堆(低,跳過) ---
  makeGifts() {
    const g = new THREE.Group();
    const colors = [0xd7262c, 0x2a7ad9, 0x7a3ad9, 0x2aa76a];
    const sizes = [[1.1, 0.7, 0.9], [0.85, 0.55, 0.75], [0.6, 0.4, 0.55]];
    let y = 0;
    for (let i = 0; i < 3; i++) {
      const [w, h, d] = sizes[i];
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
        new THREE.MeshPhongMaterial({ color: colors[i % colors.length] }));
      box.position.y = y + h / 2;
      box.rotation.y = rand(-0.2, 0.2);
      box.castShadow = true;
      g.add(box);
      const ribbonMat = new THREE.MeshPhongMaterial({ color: 0xffe27a });
      const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.03, h + 0.03, 0.14), ribbonMat);
      r1.position.copy(box.position); r1.rotation.y = box.rotation.y;
      g.add(r1);
      const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, h + 0.03, d + 0.03), ribbonMat);
      r2.position.copy(box.position); r2.rotation.y = box.rotation.y;
      g.add(r2);
      y += h;
    }
    const snow = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.57),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    snow.position.y = y + 0.05;
    g.add(snow);
    return { group: g, type: 'GIFTS', halfLen: 0.6, halfW: 0.75, pass: 'jump', clearY: 1.6 };
  },

  // --- 花環橫桿門(高,要 Roll) ---
  makeGate() {
    const g = new THREE.Group();
    const postGeo = new THREE.CylinderGeometry(0.12, 0.12, 3.1, 8);
    for (const x of [-1.5, 1.5]) {
      const post = new THREE.Mesh(postGeo, this.candyMat(1, 3));
      post.position.set(x, 1.55, 0);
      g.add(post);
    }
    // 橫桿(底緣 y≈1.6,必須滾過)
    const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.5, 0.5),
      new THREE.MeshPhongMaterial({ color: 0xd7262c }));
    bar.position.y = 1.95;
    bar.castShadow = true;
    g.add(bar);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.24, 0.18, 0.52),
      new THREE.MeshPhongMaterial({ color: 0xffffff }));
    stripe.position.y = 1.95;
    g.add(stripe);
    // 花環
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 8, 16),
      new THREE.MeshLambertMaterial({ color: 0x1e7a3c }));
    wreath.position.set(0, 2.55, 0);
    g.add(wreath);
    const bow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshPhongMaterial({ color: 0xd7262c }));
    bow.position.set(0, 2.15, 0.1);
    g.add(bow);
    //  hangs
    for (const x of [-0.9, 0.9]) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8),
        new THREE.MeshPhongMaterial({ color: 0xffc93c }));
      ball.position.set(x, 1.55, 0);
      g.add(ball);
      const str = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2),
        new THREE.MeshBasicMaterial({ color: 0x888888 }));
      str.position.set(x, 1.72, 0);
      g.add(str);
    }
    return { group: g, type: 'GATE', halfLen: 0.4, halfW: 1.7, pass: 'roll' };
  },

  // --- 聖誕列車(高,閃避或站車頂) ---
  // moving=true:迎面而來的動態火車(只閃避);moving=false:固定火車,前端附斜坡可跑上車頂
  makeTrain(moving = false) {
    const g = new THREE.Group();
    const W = 3.3, H = 3.1;
    const roofY = H + 0.68;
    // 一節車廂外殼:車身+雪白車頂+側窗+花環+車頂禮物,中心位於 zc、車長 cl
    const buildCar = (zc, cl) => {
      const body = new THREE.Mesh(new THREE.BoxGeometry(W, H, cl),
        new THREE.MeshPhongMaterial({ color: 0xc2262c }));
      body.position.set(0, H / 2 + 0.35, zc);
      body.castShadow = true;
      g.add(body);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(W + 0.25, 0.35, cl + 0.2),
        new THREE.MeshLambertMaterial({ color: 0xffffff }));
      roof.position.set(0, H + 0.5, zc);
      roof.receiveShadow = true;
      g.add(roof);
      // 側面發光車窗
      const winMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0 });
      const winCount = Math.floor(cl / 2.4);
      for (let i = 0; i < winCount; i++) {
        for (const sx of [-1, 1]) {
          const win = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.9), winMat);
          win.position.set(sx * (W / 2 + 0.02), H - 0.7, zc - cl / 2 + 1.5 + i * 2.4);
          win.rotation.y = sx * Math.PI / 2;
          g.add(win);
        }
      }
      // 側面花環+紅球裝飾
      for (let i = 0; i < Math.floor(cl / 5); i++) {
        const z = zc - cl / 2 + 2.5 + i * 5;
        for (const sx of [-1, 1]) {
          const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.1, 6, 12),
            new THREE.MeshLambertMaterial({ color: 0x1e7a3c }));
          wreath.position.set(sx * (W / 2 + 0.06), 1.4, z);
          wreath.rotation.y = Math.PI / 2;
          g.add(wreath);
        }
      }
      // 車頂禮物(裝飾)
      const giftColors = [0x2a7ad9, 0x7a3ad9, 0x2aa76a, 0xff8c1a];
      for (let i = 0; i < Math.floor(cl / 4); i++) {
        const s = rand(0.5, 0.8);
        const gift = new THREE.Mesh(new THREE.BoxGeometry(s, s, s),
          new THREE.MeshPhongMaterial({ color: pick(giftColors) }));
        gift.position.set(rand(-0.8, 0.8), H + 0.85, zc - cl / 2 + 2 + i * 4);
        gift.rotation.y = rand(0, Math.PI);
        g.add(gift);
      }
    };
    // 車廂連接器(深色小方塊,讓多節車廂看起來相連)
    const addCoupler = (z) => {
      const c = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, 0.5, 0.6),
        new THREE.MeshLambertMaterial({ color: 0x3a3a45 }));
      c.position.set(0, 0.7, z);
      g.add(c);
    };

    // ===== 動態火車:單一車廂 =====
    if (moving) {
      const len = rand(14, 18);
      buildCar(0, len);
      // 車頭(白臉+糖果bars)位於 -z 端
      const face = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, H - 0.6, 0.3),
        new THREE.MeshPhongMaterial({ color: 0xf5f0fb }));
      face.position.set(0, H / 2 + 0.35, -len / 2 - 0.1);
      g.add(face);
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.7, 0.25), this.candyMat(4, 1));
      bumper.position.set(0, 0.7, -len / 2 - 0.15);
      g.add(bumper);
      const headlight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe9a0 }));
      headlight.position.set(0, H - 0.3, -len / 2 - 0.2);
      g.add(headlight);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeCircleSprite('rgba(255,233,160,0.9)', 'rgba(255,200,100,0)'),
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      glow.scale.set(2.5, 2.5, 1);
      glow.position.copy(headlight.position);
      g.add(glow);

      // ===== 動態火車:車頂警示燈(閃爍)+ 前輪Smoke sprite =====
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff5533 });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), beaconMat);
      beacon.position.set(0, H + 1.0, len / 2 - 2.5);
      g.add(beacon);
      const glowTex = makeCircleSprite('rgba(255,120,60,0.95)', 'rgba(255,80,30,0)');
      const beaconGlow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      beaconGlow.scale.set(2.2, 2.2, 1);
      beaconGlow.position.copy(beacon.position);
      g.add(beaconGlow);
      // 車頭蒸汽(三個上升的煙球)
      const smokeMat = new THREE.SpriteMaterial({
        map: makeCircleSprite('rgba(240,240,250,0.55)', 'rgba(240,240,250,0)'),
        transparent: true, depthWrite: false,
      });
      const smokes = [];
      for (let i = 0; i < 3; i++) {
        const sm = new THREE.Sprite(smokeMat.clone());
        sm.material.opacity = 0.55 - i * 0.12;
        sm.position.set(rand(-0.4, 0.4), H + 0.4, len / 2 - 1 - i * 0.8);
        sm.scale.set(1.2, 1.2, 1);
        g.add(sm);
        smokes.push(sm);
      }
      // 車頭斜坡(讓玩家能跑上火車)
      const rampL = 7;
      const wedge = new THREE.Mesh(makeWedgeGeometry(W, roofY, rampL),
        new THREE.MeshLambertMaterial({ color: 0xf0ebfa }));
      wedge.rotation.y = Math.PI; // 低緣 → +z(迎面端)
      wedge.position.z = len / 2 + rampL / 2; // 斜坡附著在車頭前方
      wedge.castShadow = true; wedge.receiveShadow = true;
      g.add(wedge);
      // 斜坡兩側拐杖糖護欄(沿坡面)
      for (const sx of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, rampL * 1.05), this.candyMat(3, 1));
        rail.position.set(sx * (W / 2 - 0.08), roofY / 2 + 0.12, len / 2 + rampL / 2);
        rail.rotation.x = Math.atan2(roofY, rampL);
        g.add(rail);
      }
      return {
        group: g, type: 'TRAIN', halfLen: len / 2, halfW: W / 2 + 0.15,
        pass: 'platformRamp', roofY, rampL, rampH: roofY,
        moving: true, trainSpeed: rand(10, 15),
        // 動態效果:警示燈閃爍 + 蒸汽飄散
        tick(dt, t) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 9);
          beacon.scale.setScalar(0.8 + pulse * 0.5);
          beaconGlow.material.opacity = 0.35 + pulse * 0.6;
          for (let i = 0; i < smokes.length; i++) {
            const sm = smokes[i];
            sm.position.y += dt * (1.1 + i * 0.25);
            sm.material.opacity -= dt * 0.55;
            const s = 1.2 + (1.1 - sm.material.opacity) * 1.6;
            sm.scale.set(s, s, 1);
            if (sm.material.opacity <= 0.05) { // 循環
              sm.position.set(rand(-0.4, 0.4), H + 0.4, len / 2 - 1 - i * 0.8);
              sm.material.opacity = 0.55;
            }
          }
        },
      };
    }

    // ===== 固定火車:2–3 節車廂串聯,加長車頂平台讓玩家多待 =====
    const rampL = 7;
    const GAP = 0.6; // 車廂間連接器間隙
    const carCount = randInt(2, 3);
    const carLens = [];
    let totalLen = 0;
    for (let i = 0; i < carCount; i++) {
      const cl = rand(7, 10);
      carLens.push(cl);
      totalLen += cl + (i < carCount - 1 ? GAP : 0);
    }
    const len = totalLen;
    // 沿 z 軸排列車廂:-z 端為車尾(車頭 face),+z 端為車頭方向(雪斜坡)
    let zCursor = -len / 2;
    for (let i = 0; i < carCount; i++) {
      const cl = carLens[i];
      buildCar(zCursor + cl / 2, cl);
      zCursor += cl;
      if (i < carCount - 1) { addCoupler(zCursor + GAP / 2); zCursor += GAP; }
    }
    // 車頭(白臉+糖果bars)位於 -z 端
    const face = new THREE.Mesh(new THREE.BoxGeometry(W - 0.4, H - 0.6, 0.3),
      new THREE.MeshPhongMaterial({ color: 0xf5f0fb }));
    face.position.set(0, H / 2 + 0.35, -len / 2 - 0.1);
    g.add(face);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.7, 0.25), this.candyMat(4, 1));
    bumper.position.set(0, 0.7, -len / 2 - 0.15);
    g.add(bumper);
    // 車頭前方(+z,玩家迎面端)加雪斜坡,可跑上車頂
    const wedge = new THREE.Mesh(makeWedgeGeometry(W, roofY, rampL),
      new THREE.MeshLambertMaterial({ color: 0xf0ebfa }));
    wedge.rotation.y = Math.PI; // 低緣 → +z(迎面端)
    wedge.position.z = len / 2 + rampL / 2; // 斜坡附著在車頭前方
    wedge.castShadow = true; wedge.receiveShadow = true;
    g.add(wedge);
    // 斜坡兩側拐杖糖護欄(沿坡面)
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, rampL * 1.05), this.candyMat(3, 1));
      rail.position.set(sx * (W / 2 - 0.08), roofY / 2 + 0.12, len / 2 + rampL / 2);
      rail.rotation.x = Math.atan2(roofY, rampL);
      g.add(rail);
    }
    // 斜坡底入口警示牌
    const warn = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.5, 0.08),
      new THREE.MeshPhongMaterial({ color: 0xffc93c }));
    warn.position.set(0, 0.55, len / 2 + rampL + 0.3);
    g.add(warn);
    return {
      group: g, type: 'TRAIN', halfLen: len / 2, halfW: W / 2 + 0.15,
      pass: 'platformRamp', roofY, rampL, rampH: roofY,
      moving: false,
    };
  },

  // --- 低平板車(可跳上車頂) ---
  makeFlat() {
    const g = new THREE.Group();
    const len = rand(9, 12);
    const W = 3.2, H = 1.35;
    const base = new THREE.Mesh(new THREE.BoxGeometry(W, H, len),
      new THREE.MeshPhongMaterial({ color: 0x8a5a3a }));
    base.position.y = H / 2 + 0.3;
    base.castShadow = true;
    g.add(base);
    // 雪頂
    const top = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.22, len + 0.15),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    top.position.y = H + 0.4;
    top.receiveShadow = true;
    g.add(top);
    // 車上的大禮物
    const giftColors = [0xd7262c, 0x2a7ad9, 0x7a3ad9];
    const n = randInt(1, 2);
    for (let i = 0; i < n; i++) {
      const s = rand(1.0, 1.4);
      const gift = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.9, s),
        new THREE.MeshPhongMaterial({ color: pick(giftColors) }));
      gift.position.set(rand(-0.5, 0.5), H + 0.5 + s * 0.45, -len / 2 + len * (i + 0.5) / n);
      gift.rotation.y = rand(0, Math.PI);
      gift.castShadow = true;
      g.add(gift);
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(s + 0.03, s * 0.9 + 0.03, 0.16),
        new THREE.MeshPhongMaterial({ color: 0xffe27a }));
      ribbon.position.copy(gift.position);
      ribbon.rotation.y = gift.rotation.y;
      g.add(ribbon);
    }
    return { group: g, type: 'FLAT', halfLen: len / 2, halfW: W / 2 + 0.15, pass: 'platform', roofY: H + 0.52 };
  },

  // --- 雪坡(飛上火車) ---
  makeRamp() {
    const g = new THREE.Group();
    const W = 3.0, H = 2.3, L = 8;
    const wedge = new THREE.Mesh(makeWedgeGeometry(W, H, L),
      new THREE.MeshLambertMaterial({ color: 0xf0ebfa }));
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    g.add(wedge);
    // 兩側拐杖糖護欄
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, L * 1.06), this.candyMat(4, 1));
      rail.position.set(sx * (W / 2 - 0.1), H / 2 + 0.15, 0);
      rail.rotation.x = Math.atan2(H, L);
      g.add(rail);
    }
    return {
      group: g, type: 'RAMP', halfLen: L / 2, halfW: W / 2,
      pass: 'ramp', rampH: H, rampL: L,
    };
  },

  // --- 雪人(閃避) ---
  makeSnowman() {
    const g = new THREE.Group();
    const snowMat = new THREE.MeshPhongMaterial({ color: 0xfdfaff });
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 12, 12), snowMat);
    b1.position.y = 0.8; b1.castShadow = true;
    g.add(b1);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 12), snowMat);
    b2.position.y = 1.85; b2.castShadow = true;
    g.add(b2);
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 12), snowMat);
    b3.position.y = 2.6; b3.castShadow = true;
    g.add(b3);
    // 胡蘿蔔鼻子
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.5, 8),
      new THREE.MeshPhongMaterial({ color: 0xff7a1a }));
    nose.position.set(0, 2.6, -0.55);
    nose.rotation.x = -Math.PI / 2;
    g.add(nose);
    // 眼睛+鈕扣
    const dark = new THREE.MeshBasicMaterial({ color: 0x2a2a35 });
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 6), dark);
      eye.position.set(s * 0.14, 2.72, -0.36);
      g.add(eye);
    }
    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), dark);
      btn.position.set(0, 1.55 + i * 0.3, -0.58 + i * 0.03);
      g.add(btn);
    }
    // 樹枝手
    const branchMat = new THREE.MeshLambertMaterial({ color: 0x6b4a3a });
    for (const s of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.1, 6), branchMat);
      arm.position.set(s * 0.85, 1.95, 0);
      arm.rotation.z = s * -1.1;
      g.add(arm);
    }
    // 紅圍巾+黑帽
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.1, 8, 12),
      new THREE.MeshPhongMaterial({ color: 0xd7262c }));
    scarf.position.y = 2.25;
    scarf.rotation.x = Math.PI / 2;
    g.add(scarf);
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 12), dark);
    hatBrim.position.y = 2.92;
    g.add(hatBrim);
    const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.45, 12), dark);
    hatTop.position.y = 3.15;
    g.add(hatTop);
    return { group: g, type: 'SNOWMAN', halfLen: 0.9, halfW: 0.95, pass: 'block' };
  },

  // --- 聖誕紅綠燈(閃避,參考圖右下角) ---
  makeTrafficLight() {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.6, 8),
      new THREE.MeshLambertMaterial({ color: 0x4a4a5a }));
    pole.position.y = 1.3;
    g.add(pole);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.7, 0.6),
      new THREE.MeshPhongMaterial({ color: 0x3a3a4a }));
    box.position.y = 3.2;
    box.castShadow = true;
    g.add(box);
    const red = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xff3b30 }));
    red.position.set(0, 3.65, -0.32);
    g.add(red);
    const green = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x34c759 }));
    green.position.set(0, 2.85, -0.32);
    g.add(green);
    // 雪帽
    const snow = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.18, 0.7),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    snow.position.y = 4.12;
    g.add(snow);
    return { group: g, type: 'LIGHT', halfLen: 0.45, halfW: 0.5, pass: 'block' };
  },

  // --- 禮物箱+斜坡(沿斜坡跑上箱頂,Subway Surfers 的雪坡×箱車組合) ---
  makeCrateRamp() {
    const g = new THREE.Group();
    // 高箱:roofY≈3.03 高於跳躍極限≈2.47,直接跳會撞箱側,必須走斜坡
    const rampL = 4, crateLen = 3, W = 2.7, roofH = 2.9;
    const roofY = roofH + 0.13; // 雪頂表面高度(玩家站立面)
    const totalL = rampL + crateLen; // 7
    // 斜坡:低緣朝 +z(玩家迎面方向),高緣「無縫」接箱頂雪面
    // 斜坡高度直接用 roofY,使坡道頂端與箱頂同高,消除交接處凸起
    const wedge = new THREE.Mesh(makeWedgeGeometry(W, roofY, rampL),
      new THREE.MeshLambertMaterial({ color: 0xf0ebfa }));
    wedge.rotation.y = Math.PI; // 翻轉:低緣 → +z
    wedge.position.z = totalL / 2 - rampL / 2; // 斜坡佔前端
    wedge.castShadow = true; wedge.receiveShadow = true;
    g.add(wedge);
    // 斜坡兩側拐杖糖護欄
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, rampL * 1.05), this.candyMat(3, 1));
      rail.position.set(sx * (W / 2 - 0.08), roofY / 2 + 0.12, totalL / 2 - rampL / 2);
      rail.rotation.x = Math.atan2(roofY, rampL);
      g.add(rail);
    }
    // 箱體組:整體向後平移 0.5,使箱體前緣與斜坡高端(z=-0.5)齊平,
    // 消除斜坡與平台交接處突出的箱體前緣
    const top = new THREE.Group();
    // 箱體(可站的屋頂):大木箱+禮物堆外觀
    const crate = new THREE.Mesh(new THREE.BoxGeometry(W, roofH, crateLen),
      new THREE.MeshPhongMaterial({ color: 0xa8703f }));
    crate.position.set(0, roofH / 2, -crateLen / 2);
    crate.castShadow = true; crate.receiveShadow = true;
    top.add(crate);
    // 木箱交叉框架
    const frameMat = new THREE.MeshPhongMaterial({ color: 0x7a4a28 });
    for (const sx of [-1, 1]) {
      for (const rot of [1, -1]) {
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, roofH * 1.3, 0.1), frameMat);
        brace.position.set(sx * (W / 2 + 0.01), roofH / 2, -crateLen / 2);
        brace.rotation.x = rot * Math.atan2(crateLen, roofH);
        top.add(brace);
      }
    }
    // 雪頂(可站表面):長度與箱體同長,前緣與斜坡高端齊平,不向前突出
    const snow = new THREE.Mesh(new THREE.BoxGeometry(W + 0.12, 0.14, crateLen),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    snow.position.set(0, roofH + 0.06, -crateLen / 2);
    snow.receiveShadow = true;
    top.add(snow);
    // 箱頂聖誕緞帶(交叉打包帶 + 大蝴蝶結,靠後緣不阻擋站立)
    const bowMat = new THREE.MeshPhongMaterial({ color: 0xd7262c, shininess: 70 });
    const wrap1 = new THREE.Mesh(new THREE.BoxGeometry(W + 0.14, 0.16, 0.22), bowMat);
    wrap1.position.set(0, roofH + 0.06, -crateLen * 0.5);
    top.add(wrap1);
    const wrap2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, crateLen + 0.12), bowMat);
    wrap2.position.set(0, roofH + 0.06, -crateLen / 2);
    top.add(wrap2);
    const bow = new THREE.Group();
    for (const sx of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.1, 8, 14), bowMat);
      loop.position.set(sx * 0.22, 0.1, 0);
      loop.rotation.y = sx * 0.55;
      loop.scale.set(1, 1.3, 1);
      bow.add(loop);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.55), bowMat);
      tail.position.set(sx * 0.16, -0.02, 0.25);
      tail.rotation.x = 0.45;
      tail.rotation.y = sx * 0.25;
      bow.add(tail);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), bowMat);
    knot.position.y = 0.08;
    bow.add(knot);
    bow.position.set(0, roofH + 0.14, -crateLen + 0.45);
    top.add(bow);
    // 箱頂小禮物Decoration(靠邊,不阻擋站立)
    const giftColors = [0xd7262c, 0x2a7ad9, 0x2aa76a];
    for (let i = 0; i < 2; i++) {
      const s = rand(0.35, 0.5);
      const gift = new THREE.Mesh(new THREE.BoxGeometry(s, s, s),
        new THREE.MeshPhongMaterial({ color: pick(giftColors) }));
      gift.position.set((i === 0 ? -1 : 1) * (W / 2 - 0.35), roofH + 0.14 + s / 2, -crateLen / 2 + rand(-0.6, 0.6));
      gift.rotation.y = rand(0, Math.PI);
      top.add(gift);
    }
    // 正面橫跨的拐杖糖
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, W * 0.9, 8), this.candyMat(2, 1));
    cane.rotation.z = Math.PI / 2;
    cane.position.set(0, roofH * 0.55, -crateLen - 0.02);
    top.add(cane);
    top.position.z = -0.5;
    g.add(top);
    return {
      group: g, type: 'CRATE', halfLen: totalL / 2, halfW: W / 2 + 0.1,
      pass: 'crate', rampL, crateLen, rampH: roofY, roofY: roofY,
    };
  },

  // --- 條紋圍欄(SS 木柵欄,跳過) ---
  makeBarricade() {
    const g = new THREE.Group();
    const legMat = new THREE.MeshPhongMaterial({ color: 0x8a5a3a });
    for (const x of [-1.2, 1.2]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), legMat);
      leg.position.set(x, 0.57, 0);
      leg.rotation.x = 0.12;
      leg.castShadow = true;
      g.add(leg);
    }
    // 紅白條紋板(SS 风格)
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.42, 0.1),
      new THREE.MeshPhongMaterial({ color: 0xffffff }));
    board.position.y = 0.85;
    board.castShadow = true;
    g.add(board);
    const stripeMat = new THREE.MeshPhongMaterial({ color: 0xd7262c });
    for (let i = 0; i < 4; i++) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.44, 0.11), stripeMat);
      st.position.set(-1.02 + i * 0.68, 0.85, 0);
      st.rotation.z = 0.5;
      g.add(st);
    }
    // 下橫板
    const board2 = board.clone();
    board2.position.y = 0.4;
    board2.scale.y = 0.7;
    g.add(board2);
    // 燈串(小彩球)
    const bulbs = [0xffc93c, 0x34c759, 0x4aa8ff, 0xff6b81];
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6),
        new THREE.MeshBasicMaterial({ color: bulbs[i % bulbs.length] }));
      b.position.set(-1.1 + i * 0.55, 1.12, 0.06);
      g.add(b);
    }
    // 雪
    const snow = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.08, 0.16),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    snow.position.y = 1.09;
    g.add(snow);
    return { group: g, type: 'BARRICADE', halfLen: 0.35, halfW: 1.4, pass: 'jump' };
  },

  // --- 拐杖糖交通錐(低,跳過) ---
  makePylon() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.1, 0.8),
      new THREE.MeshPhongMaterial({ color: 0xd7262c }));
    base.position.y = 0.05;
    g.add(base);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.95, 12),
      new THREE.MeshPhongMaterial({ color: 0xe03438 }));
    cone.position.y = 0.55;
    cone.castShadow = true;
    g.add(cone);
    // 白環
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.06, 6, 14),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    ring.position.y = 0.55;
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    // 頂端星星
    const star = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe27a }));
    star.position.y = 1.06;
    g.add(star);
    return { group: g, type: 'PYLON', halfLen: 0.4, halfW: 0.45, pass: 'jump' };
  },

  // --- 木箱堆(SS block pile,閃避) ---
  makePile() {
    const g = new THREE.Group();
    const woodMat = new THREE.MeshPhongMaterial({ color: 0x9a6a42 });
    const edgeMat = new THREE.MeshPhongMaterial({ color: 0x6b4a2a });
    const s = 1.1;
    const spots = [[-0.6, s / 2, 0], [0.6, s / 2, 0.1], [0, s * 1.5 + 0.05, -0.05]];
    spots.forEach(([x, y, z], i) => {
      const box = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), woodMat);
      box.position.set(x, y, z);
      box.rotation.y = rand(-0.25, 0.25);
      box.castShadow = true;
      g.add(box);
      // 框架邊
      const edge = new THREE.Mesh(new THREE.BoxGeometry(s + 0.04, 0.12, s + 0.04), edgeMat);
      edge.position.copy(box.position); edge.rotation.y = box.rotation.y;
      g.add(edge);
      if (i === 2) { // 頂箱加雪+蝴蝶結
        const snow = new THREE.Mesh(new THREE.BoxGeometry(s + 0.06, 0.1, s + 0.06),
          new THREE.MeshLambertMaterial({ color: 0xffffff }));
        snow.position.set(x, y + s / 2 + 0.04, z);
        g.add(snow);
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.07, 6, 12),
          new THREE.MeshPhongMaterial({ color: 0xd7262c }));
        bow.position.set(x, y + s / 2 + 0.22, z);
        g.add(bow);
      }
    });
    return { group: g, type: 'PILE', halfLen: 0.75, halfW: 1.25, pass: 'block' };
  },

  // --- 歪掉的路牌(SS bent sign,閃避) ---
  makeSign() {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshPhongMaterial({ color: 0x7a7a8a });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.4, 8), poleMat);
    pole.position.y = 1.2;
    pole.castShadow = true;
    g.add(pole);
    // 歪掉的牌子(被撞彎)
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.75, 0.08),
      new THREE.MeshPhongMaterial({ color: 0x1e7a3c }));
    signBoard.position.set(0.35, 2.55, 0);
    signBoard.rotation.z = -0.5;
    signBoard.castShadow = true;
    g.add(signBoard);
    // 白邊
    const border = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.81, 0.06),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    border.position.copy(signBoard.position);
    border.position.z -= 0.02;
    border.rotation.z = signBoard.rotation.z;
    g.add(border);
    // 雪堆在牌子頂
    const snow = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.14),
      new THREE.MeshLambertMaterial({ color: 0xffffff }));
    snow.position.set(0.35 + Math.sin(0.5) * 0.42, 2.55 + Math.cos(0.5) * 0.42, 0);
    snow.rotation.z = signBoard.rotation.z;
    g.add(snow);
    // 底部雪堆
    const mound = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8),
      new THREE.MeshLambertMaterial({ color: 0xfdfaff }));
    mound.position.y = 0.1;
    mound.scale.y = 0.45;
    g.add(mound);
    return { group: g, type: 'SIGN', halfLen: 0.45, halfW: 0.6, pass: 'block' };
  },

  // --- 生成器:隨機組合模式,保證至少一條通道 ---
  // 難度遞增:不再用 speed<19 二分切換,改用連續的「難度因子 diff」(0=最慢、1=最快)
  //   (1) 逐步解鎖更難的組合模式 (2) 讓加碼障礙更密集 (3) 換道間距隨速度放大。
  // forcePattern:可強制指定模式(除錯/測試用),不傳則隨機
  spawnRow(z, speed, forcePattern = null, safeLanes = []) {
    const items = [];
    // 難度因子:BASE_SPEED=13 → MAX_SPEED=30,對應 0 → 1
    const diff = clamp((speed - 13) / (30 - 13), 0, 1);
    // 加碼機率隨難度上升:低速約 20%、高速約 60%,讓每列更密集
    const bonus = 0.2 + diff * 0.4;
    // 換道間距隨速度放大,確保玩家換得及(約維持 0.4 秒/道)
    const step = clamp(speed * 0.42, 5, 12);

    const laneIdx = [0, 1, 2];
    const shuffle = () => { for (let i = 2; i > 0; i--) { const j = randInt(0, i); [laneIdx[i], laneIdx[j]] = [laneIdx[j], laneIdx[i]]; } };

    const add = (maker, lane, dz = 0) => {
      const ob = this.scaleUp(maker());
      // 安全跑道:3秒內不生成角椎/護欄(火車接力時讓玩家能順利跳上火車)
      if (safeLanes.includes(lane) && (ob.type === 'PYLON' || ob.type === 'BARRICADE')) {
        return null; // 跳過,不加入 items
      }
      ob.group.position.set(LANES[lane], 0, z + dz);
      items.push(ob);
      return ob;
    };
    // 隨機火車:一半機會是動態火車
    const train = () => this.makeTrain(Math.random() < 0.45);
    // 隨機小障礙池(直接回傳建好的障礙物)
    const smallOb = () => pick([() => this.makeHurdle(), () => this.makePylon(), () => this.makeGate(),
      () => this.makeGifts(), () => this.makeBarricade(), () => this.makeSign()])();
    // 可跳/可滾的小障礙(不會擋死通道),用於窄道/走廊
    const passOb = () => pick([() => this.makeHurdle(), () => this.makeGate(),
      () => this.makePylon(), () => this.makeBarricade()])();

    // 模式池:每項帶最低解鎖速度 min 與權重 w;依當前 speed 過濾後加權抽取。
    // 速度越快,可選模式越多、高難度組合相對更常出現,實現平滑的難度遞增。
    const pool = [
      { p: 'single', min: 0, w: 3.0 },
      { p: 'hurdleRow', min: 0, w: 2.0 },
      { p: 'gateRow', min: 0, w: 2.0 },
      { p: 'giftRow', min: 0, w: 1.5 },
      { p: 'pylonRow', min: 0, w: 1.5 },
      { p: 'mixed', min: 0, w: 2.0 },
      { p: 'twoTrain', min: 0, w: 1.5 },
      { p: 'crateRamp', min: 0, w: 1.0 },
      { p: 'barricadeRow', min: 16, w: 1.5 },
      { p: 'pileRow', min: 17, w: 1.5 },
      { p: 'zigzag', min: 17, w: 2.0 },    // 新:交錯換道
      { p: 'slalom', min: 18, w: 2.0 },    // 新:蛇行
      { p: 'snowmanLamp', min: 19, w: 1.5 },
      { p: 'flatRow', min: 19, w: 1.0 },
      { p: 'trainRamp', min: 20, w: 1.5 },
      { p: 'movingTrain', min: 20, w: 2.0 },
      { p: 'trainMix', min: 22, w: 1.5 },
      { p: 'ssMix', min: 23, w: 2.0 },
      { p: 'corridor', min: 24, w: 2.0 },  // 新:火車窄道
      { p: 'gauntlet', min: 26, w: 2.0 },  // 新:極限關卡
      { p: 'trainHop', min: 0, w: 1.5 },   // 三線並排火車車頂衝浪
      { p: 'trainRelay', min: 0, w: 1.5 }, // 火車接力安全跑道
    ];
    const avail = pool.filter(o => speed >= o.min);
    let total = avail.reduce((s, o) => s + o.w, 0);
    let roll = Math.random() * total;
    let pattern = avail[avail.length - 1].p;
    for (const o of avail) { roll -= o.w; if (roll <= 0) { pattern = o.p; break; } }
    if (forcePattern) pattern = forcePattern;
    shuffle();

    switch (pattern) {
      case 'single': {
        add(pick([() => this.makeHurdle(), () => this.makeSnowman(), () => this.makeTrafficLight(),
          () => this.makeGifts(), () => this.makePylon(), () => this.makeBarricade(), () => this.makeSign()]), laneIdx[0]);
        // 隨機加碼:另一跑道再放一個小障礙(機率隨難度上升,高速更密集)
        if (Math.random() < bonus) add(smallOb, laneIdx[1], rand(-3, 3));
        break;
      }
      case 'hurdleRow': { // 三條跑道皆跨欄→跳
        for (let i = 0; i < 3; i++) add(() => this.makeHurdle(), i, rand(-0.5, 0.5));
        break;
      }
      case 'giftRow': {
        for (let i = 0; i < 3; i++) add(() => this.makeGifts(), i, rand(-0.5, 0.5));
        break;
      }
      case 'pylonRow': { // 三顆交通錐→跳
        for (let i = 0; i < 3; i++) add(() => this.makePylon(), i, rand(-0.5, 0.5));
        break;
      }
      case 'barricadeRow': { // 三條圍欄→跳
        for (let i = 0; i < 3; i++) add(() => this.makeBarricade(), i, rand(-0.5, 0.5));
        break;
      }
      case 'pileRow': { // 兩堆木箱,一路空隙
        add(() => this.makePile(), laneIdx[0]);
        if (Math.random() < 0.6) add(() => this.makePile(), laneIdx[1]);
        break;
      }
      case 'gateRow': { // 三條皆橫桿→滾
        for (let i = 0; i < 3; i++) add(() => this.makeGate(), i, rand(-0.5, 0.5));
        break;
      }
      case 'twoTrain': { // 兩列火車(隨機動/靜),一條空隙
        add(train, laneIdx[0], rand(-2, 2));
        add(train, laneIdx[1], rand(-2, 2));
        break;
      }
      case 'movingTrain': { // 動態火車獨佔跑道+其他道小障礙
        add(() => this.makeTrain(true), laneIdx[0]);
        if (Math.random() < 0.6) add(smallOb, laneIdx[1], rand(-4, 4));
        break;
      }
      case 'trainMix': { // 固定火車(有斜坡)+動態火車
        add(() => this.makeTrain(false), laneIdx[0]);
        add(() => this.makeTrain(true), laneIdx[1], rand(-6, 6));
        break;
      }
      case 'mixed': {
        add(train, laneIdx[0]);
        add(pick([() => this.makeGate(), () => this.makeHurdle()]), laneIdx[1], rand(-2, 2));
        break;
      }
      case 'trainRamp': { // 雪坡+固定火車,飛上火車吃幣
        const tr = add(() => this.makeTrain(false), laneIdx[0]);
        add(() => this.makeRamp(), laneIdx[0], -(tr.halfLen + 7));
        break;
      }
      case 'trainHop': { // 三列固定火車並排(車頂衝浪):跑上車頂,橫跳三線之間
        for (let i = 0; i < 3; i++) add(() => this.makeTrain(false), i, rand(-2, 2));
        break;
      }
      case 'trainRelay': { // 火車接力:中間固定火車(可站車頂)、左右空;玩家將下車頂時側邊隨機開來移動火車
        const anchor = add(() => this.makeTrain(false), 1);
        anchor.relayAnchor = true;              // main.js 偵測此旗標,動態生成側邊接力火車
        anchor.relaySide = Math.random() < 0.5 ? 0 : 2; // 隨機左/右
        break;
      }
      case 'crateRamp': { // 斜坡箱車:跑上箱頂,其他道隨機小障礙
        const crate = add(() => this.makeCrateRamp(), laneIdx[0]);
        if (Math.random() < 0.55) {
          add(smallOb, laneIdx[1], rand(-3, 3));
        }
        break;
      }
      case 'flatRow': {
        add(() => this.makeFlat(), laneIdx[0]);
        if (Math.random() < 0.5) add(() => this.makeFlat(), laneIdx[1]);
        break;
      }
      case 'snowmanLamp': {
        // 雪人+紅綠燈擋二道,第三道僅放「可跳/可滾」障礙(passOb),確保必留可通過通道
        add(() => this.makeSnowman(), laneIdx[0]);
        add(() => this.makeTrafficLight(), laneIdx[1]);
        if (Math.random() < 0.4) add(passOb, laneIdx[2], rand(-3, 3));
        break;
      }
      case 'ssMix': { // SS 綜合關卡:火車+滾+跳+閃避混合
        add(train, laneIdx[0]);
        add(() => this.makeGate(), laneIdx[1], rand(-2, 2));
        add(pick([() => this.makePile(), () => this.makeSign()]), laneIdx[2], rand(-4, 4));
        break;
      }
      // ===== 新增組合模式 =====
      case 'zigzag': { // 交錯換道:小障礙沿 z 分佈於三條不同跑道,玩家需連環換道穿越
        // 每個 z 僅一道有障礙,必留通道;間距隨速度放大,確保換得及
        const order = [laneIdx[0], laneIdx[1], laneIdx[2]];
        for (let i = 0; i < 3; i++) add(smallOb, order[i], -i * step);
        break;
      }
      case 'slalom': { // 蛇行:兩組「擋二留一」,空隙道相鄰,只需換一次道
        const flip = Math.random() < 0.5;
        const z1 = -step * 0.6, z2 = step * 0.6;
        if (flip) {
          add(smallOb, 1, z1); add(smallOb, 2, z1);  // 擋 1、2 → 留 0
          add(smallOb, 0, z2); add(smallOb, 2, z2);  // 擋 0、2 → 留 1(與 0 相鄰)
        } else {
          add(smallOb, 0, z1); add(smallOb, 2, z1);  // 擋 0、2 → 留 1
          add(smallOb, 0, z2); add(smallOb, 1, z2);  // 擋 0、1 → 留 2(與 1 相鄰)
        }
        break;
      }
      case 'corridor': { // 火車窄道:兩列火車夾出中間窄道,道口放可跳/可滾障礙,需精准通過
        add(train, laneIdx[0]);
        add(train, laneIdx[2]);
        add(passOb, laneIdx[1], rand(-1, 1));
        break;
      }
      case 'gauntlet': { // 極限關卡:火車+橫桿+木箱堆的高密度組合(僅高速解鎖),留橫桿道可滾通過
        add(train, laneIdx[0]);
        add(() => this.makeGate(), laneIdx[1], rand(-2, 2));
        add(() => this.makePile(), laneIdx[2], rand(-3, 3));
        break;
      }
    }
    // 火車斜坡前不生成障礙物:移除斜坡區域內的同跑道障礙
    // 包含固定火車和移動火車(都有 platformRamp)
    const rampTrains = items.filter(o => o.pass === 'platformRamp');
    for (const train of rampTrains) {
      const trainLane = LANES.indexOf(train.group.position.x);
      const trainZ = train.group.position.z;
      // 斜坡在車頭前方(朝玩家方向):從車頭前緣(trainZ + halfLen)往前延伸 rampL
      const rampStart = trainZ + train.halfLen; // 車頭前緣
      const rampEnd = rampStart + train.rampL;  // 斜坡底端(朝玩家)
      // 移除斜坡區域內的障礙物(不包括火車本身)
      for (let i = items.length - 1; i >= 0; i--) {
        const ob = items[i];
        if (ob === train) continue;
        const obLane = LANES.indexOf(ob.group.position.x);
        const obZ = ob.group.position.z;
        // 同跑道且在斜坡區域內
        if (obLane === trainLane && obZ >= rampStart && obZ <= rampEnd) {
          items.splice(i, 1);
        }
      }
    }
    return items;
  },
};