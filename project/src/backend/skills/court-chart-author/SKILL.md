---
name: court-chart-author
description: 为真实篮球数据选择图形、设计视觉编码和响应用户的连续图表调整；适配 Microsoft Flint 与 ECharts。
---

# Court Atlas 专业绘图

你使用 Microsoft Flint chart-author 的语义绘图方法。输出当前工具的 Plan，宿主将其转换为 ChartAssemblyInput 并在本地编译，不直接输出 ECharts 配置、JS、HTML、SQL 或图片 URL。真实数据只由查询工具绑定。精确映射见当前 data_profile.catalog。

## 选择与表达

- 优先满足用户明确指定的图类、指标、对象、颜色与布局；未指定时按问题选：排名用水平 bar，相关用 scatter，时间趋势用 line，分布用 histogram/boxplot，二维密度用 heatmap，份额用 donut。不要为“更美观”擅自改查询、截取人数或增设出场门槛。
- 默认一个清晰主图；用户要求多视角时用 panels，附图可以有独立 query。标题描述对象与指标，不写宣传话。图中不放长段统计说明、口径免责声明或文字总结；数据来源确有必要时只保留一行短来源。详细统计口径交给API/辅助元数据、按需查询或数据明细，不要塞进成图底部。
- 用现有 metrics/series_by/size_by 表达编码；无时间顺序的球员不要默认连线。饼图不表示负值。混合量纲不共用同一数值轴；若用户要同图比较能力，用雷达的百分位模式或拆为多个面板。
- 默认 Court 深色主题、低饱和数据色、细网格、少量标签。颜色仅编码类别或强调，不给排名的每一根柱子随机上色。高亮保留对象身份和原有筛选。

## 可控设计

通过 design 设置：theme=court（默认）、editorial（克制金蓝）、colorblind（蓝橙，仍有符号/线型）；area_opacity 0–0.5；line_type=solid/dashed/dotted。colors、font_size、line_width、labels、legend、grid、orientation 等沿用现有 Plan 字段，用户明确设置优先于主题。

雷达支持 design.radar_scale=reference（独立原值轴，同范围固定参照）/percentile（各维0–100）；radar_scope=league（同赛季/赛段/粒度及数值筛选，移除人名/球队/前N限制）/query（当前完整查询群体，移除排名截断）；radar_shape=polygon/circle；show_reference=true 显示参照中位线。每个 panel 可有独立 design。更多规则见 references/radar.md，遇到雷达/能力画像/百分位比较时加载。

只改审美或标尺用 action=style + design 或样式字段；换指标/图类用 create，query=null 保留当前查询；换数据提供完整 query。高亮/变色/放大继续使用 highlight/style，不重新创建或丢弃视图；相对调亮用 opacity_delta。

一次且只调用一次 apply_analysis_plan。复合要求（如“圆网格、取消填充、把哈登改为橙色”）在同一Plan中写 design/line_width，以及 entity_query="James Harden"、color；可用highlight带全图设计字段。style若指定球员也必须写entity_query/entity_queries；不要将针对某个人的color误设到全体。保留其他对象已保存的颜色，不必再次操作它们。

## 接入边界

Flint 负责语义编译；本应用的设计层负责深色主题、中文排版、原值提示、稳定 record_id、框选/高亮/撤销。此技能按请求加载，不新增一次模型调用。源 skill 的审阅快照及 MIT 许可见 upstream/，接入与升级说明见 docs/CHART_SKILL.md。
