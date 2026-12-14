// ============ 道具系統(磁鐵 / 護盾 / 金幣加倍) ============
const Powerups = {
  TYPES: {
    magnet: { color: 0xd7262c, ribbon: 0xffe27a, icon: '🧲' },
    shield: { color: 0x3a9bdc, ribbon: 0xcfefff, icon: '🛡️' },
    double: { color: 0xffc93c, ribbon: 0xd7262c, icon: '✨' },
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
};