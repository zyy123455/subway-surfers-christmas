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
  const puSkateEl = $('puSkate'), puSkateNEl = $('puSkateN');
  const puDoubleEl = $('puDouble'), puDoubleTEl = $('puDoubleT');
  const puRocketEl = $('puRocket'), puRocketTEl = $('puRocketT');
  const skateStatusEl = $('skateStatus'), boomFlashEl = $('boomFlash');
  const shopOv = $('shopOverlay');

  // --- 常數 ---
  const GRAVITY = -55;
  const JUMP_V = 16.5;
  const FAST_FALL_V = -34;
  const ROLL_TIME = 0.85;
  const HIT_H = 2.3, ROLL_H = 1.25;
  const BASE_SPEED = 15, MAX_SPEED = 30, ACCEL = 0.10;
  const SPAWN_Z = -270, DESPAWN_Z = 22;
  const FLIGHT_Y = 6.5; // 火箭飛行高度

  // --- 狀態 ---
  let state = 'menu';
  let speed = 0, rampSpeed = BASE_SPEED, elapsed = 0;
  let score = 0, coins = 0, mult = 1, distRun = 0;
  let lane = 1, playerX = 0, playerY = 0, vy = 0, grounded = true;
  let rolling = false, rollTimer = 0, invuln = 0;
  let onRamp = false;
  let animT = 0, deathT = 0;
  // 道具狀態
  let magnetT = 0, doubleT = 0, rocketT = 0;
  // 滑板狀態:持有數(商店購買+拾取,localStorage 持久化)、啟動中、剩餘秒數、造型、板模型
  let skateOwned = parseInt(localStorage.getItem('ssx_skates') || '1', 10) || 0;
  let skateActive = false, skateT = 0, skateBoard = null, skateSpawnT = 0;
  let skateStyle = localStorage.getItem('ssx_board') || 'classic';
  function saveSkates() { localStorage.setItem('ssx_skates', String(skateOwned)); }
  let lastSpaceT = -9; // 連按空白鍵偵測
  // 錢包(localStorage 持久化)
  let wallet = parseInt(localStorage.getItem('ssx_wallet') || '0', 10) || 0;
  let ownedBoards = JSON.parse(localStorage.getItem('ssx_boards') || '["classic"]');
  let obstacles = [], coinItems = [], powerupItems = [];
  let distSinceRow = 0, nextGap = 30;
  let lastTime = 0, shakeT = 0;
  let menuT = 0; // 選單動態預覽計時
  // 道具計時器:約每 10 秒出現一個
  let puTimer = 6;
  // 老公公追擊狀態
  let santa = null, santaActive = false, santaT = 0, santaZ = 10, curMul = 1;
  // 死亡時老公公抓住玩家:起始 z、是否已播「被抓住」音效
  let santaCatchFromZ = 13, santaCaughtSfx = false;
  let deathReason = ''; // 結算畫面顯示的死因(擦撞追擊中再失誤等)
  let lastRowItems = []; // 最近一列的障礙物(道具放置用)
  let relayPending = null; // 火車接力:待觸發的錨點火車 { anchor, side, spawned }
  let laneSafeUntil = [0, 0, 0]; // 火車接力:各跑道安全時間(elapsed + 3秒內不生成角椎/護欄)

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

  // 火箭噴射背包(火箭道具啟動時顯示):雙槽+噴嘴+火焰 sprite
  const jetpack = new THREE.Group();
  const jetpackFlames = [];
  {
    const tankMat = new THREE.MeshPhongMaterial({ color: 0xd7262c, emissive: 0x551111, shininess: 60 });
    const nozMat = new THREE.MeshPhongMaterial({ color: 0x9aa0b5, shininess: 90 });
    const flameTex = makeCircleSprite('rgba(255,230,140,1)', 'rgba(255,110,20,0)');
    for (const sx of [-0.24, 0.24]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.66, 10), tankMat);
      tank.position.set(sx, 0, 0);
      const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.18, 10), nozMat);
      noz.position.set(sx, -0.42, 0);
      const f = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flameTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      f.position.set(sx, -0.62, 0);
      f.scale.set(0.34, 0.62, 1);
      jetpack.add(tank, noz, f);
      jetpackFlames.push(f);
    }
  }
  jetpack.position.set(0, 1.15, 0.45); // 玩家背後
  jetpack.visible = false;
  player.group.add(jetpack);

  // 火箭尾焰拖尾粒子
  const trailParts = [];
  const trailTex = makeCircleSprite('rgba(255,180,80,0.9)', 'rgba(255,90,20,0)');
  function spawnTrail(x, y) {
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: trailTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    spr.position.set(x + rand(-0.25, 0.25), y + rand(-0.1, 0.1), 0.5);
    spr.scale.setScalar(0.28 + Math.random() * 0.22);
    scene.add(spr);
    trailParts.push({ spr, life: 0.45 });
  }
  function updateTrail(dt, dist) {
    for (let i = trailParts.length - 1; i >= 0; i--) {
      const t = trailParts[i];
      t.life -= dt;
      if (t.life <= 0) { scene.remove(t.spr); trailParts.splice(i, 1); continue; }
      t.spr.position.z += dist; // 隨世界後流
      t.spr.material.opacity = t.life / 0.45;
      t.spr.scale.multiplyScalar(1 + dt * 1.5);
    }
  }
  // 滑板:踩上/收起(依商店造型換色)
  const BOARD_LIFT = 0.24; // 角色站上滑板時的抬升量
  let boardLift = BOARD_LIFT; // 目前造型的抬升量(坐騎較高)
  function attachBoard() {
    detachBoard();
    skateBoard = Powerups.makeBoard(skateStyle);
    skateBoard.position.set(0, 0, 0);
    skateBoard.scale.setScalar(0.01); // 彈出動畫起始
    player.group.add(skateBoard);
    skateSpawnT = 0;
    // 坐騎/滑板各自的抬升量(坐騎 userData.lift 較高,讓角色騎在背上)
    boardLift = (skateBoard.userData && skateBoard.userData.lift != null)
      ? skateBoard.userData.lift : BOARD_LIFT;
    if (player.parts && player.parts.board) player.parts.board.visible = false; // 隱藏內建橘板,避免重疊
  }
  function detachBoard() {
    if (skateBoard) { player.group.remove(skateBoard); skateBoard = null; }
  }

  // 爆炸粒子(滑板擋撞時施放)
  const boomParts = [];
  function spawnBoom(x, y) {
    const tex = makeCircleSprite('rgba(255,220,120,1)', 'rgba(255,120,30,0)');
    for (let i = 0; i < 22; i++) {
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      spr.position.set(x, y + 1, 0);
      const a = Math.random() * Math.PI * 2;
      spr.userData.v = new THREE.Vector3(Math.cos(a) * (3 + Math.random() * 5), 2 + Math.random() * 6, Math.sin(a) * 2);
      spr.scale.setScalar(0.5 + Math.random() * 0.7);
      scene.add(spr);
      boomParts.push({ spr, life: 0.5 });
    }
  }
  function updateBoom(dt) {
    for (let i = boomParts.length - 1; i >= 0; i--) {
      const b = boomParts[i];
      b.life -= dt;
      if (b.life <= 0) { scene.remove(b.spr); boomParts.splice(i, 1); continue; }
      b.spr.position.addScaledVector(b.spr.userData.v, dt);
      b.spr.userData.v.y -= 12 * dt;
      b.spr.material.opacity = b.life / 0.5;
    }
  }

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
    return m;
  }

  function spawnCoinsForRow(items, z) {
    const occupied = new Set(items.map(o => o.laneIdx));
    // 火車/平板车/斜坡箱车/固定火車(帶斜坡) → 車頂金幣(加密:6顆,鋪滿車頂)
    for (const o of items) {
      if (o.pass === 'platform' || o.pass === 'crate' || o.pass === 'platformRamp') {
        for (let i = 0; i < 6; i++) {
          addCoin(LANES[o.laneIdx], o.roofY + 1.0, z - o.halfLen + 2 + i * (o.halfLen * 2 - 4) / 5);
        }
      }
    }
    // 空 lanes → 每一條空跑道都放直線金幣(加密:不再只挑一條)
    const free = [0, 1, 2].filter(l => !occupied.has(l));
    for (const l of free) {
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
  function spawnRow(z = SPAWN_Z, forcePattern = null) {
    // 計算安全跑道:3秒內不生成角椎/護欄
    const safeLanes = [];
    for (let i = 0; i < 3; i++) {
      if (laneSafeUntil[i] > elapsed) safeLanes.push(i);
    }
    const raw = Obstacles.spawnRow(z, speed, forcePattern, safeLanes);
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
    // 火車接力:只在找到新錨點且當前無待觸發接力時才更新
    // (避免新列覆蓋尚未觸發的舊錨點,導致接力永遠不觸發)
    for (const ob of items) {
      if (ob.relayAnchor) {
        if (!relayPending || relayPending.spawned) {
          relayPending = { anchor: ob, side: ob.relaySide, spawned: false };
        }
        break;
      }
    }
    // 列距縮短:障礙排列更緊湊,不再有長段空白鐵軌
    nextGap = clamp(speed * 0.85, 18, 30) + rand(-2, 6);
  }

  // 火車接力:側邊移動火車動態開來(車頭在前、車尾在後,玩家從中心火車車尾橫跳接力)
  function spawnRelayTrain(side) {
    const ob = Obstacles.scaleUp(Obstacles.makeTrain(true));
    ob.laneIdx = side;
    // 生成位置:車頭在玩家前方 3m,確保玩家橫跳時立即獲得車頂支援
    ob.group.position.set(LANES[side], 0, -ob.halfLen + 3);
    obstacles.push(ob); scene.add(ob.group);
    // 車頂金幣沿車身分佈,讓玩家接力後有錢收
    const roofY = ob.roofY, z0 = ob.group.position.z;
    for (let i = 0; i < 6; i++) {
      const cz = z0 + (i / 5 - 0.5) * ob.halfLen * 1.6;
      addCoin(LANES[side], roofY + 0.5, cz);
    }
    // 安全時間:3秒內該跑道不生成角椎/護欄,讓玩家能順利跳上火車
    laneSafeUntil[side] = elapsed + 3;
  }

  // 斜坡淨空:每幀移除斜坡區域內的障礙物(固定/移動火車都適用)
  // 移動火車比世界捲動快,斜坡會掃過後來生成的障礙,必須持續清除
  function clearRampZones() {
    const toRemove = new Set();
    for (const o of obstacles) {
      if (o.pass !== 'platformRamp') continue;
      const trainLane = o.laneIdx;
      const zF = o.group.position.z + o.halfLen; // 車頭前緣(斜坡高端)
      const rampStart = zF, rampEnd = zF + o.rampL;
      for (const ob of obstacles) {
        if (ob === o || ob.pass === 'platformRamp') continue; // 只清非火車障礙
        if (ob.laneIdx !== trainLane) continue;
        const obZ = ob.group.position.z;
        if (obZ >= rampStart && obZ <= rampEnd) toRemove.add(ob);
      }
    }
    for (const ob of toRemove) {
      scene.remove(ob.group);
      const idx = obstacles.indexOf(ob);
      if (idx >= 0) obstacles.splice(idx, 1);
    }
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

    // 火箭飛行:飛往高空、無敵(跳過障礙碰撞)、不受重力
    if (rocketT > 0) {
      playerY = lerp(playerY, FLIGHT_Y, Math.min(1, dt * 2.6));
      vy = 0; grounded = false;
      onRamp = false;
      player.group.position.set(playerX, playerY, 0);
      player.group.rotation.z = tilt;
      animT += dt * (0.6 + speed / MAX_SPEED);
      player.animate(animT * 1.4, 'jump');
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
    // 滑板踩踏:角色站上滑板/坐騎時抬升,腳踩在板面(或騎在坐騎背上)
    if (skateActive && skateBoard) {
      player.bodyGroup.position.y = boardLift;
    }
    // 玩家不再無敵閃爍(保持可見)
    player.group.visible = true;
  }
  let rollPending = false;

  // --- 撞擊(直接死亡;滑板可免死一次) ---
  function crash(o, reason) {
    if (invuln > 0 || state !== 'playing') return;
    if (skateActive) {
      // 滑板免死:0.5 秒爆炸畫面 → 隨機生成新地圖區段 → 繼續
      skateActive = false;
      skateT = 0;
      detachBoard();
      invuln = 1.6; // 短無敵,避免連撞
      shakeT = 0.5;
      Sfx.crash();
      spawnBoom(playerX, playerY);
      boomFlashEl.classList.remove('boom');
      void boomFlashEl.offsetWidth; // 重置 CSS 動畫
      boomFlashEl.classList.add('boom');
      newSegment();
      showToast('💥 滑板替你擋下撞擊!新地圖區段已生成!');
      return;
    }
    deathReason = reason || '';
    Sfx.crash();
    shakeT = 0.6;
    state = 'dying';
    deathT = 0;
    Sfx.bgmStop();
    startSantaCatch(); // 死亡動畫:老公公從後方衝來抓住玩家
  }

  // 滑板爆炸後:清掉前方障礙物,隨機生成新的地圖區段
  function newSegment() {
    for (let i = obstacles.length - 1; i >= 0; i--) {
      if (obstacles[i].group.position.z < -12) {
        scene.remove(obstacles[i].group);
        obstacles.splice(i, 1);
      }
    }
    // 隨機間距生成 2~3 列新障礙物
    const n = 2 + randInt(0, 1);
    let z = -35 - rand(0, 15);
    for (let i = 0; i < n; i++) {
      spawnRow(z);
      z -= 35 + rand(0, 20);
    }
    distSinceRow = 0;
    nextGap = 30;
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

  // --- 死亡時老公公抓住玩家(撞擊死亡後觸發) ---
  function startSantaCatch() {
    if (!santa) {
      santa = makeSanta();
      scene.add(santa.group);
    }
    santaActive = false; // 停止追擊計時,改播抓住動畫
    santaCaughtSfx = false;
    // 已在追擊中:從目前位置衝來;否則從畫面外後方進入
    santaCatchFromZ = santa.group.visible ? Math.max(4.5, santa.group.position.z) : 13;
    santa.group.position.set(playerX, 0, santaCatchFromZ);
    santa.group.visible = true;
    Sfx.chaseStart();
  }

  // 死亡動畫時間軸:0~0.9s 玩家向後倒下、老公公衝近 → 0.9~1.6s 老公公高舉雙手抓住(玩家保持倒下,不跳起) → 1.6s 結算
  function updateSantaCatch(dt) {
    const t = deathT;
    const CATCH_T = 0.9, HOLD_T = 1.6;
    // 清除跑步/翻滾殘留的 bodyGroup 姿態,確保倒下角度精確(否則總角度超過 90° 會沉入地面)
    player.bodyGroup.rotation.x = 0;
    player.bodyGroup.position.y = 0;
    player.bodyGroup.scale.y = 1;
    if (t < CATCH_T) {
      // 玩家向後倒下
      player.group.rotation.x = Math.min(1.5, t * 3.5);
      player.group.position.set(playerX, playerY, 0);
      // 老公公從後方奔跑接近
      const p = t / CATCH_T;
      santa.group.position.z = lerp(santaCatchFromZ, 1.3, p);
      santa.group.position.x = lerp(santa.group.position.x, playerX, Math.min(1, dt * 6));
      santa.animate(animT * 2.2);
    } else {
      // 抓住:玩家保持倒下、不跳起;老公公高舉雙手
      if (!santaCaughtSfx) {
        santaCaughtSfx = true;
        Sfx.caught();
        showToast('🎅 被聖誕老公公抓住了!');
      }
      player.group.rotation.x = 1.5;
      player.group.position.set(playerX, playerY, 0);
      // 站在玩家正後方(不側移),高舉雙手
      santa.group.position.x = lerp(santa.group.position.x, playerX, Math.min(1, dt * 5));
      santa.group.position.z = lerp(santa.group.position.z, 1.3, Math.min(1, dt * 5));
      santa.animate(animT * 1.2);
      santa.parts.armL.rotation.x = -2.9; // 高舉雙手
      santa.parts.armR.rotation.x = -2.9;
      santa.parts.head.rotation.z = 0;
    }
    if (t >= HOLD_T) {
      player.group.rotation.x = 0;
      gameOver();
    }
  }

  // --- 道具 ---
  function applyPowerup(type) {
    Sfx.powerup();
    if (type === 'magnet') {
      magnetT = 10;
      showToast('🧲 磁鐵啟動!10 秒自動吸附附近金幣');
    } else if (type === 'skateboard') {
      skateOwned = Math.min(9, skateOwned + 1);
      saveSkates();
      showToast('🛹 獲得滑板!連按空白鍵 x2 啟動(5 秒免死一次)');
    } else if (type === 'double') {
      doubleT = 10;
      showToast('✨ 金幣加倍!10 秒內金幣 x2');
    } else if (type === 'rocket') {
      rocketT = 10;
      showToast('🚀 火箭啟動!10 秒飛行,無敵並吸附金幣!');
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
    puSkateEl.classList.toggle('on', skateActive);
    puSkateNEl.textContent = skateOwned;
    puDoubleEl.classList.toggle('on', doubleT > 0);
    if (doubleT > 0) puDoubleTEl.textContent = Math.ceil(doubleT);
    puRocketEl.classList.toggle('on', rocketT > 0);
    if (rocketT > 0) puRocketTEl.textContent = Math.ceil(rocketT);
    // 左下角滑板狀態
    if (skateActive) {
      skateStatusEl.textContent = `🛹 滑板啟動中!${skateT.toFixed(1)}s(免死一次)`;
      skateStatusEl.classList.add('riding');
    } else {
      const costHint = wallet >= SKATE_COST ? `(${SKATE_COST}🪙/次)` : `(金幣不足!)`;
      skateStatusEl.textContent = `🛹 滑板 x${skateOwned} + 錢包 ${wallet}🪙 ${costHint}`;
      skateStatusEl.classList.remove('riding');
    }
  }

  // 攝影機高度跟隨玩家(跑上斜坡/箱頂時角色維持在畫面固定位置)
  let camYSmooth = 6.4;
  function updateCamera(dt) {
    let sx = 0, sy = 0;
    if (shakeT > 0) {
      shakeT -= dt;
      sx = rand(-0.25, 0.25) * shakeT * 2;
      sy = rand(-0.25, 0.25) * shakeT * 2;
    }
    const targetY = 6.4 + Math.max(0, playerY) * 0.92;
    camYSmooth = lerp(camYSmooth, targetY, Math.min(1, dt * 7));
    camera.position.x = playerX * 0.32 + sx;
    camera.position.y = camYSmooth + sy;
    camera.lookAt(playerX * 0.5, 1.6 + Math.max(0, playerY) * 0.85, -8);
  }

  // --- 狀態控制 ---
  function startGame() {
    clearField();
    state = 'playing';
    speed = BASE_SPEED; rampSpeed = BASE_SPEED; elapsed = 0;
    score = 0; coins = 0; mult = 1; distRun = 0;
    lane = 1; playerX = 0; playerY = 0; vy = 0; grounded = true;
    rolling = false; rollTimer = 0; invuln = 0;
    magnetT = 0; doubleT = 0; rocketT = 0;
    jetpack.visible = false;
    skateActive = false; skateT = 0; detachBoard();
    camYSmooth = 6.4;
    santaActive = false; curMul = 1; puTimer = 6;
    deathReason = '';
    if (santa) santa.group.visible = false;
    lastRowItems = [];
    player.group.rotation.x = 0;
    // 開場即在前方預放幾排障礙物,讓玩家早點遇到(約 4 秒後遇到第一排)
    for (let z = -55; z >= SPAWN_Z + 15; z -= 40) spawnRow(z);
    distSinceRow = 0; nextGap = 26;
    startOv.classList.remove('show');
    overOv.classList.remove('show');
    pauseOv.classList.remove('show');
    Sfx.init(); Sfx.bgmStart();
  }

  function gameOver() {
    state = 'over';
    Sfx.bgmStop();
    // 本局金幣存入錢包(商店購買用)
    wallet += coins;
    localStorage.setItem('ssx_wallet', String(wallet));
    finalScoreEl.textContent = Math.floor(score);
    finalCoinEl.textContent = coins;
    finalDistEl.textContent = Math.floor(distRun) + ' 公尺';
    catchReasonEl.textContent = deathReason || '撞上了!🎄 再挑戰一次!';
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

  // 滑板啟動:優先使用免費次數,否則扣金幣
  const SKATE_COST = 10; // 每次啟動扣 10 金幣
  function tryActivateSkateboard() {
    if (state !== 'playing') return;
    if (skateActive) { showToast('🛹 滑板已啟動中!'); return; }
    // 優先使用免費次數(路上撿到的)
    if (skateOwned > 0) {
      skateOwned--;
      saveSkates();
    } else if (wallet >= SKATE_COST) {
      // 有錢就扣金幣
      wallet -= SKATE_COST;
      localStorage.setItem('ssx_wallet', String(wallet));
    } else {
      showToast(`❌ 金幣不足!需要 ${SKATE_COST} 🪙 才能啟動滑板`);
      return;
    }
    skateActive = true;
    skateT = 5;
    attachBoard();
    Sfx.powerup();
    showToast('🛹 滑板啟動!5 秒內免死一次!');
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
    else if (k === ' ') {
      // 連按空白鍵 x2 → 啟動滑板;單按 → 跳躍
      const now = performance.now() / 1000;
      if (now - lastSpaceT < 0.4) { tryActivateSkateboard(); lastSpaceT = -9; }
      else { doJump(); lastSpaceT = now; }
    }
    else if (k === 'ArrowUp' || k === 'w' || k === 'W') doJump();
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
  $('startBtn').addEventListener('click', () => { Sfx.init(); Sfx.click(); startGame(); });
  $('restartBtn').addEventListener('click', () => { Sfx.click(); startGame(); });
  $('resumeBtn').addEventListener('click', () => { Sfx.click(); resumeGame(); });
  $('pauseRestartBtn').addEventListener('click', () => { Sfx.click(); startGame(); });
  $('pauseBtn').addEventListener('click', () => { Sfx.click(); pauseGame(); });
  $('muteBtn').addEventListener('click', () => {
    Sfx.init();
    Sfx.setMuted(!Sfx.muted);
    $('muteBtn').textContent = Sfx.muted ? '🔇' : '🔊';
  });

  // --- 商店(購買/裝備滑板造型) ---
  function renderShop() {
    $('walletCoin').textContent = wallet;
    const list = $('shopList');
    list.innerHTML = '';
    for (const [id, st] of Object.entries(Powerups.BOARD_STYLES)) {
      const owned = ownedBoards.includes(id);
      const equipped = skateStyle === id;
      const row = document.createElement('div');
      row.className = 'shopItem';
      row.innerHTML = `<span class="ico">${st.icon}</span>` +
        `<span class="nm">${st.name} 滑板<small>5 秒免死 · 撞擊爆炸脫身 · 免費次數 x${skateOwned} · 啟動扣 ${SKATE_COST}🪙/次(有錢就能無限用)</small></span>`;
      const btn = document.createElement('button');
      if (equipped) { btn.textContent = '已裝備'; btn.disabled = true; btn.classList.add('owned'); }
      else if (owned) {
        btn.textContent = '裝備';
        btn.onclick = () => {
          skateStyle = id;
          localStorage.setItem('ssx_board', id);
          Sfx.click(); renderShop();
        };
      } else {
        btn.textContent = `購買 ${st.price} 🪙`;
        btn.disabled = wallet < st.price;
        btn.onclick = () => {
          wallet -= st.price;
          ownedBoards.push(id);
          skateOwned++;
          skateStyle = id; // 購買後自動裝備,立刻能用
          localStorage.setItem('ssx_wallet', String(wallet));
          localStorage.setItem('ssx_boards', JSON.stringify(ownedBoards));
          localStorage.setItem('ssx_board', id);
          saveSkates();
          Sfx.powerup();
          renderShop();
          showToast(`🛹 購買「${st.name}」滑板成功!已自動裝備 · 遊戲中連按空白鍵 x2 啟動(扣 ${SKATE_COST}🪙/次)`);
        };
      }
      row.appendChild(btn);
      list.appendChild(row);
    }
  }
  function openShop() { Sfx.init(); Sfx.click(); renderShop(); shopOv.classList.add('show'); }
  $('shopBtn').addEventListener('click', openShop);
  $('overShopBtn').addEventListener('click', openShop); // 結束畫面的商店按鈕
  $('shopCloseBtn').addEventListener('click', () => { Sfx.click(); shopOv.classList.remove('show'); });
  addEventListener('blur', () => { if (state === 'playing') pauseGame(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'playing') pauseGame();
  });

  // --- 主循環 ---
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;

    if (state === 'menu') {
      // 開始畫面:人物動態預覽(跑步＋偶爾跳躍),世界緩慢流動,鏡頭輕搖
      World.update(6 * dt);
      animT += dt * 1.2;
      menuT += dt;
      const cyc = menuT % 4;
      const st = (cyc > 2.6 && cyc < 3.4) ? 'jump' : 'run';
      const jy = st === 'jump' ? Math.sin((cyc - 2.6) / 0.8 * Math.PI) * 1.5 : 0;
      player.group.position.set(3.6, jy, 1.5);
      player.animate(animT, st);
      camera.position.x = Math.sin(menuT * 0.4) * 1.2;
      camera.position.y = 5.2 + Math.sin(menuT * 0.3) * 0.3;
      camera.lookAt(0, 0.9, -6);
      updateHUD();
      renderer.render(scene, camera);
      return;
    }
    if (state === 'dying') {
      // 死亡動畫:玩家向後倒下 → 老公公從後方衝來抓住(玩家保持倒下) → 結算
      deathT += dt;
      animT += dt * 1.6;
      updateSantaCatch(dt);
      updateCamera(dt);
      renderer.render(scene, camera);
      return;
    }
    if (state !== 'playing') {
      renderer.render(scene, camera);
      return;
    }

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
    if (rocketT > 0) {
      rocketT = Math.max(0, rocketT - dt);
      if (rocketT === 0) {
        invuln = Math.max(invuln, 1.5); // 火箭結束下落過程短無敵,避免墜落撞上障礙
        showToast('🚀 火箭時間結束,著陸!');
      }
    }

    // 道具出現計時器:約每 10 秒一個,放在空跑道(沿金幣路線)
    puTimer -= dt;
    if (puTimer <= 0) {
      puTimer = 10 + rand(-2, 3);
      const occupied = new Set(lastRowItems.map(o => o.laneIdx));
      const freeLanes = [0, 1, 2].filter(l => !occupied.has(l));
      if (freeLanes.length) {
        // 機率:滑板 40% / 磁鐵 20% / 金幣x2 20% / 火箭 20%
        const r = Math.random();
        const type = r < 0.4 ? 'skateboard' : r < 0.6 ? 'magnet' : r < 0.8 ? 'double' : 'rocket';
        const p = Powerups.make(type);
        p.group.position.set(LANES[pick(freeLanes)], p.baseY, SPAWN_Z);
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
      // 障礙物接近攝影機時淡出,避免遮擋視野(玩家 z=0,攝影機 z≈9.8)
      const oz = o.group.position.z;
      if (oz > 1.5) {
        const fade = clamp(1 - (oz - 1.5) / 7, 0, 1); // z=1.5→不透明, z=8.5→全透明
        o.group.traverse(child => {
          if (child.isMesh && child.material) {
            const mats = Array.isArray(child.material) ? child.material : [child.material];
            for (const m of mats) {
              m.transparent = true;
              m.opacity = fade;
            }
          }
        });
      }
      if (o.group.position.z - o.halfLen > DESPAWN_Z) {
        scene.remove(o.group);
        obstacles.splice(i, 1);
      }
    }

    // 火車接力:錨點火車車尾接近玩家(即將下車頂)時,側邊動態開來移動火車
    if (relayPending && !relayPending.spawned) {
      const a = relayPending.anchor;
      if (obstacles.includes(a)) {
        const rearEdge = a.group.position.z - a.halfLen; // 車尾(-z 端)位置
        if (rearEdge > -6) { // 車尾距玩家 6m 內 → 觸發(預留橫跳時間)
          spawnRelayTrain(relayPending.side);
          relayPending.spawned = true;
        }
      } else {
        relayPending = null; // 錨點已消失,放棄
      }
    }

    // 斜坡淨空:確保所有火車斜坡區域內沒有障礙物(玩家可跑上斜坡)
    clearRampZones();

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
      // 磁鐵吸引:10 公尺內的金幣飛向玩家(火箭中:半徑加大為 20 公尺)
      if (magnetT > 0 || rocketT > 0) {
        const mdx = px - c.position.x, mdy = py - c.position.y, mdz = pz - c.position.z;
        const md2 = mdx * mdx + mdy * mdy + mdz * mdz;
        if (md2 < (rocketT > 0 ? 400 : 100) && md2 > 0.0001) {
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

    // 滑板:倒數 + 彈出動畫 + 踩踏動畫 + 爆炸粒子
    if (skateActive) {
      skateT -= dt;
      skateSpawnT += dt;
      if (skateBoard) {
        // 彈出動畫:0.3 秒內從 0.01 放大到 1(easeOutBack 彈跳感)
        const popT = Math.min(skateSpawnT / 0.3, 1);
        const popEase = 1 - Math.pow(1 - popT, 3); // easeOutCubic
        const overshoot = popT < 1 ? 1 + Math.sin(popT * Math.PI) * 0.15 : 1; // 輕微彈跳
        const bs = (skateBoard.userData && skateBoard.userData.baseScale) || 1; // 坐騎本體縮放
        skateBoard.scale.setScalar(bs * popEase * overshoot);
        if (skateBoard.userData && skateBoard.userData.tick) {
          skateBoard.userData.tick(animT); // 坐騎:奔馳/蹦跳/飄浮動畫
        } else {
          skateBoard.position.y = 0.02 + Math.sin(animT * 6) * 0.04;
          skateBoard.rotation.z = Math.sin(animT * 3) * 0.05;
        }
      }
      if (skateT <= 0) {
        skateActive = false; skateT = 0;
        detachBoard();
        showToast('🛹 滑板時間結束');
      }
    }
    // 火箭:噴射背包火焰閃爍 + 尾焰拖尾粒子
    if (rocketT > 0) {
      jetpack.visible = true;
      for (const f of jetpackFlames) {
        f.scale.set(0.28 + Math.random() * 0.22, 0.5 + Math.random() * 0.45, 1);
        f.material.opacity = 0.75 + Math.random() * 0.25;
      }
      spawnTrail(playerX, playerY + 0.55);
    } else if (jetpack.visible) {
      jetpack.visible = false;
    }
    updateTrail(dt, dist);
    updateBoom(dt);

    // 生成新列
    distSinceRow += dist;
    if (distSinceRow >= nextGap) spawnRow();

    updateCamera(dt);
    updateHUD();
    renderer.render(scene, camera);
  }

  // 除錯鉤子(自動化測試用)
  window.__subway = {
    get state() { return state; },
    get speed() { return speed; },
    get score() { return Math.floor(score); },
    get playerX() { return playerX; },
    get grounded() { return grounded; },
    get rolling() { return rolling; },
    forceCrash() { if (state === 'playing') crash(null); },
    setInvuln(t) { invuln = t; },
    setSpeed(v) {
      speed = clamp(v, BASE_SPEED, MAX_SPEED);
      elapsed = Math.max(elapsed, (speed - BASE_SPEED) / ACCEL); // 同步抬升 rampSpeed 上限
    },
    get playerY() { return playerY; },
    get camY() { return camera.position.y; },
    get playerT() { return { x: player.group.position.x, y: player.group.position.y, z: player.group.position.z, rx: player.group.rotation.x }; },
    get santaT() { return santa ? { x: santa.group.position.x, y: santa.group.position.y, z: santa.group.position.z, vis: santa.group.visible } : null; },
    get camT() { return { x: camera.position.x, y: camera.position.y, z: camera.position.z }; },
    spawnCrate() {
      const ob = Obstacles.scaleUp(Obstacles.makeCrateRamp());
      ob.laneIdx = lane;
      ob.group.position.set(LANES[lane], 0, -45);
      obstacles.push(ob); scene.add(ob.group);
    },
    spawnPowerup(type) {
      const p = Powerups.make(type || 'magnet');
      p.group.position.set(LANES[lane], p.baseY, -40);
      scene.add(p.group);
      powerupItems.push(p);
    },
    givePowerup(type) { applyPowerup(type); },
    get magnetT() { return magnetT; },
    get doubleT() { return doubleT; },
    get rocketT() { return rocketT; },
    get skateOwned() { return skateOwned; },
    get skateActive() { return skateActive; },
    get skateT() { return skateT; },
    get wallet() { return wallet; },
    setWallet(v) { wallet = v | 0; localStorage.setItem('ssx_wallet', String(wallet)); },
    activateSkateboard() { tryActivateSkateboard(); },
    setBoard(id) { skateStyle = id; localStorage.setItem('ssx_board', id); },
    get boardStyle() { return skateStyle; },
    get santaActive() { return santaActive; },
    get santaZ() { return santaZ; },
    get curMul() { return curMul; },
    get puTimer() { return puTimer; },
    get invuln() { return invuln; },
    moveLane(d) { moveLane(d); },
    get lane() { return lane; },
    get obstacles() { return obstacles.map(o => ({ type: o.type, pass: o.pass, z: o.group.position.z, moving: !!o.moving, laneIdx: o.laneIdx, halfLen: o.halfLen, rampL: o.rampL || 0 })); },
    triggerChase() { if (state === 'playing') startSantaChase(); },
    forceGraze() { if (state === 'playing') graze({ grazed: false }); },
    spawnTrain(moving) {
      const ob = Obstacles.makeTrain(!!moving);
      ob.laneIdx = lane;
      ob.group.position.set(LANES[lane], 0, -40);
      obstacles.push(ob); scene.add(ob.group);
    },
    // 強制生成指定模式(除錯/測試用):如 spawnPattern('trainHop')
    spawnPattern(name, z = -60) {
      if (state !== 'playing') return false;
      spawnRow(z, name);
      return true;
    },
    // 測試用火車接力:清空場地、重置玩家至中心車道地面、生成單一接力模式
    testRelay(z = -70) {
      if (state !== 'playing') return false;
      clearField();
      lane = 1; playerX = LANES[1]; playerY = 0; vy = 0; grounded = true;
      invuln = 9999;
      relayPending = null;
      spawnRow(z, 'trainRelay');
      return true;
    },
    get relayPending() { return relayPending ? { side: relayPending.side, spawned: relayPending.spawned, anchorZ: Math.round(relayPending.anchor.group.position.z) } : null; },
  };

  lastTime = performance.now();
  requestAnimationFrame(loop);
})();