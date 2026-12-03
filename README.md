# 技能大全 · Skills Hub

把本机装过的 AI 技能变成一页能刷完的清单，再打进一个独立 Docker 镜像。

界面按 iOS 26 Liquid Glass 做：彩色壁纸 + 毛玻璃面板 + 悬浮胶囊；右侧是一个会跟着鼠标转头、会眨眼的 3D 机器人，周围一圈光点对应全部技能。

- 页面：http://127.0.0.1:8137
- 镜像：`skills-hub:local`（nginx:alpine，纯静态）
- 仓库：https://github.com/anmuxi513/skills-hub
- 数据：构建时扫描技能目录生成，运行时不挂载宿主机路径

![首页](screenshots/home.png)

> 截图拍摄于默认排除规则加入前；当前页面会隐藏 `deploy-*` 技能，数量以本机扫描结果为准。

## 快速开始

```powershell
cd D:\skills-hub
powershell -ExecutionPolicy Bypass -File .\sync-skills.ps1
docker compose up -d --build
start http://127.0.0.1:8137
```

```powershell
docker compose ps          # healthy = 正常
docker compose logs -f
docker compose down
```

## 数据与隐私

`sync-skills.ps1` 会把技能目录复制到 `build-context/`，`generate.py` 再把 `SKILL.md` 渲染成 `public/data/skills.json`。这两个目录都是构建产物，**不提交到 Git**：

| 路径 | 说明 |
|---|---|
| `build-context/` | 本机技能副本，可能含服务器地址、口令、内网路径 |
| `public/data/skills.json` | 页面数据，包含技能全文 |
| `local.settings.json` | 本地项目技能路径，仅本机使用 |

默认排除名单在 `data/exclude.json`，用 glob 匹配技能名：

```json
{ "exclude": ["deploy-*"] }
```

部署类技能通常含服务器信息，所以默认不复制、不生成。排除逻辑同时作用在 `sync-skills.ps1`（不进构建上下文）和 `generate.py`（不进页面数据）两层。要展示某个被排除的技能，把对应模式删掉后重新 sync + 重建即可。

> 注意：`public/data/skills.json` 里是技能全文。不要把生成后的这个文件单独发给别人或放进公网目录。

## 设计怎么来的

用 `liquid-glass-design` 技能（skills.sh 上 14.6k 安装量）定的设计语言，落到 Web 上：

| iOS 26 原则 | 这里的实现 |
|---|---|
| 玻璃是「材质」，不是背景 | `backdrop-filter: blur(30px) saturate(155%)` + 白色渐变叠层 + 内高光描边 |
| 玻璃只给交互层用 | 导航、工具栏、卡片、抽屉用玻璃；正文用实色，保证对比度 |
| 背后必须有内容才透得出来 | 整页彩色光斑壁纸（缓慢漂移，`prefers-reduced-motion` 时静止） |
| 圆角与胶囊 | 导航 / 搜索 / 分类全部胶囊形，卡片 24px 大圆角 |
| 选中态 | 不用纯黑：选中胶囊是白色磨砂 + 内高光，图标是蓝紫渐变 App Icon（不再是黑底字母） |
| 层次靠光影，不靠描边 | 内阴影高光 + 分层投影，不用 1px 灰边 |
| 触感反馈 | hover 抬升 3px、按下缩 0.988 |

![详情](screenshots/sheet.png)

## 滚动与细节

| 细节 | 做法 |
|---|---|
| 滚动条 | 原生滚动条整条隐藏（无轨道、无槽位、不占宽），右侧自绘一根 5px 圆角滑块：静止半透明、滚动时变实、hover 加粗、按住可拖动 |
| 顶部进度 | 2.5px 渐变进度条，只在滚动后出现 |
| 回到顶部 | 滚过 420px 出现玻璃圆钮，外圈是滚动进度环 |
| 固定栏 | 滚动后导航 / 工具栏变实并出现投影，上方加白色渐隐，内容不会透出来 |
| 减少动态 | `prefers-reduced-motion` 下动画只播一帧 |

## 3D 毛绒小人

`public/assets/hero3d.js`，three.js 0.170（随镜像打包，不连 CDN），走「理想同学」那种 Q 版毛绒风格：

