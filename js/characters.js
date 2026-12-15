// ============ 角色:跑酷小子 & 聖誕老公公 ============

// 跑酷小子(參考圖:紅毛氈帽、白髮、青綠外套、懸浮板)
function makePlayer() {
  const group = new THREE.Group();      // 整體(負責車道 x、跳躍 y)
  const bodyGroup = new THREE.Group();  // Roll/翻滾用
  group.add(bodyGroup);

  const skinMat = new THREE.MeshPhongMaterial({ color: 0xffdfc7 });
  const jacketMat = new THREE.MeshPhongMaterial({ color: 0x2aa7a0 });
  const jeansMat = new THREE.MeshPhongMaterial({ color: 0x3f6fb5 });
  const redMat = new THREE.MeshPhongMaterial({ color: 0xd7262c });
  const whiteMat = new THREE.MeshPhongMaterial({ color: 0xf7f3ea });
  const shoeMat = new THREE.MeshPhongMaterial({ color: 0xd7262c });

  // --- 懸浮木板(像圖中的橘色板) ---
  const board = new THREE.Group();
  const boardTop = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 2.7),
    new THREE.MeshPhongMaterial({ color: 0xff8c1a, shininess: 60 }));
  boardTop.position.y = 0.12;
  board.add(boardTop);
  const boardNose = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.14, 12, 1, false, 0, Math.PI),
    new THREE.MeshPhongMaterial({ color: 0xff8c1a }));
  boardNose.rotation.x = Math.PI / 2;
  boardNose.rotation.z = Math.PI / 2;
  boardNose.position.set(0, 0.12, -1.35);
  board.add(boardNose);
  const boardGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeCircleSprite('rgba(120,220,255,0.9)', 'rgba(120,220,255,0)'),
    transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  boardGlow.scale.set(2.2, 1.2, 1);
  boardGlow.position.y = -0.05;
  board.add(boardGlow);
  board.visible = false; // 預設不顯示:角色預設用跑的,滑板道具啟動時才出現(造型板)
  bodyGroup.add(board);

  // --- 腿(hip 樞軸) ---
  function makeLeg(x) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.95, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.85, 0.26), jeansMat);
    leg.position.y = -0.42;
    leg.castShadow = true;
    hip.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.5), shoeMat);
    shoe.position.set(0, -0.85, -0.1);
    hip.add(shoe);
    bodyGroup.add(hip);
    return hip;
  }
  const legL = makeLeg(-0.2);
  const legR = makeLeg(0.2);

  // --- 軀幹 ---
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.8, 0.42), jacketMat);
  torso.position.y = 1.38;
  torso.castShadow = true;
  bodyGroup.add(torso);
  // 圍巾
  const scarf = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 0.48), redMat);
  scarf.position.y = 1.8;
  bodyGroup.add(scarf);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.7), redMat);
  scarfTail.position.set(0.15, 1.72, 0.5);
  bodyGroup.add(scarfTail);

  // --- 手(肩樞軸) ---
  function makeArm(x) {
    const shoulder = new THREE.Group();
    shoulder.position.set(x, 1.7, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.68, 0.2), jacketMat);
    arm.position.y = -0.34;
    arm.castShadow = true;
    shoulder.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), skinMat);
    hand.position.y = -0.72;
    shoulder.add(hand);
    bodyGroup.add(shoulder);
    return shoulder;
  }
  const armL = makeArm(-0.47);
  const armR = makeArm(0.47);

  // --- 頭 ---
  const head = new THREE.Group();
  head.position.y = 2.12;
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 16), skinMat);
  face.castShadow = true;
  head.add(face);
  // 白髮(往後包)
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 14), whiteMat);
  hair.position.set(0, 0.02, 0.1);
  hair.scale.set(1, 0.95, 0.9);
  head.add(hair);
  // 紅毛氈帽
  const hat = new THREE.Mesh(new THREE.SphereGeometry(0.37, 14, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), redMat);
  hat.position.y = 0.08;
  head.add(hat);
  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.07, 8, 16), whiteMat);
  hatBrim.rotation.x = Math.PI / 2;
  hatBrim.position.y = 0.1;
  head.add(hatBrim);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), whiteMat);
  pom.position.y = 0.44;
  head.add(pom);
  // 眼睛(朝 -z 跑)
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2a2a35 });
  for (const ex of [-0.12, 0.12]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
    eye.position.set(ex, 0.02, -0.3);
    head.add(eye);
  }
  bodyGroup.add(head);

  group.traverse(o => { if (o.isMesh) o.castShadow = true; });

  return {
    group, bodyGroup,
    parts: { legL, legR, armL, armR, head, board, scarfTail, boardGlow },
    // t: 時間, state: 'run'|'jump'|'roll'|'fall'
    animate(t, state, rollProg = 0) {
      const p = this.parts;
      const bg = this.bodyGroup;
      bg.position.y = 0; // 每幀重設,供滑板踩踏抬升安全疊加
      if (state === 'roll') {
        bg.rotation.x = -rollProg * Math.PI * 2;
        bg.scale.y = 0.75;
        p.legL.rotation.x = 1.6; p.legR.rotation.x = 1.6;
        p.armL.rotation.x = 1.2; p.armR.rotation.x = 1.2;
        return;
      }
      bg.rotation.x = 0;
      bg.scale.y = 1;
      if (state === 'jump' || state === 'fall') {
        p.legL.rotation.x = 0.7; p.legR.rotation.x = -0.4;
        p.armL.rotation.x = -2.4; p.armR.rotation.x = -2.4;
        bg.rotation.x = 0.15;
      } else {
        const s = Math.sin(t * 13);
        const c = Math.cos(t * 13);
        p.legL.rotation.x = s * 1.05;
        p.legR.rotation.x = -s * 1.05;
        p.armL.rotation.x = -s * 0.95;
        p.armR.rotation.x = s * 0.95;
        bg.position.y = Math.abs(c) * 0.07;
        bg.rotation.x = 0.14;
        p.scarfTail.rotation.x = 0.4 + c * 0.3;
      }
      p.head.rotation.y = Math.sin(t * 2) * 0.06;
    },
  };
}

