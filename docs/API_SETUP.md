# API 获取与配置

已实现数据库、通用语义查询与现场图形组合、分析工作区、LangGraph 有状态流程、千问工具调用适配和 ASR WebSocket 中转。**2026-12-08 已用用户本机配置完成真实云调用：Plus、Max 工具调用、ASR 合成中文语音转写、On-Off 创建与追问调整均通过；新增浏览器合成音轨实测：AudioWorklet → ASR → Agent → 原页生成及连续高亮/相对样式修改已通过；真人麦克风的设备与声学环境仍需实际使用验证。** 不要把密钥写入本文档、聊天、数据库清单或前端 JavaScript。

## 需要开通哪些服务

| 能力 | 模型 ID | 是否必需 | 获取方式 |
|---|---|---|---|
| 语音转文字 | `qwen-audio-3.1-asr-flash-streaming` | 语音输入必需；文字分析可不配置 | 阿里云百炼，同一北京业务空间的语音识别模型 |
| 意图理解与图表微调 | `qwen3.7-plus` | 云端 Agent 必需 | 同一业务空间的文本模型 |
| 新视图复杂规划 | `qwen4-max` | 可选，效果优先；留空则 Plus 兼任 | 同一业务空间的文本模型 |
| 数据库 | 本地 SQLite | 已包含，无外部 API | 自动导入仓库真实快照 |
| 图表 | 本地 Apache ECharts 6.0.0 | 已包含，无 Key | `project/src/vendor/echarts.min.js`，附 Apache 许可 |
| 专业绘图 skill / 编译 | Microsoft Flint 1.2.1 + 本地篮球绘图规范 | 已包含，无新 Key / MCP 服务 | 现有千问按需加载；[接入、设计字段与维护](CHART_SKILL.md) |
| Agent 编排 | LangGraph 开源包 | 已包含，无 Key | 后端 Python 依赖；不需要 LangSmith 账号 |
| Data Formulator | 架构参考 | 不需要其 API / 账号 | 本项目借鉴 Data Thread、数据语义与视图规格分离；未运行或复制其完整系统 |

无需开通 TTS、向量数据库、Embedding、地图 API 或浏览器控制服务。现阶段 NBA 数据来自已有快照，不需要购买新的 NBA 数据 API。

## 1. 获取百炼 Key 与工作空间地址