- 身体：白色绒球（顶点做了轻微噪声起伏 + 物理材质的 sheen 绒毛反光）
- 帽子：棕色牛仔帽（帽檐、帽冠、帽顶、帽带分件建模，微微歪戴）
- 五官：两颗深棕大眼睛 + 高光点，眨眼时压扁回弹
- 小手：两侧各一只小绒球，随呼吸轻摆
- 动作：悬浮升降、眨眼、点一下整体跳起并压扁回弹；鼠标在页面任意位置移动会整体转向，按住可拖动旋转
- 性能：`ResizeObserver` 自适应、切走标签页停渲染、`prefers-reduced-motion` 只渲一帧

## 文案在哪改

中文名和通俗解释都在 `data/copy.zh.json`：

```json
{ "copies": { "ui-ux-pro-max": { "title": "界面设计军师", "blurb": "配色、字体、风格…" } } }
```

没配到的技能会退化显示英文首句，新装技能不填也能正常出现。

## 技能从哪来

| 作用域 | 目录 | 说明 |
|---|---|---|
| 全局 | `%USERPROFILE%\.agents\skills` | 默认扫描 |
| 项目 | `local.settings.json` 或 `-ProjectSkills` 指定 | 可选，示例：`D:\path\to\your-project\.agents\skills` |
| DSH 内置 | `data/builtin.json` | 手动维护 |

需要把项目级技能也纳入时，复制示例配置并改成自己的路径（`local.settings.json` 已 gitignore，不会入库）：

```powershell
Copy-Item local.settings.json.example local.settings.json
# 编辑 local.settings.json，把 projectSkills 改成项目技能目录
```

也可以临时用参数覆盖：

```powershell
powershell -ExecutionPolicy Bypass -File .\sync-skills.ps1 `
  -ProjectSkills D:\path\to\your-project\.agents\skills
```

来源、commit、安装时间读锁文件；内置条目在 `data/builtin.json`，中文名和说明在 `data/copy.zh.json`。

## 目录结构

```
skills-hub/
├─ build/generate.py            # 扫描 SKILL.md → data/skills.json（含 Markdown→HTML）
├─ data/{builtin,copy.zh,exclude}.json  # 内置条目 / 中文文案 / 排除名单
├─ public/index.html
├─ public/assets/style.css      # Liquid Glass 主题
├─ public/assets/app.js         # 搜索 / 筛选 / 排序 / 抽屉
├─ public/assets/hero3d.js      # 3D 毛绒小人 + three.js
├─ public/vendor/three.module.min.js
├─ screenshots/                 # README 截图
├─ tests/fixtures/              # CI 冒烟测试用的示例技能
├─ local.settings.json.example  # 项目技能路径示例（实际的 local.settings.json 不入库）
├─ .github/workflows/ci.yml     # push / PR 自动跑冒烟构建
├─ Dockerfile · nginx.conf · docker-compose.yml
└─ sync-skills.ps1
```

## 改了东西以后

| 改动 | 需要做什么 |
|---|---|
| 新装 / 删除技能 | `sync-skills.ps1` → `docker compose up -d --build` |
| 改中文名 / 说明 | 改 `data/copy.zh.json`，重建 |
| 改排除名单 | 改 `data/exclude.json`，重新 sync + 重建 |
| 改玻璃质感 / 布局 | 调 `style.css` 顶部的 `--glass*` 变量，重建 |
| 调 3D | 改 `hero3d.js` 里的 FRAG 着色器，重建 |
| 改生成逻辑 | 改 `build/generate.py`，本地重建并看 CI |

### 发布到 GitHub

```powershell
git add -A
git commit -m "feat: ..."
git push
```

CI 会在每次 push / PR 时用 `tests/fixtures/` 跑一次冒烟构建，确认生成器能正常出数据、`deploy-*` 被排除。它不需要本机技能目录，也不会接触任何敏感数据。

## 排错

| 现象 | 处理 |
|---|---|
| 构建报 build-context: not found | 先跑 `sync-skills.ps1` |
| 页面白屏 / 无数据 | `docker compose logs` 看 generate.py 输出 |
| 页面少了 deploy 类技能 | 正常：`data/exclude.json` 默认排除 `deploy-*`；要展示就删掉规则 |
| 项目技能没出现 | sync 时加 `-ProjectSkills <目录>`；默认只扫全局 |
| 3D 区域空白 | 检查浏览器 WebGL；页面其余部分不受影响 |
| 毛玻璃失效 | 浏览器不支持 `backdrop-filter` 时自动回退为半透明白底 |
| 端口冲突 | 改 `docker-compose.yml` 的 `8137:80` |