// 聖誕老公公(追逐者)
function makeSanta() {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const redMat = new THREE.MeshPhongMaterial({ color: 0xd7262c });
  const whiteMat = new THREE.MeshPhongMaterial({ color: 0xf7f3ea });
  const skinMat = new THREE.MeshPhongMaterial({ color: 0xffc9a8 });
  const blackMat = new THREE.MeshPhongMaterial({ color: 0x2a2a35 });
  const brownMat = new THREE.MeshPhongMaterial({ color: 0x8a5a3a });

  // 腿
  function makeLeg(x) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.9, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, 0.3), redMat);
    leg.position.y = -0.4;
    hip.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.55), blackMat);
    boot.position.set(0, -0.82, -0.12);
    hip.add(boot);
    bodyGroup.add(hip);
    return hip;
  }
  const legL = makeLeg(-0.24);
  const legR = makeLeg(0.24);

  // 軀幹(圓胖)
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 14), redMat);
  torso.scale.set(1, 1.15, 0.9);
  torso.position.y = 1.35;
  bodyGroup.add(torso);
  // 腰帶
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.18, 14), blackMat);
  belt.position.y = 1.1;
  bodyGroup.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.1),
    new THREE.MeshPhongMaterial({ color: 0xffc93c }));
  buckle.position.set(0, 1.1, -0.6);
  bodyGroup.add(buckle);

  // 手
  function makeArm(x) {
    const shoulder = new THREE.Group();
    shoulder.position.set(x, 1.72, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.62, 0.24), redMat);
    arm.position.y = -0.31;
    shoulder.add(arm);
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.28), whiteMat);
    cuff.position.y = -0.6;
    shoulder.add(cuff);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), skinMat);
    hand.position.y = -0.7;
    shoulder.add(hand);
    bodyGroup.add(shoulder);
    return shoulder;
  }
  const armL = makeArm(-0.62);
  const armR = makeArm(0.62);

  // 頭
  const head = new THREE.Group();
  head.position.y = 2.15;
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 14), skinMat);
  head.add(face);
  // 大白鬍子
  const beard = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 12), whiteMat);
  beard.position.set(0, -0.22, -0.12);
  beard.scale.set(1.1, 1.15, 0.85);
  head.add(beard);
  // 紅鼻子
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8),
    new THREE.MeshPhongMaterial({ color: 0xff6a5a }));
  nose.position.set(0, -0.02, -0.35);
  head.add(nose);
  // 生氣的白眉毛
  const browMat = whiteMat;
  for (const s of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.06), browMat);
    brow.position.set(s * 0.13, 0.14, -0.32);
    brow.rotation.z = s * -0.45;
    head.add(brow);
  }
  // 眼睛
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x2a2a35 });
  for (const ex of [-0.12, 0.12]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
    eye.position.set(ex, 0.06, -0.33);
    head.add(eye);
  }
  // 聖誕帽
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 10), redMat);
  hat.position.set(0, 0.5, 0.05);
  hat.rotation.x = 0.25;
  head.add(hat);
  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.08, 8, 14), whiteMat);
  hatBrim.rotation.x = Math.PI / 2;
  hatBrim.position.y = 0.28;
  head.add(hatBrim);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), whiteMat);
  pom.position.set(0, 0.72, 0.2);
  head.add(pom);
  bodyGroup.add(head);

  // 背後禮物袋
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 10), brownMat);
  sack.position.set(0, 1.6, 0.65);
  sack.scale.set(1, 1.2, 0.8);
  bodyGroup.add(sack);
  const sackRope = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 6, 10), brownMat);
  sackRope.position.set(0, 2.05, 0.55);
  sackRope.rotation.x = 1.2;
  bodyGroup.add(sackRope);

  group.traverse(o => { if (o.isMesh) o.castShadow = true; });

  return {
    group, bodyGroup,
    parts: { legL, legR, armL, armR, head },
    animate(t) {
      const p = this.parts;
      const bg = this.bodyGroup;
      const s = Math.sin(t * 12);
      const c = Math.cos(t * 12);
      p.legL.rotation.x = s * 1.15;
      p.legR.rotation.x = -s * 1.15;
      p.armL.rotation.x = -s * 1.0;
      p.armR.rotation.x = s * 1.0;
      bg.position.y = Math.abs(c) * 0.09;
      bg.rotation.x = 0.2;
      p.head.rotation.z = Math.sin(t * 6) * 0.08;
    },
  };
}