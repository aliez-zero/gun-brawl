# 角色动画与蒙皮制作流程 · 全五角色通用管线

更新于 2026-12-26（升级至 `humanoid-rig-v8`）。当前全五角色采用**黄金 5.5 头身原生 1:1 英雄骨架 + Soft-IK 抗膝盖弹跳 + 体积保持球面 PSD 蒙皮 + 双段脊柱躯干 + 体积守恒挤压拉伸 / 2.5D 转身透视缩窄 + 击退惯性姿态 + 2D Verlet 多节点柔体布料 + WebGL/Canvas 双端 6 态实时微表情 + 平台落地投影与动作耦合微特效**管线。

## 路线和实际变化

保留 TypeScript + Phaser 3.90，使用原创部件、可编辑关键帧曲线、现有双手 / 双腿 IK 和双骨权重蒙皮。WebGL 实战通过 Phaser 原生 `Rope` 三角条带渲染，不增加第三方依赖、付费工具或外部美术资源。Canvas 外观编辑器使用相同骨架和顶点，逐三角形变换小块纹理。

“专业骨骼方案”通常包含网格 / 权重、曲线编辑、动画混合、IK、换装与挂点。本项目先实现其中适合当前 2D 角色的子集，没有接入 Spine / DragonBones，也没有制作一套图形化动画编辑器。

| 能力 | 当前牛仔样板 | 边界 |
| --- | --- | --- |
| 网格和权重 | 全部 5 套服装的 8 条肢段 + 双段脊柱躯干（9 组 × 10 行 = 40 顶点/网格）采用体积保持双角蒙皮 + PSD，按服装材质区分 `SKIN_PROFILES` | 头、帽、靴与手掌保持刚性挂件；Phaser Canvas 回退渲染器不支持 `Rope` |
| 步态与脚底 | 40 / 120 / 230 / 300 px/s 全速段脚跟着地 → 全掌零滑移支撑 → 蹬离脚掌滚转，Hermite 切线连续 | 地面支撑基于水平速度与步相匹配，未引入斜坡地形 IK |
| 动作混合 | 连续混合待机、走/跑、转身过渡、起跳、二段跳收腿、下落、落地缓冲与连射后坐 | 参数在 TS 中配置，无独立图形化时间轴编辑器 |
| 二级动力学 | 6 通道闭式解析弹簧（`Spring1D` / `HumanSecondaryDynamics`）：加速前倾、胸廓后坐波、头部稳定滞后、外衣/披风、领巾鞭甩、帽饰微颤，支持 `dt === 0` 精确冻结 | 刚体/单自由度等效摆，非多质点网格布料模拟 |
| 表情与换弹 | 自然眨眼、瞄准/奔跑专注眯眼、受击皱眉与换弹下看视线；四段换弹编排（侧倾 → 腰包 → 上托插匣 → 拉栓复位） | 仍无独立弹匣道具实体；Phaser 静态部件图集头部保持中性表情 |
| 预览与混搭 | 5 风格 × 5 服装 × 6 头饰全组合实时蒙皮；编辑器支持待机 / 跑动 / 跳跃 / 二段跳 / 射击 / 换弹 / 受击、朝向切换、`0.35×` 慢放与 6 武器切换 | 离线验证脚本需启动本地 Vite 服务 |

视觉动作不改变碰撞盒、移动速度或战斗规则。足部曲线区分支撑和回摆，支撑期保持脚踝高度；它不是世界坐标锁脚，快速移动时仍可能有脚底滑动。角色图像依旧为卡通 2D。

## 文件和调用关系

