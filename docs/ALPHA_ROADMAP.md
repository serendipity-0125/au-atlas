# AU·ATLAS 完整演进总蓝图：从「年报级基础信息底座」到「顶尖投研与量化 Alpha 终端」

本总蓝图将**近期务实底座建设**与**中远期硬核前沿攻关**完整合璧，分为上下两篇：
- **上篇（近期必做 · 筑牢地基）**：把矿山参数、成矿带图层、产业链百科、上市矿企全景档案、跨品种基础底座（金→铜→铝→小金属）以及日常案头换算工具做到极致扎实，赢得买卖方第一眼的专业信任；
- **下篇（远期计划 · 顶尖个人 Alpha）**：完整保留不设技术上限的 **`L1 → L4` 四阶硬核攻关蓝图**（动态多因子成本曲线、实物期权、卡尔曼状态空间与期限结构逼仓雷达、季报冶金守恒解析、供应链图网络压力测试、卫星遥感开工率反演），供底座稳固后逐个攻克。

---

# 上篇：近期务实主线 —— 夯实「行业基础信息底座」与日常案头工具

## 一、黄金三件套基础底座深化（`Prompt 1A` – `Prompt 1C`）

### Prompt 1A：夯实金矿地图工程参数与全球成矿带图层

```markdown
请对 AU·ATLAS 现有黄金矿山地图与档案进行「基础信息底座深化升级」（保持现有编辑式终端视觉规范）：
1. 扩展 `src/types/mine.ts` 与核心矿山样本字段：新增 `resourcesTonnes`（总资源量，严格与证实储量 `reservesTonnes` 区分）、`standard`（JORC / NI 43-101 / 中国国标）、`millCapacityMtpa`（选厂处理规模）、`recoveryPct`（选矿回收率 %）、`processRoute`（CIL 炭浆 / 堆浸 / BIOX / POX / 浮选）、`sourceRef`（公开年报或技术报告出处）。在 `MineDossier.tsx` 基本面表中清晰展示上述参数与出处。
2. 新建 `src/data/metallogenicBelts.ts` 并在地图顶栏提供「成矿带」图层开关：在地形底图上以低饱和矿物金/氧化铜绿细虚线与微透明填充绘制全球九大黄金成矿带多边形，点击可查看成矿带地质成因、典型品位特征与带内矿山列表。
```

### Prompt 1B：深化黄金产业链百科、成本科目表与数据源导航

```markdown
请对「产业链全解」页面（`src/components/GoldChainPage.tsx`）进行基础行业信息补完（全部采用定制 SVG 图表 + 紧凑结构化表格）：
1. 新增「图 06 · 全球十大产金国格局与主要央行黄金储备占比双联横向条形图」。
2. 新增「黄金产业链四类上市主体商业模式对比表」（勘探初级矿商 / 矿山生产商 / Royalty & Streaming 特许权流公司 / 冶炼与零售商），讲清抗成本通胀能力差异。
3. 在页面底部新增常备工具表：「国内外黄金成本口径（克金成本 / C1 / AISC / AIC）会计科目逐项对照矩阵」与「有色/黄金免费权威公开数据源分类导航」。
```

### Prompt 1C：建立上市矿企全景基本面档案页

```markdown
请在 AU·ATLAS 一级导航新增「上市矿企档案」页面（`src/components/CompanyDirectoryPage.tsx` & `src/data/companyProfiles.ts`）：
1. 覆盖本库核心 A/H 股及海外主流上市黄金矿企，包含：股票代码、上市地、企业性质、分段毛利结构条（`自产矿产金 %` / `外购冶炼 %` / `铜银锑等其他金属 %`）、公司年报披露总资源量与总储量、公司年度矿产金总产量（与图谱已收录矿山合计值做透明对照）、以及未来 1–3 年核心在建扩产项目管线表（预计投产时间、CapEx、达产增量）。
2. 支持按市场（A股 / 港股 / 海外）与业务属性（纯矿产金 / 多金属综合 / 采冶一体）筛选，点击旗下矿山一键跳回地图定位。
```

### 底座 1D：核心有色品种基础底座横向复制（铜 → 铝 → 战略小金属）
- **铜（Cu）**：安第斯斑岩带 + 中非铜钴带 + 中资出海铜矿地图；火法浮选精矿 vs 湿法 SX-EW 工艺图解；电网/新能源/AI算力需求拆解。
- **铝（Al）**：几内亚/澳洲铝土矿海运流向 → 氧化铝 → 中国 4,500 万吨电解铝天花板及“北铝南移（煤电铝 vs 云南水电铝）”空间分布；`2.4t 铝土矿 → 1.93t 氧化铝 + 13,500 度电 + 0.48t 阳极 → 1t 电解铝` 配比图解。
- **战略小金属（锑 Sb / 钨 W / 锡 Sn）**：全球 Top 15–20 核心主力矿山地图与高集中度供需流向图解。

## 二、日常案头效率工具与零成本自动更新管道（`Prompt 0` & `Prompt 2A`）

