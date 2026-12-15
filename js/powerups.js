// ============ 道具系統(磁鐵 / 滑板 / 金幣加倍) ============
const Powerups = {
  TYPES: {
    magnet: { color: 0xd7262c, ribbon: 0xffe27a, icon: '🧲' },
    skateboard: { color: 0x3a9bdc, ribbon: 0xcfefff, icon: '🛹' },
    double: { color: 0xffc93c, ribbon: 0xd7262c, icon: '✨' },
  },

  // 5 種滑板造型(商店購買;classic 預設擁有)
  BOARD_STYLES: {
    classic:   { name: '經典聖誕', icon: '🎄', deck: 0xd7262c, accent: 0x2aa76a, trail: '255,120,120', price: 0 },
    halloween: { name: '萬聖節',   icon: '🎃', deck: 0xff7a1a, accent: 0x7a3ad9, trail: '255,160,60',  price: 300 },
    midautumn: { name: '中秋節',   icon: '🥮', deck: 0x2a4d8f, accent: 0xffc93c, trail: '255,220,120', price: 300 },
    newyear:   { name: '新年',     icon: '🧧', deck: 0xc21f30, accent: 0xffc93c, trail: '255,200,90',  price: 400 },
    aurora:    { name: '極光',     icon: '❄️', deck: 0x35d0c0, accent: 0x8a5cf5, trail: '120,255,230', price: 500 },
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

  // 建立滑板模型(依造型換色;供玩家踩踏用)
  makeBoard(styleId) {
    const st = this.BOARD_STYLES[styleId] || this.BOARD_STYLES.classic;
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