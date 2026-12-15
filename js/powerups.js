// ============ 道具系統(磁鐵 / 護盾 / 金幣加倍 / 噴射背包) ============
const Powerups = {
  TYPES: {
    magnet: { color: 0xd7262c, ribbon: 0xffe27a, glow: 'rgba(255,96,96,0.95)' },
    shield: { color: 0x3a9bdc, ribbon: 0xcfefff, glow: 'rgba(110,200,255,0.95)' },
    double: { color: 0xffc93c, ribbon: 0xd7262c, glow: 'rgba(255,214,100,0.95)' },
    jetpack: { color: 0xff7a1a, ribbon: 0xffe27a, glow: 'rgba(255,150,60,0.95)' },
  },

  // 3D 道具圖示:馬蹄鐵磁鐵 / 盾徽 / 雙金幣(比 emoji 更精緻,隨禮物盒一起旋轉)
  makeIcon(type) {
    const g = new THREE.Group();
    if (type === 'magnet') {
      const red = new THREE.MeshPhongMaterial({ color: 0xd7262c, emissive: 0x551111, shininess: 80 });
      const silver = new THREE.MeshPhongMaterial({ color: 0xe8e8f0, emissive: 0x333340, shininess: 120 });
      // 弧形磁體(開口朝下)
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.09, 10, 24, Math.PI), red));
      for (const s of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.18), red);
        leg.position.set(s * 0.26, -0.13, 0);
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), silver);
        tip.position.set(s * 0.26, -0.31, 0);
        g.add(leg, tip);
      }
    } else if (type === 'shield') {
      // 盾形(Extrude 幾何)
      const shape = new THREE.Shape();
      shape.moveTo(0, 0.34);
      shape.lineTo(0.27, 0.22);
      shape.lineTo(0.27, -0.02);
      shape.quadraticCurveTo(0.27, -0.26, 0, -0.36);
      shape.quadraticCurveTo(-0.27, -0.26, -0.27, -0.02);
      shape.lineTo(-0.27, 0.22);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.07, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.025, bevelSegments: 2,
      });
      geo.center();
      g.add(new THREE.Mesh(geo, new THREE.MeshPhongMaterial({
        color: 0x3a9bdc, emissive: 0x113355, shininess: 100,
      })));
      // 白色十字徽章
      const white = new THREE.MeshPhongMaterial({ color: 0xf7f3ea, emissive: 0x444444 });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.3, 0.03), white);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.03), white);
      c1.position.z = c2.position.z = 0.06;
      g.add(c1, c2);
    } else if (type === 'jetpack') {
      // 噴射背包:雙槽紅色燃料槽＋金色束環＋向下噴焰
      const tank = new THREE.MeshPhongMaterial({ color: 0xd7262c, emissive: 0x551111, shininess: 90 });
      const band = new THREE.MeshPhongMaterial({ color: 0xffc93c, emissive: 0x664d00, shininess: 100 });
      const flame = new THREE.MeshBasicMaterial({ color: 0xffa030 });
      for (const s of [-1, 1]) {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 12), tank);
        t.position.set(s * 0.14, 0.05, 0);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), band);
        cap.position.set(s * 0.14, 0.26, 0);
        cap.scale.y = 0.7;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.022, 6, 14), band);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(s * 0.14, 0.02, 0);
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 10), flame);
        f.rotation.x = Math.PI;
        f.position.set(s * 0.14, -0.3, 0);
        g.add(t, cap, ring, f);
      }
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.1), band);
      strap.position.set(0, 0.12, 0.09);
      g.add(strap);
    } else {
      const gold = new THREE.MeshPhongMaterial({ color: 0xffc93c, emissive: 0x886600, shininess: 110 });
      const coinGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.05, 20);
      const c1 = new THREE.Mesh(coinGeo, gold);
      c1.rotation.x = Math.PI / 2;
      c1.position.set(-0.09, 0.06, -0.03);
      const c2 = new THREE.Mesh(coinGeo, gold);
      c2.rotation.x = Math.PI / 2;
      c2.position.set(0.09, -0.06, 0.03);
      g.add(c1, c2);
    }
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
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

    // 圖示(懸浮在盒子上方,3D 模型緩慢自轉)
    const icon = this.makeIcon(type);
    icon.position.y = 1.1;
    icon.scale.setScalar(1.35);
    group.add(icon);

    // 光暈:主題色、不受霧影響,遠處也能像燈塔一樣被看見
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: makeCircleSprite(def.glow, 'rgba(255,255,255,0)'),
      transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    glow.scale.set(3.2, 3.2, 1);
    group.add(glow);

    return { group, type, baseY: 1.15, phase: Math.random() * Math.PI * 2, icon };
  },
};