| 文件 | 责任 / 修改方式 |
| --- | --- |
| `src/presentation/characters/RigMath.ts` | 双骨 IK（`solveLimb`）与 Spine/Maya 风格 Soft-IK 抗锁死缓冲（`solveSoftLimb`，保持骨长精确不变） |
| `src/presentation/characters/SpringDynamics.ts` | 闭式解析 `Spring1D`、多通道 `HumanSecondaryDynamics`（加速前倾、胸廓后坐、头部稳定、布料/领巾、体积守恒挤压拉伸 `scaleX/scaleY`、2.5D 转身缩窄、击退惯性、受击微震）与 6 态表情映射（`neutral/blink/combat/hurt/reload/victory`） |
| `src/presentation/characters/HumanoidLocomotion.ts` | 生物力学步态与五原型个性体态（牛仔/浪客/特工/游侠/守卫独立重心与站距）、击退滑行支撑与空中后仰、落地压缩、单帧步态事件（足音落脚/起跳/二段跳/落地/急停滑行） |
| `src/presentation/characters/CharacterVfx.ts` | 确定性动作耦合微特效与平台射线落地投影（`projectGroundShadow`、脚底扬尘、起跳/落地尘雾、二段跳气环、急停/击退滑行火花、弹壳抛壳、换弹抛弃弹匣实体），支持 `dt === 0` 精确冻结，不增加额外 Phaser 场景子对象 |
| `src/presentation/characters/HumanoidWeaponPose.ts` | 胸/肩高度持枪、双臂可达圆交集求解、自然放松副手摆臂与四段式换弹编排 |
| `src/presentation/characters/HumanoidRig.ts` | 统一求解固定骨长 IK、双段脊柱、全五服装 `limbs` / `spine` / `skinProfile` / `footFlex` / `expression` |
| `src/presentation/characters/LimbSkin.ts` | 体积保持双角 PSD 蒙皮（`skinVertex` / `skinStrip`）、双段脊柱蒙皮（`skinSpineVertex` / `skinSpineStrip`）、10 行裁片与 5 套材质 `SKIN_PROFILES` |
| `src/presentation/characters/MaterialSurface.ts` | 确定性 24×24 程序化微纹理（`fabric`、`leather`、`ripstop`、`metal`、`straw`） |
| `src/presentation/characters/ArtBrush.ts` | 暖冷色温明暗、3 点圆柱体积着色、开放关节 `limb()` 与纹理叠层 `glaze()` |
| `src/presentation/characters/CharacterHeads.ts` | 统一 5 位角色 3/4 成人头骨、实时微表情绘制与 5 款雕刻头饰 |
| `src/presentation/characters/HumanoidSkin.ts` | 全五服装 Canvas2D 通用三角条带蒙皮（8 肢段 + 脊柱躯干），LRU 96 裁片缓存（`CowboySkin.ts` 作为兼容包装转发） |
| `src/presentation/characters/HumanoidArt.ts` | `humanoid-rig-v4` 图集构建与 Canvas 渲染总入口，接入 `paintHumanoidSkin` 与实时面部表情 |
| `src/presentation/characters/HumanoidView.ts` | WebGL 下全五服装以 9 个 10 行（40 顶点）`Rope` 替换 8 肢段 + 躯干，4 人共 36 网格，共享原部件图集 UV |
| `src/ui/appearance/AppearanceMotionPreview.ts` | 编辑器实时预览（含 `受击` 模式与 `0.35×` 慢放），每帧推进一次并同步绘制大图与 1× 实战图 |

数据方向：只读 `ActorState` → 曲线与状态混合 → IK 骨链 → 同源蒙皮顶点 → WebGL / Canvas。`src/game/**` 无新增动画依赖。

`HumanoidPose.limbs` 为可选展示字段，包含 `leg`、`legBack`、`arm`、`armBack`，每条记录 `root / joint / end / upper / lower`。`airWeight / fallWeight / tuckWeight` 仅是姿态采样的可选输入；静态工具可以省略它们。`WeaponMount`、核心输入、存档和武器层接口均保持原有格式。必须继续先渲染身体，再将世界挂点交给 `WeaponLayer`。

## 如何制作和调整

1. 从外观编辑器选择牛仔，分别检查待机、跑动、跳跃和换弹，再切换左右朝向；大图看关节衔接，1× 图看轮廓和动作可读性。
2. 先调 `CowboyClips` 的前后位移、抬脚高度和支撑时间，再调重心与上身。循环曲线首尾数值、切线应一致；非循环的换弹曲线保持开始 / 结束归位。数值采用角色逻辑绘图单位，时间为 0—1，切线为数值对归一化时间的导数。
3. 调美术时修改 `CowboyArt` 的对应部件。修改裁片边界或骨长时，同时核对 `LIMB_SKINS`、图集 UV、蒙皮测试和全部武器握点。不要用拉长手臂解决枪柄位置错误。
4. 权重在关节前后共 7 个单位内做 smoothstep 混合；远离关节的根 / 末端完全绑定相应骨骼。每片 8 排、16 顶点、14 个三角形，左右边缘与原裁片 UV 一一对应。加密排数前先验证关节形变和绘制成本。
5. 新服装先独立准备肢段画稿与裁片，完成混搭 / 镜像 / 握点检查，再启用对应渲染路径。盔甲更适合刚性甲片加内层关节，不应直接把金属板按布料弯曲。

例如 `footLift` 的 `[0.70, 9]` 表示步相 70% 时将脚踝抬高 9 个单位；`footTravel` 的 `[0, 10, -35]` 表示循环起点前伸 10、导数为 -35。动作相位与武器后坐分开，连续开火不会覆盖步态。