### Prompt 0：GitHub Actions 零成本每日市场与宏观数据同步管道

```markdown
请在当前项目中搭建自动化公开数据同步脚本：
1. 新建 `scripts/update_market_data.py`（基于 `yfinance` / `requests`）：维护 39 家上市矿企标准 Ticker 与交易币种映射，拉取最新汇率矩阵（USDCNY, USDHKD, USDCAD, USDAUD）统一折算最新市值 `marketCapUsdM`；同时拉取 FRED 公开序列（`DFII10` 10Y TIPS 实际利率、`T10YIE` 通胀预期、`DTWEXBGS` 美元指数）及 COMEX 金银铜价格序列，输出静态 `public/data/market_snapshot.json` 与 `public/data/macro_series.json`（接口异常时保留上次有效快照，严禁生成伪随机数据）。
2. 新建 `.github/workflows/daily_data_sync.yml` 配置每个交易日定时更新并自动提交。
```

### Prompt 2A：有色案头高频换算与成本桥接小工具箱

```markdown
请新增「案头工具箱」模块（`src/components/AnalystToolkitPage.tsx`）：
1. 跨市价格与进口盈亏速算器：联动汇率实现 `RMB/g ↔ USD/oz`（黄金）及 `USD/t ↔ 沪铜含税 RMB/t` 双向实时换算与内外盘溢价计算。
2. 「国内克金生产成本（元/克）→ 国际标准 AISC（$/oz）」科目桥接换算器：允许输入国内年报克金销售成本，逐项加回维持性资本开支、总部管理费分摊、矿山复垦摊销与资源税差异，输出可与海外矿企直接同口径对比的等效 AISC。
```

---

# 下篇：中远期硬核规划 —— 打造顶尖个人「投研 × 量化」Alpha（L1 → L4）

## 一、远期 L1：参数化动态成本曲线、SOTP 隐含金价与实物期权估值

- **参数化多因子全球动态成本曲线发生器**：将每座矿山 AISC 拆解为资源国汇率弹性、柴油/电力能耗暴露、阶梯资源税（Sliding-Scale Royalty）与伴生铜/银/锑副产抵扣函数，支持实时冲击推演全球 P50 与 P90 边际成本支撑线位移：
  $$\text{AISC}_i(\mathbf{M}_t) = C_{i,\text{Local}} \left(\frac{\text{FX}_{i,0}}{\text{FX}_{i,t}}\right)^{\eta_i} + C_{i,\text{Energy}} \left(\frac{P_{t,\text{Brent}}}{P_{0,\text{Brent}}}\right) + \tau_{i,\text{Royalty}}(P_{t,\text{Au}}) \cdot P_{t,\text{Au}} - \sum_{k \in \{\text{Cu,Ag,Sb}\}} y_{i,k} \cdot P_{t,k}$$
- **SOTP 隐含金价 + Brennan & Schwartz (1985) 矿山实物期权估值 + 管理层历史指引兑现度记分卡（`Guidance Hit-Rate`）**。

```markdown
【可直接执行 Prompt · 远期 L1：动态成本曲线发生器 + SOTP 隐含金价与实物期权矩阵】
请在 AU·ATLAS 中开发「动态成本曲线与矿企深度估值」模块（`src/components/DynamicCostCurve.tsx` & `src/components/ValuationMatrixPage.tsx`）：
1. 动态成本曲线发生器：按各矿山所在国币种、露天柴油/地下水电能耗特征、伴生金属（铜/银/锑）产率及阶梯资源税建立 `computeDynamicAisc(mine, macroShock)`，支持调节油价、汇率、伴生铜锑价与资源税率，在 SVG 累计产量成本曲线上同步绘制基准虚线与冲击后实线，输出 P50 与 P90 成本支撑线位移。
2. SOTP 隐含金价与实物期权矩阵：聚合 39 家矿企权益产量、权益储量与加权 AISC，支持开启「法域风险分层 WACC」，同时计算：① 稳态现金流反推的「市场隐含金价 P_implied ($/oz)」；② 基于 Brennan-Schwartz 近似的「地下储量实物看涨期权溢价（Reserve Optionality）」（支持调节金价波动率 12%–30%）；并附各公司近三年管理层指引兑现率评分。顶部绘制「AISC vs 隐含金价」象限散点图，下方输出 Bloomberg 式可排序横评表与完整公式推导。
```

## 二、远期 L2：卡尔曼状态空间定价分解、期现便利收益逼仓雷达与截面回测

- **Kalman Filter + 马尔可夫区制转换**：在对数差分空间动态提取央行购金/主权信用对冲漂移项 $\alpha_t$ 及时变利率弹性 $\beta_{\text{TIPS},t}$，识别 `利率主导态`、`主权信用对冲态` 与 `流动性挤兑失真态`。
- **Gibson-Schwartz 隐含便利收益（$y_t$）与 Working 逼仓预警相图** + **央行进口配额影子溢价剥离**。
- **遵循财报披露日滞后（Point-in-Time）且扣除双边冲击成本的高低 AISC 矿企轮动回测**。

