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

  // --- 常數 ---
  const GRAVITY = -55;
  const JUMP_V = 16.5;
  const FAST_FALL_V = -34;
  const ROLL_TIME = 0.85;
  const HIT_H = 2.3, ROLL_H = 1.25;
  const BASE_SPEED = 13, MAX_SPEED = 30, ACCEL = 0.10;
  const SPAWN_Z = -270, DESPAWN_Z = 22;

  // --- 狀態 ---
  let state = 'menu';
  let speed = 0, rampSpeed = BASE_SPEED, elapsed = 0;
  let score = 0, coins = 0, mult = 1, distRun = 0;
  let lane = 1, playerX = 0, playerY = 0, vy = 0, grounded = true;
  let rolling = false, rollTimer = 0, invuln = 0;
  let onRamp = false;
  let animT = 0, deathT = 0;
  // 道具狀態
  let magnetT = 0, doubleT = 0, shieldActive = false;
  let obstacles = [], coinItems = [], powerupItems = [];
  let distSinceRow = 0, nextGap = 30;
  let lastTime = 0, shakeT = 0;
  let menuT = 0; // 選單動態預覽計時
  // 道具計時器:約每 20 秒出現一個
  let puTimer = 12;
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
    Sfx.crash();
    shakeT = 0.6;
    state = 'dying';
    deathT = 0;
    Sfx.bgmStop();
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

  // --- 道具 ---
  function applyPowerup(type) {
    Sfx.powerup();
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
  }

  function updateCamera(dt) {
    let sx = 0, sy = 0;
    if (shakeT > 0) {
      shakeT -= dt;
      sx = rand(-0.25, 0.25) * shakeT * 2;
      sy = rand(-0.25, 0.25) * shakeT * 2;
    }
    camera.position.x = playerX * 0.32 + sx;
    camera.position.y = 6.4 + sy;
    camera.lookAt(playerX * 0.5, 1.6, -8);
  }

  // --- 狀態控制 ---
  function startGame() {
    clearField();
    state = 'playing';
    speed = BASE_SPEED; rampSpeed = BASE_SPEED; elapsed = 0;
    score = 0; coins = 0; mult = 1; distRun = 0;
    lane = 1; playerX = 0; playerY = 0; vy = 0; grounded = true;
    rolling = false; rollTimer = 0; invuln = 0;
    magnetT = 0; doubleT = 0; shieldActive = false; shieldBubble.visible = false;
    santaActive = false; curMul = 1; puTimer = 12;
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

    // 道具出現計時器:約每 20 秒一個,放在空跑道(沿金幣路線)
    puTimer -= dt;
    if (puTimer <= 0) {
      puTimer = 20 + rand(-2, 3);
      const occupied = new Set(lastRowItems.map(o => o.laneIdx));
      const freeLanes = [0, 1, 2].filter(l => !occupied.has(l));
      if (freeLanes.length) {
        const p = Powerups.make(pick(['magnet', 'shield', 'double']));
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
    spawnCrate() {
      const ob = Obstacles.makeCrateRamp();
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
    get shield() { return shieldActive; },
    get santaActive() { return santaActive; },
    get santaZ() { return santaZ; },
    get curMul() { return curMul; },
    get puTimer() { return puTimer; },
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