## 生命周期和资源

- 全五服装均用 9 个 `Rope`（8 肢段 + 1 脊柱躯干，每网格 `SKIN_ROWS * 4 = 40` 顶点）替代原刚性 Image，每人仍严格维持 19 个 `HUMANOID_PARTS`（实战隐藏 `previewGun`，四人共 72 个可见部件、87 个场景对象，其中 36 个 WebGL `Rope`）。
- 沿用 1200 × 1152 图集、最多 8 套外观缓存；图集 key 统一升级至 `humanoid-rig-v4` / `cowboy-rig-v4` / `look-v7`，无需第二套全身蒙皮图集。
- 编辑器小裁片缓存上限 96 块（LRU），按 `v4-outfit-color-skin-part` 复用，淘汰最久未用裁片。
- 暂停使用零视觉步长冻结骨链和顶点；复活重建角色视觉动作，重赛和场景销毁释放 Images、Ropes 和外观图集。
- Phaser **Canvas 游戏渲染器**不支持 Rope，使用刚性 Image 回退；浏览器 Canvas **外观预览**则使用自制三角形变形，二者应区分。正常 WebGL 实战已验收。
- Rope 会增加渲染批次。对象数稳定不代表性能预算已达标；参考设备四人 FPS、GPU 和长时内存仍待测。

## 验证与复现

先启动 Vite dev。当前本机入口为 `http://127.0.0.1:5177/`，新环境以终端显示端口为准。专项脚本通过 Vite 导入源码，不用于生产 preview。

```powershell
$env:GAME_TEST_URL='http://127.0.0.1:5177'
pnpm test
pnpm build
node scripts/cowboy-animation-visuals.mjs
node scripts/character-visuals.mjs
node scripts/character-rig-visuals.mjs
pnpm test:visual
pnpm test:browser
```

浏览器脚本依次运行，避免软件 WebGL 抢占导致倒计时检查超时。`cowboy-animation-visuals.mjs --baseline` 只应用于改动前采样；不要在新实现上重写旧对照图。

动画集成快照：27 文件 / 240 项单元测试与严格生产构建通过；其中新增 6 项验证循环位置 / 速度连续、支撑期脚高、根 / 末端绑定、关节共享截面、顶点缓冲复用、空中 / 换弹几何和起跳 / 下落 / 落地 / 暂停 / 重置。专项验证四人 32 个实际 Rope、有限顶点 / 合法 UV、双向握点 / 火光、含网格顶点的暂停、复活、30 次混搭重赛、87 对象、最多 8 图集与销毁 / 预览清理。110 帧、150 混搭 / 750 姿态及五张脸检查通过。随后工作区出现并行武器调参与独立测试，不属于这份 240 项快照。完整浏览器流程结果见 [开发现状](./DEVELOPMENT.md)。

本地截图在忽略的 `artifacts/`：`cowboy-animation-before.png` / `cowboy-animation-after.png` 为 15 姿态对照（新图含真实 1×，旧图的小样为 0.8×，比较变化请看同尺度大图），`cowboy-weighted-webgl.png` 为真实 WebGL 放大持枪检查，`cowboy-rig-studio.png` 为编辑器。截图用于复核，正式源码不放在 artifacts。

## 研究依据与后续

| 方案 | 已核实信息 | 本次取舍 |
| --- | --- | --- |
| [Spine Phaser 官方运行时](https://esotericsoftware.com/spine-phaser) | 有 Phaser 3 适配；专业功能见 [Spine 功能](https://esotericsoftware.com/spine-in-depth)，使用条件见 [运行时许可证](https://esotericsoftware.com/spine-runtimes-license) | 用户优先免费，本轮没有安装或使用该运行时 / 编辑器 |
| [DragonBonesJS Phaser 3 适配](https://github.com/DragonBones/DragonBonesJS/tree/master/Phaser/3.x) | 仓库有适配与 MIT 源码，构建流程较旧 | 未在本项目 Phaser 3.90 验证兼容性，不作为本轮依赖 |
| [Phaser Rope](https://docs.phaser.io/api-documentation/class/gameobjects-rope) | 引擎已有 WebGL 三角条带，支持顶点 / UV / 颜色 | 当前样板使用；自制权重和曲线，不冒充 Spine 接入 |

后续按可独立交付的顺序：先做预览时间轴 / 慢放 / 武器切换，再做转身、专属表情和可见弹匣动作，之后按服装材质逐个推广蒙皮。世界锁脚和参考机性能需单列验收。若未来改用外部编辑器，应导出带版本的独立动画资源并适配现有挂点，保持核心规则与表现层分离。