```markdown
【可直接执行 Prompt · 远期 L2：卡尔曼宏观计量、期现逼仓雷达与截面回测实验室】
请新增「宏观计量与期现实验室」模块（`src/components/QuantMacroLab.tsx`、`src/utils/kalmanFilter.ts`、`src/utils/backtestEngine.ts`）：
1. 在对数差分空间实现零外部重依赖的 TypeScript 多变量卡尔曼滤波（Kalman Filter + RTS Smoother），输出时变截距 `alpha_t`、时变利率与美元斜率 `beta_t`、2022 外储冻结断点后的反事实金价路径分解图，以及利率上行/下行非对称 Beta 检验表。
2. 基于 Gibson-Schwartz 持有成本方程实现隐含便利收益 `y_t` 反推，绘制「Working 库存覆盖率 vs 隐含便利收益逼仓预警相图」与「沪伦进口配额影子溢价历史分位图」。
3. 实现严格遵循财报披露日滞后且支持 0–30 bps 交易成本调节的「高低 AISC 矿企经营杠杆状态切换策略」回测沙盘，同步绘制策略净值、等权矿企基准、现货金基准、超额 Alpha 曲线与水下回撤图，并客观讨论策略失效边界。
```

## 三、远期 L3：AI 财报冶金守恒解析、供给扰动瀑布与供应链最小费用流推演

```markdown
【可直接执行 Prompt · 远期 L3A：边际供给扰动瀑布沙盘与供应链网络流压力测试】
请在 AU·ATLAS 中构建「边际供给扰动台账与供应链网络冲击模拟器」：
1. 新建 `src/data/supplyDisruptions.ts`，整理 25 条关联在库矿山的真实供给扰动与新矿爬坡记录（含五大归因分类、停产天数、产能损失率、年化冲击吨数及占全球供给 bps），绘制可交互勾选情景的「全球年度供给边际变化 SVG 瀑布图」，并在地图新增双向纯色「扰动冲击」专题图层。
2. 构建「矿山—港口/陆路走廊—海运咽喉—核心冶炼集群」有向图网络模型与前端最小费用最大流求解器 `src/utils/networkFlow.ts`，支持模拟特定港口/走廊运力中断 30%–100% 时的贸易流重路由、下游冶炼原料缺口及边际物流成本抬升。
```

```markdown
【可直接执行 Prompt · 远期 L3B：NI 43-101 与矿企季报冶金守恒自动提取管道 (Python)】
请在 `scripts/filing_extractor/` 下搭建一套矿业季报与技术报告结构化提取与物理校验工具链：
1. 使用 PDF 表格与版面解析读取矿企季度生产报告，按严格 Pydantic Schema 提取分矿山 `ore_milled_kt`、`head_grade_gt`、`recovery_pct`、`produced_koz`、`aisc_usd_oz` 及 `full_year_guidance`。
2. 实现确定性会计与冶金守恒校验器：`assert_mass_balance()`（验证矿石量×品位×回收率与产出盎司误差 <3%）及 `assert_aisc_hierarchy()`（验证 C1 <= AISC <= AIC），输出带原文页码引用的标准 JSON 并生成异常复核报告。
```

## 四、远期 L4：开源卫星遥感（GEE VIIRS / SAR）与图正则化跨市场股票策略

```markdown
【可直接执行 Prompt · 远期 L4：GEE 卫星红外热辐射冶炼厂稼动率监测管道与看板】
请搭建「全球核心有色冶炼厂卫星热辐射另类数据监测实验模块」：
1. 在 `scripts/satellite_eo/` 下编写基于 Google Earth Engine Python API (`earthengine-api`) 的数据提取脚本：内置全球 30 座代表性铜火法冶炼厂与印尼核心镍铁园区精确经纬度边界框（ROI），拉取 VIIRS 夜间热异常与短波红外辐射通量时间序列，进行云掩膜清洗、季节性去噪与 4 周移动平滑，输出标准化开工活跃度指数 JSON。
2. 在前端实验专栏中绘制「卫星热辐射开工指数 vs 官方月度精炼产量 / 现货 TC 加工费」双轴领先滞后对比图，完整附上遥感物理原理、信噪比局限性与误报边界说明。
```

---

## 五、贯穿全站的三大原创思想专栏

1. **《矿业黑天鹅与项目死亡解剖室》（Mining Failure Autopsy）**：深度复盘 Cobre Panamá 违宪关停、高海拔新矿 CapEx 翻倍惨案、矿企恶性套保爆仓史，提炼十条排雷铁律。
2. **《事前可证伪的一页纸 IC 备忘录》（Falsifiable One-Page IC Memos）**：固定记录立论基准价、市场共识 vs 非共识分歧点、事前硬性证伪阈值与季度事后 Beta/Alpha 归因复盘。
3. **《跨市场矿业会计与数据清洗手册》**：讲透中外储量标准（国标 vs JORC/NI 43-101）、成本口径（克金成本 vs C1/AISC）与合资权益核算细节。
