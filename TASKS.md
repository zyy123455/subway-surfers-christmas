# 🎮 Subway Surfers Christmas — 組員分工與開發指南

> **老師規定**:每位組員負責並「簽名」一個部分。
> 簽名方式:**git commit 使用各自帳號** — commit 記錄的作者就是每個人的簽名,老師從 commit history 就能看出誰做了什麼。

---

## 👥 分工總表

| 組員 | 負責部分 | 主要檔案 | 你的分支 |
|---|---|---|---|
| (填名字) | **A · 角色與動畫** | `js/characters.js` | `feature/character` |
| (填名字) | **B · 場景與氛圍** | `js/world.js` | `feature/world` |
| (填名字) | **C · 障礙物與關卡** | `js/obstacles.js` | `feature/obstacles` |
| (填名字) | **D · 核心玩法與 UI** | `js/main.js`、`js/powerups.js`、`js/util.js`、`index.html` | `feature/gameplay-ui` |

> ⚠️ **重要**:每人只改自己「主要檔案」欄的檔案,這樣最後合併時才不會互相衝突。

---

## 📋 各組待辦清單

### A · 角色與動畫 — `js/characters.js`
- [ ] 打磨跑酷小孩的奔跑動畫(手腳擺動更自然)
- [ ] 新增「落地滾動」動畫(跳躍著地後)
- [ ] 新增老公公「追上玩家」時的動畫(抓人/笑)
- [ ] 新增玩家「被抓住」的掙扎動畫
- [ ] (進階)角色配色自訂

### B · 場景與氛圍 — `js/world.js`
- [ ] 新增建築類型(教堂、鐘塔、商店街)
- [ ] 增加屋頂積雪層次
- [ ] 新增松樹/路燈/拱門的多種變化
- [ ] 優化雪花粒子(密度、飄落軌跡)
- [ ] 新增遠方天際線視差層
- [ ] (進階)節日燈飾/極光

### C · 障礙物與關卡 — `js/obstacles.js`
- [ ] 新增障礙物類型(冰面、會移動的障礙)
- [ ] 設計新的障礙組合模式
- [ ] 優化難度遞增(速度加快時生成更密集)
- [ ] 新增火車變化(雙層、開放式車廂)
- [ ] (進階)特殊事件障礙(雪崩、冰柱掉落)

### D · 核心玩法與 UI — `js/main.js`、`js/powerups.js`、`js/util.js`、`index.html`
- [ ] 新增道具(噴射背包、超級跳躍)
- [ ] 新增設定選單(音效開關、難度選擇)
- [ ] 新增最高分記錄(localStorage)
- [ ] 優化 HUD 版面與動畫
- [ ] 新增更多音效
- [ ] (進階)新手教學畫面

---

## 🔧 開發流程(每位組員都要照做)

### 第 1 步:Clone repo
```bash
git clone https://github.com/zyy123455/subway-surfers-christmas.git
cd subway-surfers-christmas
```

### 第 2 步:設定「你自己的」git 帳號 ⭐(這就是你的簽名!)
```bash
git config user.name "你的名字"
git config user.email "你的github@email.com"
```
> 這樣你之後的每個 commit 都會顯示是你的名字,老師就能看出哪部分是誰做的。

### 第 3 步:切到你的分支
```bash
# A 組(角色):  git checkout feature/character
# B 組(場景):  git checkout feature/world
# C 組(障礙):  git checkout feature/obstacles
# D 組(玩法):  git checkout feature/gameplay-ui
```

### 第 4 步:開發 → commit → push(重複執行)
```bash
# 改完你自己負責的檔案後
git add .
git commit -m "描述你改了什麼"
git push origin 你的分支名稱
```

### 第 5 步:全部完成後,合併回 main(由負責人或老師指示)
```bash
git checkout main
git merge feature/你的分支
git push origin main
```

> **🔀 合併小提醒(重要)**:
> - 建議**一個一個合併**:先merge A 的部分 → 開遊戲測試 → 沒問題再 merge B 的部分,不要等全部一起合。
> - 每次合併後**開遊戲測試**,確認正常再繼續。
> - 因為每人**只改自己的檔案**,合併幾乎不會衝突,不用太緊張。
> - 建議由**負責人**統一做最後的合併＋測試,或依老師指示。

---

## ❓ 常見問題
- **不確定能改哪些檔案?** → 看上面的「分工總表」,只改自己那欄。
- **commit 顯示的名字不對?** → 重新檢查第 2 步的 `git config user.name` / `user.email`。
- **想確認自己做了什麼?** → 執行 `git log` 看 commit 記錄。
- **檔案衝突了怎麼辦?** → 找負責該檔案的組員一起商量,別硬改。