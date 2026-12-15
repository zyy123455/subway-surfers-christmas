// ============ 主遊戲邏輯 ============
(function () {
  // --- DOM ---
  const $ = id => document.getElementById(id);
  const scoreEl = $('score'), coinEl = $('coinCount'), multEl = $('mult');
  const speedFill = $('speedFill'), toastEl = $('toast');
  const startOv = $('startOverlay'), overOv = $('gameOverOverlay'), pauseOv = $('pauseOverlay');
  const finalScoreEl = $('finalScore'), finalCoinEl = $('finalCoin'), finalDistEl = $('finalDist');
  const catchReasonEl = $('catchReason');
  const puMagnetEl = $('puMagnet'), puMagnetTEl = $('puMagnetT');
  const puShieldEl = $('puShield');
  const puDoubleEl = $('puDouble'), puDoubleTEl = $('puDoubleT');
  const puJetpackEl = $('puJetpack'), puJetpackTEl = $('puJetpackT');
  const bestScoreStartEl = $('bestScoreStart'), finalBestEl = $('finalBest'), newRecordEl = $('newRecord');

  // --- 最佳紀錄(localStorage 持久化) ---
  const BEST_KEY = 'snowRunBestScore';
  let bestScore = 0;
  try { bestScore = parseInt(localStorage.getItem(BEST_KEY), 10) || 0; } catch (e) { bestScore = 0; }
  bestScoreStartEl.textContent = bestScore;

  // --- 常數 ---
  const GRAVITY = -55;
  const JUMP_V = 16.5;
  const FAST_FALL_V = -34;
  const ROLL_TIME = 0.85;
  const HIT_H = 2.3, ROLL_H = 1.25;
  const BASE_SPEED = 13, MAX_SPEED = 30, ACCEL = 0.10;
  const SPAWN_Z = -270, DESPAWN_Z = 22;
  const FLY_Y = 8.5; // 噴射背包巡航高度(飛得更高更明顯)
  const FLY_DURATION = 8; // 飛行時長(秒)
  const LAND_BUFFER = 1.2; // 落地緩衝無敵時間(秒)

  // --- 狀態 ---
  let state = 'menu';
  let introT = 0, introCamFrom = null; // 開場轉身動畫(0.7 秒)
  let introPhase = 0; // 開場動畫相位(獨立累加,避免 animT 過大造成相位跳躍)
  const INTRO_TIME = 0.7;
  let speed = 0, rampSpeed = BASE_SPEED, elapsed = 0;
  let score = 0, coins = 0, mult = 1, distRun = 0;
  let lane = 1, playerX = 0, playerY = 0, vy = 0, grounded = true;
  let rolling = false, rollTimer = 0, invuln = 0;
  let camLift = 0; // 攝影機隨飛行高度抬升(噴射背包飛行時玩家不會飛出畫面)
  let onRamp = false;
  let animT = 0, deathT = 0;
  // 道具狀態
  let magnetT = 0, doubleT = 0, shieldActive = false;
  let jetpackT = 0; // 噴射背包飛行剩餘時間
  let flyCoinT = 0; // 飛行中空中金幣流計時器
  let lastJoyFaceT = -10; // 吃金幣開心表情的節流(避免每枚金幣都觸發)
  let obstacles = [], coinItems = [], powerupItems = [];
  let distSinceRow = 0, nextGap = 30;
  let lastTime = 0, shakeT = 0;
  let paused = false; // 除錯用:凍結 rAF 模擬,僅由 step() 驅動
  let menuT = 0; // 選單動態預覽計時
  // 道具計時器:約每 20 秒出現一個
  let puTimer = 4;
  // 老公公追擊狀態
  let santa = null, santaActive = false, santaT = 0, santaZ = 10, curMul = 1;
  let deathReason = ''; // 結算畫面顯示的死因(擦撞追擊中再失誤等)
  let lastRowItems = []; // 最近一列的障礙物(道具放置用)

  // --- three.js 基礎 ---
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 700);
  camera.position.set(0, 6.4, 9.8);
  camera.lookAt(0, 1.6, -8);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.82;
  $('game').appendChild(renderer.domElement);

  // ---  world / 角色 ---
  Obstacles.init();
  World.build(scene);
  const player = makePlayer();
  scene.add(player.group);
  // 護盾泡泡(跟隨玩家,護盾生效時顯示)
  const shieldBubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.35, 16, 12),
    new THREE.MeshPhongMaterial({
      color: 0x6fd6ff, transparent: true, opacity: 0.22,
      emissive: 0x2288cc, depthWrite: false,
    })
  );
  shieldBubble.position.y = 1.0;
  shieldBubble.visible = false;
  player.group.add(shieldBubble);

  // 噴射背包(飛行時顯示在背上:中央機身＋鍍鉻雙燃料槽＋紅色束環＋金色噴嘴＋雙層噴焰)
  const jetpackMesh = new THREE.Group();
  {
    const tankMat = new THREE.MeshPhongMaterial({ color: 0xd7262c, emissive: 0x551111, shininess: 90 });
    const chromeMat = new THREE.MeshPhongMaterial({ color: 0xd9dee8, emissive: 0x2a2e38, shininess: 150 });
    const goldMat = new THREE.MeshPhongMaterial({ color: 0xffc93c, emissive: 0x664d00, shininess: 110 });
    const bodyMat = new THREE.MeshPhongMaterial({ color: 0x2b2f3a, emissive: 0x11141c, shininess: 60 });
    // 中央機身
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.44, 0.16), bodyMat);
    body.position.set(0, 0, -0.02);
    jetpackMesh.add(body);
    for (const s of [-1, 1]) {
      // 鍍鉻燃料槽
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.52, 14), chromeMat);
      tank.position.set(s * 0.19, 0, 0);
      // 紅色束環
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.09, 14), tankMat);
      band.position.set(s * 0.19, 0.06, 0);
      // 紅色頂蓋
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), tankMat);
      cap.position.set(s * 0.19, 0.26, 0);
      cap.scale.y = 0.75;
      // 金色噴嘴
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.095, 0.13, 10), goldMat);
      nozzle.position.set(s * 0.19, -0.32, 0);
      jetpackMesh.add(tank, band, cap, nozzle);
    }
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.13, 0.1), goldMat);
    strap.position.set(0, 0.05, -0.12);
    jetpackMesh.add(strap);
  }
  // 雙層噴焰:外層橘色錐＋內層亮黃芯
  const jetFlames = [];
  for (const s of [-1, 1]) {
    const outer = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.55, 10),
      new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: 0.85 })
    );
    outer.rotation.x = Math.PI; // 焰口朝下
    outer.position.set(s * 0.19, -0.62, 0);
    const inner = new THREE.Mesh(
      new THREE.ConeGeometry(0.055, 0.3, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.95 })
    );
    inner.rotation.x = Math.PI;
    inner.position.set(s * 0.19, -0.5, 0);
    jetpackMesh.add(outer, inner);
    jetFlames.push(outer, inner);
  }
  jetpackMesh.position.set(0, 1.55, 0.45);
  jetpackMesh.visible = false;
  player.group.add(jetpackMesh);

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // --- 金幣 ---
  const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18);
  coinGeo.rotateZ(Math.PI / 2);
  const coinMat = new THREE.MeshPhongMaterial({ color: 0xffc93c, emissive: 0x996600, shininess: 90 });
  const coinGlowTex = makeCircleSprite('rgba(255,220,120,0.8)', 'rgba(255,200,80,0)');

  function addCoin(x, y, z) {
    const m = new THREE.Mesh(coinGeo, coinMat);
    m.position.set(x, y, z);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: coinGlowTex, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(1.6, 1.6, 1);
    m.add(glow);
    scene.add(m);
    coinItems.push(m);
  }

  // jetpack 結束/取消時:標記高空殘留金幣淡出,避免玩家掉落時天空還有金幣
  function fadeSkyCoins() {
    for (const c of coinItems) {
      if (c.position.y > 5) c.userData.fade = true;
    }
  }

  function spawnCoinsForRow(items, z) {
    const occupied = new Set(items.map(o => o.laneIdx));
    // 火車/平板车/斜坡箱车/固定火車(帶斜坡) → 車頂金幣
    for (const o of items) {
      if (o.pass === 'platform' || o.pass === 'crate' || o.pass === 'platformRamp') {
        for (let i = 0; i < 4; i++) {
          addCoin(LANES[o.laneIdx], o.roofY + 1.0, z - o.halfLen + 2 + i * (o.halfLen * 2 - 4) / 3);
        }
      }
    }
    // 空 lanes → 直线金币
    const free = [0, 1, 2].filter(l => !occupied.has(l));
    if (free.length) {
      const l = pick(free);
      for (let i = 0; i < 5; i++) addCoin(LANES[l], 1.0, z - 4 + i * 2);
    }
    // 跨欄/禮物列 → 拱形Jump金幣
    if (items[0] && (items[0].type === 'HURDLE' || items[0].type === 'GIFTS') && items.length >= 3) {
      for (let i = 0; i < 5; i++) {
        const t = i / 4;
        addCoin(LANES[1], 1.2 + Math.sin(t * Math.PI) * 1.8, z - 4 + i * 2);
      }
    }
  }

  // --- 生成列 ---
  function spawnRow(z = SPAWN_Z) {
    const raw = Obstacles.spawnRow(z, speed);
    const items = [];
    for (const ob of raw) {
      // 找 laneIdx:透過 group.position.x
      ob.laneIdx = LANES.indexOf(ob.group.position.x);
      obstacles.push(ob);
      scene.add(ob.group);
      items.push(ob);
    }
    spawnCoinsForRow(items, z);
    lastRowItems = items;
    distSinceRow = 0;
    // 列距縮短:障礙排列更緊湊,不再有長段空白鐵軌
    nextGap = clamp(speed * 0.85, 18, 30) + rand(-2, 6);
  }

  function clearField() {
    for (const o of obstacles) scene.remove(o.group);
    for (const c of coinItems) scene.remove(c);
    for (const p of powerupItems) scene.remove(p.group);
    obstacles = []; coinItems = []; powerupItems = [];
  }

  // --- 物理/碰撞更新 ---
  function updatePlayer(dt) {
    // 車道橫移
    const targetX = LANES[lane];
    playerX = lerp(playerX, targetX, Math.min(1, dt * 9));
    const tilt = clamp((playerX - targetX) * 0.25, -0.35, 0.35);

    // Roll 計時
    if (rolling) {
      rollTimer -= dt;
      if (rollTimer <= 0) rolling = false;
    }
    if (invuln > 0) invuln -= dt;

    // 噴射背包飛行:爬升至巡航高度,無重力、無碰撞,仍可變換車道
    if (jetpackT > 0) {
      playerY = lerp(playerY, FLY_Y, Math.min(1, dt * 2.2));
      vy = 0;
      grounded = false;
      onRamp = false;
      lastSupport = playerY;
      player.group.position.set(playerX, playerY, 0);
      player.group.rotation.z = tilt;
      animT += dt * (0.6 + speed / MAX_SPEED);
      player.animate(animT * 1.4, 'fly');
      // 空中金幣流:隨機軌道(波浪、鋸齒、隨機高度),像 Subway Surfers 一樣邊飛邊吃
      // 基準高度跟隨玩家目前高度 → 起飛時金幣沿爬升軌跡自然延伸,不會突兀地出現在天際
      flyCoinT -= dt;
      if (flyCoinT <= 0) {
        flyCoinT = 0.15;
        // 隨機軌道模式:波浪、鋸齒、隨機偏移
        const pattern = Math.floor(Math.random() * 4);
        let coinY, coinLane;
        if (pattern === 0) {
          // 波浪:正弦變化
          coinY = playerY + 0.5 + Math.sin(animT * 3) * 1.2;
          coinLane = LANES[lane];
        } else if (pattern === 1) {
          // 鋸齒:左右交替
          coinY = playerY + 0.8 + Math.random() * 0.6;
          coinLane = LANES[(lane + (Math.random() > 0.5 ? 1 : -1) + 3) % 3];
        } else if (pattern === 2) {
          // 隨機高度
          coinY = playerY + Math.random() * 2.0 - 0.5;
          coinLane = LANES[lane];
        } else {
          // 隨機車道 + 隨機高度
          coinY = playerY + 0.5 + Math.random() * 1.5;
          coinLane = LANES[Math.floor(Math.random() * 3)];
        }
        addCoin(coinLane, coinY, -190);
      }
      for (const f of jetFlames) { // 火焰閃爍
        f.scale.y = 0.75 + Math.random() * 0.55;
        f.material.opacity = 0.65 + Math.random() * 0.35;
      }
      return;
    }

    // 支撐高度(平台/雪坡)
    let support = 0;
    let onRampNow = false;
    const hitH = rolling ? ROLL_H : HIT_H;

    for (const o of obstacles) {
      const dz = Math.abs(o.group.position.z);
      const dx = Math.abs(playerX - LANES[o.laneIdx]);
      if (o.pass === 'ramp') {
        // 雪坡:低緣(+z)先遇到玩家,越passed越高
        
        const leadPassed = o.group.position.z + o.halfLen;
        if (leadPassed > 0 && leadPassed < o.halfLen * 2 && dx < o.halfW + 0.4) {
          const t = leadPassed / (o.halfLen * 2);
          support = Math.max(support, t * o.rampH);
          onRampNow = true;
        } else if (onRamp && leadPassed >= o.halfLen * 2 && dx < o.halfW + 0.6) {
          vy = 15.5; // 飛出!
          grounded = false;
          Sfx.jump();
        }
        continue;
      }
      if (o.pass === 'crate') {
        // 高斜坡箱車:沿斜坡跑上箱頂站立;箱頂太高,直接跳會撞箱側
        if (dx > o.halfW + 0.35) continue;
        const zF = o.group.position.z + o.halfLen; // 障礙物前緣(+z)
        if (zF >= 0 && zF <= o.rampL) {
          support = Math.max(support, o.rampH * (zF / o.rampL)); // 坡道上,漸升
        } else if (zF > o.rampL && zF <= o.rampL + o.crateLen) {
          if (playerY >= o.roofY - 0.35) support = Math.max(support, o.roofY); // 已沿坡道來,站箱頂
          else if (invuln <= 0) {
            if (dx > o.halfW) { if (graze(o)) return; } // 身體邊緣碰到箱側→擦撞
            else return crash(o); // 正面撞上箱側!
          }
        }
        continue;
      }
      if (o.pass === 'platformRamp') {
        // 固定火車:車頭前方附雪斜坡,沿坡跑上車頂站立;撞車側＝死亡
        if (dx > o.halfW + 0.35) continue;
        const zF = o.group.position.z + o.halfLen; // 車頭前緣(斜坡高端)
        if (zF >= -o.rampL && zF <= 0) {
          // 斜坡上:zF 越接近 0,坡道越高(0 → roofY)
          support = Math.max(support, o.rampH * ((zF + o.rampL) / o.rampL));
        } else if (zF > 0 && zF <= o.halfLen * 2) {
          if (playerY >= o.roofY - 0.35) support = Math.max(support, o.roofY); // 站車頂
          else if (invuln <= 0) {
            if (dx > o.halfW) { if (graze(o)) return; } // 身體邊緣碰到車側→擦撞
            else return crash(o); // 正面撞上車側!
          }
        }
        continue;
      }
      if (dz > o.halfLen + 0.7 || dx > o.halfW + 0.55) continue;

      if (o.pass === 'platform') {
        if (playerY >= o.roofY - 0.4) {
          support = Math.max(support, o.roofY); // 可站立車頂
        } else if (invuln <= 0) {
          if (dx > o.halfW) { if (graze(o)) return; } // 身體邊緣碰到車身→擦撞
          else return crash(o); // 正面撞車身
        }
        continue;
      }
      // 一般障礙:AABB 重疊偵測
      const obY0 = o.type === 'GATE' ? 1.7 : 0;
      const obY1 = o.type === 'GATE' ? 2.35
        : o.type === 'HURDLE' ? 1.05
        : o.type === 'GIFTS' ? 1.7
        : o.type === 'BARRICADE' ? 1.12
        : o.type === 'PYLON' ? 0.95
        : o.type === 'SNOWMAN' ? 3.0
        : 4.0;
      if (invuln <= 0 && playerY < obY1 && playerY + hitH > obY0) {
        // 擦撞 vs 正面碰撞:身體邊緣碰到(水平)或淺淺蹭到(垂直)→擦撞;深度重疊→正面碰撞
        const vOverlap = Math.min(obY1, playerY + hitH) - Math.max(obY0, playerY);
        if (dx > o.halfW || vOverlap < 0.4) {
          if (graze(o)) return; // 擦撞(追擊中再擦撞→死亡)
        } else {
          return crash(o); // 整個角色正面撞上
        }
      }
    }

    onRamp = onRampNow;
    lastSupport = support;

    // 重力
    vy += GRAVITY * dt;
    playerY += vy * dt;
    if (playerY <= support && vy <= 0) {
      playerY = support;
      vy = 0;
      if (!grounded) {
        // 著地
        if (rollPending) { rolling = true; rollTimer = ROLL_TIME; rollPending = false; Sfx.roll(); }
        grounded = true;
      }
    } else if (playerY > support + 0.01) {
      grounded = false;
    }

    // 模型更新
    player.group.position.set(playerX, playerY, 0);
    player.group.rotation.z = tilt;
    animT += dt * (0.6 + speed / MAX_SPEED);
    const st = rolling ? 'roll' : (!grounded ? (vy > 0 ? 'jump' : 'fall') : 'run');
    player.animate(animT * 1.4, st, rolling ? 1 - rollTimer / ROLL_TIME : 0);
    // 玩家不再無敵閃爍(保持可見)
    player.group.visible = true;
  }
  let rollPending = false;

  // --- 撞擊(直接死亡;護盾可擋一次) ---
  function crash(o, reason) {
    if (invuln > 0 || state !== 'playing') return;
    if (shieldActive) {
      shieldActive = false;
      shieldBubble.visible = false;
      invuln = 1.4; // 短無敵,避免連撞
      shakeT = 0.35;
      Sfx.crash();
      showToast('🛡 護盾替你擋下了撞擊!');
      return;
    }
    deathReason = reason || '';
    player.setFace('scared', 1.5); // 撞擊:驚恐表情
    Sfx.crash();
    shakeT = 0.6;
    // 觸發老公公抓捕動畫,而非直接死亡
    startSantaCatch();
    Sfx.bgmStop();
  }

  // --- 老公公抓捕(撞擊後觸發:老公公從後方衝出抓住玩家) ---
  let santaCatching = false, santaCatchT = 0;
  function startSantaCatch() {
    if (!santa) {
      santa = makeSanta();
      santa.group.visible = false;
      scene.add(santa.group);
    }
    santaCatching = true;
    santaCatchT = 0;
    // 若玩家仍在空中(噴射背包飛行或掉落中),先回到地面,讓老公公能抓住他
    if (playerY > 0 || jetpackT > 0) {
      jetpackT = 0; flyCoinT = 0;
      jetpackMesh.visible = false;
      playerY = 0; vy = 0; grounded = true; onRamp = false;
      player.group.position.set(playerX, 0, 0);
      player.group.rotation.z = 0;
      fadeSkyCoins(); // 空中被抓:高空金幣一併淡出
    }
    // 老公公從後方出現
    santa.group.position.set(playerX, 0, 15);
    santa.group.visible = true;
    state = 'santaCatch'; // 新狀態:抓捕動畫
    showToast('🎅 老公公抓住你了!');
  }

  function updateSantaCatch(dt) {
    if (!santaCatching) return;
    santaCatchT += dt;
    // 0-1.2s:老公公從後方衝向玩家
    if (santaCatchT < 1.2) {
      const t = santaCatchT / 1.2;
      santa.group.position.z = lerp(15, 0.5, t);
      santa.group.position.x = lerp(santa.group.position.x, playerX, Math.min(1, dt * 6));
      santa.animate(animT * 2.5); // 快速奔跑動畫
    }
    // 1.2-2.0s:抓住玩家,玩家掙扎
    else if (santaCatchT < 2.0) {
      const t = (santaCatchT - 1.2) / 0.8;
      // 玩家被提起、掙扎
      player.group.position.y = playerY + Math.sin(t * Math.PI * 4) * 0.3;
      player.group.rotation.z = Math.sin(t * Math.PI * 6) * 0.2;
      santa.animate(animT * 1.5);
    }
    // 2.0s 後:進入結算
    else if (santaCatchT >= 2.0) {
      santaCatching = false;
      santa.group.visible = false;
      player.group.rotation.z = 0;
      player.group.position.y = playerY;
      state = 'dying';
      deathT = 0;
    }
  }

  // --- 擦撞(身體部分碰到障礙物=失誤 → 老公公追擊;追擊中又擦撞 → 遊戲結束) ---
  // 回傳 true 代表玩家已死亡(追擊中再失誤)
  function graze(o) {
    if (invuln > 0 || state !== 'playing') return false;
    if (o.grazed) return false; // 同一個障礙物不重複觸發
    o.grazed = true;
    if (santaActive) {
      // 追擊中又失誤 → 遊戲結束
      crash(o, '🎅 又失誤了!老公公追上你了!');
      return true;
    }
    // 不自動給無敵:障礙物保持實體、仍會擋住玩家,
    // 玩家若企圖穿越(往更深處)就會變成正面碰撞死亡。
    // 同一障礙物靠 o.grazed 旗標防止重複觸發。
    shakeT = 0.3;
    player.setFace('scared', 0.8); // 擦撞:驚恐表情
    Sfx.crash();
    startSantaChase();
    showToast('⚠️ 擦撞到障礙物!老公公追來了,別再失誤!');
    return false;
  }

  // --- 老公公追擊(擦撞障礙物後觸發) ---
  function startSantaChase() {
    if (state !== 'playing') return;
    if (!santa) {
      santa = makeSanta();
      santa.group.visible = false;
      scene.add(santa.group);
    }
    if (santaActive) { santaT = 0; return; } // 已在追:重置計時
    santaActive = true;
    santaT = 0;
    santaZ = 11;
    santa.group.position.set(playerX, 0, santaZ);
    santa.group.visible = true;
    Sfx.chaseStart();
    showToast('🎅 老公公發現你了!速度變慢,快跑!');
  }

  function updateSanta(dt) {
    if (!santaActive) return;
    // 0-2s 逼近追擊 → 2-4s 玩家恢復速度、老公公落后 → 4-5.5s 退出畫面消失
    if (santaT < 2) santaZ = lerp(11, 4.2, santaT / 2);
    else if (santaT < 4) santaZ = lerp(4.2, 8, (santaT - 2) / 2);
    else santaZ = lerp(8, 15, Math.min(1, (santaT - 4) / 1.5));
    santa.group.position.x = lerp(santa.group.position.x, playerX, Math.min(1, dt * 4));
    santa.group.position.z = santaZ;
    santa.animate(animT * 1.6);
    if (santaT >= 5.5) {
      santaActive = false;
      santa.group.visible = false;
      Sfx.escaped();
      showToast('💨 甩掉老公公了!速度恢復!');
    }
  }

  // --- 道具 ---
  function applyPowerup(type) {
    Sfx.powerup();
    player.setFace('wow', 0.7); // 拾獲道具:驚呼表情
    if (type === 'magnet') {
      magnetT = 10;
      showToast('🧲 磁鐵啟動!10 秒自動吸附附近金幣');
    } else if (type === 'shield') {
      shieldActive = true;
      shieldBubble.visible = true;
      showToast('🛡️ 護盾啟動!可抵擋一次撞擊');
    } else if (type === 'double') {
      doubleT = 10;
      showToast('✨ 金幣加倍!10 秒內金幣 x2');
    } else if (type === 'jetpack') {
      jetpackT = FLY_DURATION;
      flyCoinT = 0.6; // 延遲 0.6 秒:等玩家爬升一段後再開始灑金幣,軌跡更自然
      jetpackMesh.visible = true;
      showToast(`🚀 噴射背包啟動!${FLY_DURATION} 秒飛行,空中金幣別錯過`);
    }
  }

  // --- HUD / 畫面 ---
  let toastTimer = null;
  function showToast(text, ms = 2400) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
  }

  function updateHUD() {
    scoreEl.textContent = String(Math.floor(score)).padStart(6, '0');
    coinEl.textContent = coins;
    multEl.textContent = 'x' + mult;
    const eff = speed * curMul; // 老公公追擊時顯示減速後的速度
    speedFill.style.width = Math.round(clamp((eff - BASE_SPEED) / (MAX_SPEED - BASE_SPEED), 0, 1) * 100) + '%';
    // 道具狀態
    puMagnetEl.classList.toggle('on', magnetT > 0);
    if (magnetT > 0) puMagnetTEl.textContent = Math.ceil(magnetT);
    puShieldEl.classList.toggle('on', shieldActive);
    puDoubleEl.classList.toggle('on', doubleT > 0);
    if (doubleT > 0) puDoubleTEl.textContent = Math.ceil(doubleT);
    puJetpackEl.classList.toggle('on', jetpackT > 0);
    if (jetpackT > 0) puJetpackTEl.textContent = Math.ceil(jetpackT);
  }

  function updateCamera(dt) {
    let sx = 0, sy = 0;
    if (shakeT > 0) {
      shakeT -= dt;
      sx = rand(-0.25, 0.25) * shakeT * 2;
      sy = rand(-0.25, 0.25) * shakeT * 2;
    }
    // 飛行時攝影機平滑抬升,跟隨玩家高度(跳躍高度 < 2.5 不觸發,避免干擾)
    const liftTarget = Math.max(0, playerY - 2.5);
    camLift = lerp(camLift, liftTarget, Math.min(1, dt * 3));
    camera.position.x = playerX * 0.32 + sx;
    camera.position.y = 6.4 + camLift + sy;
    camera.lookAt(playerX * 0.5, 1.6 + camLift * 0.9, -8);
  }

  // --- 狀態控制 ---
  function resetGame() {
    clearField();
    speed = BASE_SPEED; rampSpeed = BASE_SPEED; elapsed = 0;
    score = 0; coins = 0; mult = 1; distRun = 0;
    lane = 1; playerX = 0; playerY = 0; vy = 0; grounded = true;
    rolling = false; rollTimer = 0; invuln = 0;
    camLift = 0;
    magnetT = 0; doubleT = 0; shieldActive = false; shieldBubble.visible = false;
    jetpackT = 0; flyCoinT = 0; jetpackMesh.visible = false;
    santaActive = false; curMul = 1; puTimer = 4;
    santaCatching = false; santaCatchT = 0;
    deathReason = '';
    if (santa) santa.group.visible = false;
    lastRowItems = [];
    player.group.rotation.x = 0;
    // 開場即在前方預放幾排障礙物,讓玩家早點遇到(約 4 秒後遇到第一排)
    for (let z = -55; z >= SPAWN_Z + 15; z -= 40) spawnRow(z);
    distSinceRow = 0; nextGap = 26;
  }

  // 開始:進入 0.7 秒開場轉身動畫,結束後才正式開跑
  function startGame() {
    if (state === 'intro') return;
    resetGame();
    state = 'intro';
    introT = 0;
    introPhase = animT * 0.6; // 承接選單待機動畫相位,避免切換瞬間姿態跳動
    introCamFrom = camera.position.clone(); // 記錄當前鏡頭位置作為轉身起點
    startOv.classList.remove('show');
    overOv.classList.remove('show');
    pauseOv.classList.remove('show');
    $('helpPanel').classList.remove('show');
    Sfx.init();
  }

  function gameOver() {
    state = 'over';
    Sfx.bgmStop();
    const final = Math.floor(score);
    finalScoreEl.textContent = final;
    finalCoinEl.textContent = coins;
    finalDistEl.textContent = Math.floor(distRun) + ' 公尺';
    catchReasonEl.textContent = deathReason || '撞上了!🎄 再挑戰一次!';
    // 最佳紀錄:刷新並保存
    const isRecord = final > bestScore;
    if (isRecord) {
      bestScore = final;
      try { localStorage.setItem(BEST_KEY, String(bestScore)); } catch (e) { /* 儲存失敗不影響遊戲 */ }
    }
    newRecordEl.classList.toggle('show', isRecord);
    finalBestEl.textContent = bestScore;
    bestScoreStartEl.textContent = bestScore;
    overOv.classList.add('show');
  }

  function pauseGame() {
    if (state !== 'playing') return;
    state = 'paused';
    pauseOv.classList.add('show');
  }
  function resumeGame() {
    if (state !== 'paused') return;
    state = 'playing';
    pauseOv.classList.remove('show');
    lastTime = performance.now();
  }

  // --- 輸入 ---
  function doJump() {
    if (!grounded || rolling) return;
    vy = JUMP_V; grounded = false;
    Sfx.jump();
  }
  function doRoll() {
    if (grounded) {
      if (!rolling) { rolling = true; rollTimer = ROLL_TIME; Sfx.roll(); }
    } else {
      vy = FAST_FALL_V; rollPending = true;
    }
  }
  function moveLane(d) {
    lane = clamp(lane + d, 0, 2);
  }

  addEventListener('keydown', e => {
    const k = e.key;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault();
    if (state === 'menu' && (k === ' ' || k === 'Enter')) return startGame();
    if (state === 'over' && (k === ' ' || k === 'Enter')) return startGame();
    if (k === 'p' || k === 'P' || k === 'Escape') {
      if (state === 'playing') pauseGame(); else if (state === 'paused') resumeGame();
      return;
    }
    if (state !== 'playing') return;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') moveLane(-1);
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') moveLane(1);
    else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ') doJump();
    else if (k === 'ArrowDown' || k === 's' || k === 'S') doRoll();
  });

  // 觸控滑動
  let touchX = 0, touchY = 0;
  addEventListener('touchstart', e => {
    touchX = e.touches[0].clientX; touchY = e.touches[0].clientY;
  }, { passive: true });
  addEventListener('touchend', e => {
    if (state === 'menu' || state === 'over') return;
    const dx = e.changedTouches[0].clientX - touchX;
    const dy = e.changedTouches[0].clientY - touchY;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) moveLane(dx > 0 ? 1 : -1);
    else if (dy < 0) doJump(); else doRoll();
  }, { passive: true });

  // 按鈕
  // 開始畫面底部按鈕:最佳紀錄(僅顯示)/操作說明(開合說明面板),不觸發開始
  $('bestBtn').addEventListener('click', e => e.stopPropagation());
  $('helpBtn').addEventListener('click', e => {
    e.stopPropagation(); Sfx.init(); Sfx.click();
    $('helpPanel').classList.toggle('show');
  });
  $('helpClose').addEventListener('click', e => { e.stopPropagation(); $('helpPanel').classList.remove('show'); });
  $('helpPanel').addEventListener('click', e => e.stopPropagation());
  // 開始畫面:點擊任意處即可開始(按鈕已處理時 state 會離開 menu,不會重複觸發)
  startOv.addEventListener('click', () => {
    if (state !== 'menu') return;
    Sfx.init(); Sfx.click(); startGame();
  });
  $('restartBtn').addEventListener('click', () => { Sfx.click(); startGame(); });
  $('resumeBtn').addEventListener('click', () => { Sfx.click(); resumeGame(); });
  $('pauseRestartBtn').addEventListener('click', () => { Sfx.click(); startGame(); });
  $('pauseBtn').addEventListener('click', () => { Sfx.click(); pauseGame(); });
  $('muteBtn').addEventListener('click', () => {
    Sfx.init();
    Sfx.setMuted(!Sfx.muted);
    $('muteBtn').textContent = Sfx.muted ? '🔇' : '🔊';
  });
  addEventListener('blur', () => { if (state === 'playing') pauseGame(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pauseGame();
  });

  // --- 主循環 ---
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;
    if (paused) return; // 除錯:凍結模擬(lastTime 已更新,恢復時 dt 不會暴衝)

    if (state === 'menu') {
      // 開始畫面:主角正面(面向鏡頭,yaw=180°)待機,世界緩慢流動,鏡頭輕搖
      World.update(6 * dt);
      animT += dt * 1.2;
      menuT += dt;
      player.group.position.set(0, 0, 1.5);
      player.group.rotation.y = Math.PI; // 面向鏡頭
      player.animate(animT * 0.6, 'idle');
      camera.position.x = Math.sin(menuT * 0.4) * 0.7;
      camera.position.y = 3.3 + Math.sin(menuT * 0.3) * 0.2;
      camera.position.z = 7.6;
      camera.lookAt(0, 1.1, -3);
      updateHUD();
      renderer.render(scene, camera);
      return;
    }
    if (state === 'intro') {
      // 開場轉身:預備反向→跳躍轉身→鏡頭繞至背後,世界速度無縫接軌開跑
      introT += dt;
      const k = Math.min(1, introT / INTRO_TIME);
      // 轉身曲線:前 25% 輕微反向預備(擬真起跑),其後 smootherstep 轉到 0
      let yaw;
      if (k < 0.25) {
        yaw = Math.PI + 0.38 * Math.sin((k / 0.25) * Math.PI * 0.5);
      } else {
        const t = (k - 0.25) / 0.75;
        const s = t * t * t * (t * (t * 6 - 15) + 10); // smootherstep
        yaw = (Math.PI + 0.38) * (1 - s);
      }
      player.group.rotation.y = yaw;
      // 跳躍弧線:轉身前微蹲、轉身時躍起、落地與跑步銜接
      const crouch = k < 0.2 ? Math.sin((k / 0.2) * Math.PI) * 0.1 : 0;
      const hop = Math.sin(clamp((k - 0.18) / 0.72, 0, 1) * Math.PI) * 0.5;
      player.group.position.set(0, hop - crouch, lerp(1.5, 0, k));
      // 跑步相位獨立累加(不乘 animT,避免相位跳躍),末端平滑銜接開跑速率
      const e = k * k * (3 - 2 * k);
      introPhase += dt * 1.4 * lerp(0.6, 0.6 + BASE_SPEED / MAX_SPEED, e);
      player.animate(introPhase, k < 0.3 ? 'idle' : 'run');
      // 世界由選單流速平滑加速到開跑速度,消除「凍結→突進」的突兀感
      World.update(lerp(6, BASE_SPEED, e) * dt);
      animT += dt;
      // 鏡頭:smootherstep + 側向弧線,繞著角色平滑轉到背後
      const ce = k * k * k * (k * (k * 6 - 15) + 10);
      const side = introCamFrom.x >= 0 ? 1 : -1;
      camera.position.x = lerp(introCamFrom.x, 0, ce) + Math.sin(ce * Math.PI) * 1.2 * side;
      camera.position.y = lerp(introCamFrom.y, 6.4, ce);
      camera.position.z = lerp(introCamFrom.z, 9.8, ce);
      camera.lookAt(0, lerp(1.1, 1.6, ce), lerp(-3, -8, ce));
      renderer.render(scene, camera);
      if (k >= 1) {
        player.group.rotation.y = 0;
        player.group.position.y = 0;
        animT = introPhase / 1.4; // 同步相位,開跑動畫無縫接續
        state = 'playing';
        lastTime = performance.now();
        Sfx.bgmStart();
      }
      return;
    }
    if (state === 'santaCatch') {
      // 老公公抓捕動畫
      updateSantaCatch(dt);
      updateCamera(dt);
      renderer.render(scene, camera);
      return;
    }
    if (state === 'dying') {
      // 死亡動畫:向後倒下,稍後進入結算
      deathT += dt;
      player.group.rotation.x = Math.min(1.5, deathT * 3.5);
      updateCamera(dt);
      renderer.render(scene, camera);
      if (deathT > 1.1) { player.group.rotation.x = 0; gameOver(); }
      return;
    }
    if (state !== 'playing') {
      renderer.render(scene, camera);
      return;
    }

    stepPlaying(dt);
    renderer.render(scene, camera);
  }

  // 遊戲進行中的核心模擬(不含渲染),供主迴圈與除錯鉤子 step() 共用
  function stepPlaying(dt) {
    // 速度遞增(撞擊後從低速回復)
    elapsed += dt;
    rampSpeed = Math.min(MAX_SPEED, BASE_SPEED + elapsed * ACCEL);
    speed = Math.min(rampSpeed, speed + ACCEL * 2.2 * dt);

    // 老公公追擊:前 2 秒減速一半,之後 2 秒漸回原速
    if (santaActive) {
      santaT += dt;
      if (santaT < 2) curMul = 0.75;
      else if (santaT < 4) curMul = lerp(0.75, 1, (santaT - 2) / 2);
      else curMul = 1;
    } else curMul = 1;

    const dist = speed * curMul * dt;
    distRun += dist;
    score += dist * mult;

    // 倍數:每 400 公尺 +1(上限 x8)
    mult = Math.min(8, 1 + Math.floor(distRun / 400));

    // 道具計時
    if (magnetT > 0) magnetT = Math.max(0, magnetT - dt);
    if (doubleT > 0) doubleT = Math.max(0, doubleT - dt);
    if (jetpackT > 0) {
      jetpackT = Math.max(0, jetpackT - dt);
      if (jetpackT < 1e-6) { // 浮點殘差修正:確保恰好歸零、落地緩衝只觸發一次
        jetpackT = 0;
        jetpackMesh.visible = false;
        invuln = Math.max(invuln, LAND_BUFFER); // 落地緩衝:短無敵,避免高速下墜瞬間撞死
        fadeSkyCoins(); // 清除高空殘留金幣:掉落時天空保持乾淨
        showToast('🪂 噴射背包燃料耗盡,準備降落!');
      }
    }

    // 道具出現計時器:首約 4 秒、之後每 6~12 秒一個,放在空跑道
    puTimer -= dt;
    if (puTimer <= 0) {
      puTimer = 8 + rand(-2, 4);
      const occupied = new Set(lastRowItems.map(o => o.laneIdx));
      const freeLanes = [0, 1, 2].filter(l => !occupied.has(l));
      if (freeLanes.length) {
        const p = Powerups.make(pick(['magnet', 'shield', 'double', 'jetpack']));
        // 生成點拉近到 -190(霧外緣),讓玩家更早看見並規劃路線
        p.group.position.set(LANES[pick(freeLanes)], p.baseY, -190);
        scene.add(p.group);
        powerupItems.push(p);
      }
    }

    // 世界與物件移動
    World.update(dist);
    for (let i = obstacles.length - 1; i >= 0; i--) {
      const o = obstacles[i];
      o.group.position.z += dist + (o.trainSpeed || 0) * dt; // 動態火車迎面更快
      if (o.tick) o.tick(dt, animT); // 警示燈閃爍/蒸汽動畫
      if (o.group.position.z - o.halfLen > DESPAWN_Z) {
        scene.remove(o.group);
        obstacles.splice(i, 1);
      }
    }

    // 玩家物理
    updatePlayer(dt);
    updateSanta(dt);

    // 金幣:旋轉+收集
    const px = playerX, py = playerY + 1.0, pz = 0;
    for (let i = coinItems.length - 1; i >= 0; i--) {
      const c = coinItems[i];
      c.position.z += dist;
      c.rotation.y += dt * 4;
      if (c.position.z > DESPAWN_Z) {
        scene.remove(c);
        coinItems.splice(i, 1);
        continue;
      }
      // 淡出中的高空金幣:縮小消失,不可收集
      if (c.userData.fade) {
        const s = c.scale.x - dt * 3.5;
        if (s <= 0.05) {
          scene.remove(c);
          coinItems.splice(i, 1);
        } else {
          c.scale.set(s, s, s);
        }
        continue;
      }
      // 磁鐵吸引:10 公尺內的金幣飛向玩家
      if (magnetT > 0) {
        const mdx = px - c.position.x, mdy = py - c.position.y, mdz = pz - c.position.z;
        const md2 = mdx * mdx + mdy * mdy + mdz * mdz;
        if (md2 < 100 && md2 > 0.0001) {
          const pull = Math.min(1, dt * 9);
          c.position.x += mdx * pull;
          c.position.y += mdy * pull;
          c.position.z += mdz * pull;
        }
      }
      const dx = c.position.x - px, dy = c.position.y - py, dz = c.position.z - pz;
      if (dx * dx + dy * dy + dz * dz < 1.44) {
        const gain = doubleT > 0 ? 2 : 1; // 金幣加倍道具
        coins += gain;
        score += 25 * mult * gain;
        Sfx.coin();
        // 吃金幣:節流觸發開心表情(每秒最多一次)
        if (animT - lastJoyFaceT > 1.0) { lastJoyFaceT = animT; player.setFace('joy', 0.45); }
        scene.remove(c);
        coinItems.splice(i, 1);
      }
    }

    // 道具:漂浮+旋轉+拾取
    for (let i = powerupItems.length - 1; i >= 0; i--) {
      const p = powerupItems[i];
      p.group.position.z += dist;
      p.group.rotation.y += dt * 2.4;
      p.group.position.y = p.baseY + Math.sin(animT * 2.5 + p.phase) * 0.22;
      if (p.group.position.z > DESPAWN_Z) {
        scene.remove(p.group);
        powerupItems.splice(i, 1);
        continue;
      }
      const dx = p.group.position.x - px, dy = p.group.position.y - py, dz = p.group.position.z - pz;
      if (dx * dx + dy * dy + dz * dz < 2.6) {
        applyPowerup(p.type);
        scene.remove(p.group);
        powerupItems.splice(i, 1);
      }
    }

    // 護盾泡泡呼吸動畫
    if (shieldActive) {
      const s = 1 + Math.sin(animT * 5) * 0.06;
      shieldBubble.scale.set(s, s, s);
    }

    // 生成新列
    distSinceRow += dist;
    if (distSinceRow >= nextGap) spawnRow();

    updateCamera(dt);
    updateHUD();
  }

  // 除錯鉤子(自動化測試用)
  window.__subway = {
    get state() { return state; },
    get speed() { return speed; },
    get score() { return Math.floor(score); },
    get bestScore() { return bestScore; },
    get playerX() { return playerX; },
    get playerYaw() { return player.group.rotation.y; },
    get grounded() { return grounded; },
    get rolling() { return rolling; },
    forceCrash() { if (state === 'playing') crash(null); },
    setInvuln(t) { invuln = t; },
    setSpeed(v) {
      speed = clamp(v, BASE_SPEED, MAX_SPEED);
      elapsed = Math.max(elapsed, (speed - BASE_SPEED) / ACCEL); // 同步抬升 rampSpeed 上限
    },
    get playerY() { return playerY; },
    spawnCrate() {
      const ob = Obstacles.makeCrateRamp();
      ob.laneIdx = lane;
      ob.group.position.set(LANES[lane], 0, -45);
      obstacles.push(ob); scene.add(ob.group);
    },
    spawnPowerup(type, z) {
      const p = Powerups.make(type || 'magnet');
      p.group.position.set(LANES[lane], p.baseY, z != null ? z : -40);
      scene.add(p.group);
      powerupItems.push(p);
    },
    givePowerup(type) { applyPowerup(type); },
    // 除錯:直接重置並進入 playing(跳過 menu/intro,避免 rAF 間隙撞死)
    forcePlaying() {
      paused = false; // 確保解除凍結
      resetGame();
      state = 'playing';
      lastTime = performance.now();
      // 隱藏所有覆蓋層(結算/暫停/說明),讓除錯畫面的截圖乾淨
      startOv.classList.remove('show');
      overOv.classList.remove('show');
      pauseOv.classList.remove('show');
      $('helpPanel').classList.remove('show');
    },
    // 除錯:凍結/恢復 rAF 模擬(凍結後僅 step() 驅動,確保確定性)
    setPaused(v) { paused = !!v; },
    get paused() { return paused; },
    // 手動快轉模擬(脫離 rAF 節流):回傳實際步進幀數
    // 支援 playing / santaCatch / dying 三種狀態,讓除錯能確定性跑完整流程
    step(seconds) {
      const dt = 1 / 60;
      const frames = Math.max(1, Math.round(seconds / dt));
      let stepped = 0;
      for (let i = 0; i < frames; i++) {
        if (state === 'playing') { stepPlaying(dt); stepped++; }
        else if (state === 'santaCatch') { updateSantaCatch(dt); updateCamera(dt); stepped++; }
        else if (state === 'dying') {
          deathT += dt;
          player.group.rotation.x = Math.min(1.5, deathT * 3.5);
          updateCamera(dt);
          stepped++;
          if (deathT > 1.1) { player.group.rotation.x = 0; gameOver(); }
        }
        else break; // menu/intro/over:停止步進
      }
      renderer.render(scene, camera);
      return stepped;
    },
    get magnetT() { return magnetT; },
    get doubleT() { return doubleT; },
    get shield() { return shieldActive; },
    get jetpackT() { return jetpackT; },
    get coins() { return coins; },
    get coinCount() { return coinItems.length; },
    get coinsInfo() { return coinItems.filter(c => c.position.y > 6).slice(0, 8).map(c => [c.position.x.toFixed(1), c.position.y.toFixed(1), c.position.z.toFixed(1)]); },
    get highCoins() { return coinItems.filter(c => c.position.y > 5).length; }, // 高空金幣數(驗證淡出)
    get faceMood() { return player.faceMood; }, // 目前情緒表情(驗證用)
    // 除錯:玩家世界位置投影到 NDC(-1~1),判斷是否在畫面內
    playerNDC() {
      const v = new THREE.Vector3(playerX, playerY + 1, 0).project(camera);
      return { x: +v.x.toFixed(3), y: +v.y.toFixed(3), z: +v.z.toFixed(3), inView: Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1 };
    },
    get santaActive() { return santaActive; },
    get santaZ() { return santaZ; },
    get curMul() { return curMul; },
    get puTimer() { return puTimer; },
    get powerups() { return powerupItems.map(p => ({ type: p.type, z: Math.round(p.group.position.z), x: Math.round(p.group.position.x) })); },
    get invuln() { return invuln; },
    moveLane(d) { moveLane(d); },
    get lane() { return lane; },
    get obstacles() { return obstacles.map(o => ({ type: o.type, pass: o.pass, z: o.group.position.z, moving: !!o.moving })); },
    triggerChase() { if (state === 'playing') startSantaChase(); },
    forceGraze() { if (state === 'playing') graze({ grazed: false }); },
    spawnTrain(moving) {
      const ob = Obstacles.makeTrain(!!moving);
      ob.laneIdx = lane;
      ob.group.position.set(LANES[lane], 0, -40);
      obstacles.push(ob); scene.add(ob.group);
    },
  };

  lastTime = performance.now();
  requestAnimationFrame(loop);
})();