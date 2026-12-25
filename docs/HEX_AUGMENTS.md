# 海克斯强化（Hex Augments）技能系统

更新于 2026-12-26。本系统受 LoL 斗魂竞技场 / 大乱斗海克斯强化与平台射击构筑玩法（ROUNDS / Stick Fight）启发，专为《混枪大乱战》的 2D 平台击退对局设计，在全模式（人机、同屏双人、战役、自定义、训练场与联机对战）中由 Rust 核心以 60 Hz 确定性规则权威结算。

## 1. 构筑规则

- **槽位上限**：每名玩家最多携带 **3 个**海克斯强化（`MAX_HEX_SLOTS = 3`），支持 P1 / P2 独立配置并自动持久化至 `SaveStore`（兼容 v2 旧档无 `hexes` 字段平滑迁移）。
- **品阶体系**：共 **12 个**强化，分为 **棱彩（Prismatic） / 黄金（Gold） / 白银（Silver）** 三个品阶，各 4 个。
- **棱彩上限**：每名玩家最多携带 **1 个**棱彩海克斯（`MAX_PRISMATIC_HEXES = 1`）；在配置面板点击新的棱彩海克斯时自动替换旧棱彩。
- **推荐流派预设**：内置 4 套开箱即用的构筑方案（`军火狂潮`、`御风狙神`、`爆破玻璃炮`、`绝境反打`），并支持训练场内通过底部试枪坞 `⬡ 海克斯` 按钮实时热切换。
- **确定性隔离**：每个角色的海克斯随机流独立于对局主随机流（`seed ^ 0x51a7_3c91 ^ actor_index * 0x9e37_79b9`）；未装备海克斯时对局行为与黄金回放（`golden.json`）保持 100% 比特兼容。

## 2. 全量 12 项海克斯强化清单

### 棱彩（Prismatic · 规则颠覆级，限 1 个）

| ID | 名称 | 标签 | 核心效果 |
| --- | --- | --- | --- |
| `arsenal-drop` | 天降军火 | 定时发枪 · 保底终极 | 每存活 **12 秒** 自动发放 1 把随机标准武器，每第 **3 次** 发放必定为**终极武器**（加特林 / 重炮狙 / 地狱火箭筒）；HUD 实时显示倒计时与终极进度（`0/3` → `★终极`）。 |
| `triple-jump` | 御风三段 | 空中三段跳 · 机动提升 | 空中跳跃上限由 2 次提升至 **3 次**，跳跃力 **+10%**，移动速度 **+8%**；客户端 WASM 预测同步三段跳状态。 |
| `glass-cannon` | 玻璃大炮 | 高风险 · 高压制 | 造成击退 **+35%**、弹速 **+15%**；代价是自身承受击退 **+28%**。 |
| `martyrdom-nova` | 绝境核爆 | 换弹震荡 · 出界核爆 | 完成换弹时触发半径 `165 px` / `950` 冲击波震开近身敌人；出界瞬间引爆半径 `240 px` / `1600` 超大核爆，均对自身免疫。 |

### 黄金（Gold · 核心流派引擎）

| ID | 名称 | 标签 | 核心效果 |
| --- | --- | --- | --- |
| `last-mag-surge` | 决胜末弹 | 残弹重击 | 弹匣最后 **25%**（至少 2 发；2 发弹匣为最后 1 发）子弹附带 **+45%** 击退并带有高亮强化轨迹。 |
| `longshot-grow` | 越飞越狠 | 远距增伤 | 弹丸飞行超过 `200 px` 后随距离线性增幅击退，至 `750 px` 最高 **+42%**。 |
| `bounty-rampage` | 越战越勇 | 击杀滚雪球 | 击出对手立即**补满当前弹匣**、额外获得 **+1 枚炸弹**，并进入 **6 秒狂热**（射速 +22% / 移速 +10%，角色周身燃起炽橙狂热光环）。 |
| `clutch-anchor` | 背水一战 | 绝境反打 | 逼近地图左右边缘（`x < 220` 或 `x > 1060`）或承受高击退（`|impulse.x| >= 500`）时自动激活：受击击退 **-28%**、输出击退 **+25%**，脚下显现金色锚定环。 |

### 白银（Silver · 手感与经济稳健增强）

| ID | 名称 | 标签 | 核心效果 |
| --- | --- | --- | --- |
| `sleight-of-hand` | 快手装填 | 极速换弹 · 稳姿减推 | 换弹耗时 **-35%**，且换弹完成瞬间将当前水平击退速度直接削减 **35%**。 |
| `steady-stance` | 重装下盘 | 控枪减震 · 立足稳固 | 开火后坐力 **-45%**；双脚站立平台时承受击退 **-14%**。 |
| `bomb-belt` | 爆破腰带 | 弹药充沛 · 减免自伤 | 每条命初始炸弹 **+3**、投弹冷却 **-30%**、爆炸半径 **+18%**、自爆击退 **-50%**。 |
| `rapid-trigger` | 超频扳机 | 高频连射 · 弹道加速 | 开火间隔 **-14%**，弹丸初速 **+12%**。 |

## 3. 代码与协议结构

- **内容源与导出**：`web/src/content/hexes.ts` 为前端唯一定义源，`EXPORT_CONTENT=1 pnpm vitest run tests/tools/export-content.test.ts` 导出 `server/crates/content/data/hexes.json` 供 Rust `gunbrawl-content` 哈希校验。
- **Rust 权威逻辑**：`server/crates/core/src/hex.rs` 实现全部 12 项修饰系数、定时发枪与触发事件，接入 `actor.rs` / `movement.rs` / `combat.rs` / `grenade.rs` / `life.rs` / `simulation.rs`。
- **协议 v5**：`PROTO_VERSION` 升级至 `5`（`server/crates/proto` 与 `web/src/net/protocol.ts` 同步），`SlotView`、`C2S::CreateRoom`、`C2S::JoinRoom`、`PrivateActor` 携带 `hexes`；`PrivateAction::SetTrainingHexes` 支持训练场热切换；`ActorSnap` 以紧凑的 `flags`（`frenzy` / `clutch`）+ `arsenal_state: u8` + `frenzy_tenths: u8` 同步局内实时状态（4 人 20 弹丸快照仍严格小于 `900 B`）；新增 `EVENT_HEX = 15`。
- **WASM 客户端预测**：`server/crates/predict/src/lib.rs` 导出 `gb_set_hex_state(solo, hex_mask, frenzy_tenths)`，构建到 `web/public/predict.wasm?v=10`，无缝预测三段跳与狂热移速加成。
- **UI / HUD / 表现层**：
  - 选配弹窗：`web/src/ui/loadout/HexPicker.ts`、`web/src/ui/loadout/hex.css`（主菜单、顶部导航、暂停面板、训练场试枪坞四入口互通）。
  - 实时 HUD：`web/src/ui/MatchHUD.ts` 在角色卡片底部展示已装备海克斯微芯片、`天降军火` 实时读秒/终极进度、`越战越勇` 狂热倒计时与 `背水一战` 激活高亮。
  - 特效与音效：`web/src/presentation/FieldLayer.ts`、`ArenaRenderer.ts`、`SoundEffects.ts` 提供棱彩六边形爆发特效、狂热光环、背水金环与终极军火三音阶提示音。
