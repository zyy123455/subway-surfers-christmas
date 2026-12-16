// ============ 道具系統(磁鐵 / 滑板 / 金幣加倍 / 火箭) ============
const Powerups = {
  TYPES: {
    magnet: { color: 0xd7262c, ribbon: 0xffe27a, icon: '🧲' },
    skateboard: { color: 0x3a9bdc, ribbon: 0xcfefff, icon: '🛹' },
    double: { color: 0xffc93c, ribbon: 0xd7262c, icon: '✨' },
    rocket: { color: 0xff5533, ribbon: 0xffffff, icon: '🚀' },
  },

  // 5 種滑板造型(商店購買;classic 預設擁有)
  // mount:造型坐騎(角色騎乘而非踩板);無 mount 則為一般滑板
  BOARD_STYLES: {
    classic:   { name: '經典聖誕', icon: '🎄', deck: 0xd7262c, accent: 0x2aa76a, trail: '255,120,120', price: 0 },
    halloween: { name: '萬聖節',   icon: '💀', deck: 0xff7a1a, accent: 0x7a3ad9, trail: '255,160,60',  price: 30, mount: 'skeletonHorse', mountName: '骷髏馬' },
    midautumn: { name: '中秋節',   icon: '🐇', deck: 0x2a4d8f, accent: 0xffc93c, trail: '255,220,120', price: 30, mount: 'rabbit', mountName: '玉兔' },
    newyear:   { name: '新年',     icon: '🧧', deck: 0xc21f30, accent: 0xffc93c, trail: '255,200,90',  price: 40, mount: 'nian', mountName: '年獸' },
    aurora:    { name: '極光',     icon: '❄️', deck: 0x35d0c0, accent: 0x8a5cf5, trail: '120,255,230', price: 50 },
  },

  // 圖示 sprite(用 canvas 畫 emoji,無需外部檔案)
  iconSprite(emoji) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    ctx.font = '92px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 64, 70);
    const tex = new THREE.CanvasTexture(c);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthWrite: false,
    }));
    spr.scale.set(0.95, 0.95, 1);
    return spr;
  },

  // 建立道具:漂浮禮物盒 + 絲帶 + 圖示 + 光暈
  make(type) {
    const def = this.TYPES[type];
    const group = new THREE.Group();

    // 禮物盒本體
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.58, 0.72),
      new THREE.MeshPhongMaterial({
        color: def.color,
        emissive: new THREE.Color(def.color).multiplyScalar(0.28),
        shininess: 70,
      })
    );
    box.castShadow = true;
    group.add(box);

    // 絲帶(十字)
    const ribbonMat = new THREE.MeshPhongMaterial({ color: def.ribbon, emissive: 0x443311, shininess: 40 });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.6, 0.16), ribbonMat);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.76), ribbonMat);
    group.add(r1, r2);

    // 圖示(懸浮在盒子上方)
    const icon = this.iconSprite(def.icon);
    icon.position.y = 0.95;
    group.add(icon);

    // 光暈
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeCircleSprite('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'),
      transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(2.4, 2.4, 1);
    group.add(glow);

    return { group, type, baseY: 1.15, phase: Math.random() * Math.PI * 2 };
  },

  // ============ 造型坐騎(角色騎乘) ============
  // 每隻坐騎回傳 group,userData 含 { lift, tick(t), glow };角色坐上背部
  makeMount(styleId) {
    const st = this.BOARD_STYLES[styleId] || this.BOARD_STYLES.classic;
    if (st.mount === 'rabbit') return this.makeRabbit(st);
    if (st.mount === 'nian') return this.makeNian(st);
    if (st.mount === 'skeletonHorse') return this.makeSkeletonHorse(st);
    return null;
  },

  // 通用:坐騎光暈拖尾
  mountGlow(st) {
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeCircleSprite(`rgba(${st.trail},0.85)`, `rgba(${st.trail},0)`),
      transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(3.2, 1.8, 1);
    glow.position.set(0, 0.1, 0.4);
    return glow;
  },

  // 🐇 玉兔(中秋節):白色長耳兔,蹦跳前進
  makeRabbit(st) {
    const g = new THREE.Group();
    const furMat = new THREE.MeshPhongMaterial({ color: 0xf7f3ea, shininess: 30 });
    const innerEarMat = new THREE.MeshPhongMaterial({ color: 0xffb5c2, shininess: 20 });
    const darkMat = new THREE.MeshPhongMaterial({ color: 0x2a2a35 });
    const pinkMat = new THREE.MeshPhongMaterial({ color: 0xff8fa0 });

    // 身體(鵝卵形,玩家坐其背)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 16), furMat);
    body.scale.set(0.95, 0.8, 1.35);
    body.position.set(0, 0.52, 0.15);
    g.add(body);

    // 金色鞍辔(中秋主題,從後方/側面清楚可見)
    const saddleMat = new THREE.MeshPhongMaterial({ color: 0xffc93c, shininess: 70 });
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.9), saddleMat);
    saddle.position.set(0, 0.78, 0.15);
    g.add(saddle);
    // 鞍邊金球裝飾
    for (const sx of [-1, 1]) {
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), saddleMat);
      pom.position.set(sx * 0.35, 0.78, -0.25);
      g.add(pom);
      const pom2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), saddleMat);
      pom2.position.set(sx * 0.35, 0.78, 0.55);
      g.add(pom2);
    }

    // 頭(朝 -z 前方)
    const head = new THREE.Group();
    head.position.set(0, 0.82, -0.75);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 16), furMat);
    head.add(skull);
    // 長耳(兩隻,向後微傾)
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.85, 10), furMat);
      ear.position.set(sx * 0.16, 0.55, 0.05);
      ear.rotation.z = sx * -0.18;
      ear.rotation.x = -0.15;
      head.add(ear);
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.7, 8), innerEarMat);
      inner.position.set(sx * 0.16, 0.53, -0.03);
      inner.rotation.z = sx * -0.18;
      inner.rotation.x = -0.15;
      head.add(inner);
    }
    // 眼睛 + 鼻子
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), darkMat);
      eye.position.set(sx * 0.14, 0.06, -0.3);
      head.add(eye);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), pinkMat);
    nose.position.set(0, -0.06, -0.34);
    head.add(nose);
    g.add(head);

    // 絨毛尾巴(+z 後方,加大 + 金色彩帶,從後方清楚可見)
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), furMat);
    tail.position.set(0, 0.55, 0.95);
    g.add(tail);
    const ribbonMat = new THREE.MeshPhongMaterial({ color: 0xffc93c, shininess: 80 });
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 8, 16), ribbonMat);
    ribbon.position.set(0, 0.55, 0.85);
    ribbon.rotation.x = Math.PI / 2;
    g.add(ribbon);

    // 腿(前小腿 + 後大腿;樞軸供蹦跳動畫)
    const legs = [];
    function leg(x, z, big) {
      const hip = new THREE.Group();
      hip.position.set(x, big ? 0.42 : 0.5, z);
      const thigh = new THREE.Mesh(
        new THREE.CylinderGeometry(big ? 0.16 : 0.09, big ? 0.12 : 0.07, big ? 0.42 : 0.5, 10), furMat);
      thigh.position.y = -(big ? 0.21 : 0.25);
      hip.add(thigh);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.14 : 0.1, 10, 10), furMat);
      foot.scale.set(1, 0.6, 1.5);
      foot.position.set(0, -(big ? 0.42 : 0.5), -0.06);
      hip.add(foot);
      g.add(hip);
      legs.push({ hip, big });
      return hip;
    }
    leg(-0.3, -0.45, false); leg(0.3, -0.45, false);   // 前腿
    leg(-0.34, 0.5, true); leg(0.34, 0.5, true);       // 後大腿

    const glow = this.mountGlow(st);
    glow.scale.set(4.0, 2.4, 1);
    glow.material.opacity = 0.9;
    g.add(glow);

    g.userData = {
      lift: 1.3, baseScale: 1.5, glow,
      tick(t) {
        // 蹦跳:身體上下 + 耳朵擺動 + 腿伸縮
        const hop = Math.abs(Math.sin(t * 7)) * 0.16;
        body.position.y = 0.52 + hop;
        head.position.y = 0.82 + hop * 1.2;
        head.rotation.x = Math.sin(t * 7) * 0.08;
        tail.position.y = 0.55 + hop;
        ribbon.position.y = 0.55 + hop;
        for (const { hip, big } of legs) {
          hip.rotation.x = Math.sin(t * 7 + (big ? Math.PI : 0)) * (big ? 0.5 : 0.35);
        }
      },
    };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  },

  // 🐲 年獸(過年):紅金配色神獸,怒目圓瞪、奔跑前進
  makeNian(st) {
    const g = new THREE.Group();
    const redMat = new THREE.MeshPhongMaterial({ color: 0xc21f30, shininess: 40 });
    const darkRedMat = new THREE.MeshPhongMaterial({ color: 0x8f1220, shininess: 30 });
    const goldMat = new THREE.MeshPhongMaterial({ color: 0xffc93c, shininess: 80 });
    const darkMat = new THREE.MeshPhongMaterial({ color: 0x2a1518 });
    const whiteMat = new THREE.MeshPhongMaterial({ color: 0xfff6e0 });

    // 身體(紅色獅身,金色鬃毛圍一圈)
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 16), redMat);
    body.scale.set(1.0, 0.85, 1.4);
    body.position.set(0, 0.62, 0.2);
    g.add(body);

    // 金色鬃毛(一圈圓錐)
    const mane = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 8), goldMat);
      spike.position.set(Math.cos(a) * 0.55, 0.72 + Math.sin(a) * 0.4, -0.62);
      spike.rotation.x = Math.PI / 2;
      spike.rotation.z = -a;
      mane.add(spike);
    }
    g.add(mane);

    // 頭(朝 -z 前方;大頭、金角、圓眼)
    const head = new THREE.Group();
    head.position.set(0, 1.0, -0.85);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 16), redMat);
    head.add(skull);
    // 口鼻(白色突出)
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), whiteMat);
    muzzle.scale.set(1.1, 0.8, 1.0);
    muzzle.position.set(0, -0.12, -0.32);
    head.add(muzzle);
    // 鼻孔
    for (const sx of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), darkMat);
      nostril.position.set(sx * 0.08, -0.1, -0.5);
      head.add(nostril);
    }
    // 金角(兩隻向後彎)
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 10), goldMat);
      horn.position.set(sx * 0.24, 0.42, 0.05);
      horn.rotation.z = sx * -0.5;
      horn.rotation.x = -0.4;
      head.add(horn);
    }
    // 大眼(白眼球 + 黑瞳 + 金眉)
    for (const sx of [-1, 1]) {
      const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), whiteMat);
      eyeW.position.set(sx * 0.18, 0.1, -0.3);
      head.add(eyeW);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), darkMat);
      pupil.position.set(sx * 0.18, 0.1, -0.39);
      head.add(pupil);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), goldMat);
      brow.position.set(sx * 0.18, 0.24, -0.32);
      brow.rotation.z = sx * 0.35;
      head.add(brow);
    }
    // 耳
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), darkRedMat);
      ear.scale.set(0.6, 1, 0.5);
      ear.position.set(sx * 0.36, 0.3, 0.05);
      head.add(ear);
    }
    g.add(head);

    // 尾巴(金色毛球)
    const tail = new THREE.Group();
    tail.position.set(0, 0.7, 1.0);
    const tailStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.4, 8), darkRedMat);
    tailStem.rotation.x = Math.PI / 2.4;
    tail.add(tailStem);
    const tailPuff = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), goldMat);
    tailPuff.position.set(0, 0.16, 0.2);
    tail.add(tailPuff);
    g.add(tail);

    // 腿(四隻;粗腿金蹄)
    const legs = [];
    function leg(x, z) {
      const hip = new THREE.Group();
      hip.position.set(x, 0.45, z);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.5, 10), redMat);
      thigh.position.y = -0.25;
      hip.add(thigh);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.12, 10), goldMat);
      hoof.position.y = -0.52;
      hip.add(hoof);
      g.add(hip);
      legs.push(hip);
    }
    leg(-0.34, -0.4); leg(0.34, -0.4);   // 前腿
    leg(-0.38, 0.6); leg(0.38, 0.6);     // 後腿

    const glow = this.mountGlow(st);
    glow.scale.set(3.6, 2.0, 1);
    g.add(glow);

    g.userData = {
      lift: 1.7, baseScale: 1.6, glow,
      tick(t) {
        // 奔馳:身體起伏 + 頭前后點 + 腿交替 + 尾巴擺
        const gallop = Math.abs(Math.sin(t * 8)) * 0.12;
        body.position.y = 0.62 + gallop;
        head.position.y = 1.0 + gallop * 1.1;
        head.rotation.x = Math.sin(t * 8) * 0.1;
        tail.rotation.x = Math.sin(t * 8) * 0.3;
        for (let i = 0; i < legs.length; i++) {
          legs[i].rotation.x = Math.sin(t * 8 + (i % 2 ? Math.PI : 0) + (i < 2 ? 0 : Math.PI / 2)) * 0.55;
        }
      },
    };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  },

  // 💀 骷髏馬(萬聖節):白骨戰馬,幽綠鬼火、飄浮前進
  makeSkeletonHorse(st) {
    const g = new THREE.Group();
    const boneMat = new THREE.MeshPhongMaterial({ color: 0xb8b4a8, shininess: 15 });
    const darkBoneMat = new THREE.MeshPhongMaterial({ color: 0x8a8678, shininess: 10 });
    const ghostMat = new THREE.MeshPhongMaterial({
      color: 0x7dffb0, emissive: 0x1f8f4f, transparent: true, opacity: 0.85,
    });

    // 身體(肋骨造型:脊椎 + 一排肋骨弧)
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 8), boneMat);
    spine.rotation.x = Math.PI / 2;
    spine.position.set(0, 0.85, 0.1);
    g.add(spine);
    for (let i = 0; i < 6; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 8, 14, Math.PI), boneMat);
      rib.position.set(0, 0.85, -0.45 + i * 0.24);
      rib.rotation.z = Math.PI; // 弧朝下
      rib.scale.set(1, 1, 1);
      g.add(rib);
    }
    // 骨盆 + 胸腔骨
    const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 12), darkBoneMat);
    pelvis.scale.set(1, 0.8, 0.9);
    pelvis.position.set(0, 0.82, 0.75);
    g.add(pelvis);

    // 幽綠火焰鞍(萬聖主題,從後方清楚可見)
    const saddleFlame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeCircleSprite('rgba(80,220,140,0.9)', 'rgba(80,220,140,0)'),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    saddleFlame.scale.set(1.0, 0.7, 1);
    saddleFlame.position.set(0, 1.0, 0.3);
    g.add(saddleFlame);

    // 頭(馬頭骨:長口鼻、眼窩幽綠鬼火)
    const head = new THREE.Group();
    head.position.set(0, 1.15, -0.85);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 14), boneMat);
    skull.scale.set(0.9, 0.95, 1.1);
    head.add(skull);
    // 口鼻(向前突出)
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.5), boneMat);
    snout.position.set(0, -0.12, -0.35);
    head.add(snout);
    // 眼窩(幽綠鬼火球)
    for (const sx of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), ghostMat);
      socket.position.set(sx * 0.13, 0.05, -0.2);
      head.add(socket);
    }
    // 頎骨(下頜)
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.35), darkBoneMat);
    jaw.position.set(0, -0.24, -0.3);
    head.add(jaw);
    // 馬耳
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 8), boneMat);
      ear.position.set(sx * 0.14, 0.3, 0.0);
      head.add(ear);
    }
    g.add(head);

    // 鬃毛(幽綠火焰,一排小Sprite)
    for (let i = 0; i < 6; i++) {
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({
        map: makeCircleSprite('rgba(125,255,176,0.9)', 'rgba(125,255,176,0)'),
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      flame.scale.set(0.5, 0.7, 1);
      flame.position.set(0, 1.15 + i * 0.02, -0.5 + i * 0.22);
      g.add(flame);
    }

    // 尾巴(骨節尾 + 綠焰末)
    const tail = new THREE.Group();
    tail.position.set(0, 0.9, 1.0);
    for (let i = 0; i < 4; i++) {
      const seg = new THREE.Mesh(new THREE.SphereGeometry(0.07 - i * 0.012, 8, 8), boneMat);
      seg.position.set(0, -i * 0.05, i * 0.14);
      tail.add(seg);
    }
    const tailFlame = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeCircleSprite('rgba(125,255,176,0.9)', 'rgba(125,255,176,0)'),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    tailFlame.scale.set(0.5, 0.5, 1);
    tailFlame.position.set(0, -0.15, 0.55);
    tail.add(tailFlame);
    g.add(tail);

    // 腿(細骨腿,馬蹄;飄浮感)
    const legs = [];
    function leg(x, z) {
      const hip = new THREE.Group();
      hip.position.set(x, 0.75, z);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.42, 8), boneMat);
      upper.position.y = -0.21;
      hip.add(upper);
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.36, 8), darkBoneMat);
      lower.position.y = -0.58;
      hip.add(lower);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 8), ghostMat);
      hoof.position.y = -0.8;
      hip.add(hoof);
      g.add(hip);
      legs.push(hip);
    }
    leg(-0.26, -0.4); leg(0.26, -0.4);   // 前腿
    leg(-0.3, 0.7); leg(0.3, 0.7);       // 後腿

    const glow = this.mountGlow(st);
    glow.material.color.setHex(0x4fdf88);
    glow.scale.set(2.2, 1.3, 1);
    glow.material.opacity = 0.4;
    g.add(glow);

    g.userData = {
      lift: 1.5, baseScale: 1.5, glow,
      tick(t) {
        // 飄浮奔馳:整體微浮 + 頭搖 + 腿騰空踏步 + 尾擺
        const float = Math.sin(t * 3) * 0.06;
        g.position.y = float;
        head.position.y = 1.15 + Math.sin(t * 5) * 0.05;
        head.rotation.x = Math.sin(t * 5) * 0.08;
        tail.rotation.x = Math.sin(t * 4) * 0.25;
        for (let i = 0; i < legs.length; i++) {
          legs[i].rotation.x = Math.sin(t * 6 + (i % 2 ? Math.PI : 0) + (i < 2 ? 0 : Math.PI / 2)) * 0.45;
        }
      },
    };
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  },

  // 建立滑板模型(依造型換色;供玩家踩踏用)
  makeBoard(styleId) {
    const st = this.BOARD_STYLES[styleId] || this.BOARD_STYLES.classic;
    // 造型坐騎:優先使用坐騎模型
    if (st.mount) {
      const mount = this.makeMount(styleId);
      if (mount) return mount;
    }
    const g = new THREE.Group();
    const deckMat = new THREE.MeshPhongMaterial({ color: st.deck, shininess: 80 });
    const accMat = new THREE.MeshPhongMaterial({ color: st.accent, shininess: 60 });

    // 板面(加大,讓玩家在腳下清楚看到)
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.13, 3.1), deckMat);
    deck.position.y = 0.17;
    deck.castShadow = true;
    g.add(deck);

    // 板頭/板尾(上翹半圓,加大)
    for (const sz of [-1, 1]) {
      const tip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.67, 0.67, 0.13, 16, 1, false, 0, Math.PI), deckMat);
      tip.rotation.x = Math.PI / 2;
      tip.rotation.z = sz > 0 ? 0 : Math.PI;
      tip.position.set(0, 0.23, sz * 1.55);
      g.add(tip);
    }

    // 造型條紋(點綴色,更寬更明顯)
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.37, 0.14, 0.62), accMat);
    stripe.position.set(0, 0.17, 0);
    g.add(stripe);

    // 造型徽章(板面中央小球)
    const badge = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), accMat);
    badge.position.set(0, 0.3, -0.75);
    g.add(badge);

    // 輪子 x4(加大,貼地)
    const wheelMat = new THREE.MeshPhongMaterial({ color: 0x2a2a35, shininess: 90 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 14), wheelMat);
        w.rotation.z = Math.PI / 2;
        w.position.set(sx * 0.52, 0.07, sz * 1.0);
        g.add(w);
      }
    }

    // 造型光暈(拖尾感,加大加亮)
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeCircleSprite(`rgba(${st.trail},0.9)`, `rgba(${st.trail},0)`),
      transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.set(3.4, 1.9, 1);
    glow.position.y = 0.1;
    g.add(glow);
    g.userData.glow = glow;

    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  },
};