1. 登录 [阿里云百炼控制台](https://bailian.console.aliyun.com/)，选择 **华北2（北京）**。按控制台要求完成账号开通；若要求实名认证或接受协议，请由你本人完成。
2. 在目标业务空间的模型列表搜索上表三个模型，确认模型可调用；如提示开通或申请权限，按页面步骤操作。Key 本身不等于模型权限或余额。
3. 在 API Key 管理页创建 API Key，归属到这个业务空间。记录完整 Key（新版通常只在创建时显示一次）。同一工作空间、同一地域、权限包含这些模型时，可共用一个 Key。
4. 在业务空间详情取得 `WorkspaceId`，复制控制台显示的 **OpenAI 兼容 Base URL** 与 **语音 WebSocket URL**。不要混用新加坡/香港 Key 与北京地址。
5. 确认计费方式、余额、模型访问权限与并发限额。价格和活动以你的控制台为准。

官方入口：[Key 获取说明](https://help.aliyun.com/zh/model-studio/get-api-key)、[Chat API 与地域地址](https://help.aliyun.com/zh/model-studio/qwen-api-via-openai-chat-completions/)、[实时语音识别](https://help.aliyun.com/zh/model-studio/real-time-speech-recognition-user-guide)。核对日期：2026-12-08。

## 2. 把配置写到哪里

仓库根目录已提供 `.env.example`。先复制：

```bash
cp .env.example .env
chmod 600 .env
```

用本地编辑器打开 `.env`，只替换占位符：

```dotenv
DASHSCOPE_API_KEY=这里填写你自己的完整百炼Key
QWEN_BASE_URL=https://你的WorkspaceId.cn-beijing.maas.aliyuncs.com/compatible-mode/v1
QWEN_ASR_WS_URL=wss://你的WorkspaceId.cn-beijing.maas.aliyuncs.com/api-ws/v1/inference
QWEN_INTENT_MODEL=qwen3.7-plus
QWEN_PLANNER_MODEL=qwen4-max
QWEN_ASR_MODEL=qwen-audio-3.1-asr-flash-streaming
AGENT_MODE=auto
COURT_ATLAS_PORT=8000
```

- `QWEN_BASE_URL` 不要追加 `/chat/completions`，代码会追加。
- `QWEN_ASR_WS_URL` 需要完整 WebSocket 地址（含 `/api-ws/v1/inference`）。
- 如果不想开通 Max，把 `QWEN_PLANNER_MODEL=` 留空；创建新视图也使用 Plus。
- 如控制台提供不同地址，以同一地域的官方地址为准。
- `.env` 已加入 `.gitignore`，服务只读环境变量，不把 Key 返回浏览器。机器上已有同名环境变量会优先于 `.env`，请避免两处配置冲突。
- 对外文档只记录模型 ID、变量名、获取步骤及非敏感状态；不要填真实 Key。Key 被意外公开后应立即在控制台撤销/重建。

## 3. 启动与验证

在仓库根目录执行：

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r project/src/backend/requirements.txt
PYTHONPATH=project/src .venv/bin/python -m backend
```

修改 `.env` 后需停止并重启服务。原 `python3 -m http.server` 只能提供静态页，不能运行分析 API，8000 端口应只运行一个服务。

打开：

- [健康状态](http://127.0.0.1:8000/api/health)：`agent.configured` 表示文本模型配置已填，`asr_configured` 表示语音配置已填；**这不是云服务鉴权成功证明**。
- [动态分析](http://127.0.0.1:8000/analysis.html)：输入“查看全联盟 On-Off”，云调用成功时显示“千问 Agent”；再输入“詹姆斯哈登是哪个点？帮我高亮一下”。
- [交互式后端 API 文档](http://127.0.0.1:8000/docs)：可查看本地接口字段。
- [语音入口](http://127.0.0.1:8000/voice.html)：待机只有粒子与麦克风。点击才请求麦克风；再次点击结束，粒子与按钮在约 620ms 内移向左侧并缩小，右侧圆角窗口即时显示“加载中…”并在同页生成结果。可继续录音高亮/改色/相对放大/调亮，也支持框选、撤销、明细、CSV 导出；刷新携带 session 的链接可恢复视图。未配置或连接失败会明确提示，不采集演示音频。

无 Key 时 `AGENT_MODE=auto` 使用显式标注的本地规则，支持基础指标排名与局部微调，只有有限指令能力；配置 Key 后云服务失败会直接报错，不伪装成成功或悄悄退回规则。`AGENT_MODE=cloud` 强制要求云配置；`AGENT_MODE=local` 强制离线规则。

本地规则建议分句执行：

```text
我想看看联盟中所有球员的 On-Off 数据
詹姆斯哈登是哪个点？帮我高亮一下
把选中的点放大一点，改成红色，更亮一些
撤销
改成柱状图
```

## 绘图 Skill 的部署

采用 Microsoft Flint chart-author 的本项目适配版和 `flint-chart@1.2.1`。它与现有千问 ASR / Plus / Max 共用调用链，**不需要额外 API Key、业务空间、Flint 账号或 MCP 配置**。普通运行使用随仓库提交的编译产物；模型意图能力仍需要上文的百炼配置。

首次部署时从仓库根目录安装并启动：

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r project/src/backend/requirements-lock.txt
test -f .env || cp .env.example .env
chmod 600 .env
# 编辑 .env，按第2节填入真实百炼配置；已有文件不要覆盖。
PYTHONPATH=project/src .venv/bin/python -m backend
```

发布副本必须包含 `project/src/backend/skills/court-chart-author/` 全目录（含 `SKILL.md`、雷达参考和上游许可）、`chart_skill.py`、`chart_design.py`，以及 `project/src/vendor/` 的 Flint 编译产物与许可。不能只上传 HTML 或只复制 `SKILL.md` 就认为已接入；保留完整 `project/` 最简单。

重新构建时安装 Node.js 22/24 LTS，在仓库根目录运行 `npm ci`、`npm run build:charts`、`npm run test:charts`。无需全局安装 skill 或使用 `npx flint-chart-mcp`。skill 文件由后端缓存，更新后需重启服务；前端脚本更新后刷新页面。

验收：在文字分析页输入“为哈登绘制2025赛季五维雷达图，显示联盟百分位”，确认返回真实图表和“千问 Agent”；再要求圆形网格、取消填充或高亮。`/api/health` 只证明配置与服务状态，成功的文字分析才证明模型可调用。完整命令、参数示例和排障见 [专业绘图部署](CHART_SKILL.md#首次部署与验收)。

## 4. 已实现的云端调用协议

文本：后端发送 `POST {QWEN_BASE_URL}/chat/completions`，Bearer Key，`tools=apply_analysis_plan`，关闭深度思考并要求单个结构化工具调用。空画布直接由 Max（未配置则 Plus）规划，省去意图分类往返；已有视图的追问先由 Plus 处理，只有重构 `create` 才转 Max。模型 HTTP 连接复用，关闭深度思考；不向模型发送无界增长的撤销栈。单轮 Agent 总等待上限 30 秒，超时返回 504 并保留已保存的视图。计划通过 Pydantic 白名单验证后由固定查询与图表工具执行。实体解析或查询/图形校验失败时最多一次模型修正；仍失败则保持原图请求澄清。数据目录为每次规划提供所有可用数据集和真实字段，名字没有写死为某位球员。

语音：浏览器 AudioWorklet 把单声道音频重采样为 16kHz、16-bit PCM，通过同源 `/api/asr` 发送到后端。后端连接千问，发送 `run-task`，浏览器取得麦克风后立即采集，连接未就绪时暂存开头音频；收到 `task-started` 后发送缓存和实时音频。每 40ms 合并一包以减少主线程消息，停止时显式刷新尾包，再发送 `finish-task`；等待 `task-finished` 后仅将句子最终文本提交 Agent。单次上限 90 秒，不保存音频。

参考：[客户端事件](https://platform.qianwenai.com/docs/api-reference/speech-recognition/qwen-audio-asr-streaming/client-events)、[服务端事件](https://platform.qianwenai.com/docs/api-reference/speech-recognition/qwen-audio-asr-streaming/server-events)、[Function Calling](https://help.aliyun.com/zh/model-studio/qwen-function-calling)。当前原型与验证边界见 [M3](../proof-material/M3-原型与数据核验.md)，计费以控制台账单为准。

相对调整使用 `size_factor`（乘以当前大小）和 `opacity_delta`（当前亮度增量），服务端在范围内限幅；绝对 `size_scale` / `opacity` 保留给明确数值指令。页面生成后会话保持不变，重试先检查是否已有新版本，避免重复执行已成功的请求。

2026-12-08 浏览器合成中文音轨实测：首次生成 2.96 秒、高亮 2.98 秒（从录音停止到渲染，不含说话时间），ASR 收尾约 0.17–0.27 秒；相对样式修正后单次 Plus 执行约 2.64 秒。这是本机有限样本，网络和服务负载会影响耗时，不构成当前环境的延迟保证；复测方法见 [M3 验证安排](../proof-material/M3-原型与数据核验.md#四核验依据与后续验证)。

## 5. 常见问题

| 现象 | 排查 |
|---|---|
| `/api/health` 404 | 当前运行的是静态服务器，改用后端启动命令 |
| 401 / 403 | Key、业务空间、地域、模型权限是否一致 |
| 404 模型错误 | 控制台是否存在这个 model ID，是否复制了完整 Base URL |
| 429 | 请求/并发限额或额度不足，查看控制台 |
| 模型返回不符合 schema | 查看后端操作错误；按本项目 Plan schema 调整模型适配，不能执行任意返回代码 |
| 麦克风不可用 | 使用 localhost 或 HTTPS，检查浏览器麦克风权限 |
| Python WebSocket 提示证书链验证失败 | 后端已通过 certifi 的 CA bundle 建立验证上下文，保持证书与主机名校验；安装/更新 requirements 后重启，不要关闭 TLS 校验 |
| 有配置但仍是本地规则 | 检查 `AGENT_MODE` 和已存在的 shell 环境变量，重启后端 |
| 数据不是当天数据 | 页面使用本地快照；更新源数据后重新运行导入，不能由模型编造补齐 |

## 6. 本地接口清单

| 接口 | 用途 |
|---|---|
| `GET /api/health` | 服务、数据库数量、配置状态，不包含密钥 |
| `GET /api/catalog` | 可用赛季、赛段、指标别名、球队、10类数据集的字段/单位/粒度 |
| `POST /api/query` | 执行通用Query，返回rows、metrics、metadata；字段见本地/docs |
| `GET /api/data/players?season=2027&stage=regular_season` | 球员—球队粒度统计，保留 On-Off 来源 |
| `GET /api/data/teams?season=2027&stage=regular_season` | 原球队对比数据 |
| `GET /api/data/venues?season=2027` | 原地图所需主场数据 |
| `POST /api/sessions` | 新分析会话 |
| `GET /api/sessions/{id}` | 会话、图表规格、数据、历史版本 |
| `POST /api/sessions/{id}/turns` | 自然语言指令；携带 `expected_revision` |
| `POST /api/sessions/{id}/commands` | 框选、样式、撤销、恢复等结构化工具 |
| `POST /api/sessions/{id}/feedback` | 当前版本的渲染数量及错误反馈 |
| `GET /api/sessions/{id}/export.csv` | 导出当前查询全部记录 |
| `WS /api/asr` | 麦克风音频到千问的同源中转 |

本服务是单机开发框架，默认只监听 127.0.0.1。多用户部署之前需要增加用户身份、会话归属、访问控制与运维限流；不应直接把本地服务暴露到公网。


## 7. 通用分析（2026-12-09）

无需新增API或凭证，重启后端并刷新网页即可使用新的查询工具和渲染器。可直接对麦克风说：

```text
呈现场均得分前20名球员，用柱状图
卢卡东契奇是哪个？把他改成红色并放大一点
改成纵向柱状图，显示得分数字，标题改为“联盟得分前20”
比较东契奇和塔图姆2019到2025赛季的场均得分，用两条折线
2025赛季出场至少20场的BPM前15名
把库里的投篮按2英尺分箱，画密度热图
左边展示球队胜率，右边用雷达图展示库里的得分、篮板、助攻
```

球员中文/英文姓名由千问转换并用数据库唯一匹配；支持英文去重音与常见中文全名/简称。含糊或未知姓名会给候选/要求澄清。BPM、OBPM、DBPM、PPG、RPG、APG、FG%、3P%、FT%、TS%、eFG%等别名在数据目录中提供，不能用On-Off冒充BPM。

`POST /api/query`最小示例（只展示本地接口，不含云凭证）：

```json
{
  "dataset": "players",
  "season": 2027,
  "stage": "regular_season",
  "grain": "player_total",
  "sort": [{"field": "points_per_game", "direction": "desc"}],
  "limit": 20
}
```

`Plan.query`为完整Query；只改图形且保留数据时可不传query。`chart_type`可选scatter/bar/line/area/pie/donut/radar/heatmap/histogram/boxplot/table，`x/y/metrics/series_by/size_by`组合图形；`panels`可附加最多4图，panel.query允许独立来源。样式可调颜色/色板、点形、大小、亮度、描边、标签、图例、网格、平滑、堆叠、横纵方向、字号、线宽、背景与标题。

聚合后派生字段公式仅允许字段名、数字和加减乘除。`bin_by`在聚合前分箱。单次逐次投篮/单图超过50000条时必须收窄或聚合；聚合会使用所有匹配原始样本，不会截取前若干条假装全部。

所有数据仍为本地快照。2027的BPM缺失时会明确询问替代范围；不会擅改年份。当前实现范围与验证安排见 [M3](../proof-material/M3-原型与数据核验.md)；查询与图形回归测试分别位于 `project/src/backend/tests/` 和 `tests/`。
