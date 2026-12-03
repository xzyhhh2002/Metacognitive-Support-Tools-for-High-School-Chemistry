# 高中化学 AI 学习反思与元认知培养系统

面向高二学生的高中化学单元学习场景，把「自我评价 → 知识验证 → AI 对话 → 独立反思 → 学习报告 → 无 AI 迁移测试」串成一条完整的学习闭环，用来训练**元认知**：让学生看见自己的判断与实际表现之间的差距，并自己说出差距从哪来、下一步怎么改。

> **AI 负责引导，学生负责思考；AI 提供脚手架，而不是替代学生完成反思。**

这句话不是标语，而是写进产品约束里的：

| 约束 | 在系统中的体现 |
| --- | --- |
| AI 不给答案 | 对话系统提示词硬性禁止给出答案、结论、正确选项；演示模式的内置分支同样只提问 |
| AI 不做诊断 | 不对学生下「你概念不清」「你没掌握」之类结论，只引用学生自己说过的话和数据 |
| 一次只问一个问题 | 每条 AI 消息最多一个问句，不以「为什么」「还有呢」机械追问 |
| 自评不可被改写 | 自我评价提交即锁定（`locked`），后续任何写入都会被存储层拒绝覆盖 |
| 反思必须是学生原文 | 反馈只指出「哪里还可以更具体」，绝不生成一份「更好」的反思替学生填回去 |
| 不凭一道题下结论 | 知识点掌握度至少需要 2 道题的证据，否则显示「证据不足」 |

## 界面

| 首页 | AI 苏格拉底对话 |
| --- | --- |
| ![首页](docs/screenshots/home.png) | ![对话](docs/screenshots/chat.png) |

| 学习报告（可导出 PDF） | 移动端 |
| --- | --- |
| ![报告](docs/screenshots/report.png) | ![移动端](docs/screenshots/mobile.png) |

## 六个模块

1. **学习状态自评**（`#/learn/self`）
   三道开放题（已掌握 / 不熟悉 / 最不确定）+ 整体自评分数 + 自评信心 + 知识点勾选。
   提交后立即锁定并记录锁定时间；再次进入是只读视图，页面上明确告知「AI 与你后面的选择都不会改写它」。

2. **知识掌握验证**（`#/learn/verify`）
   概念辨析 + 典型例题，一次一题；**每题作答前必须给出信心等级**，全部答完才显示对错，避免结果污染信心判断。
   结果页给出：自评 vs 实际正确率、偏差方向（高估 / 低估 / 基本一致）、高信心却答错的题数、逐知识点证据表。

3. **AI 苏格拉底式对话**（`#/learn/chat`）
   五环节：认识差异 → 定位问题 → 错误归因 → 深度反思 → 策略调整。
   开场会引用学生自己的数据（自评分、勾选的知识点、某道题的选择与信心），而不是泛泛提问。
   支持「我需要一点提示」（给方向不给答案）、「我不知道」（降低难度重问）、随时结束对话。

4. **独立反思记录**（`#/learn/reflect`）
   五个固定问题，边写边显示「具体度」，不评价对错。提交后由**本地规则引擎**生成反馈（不调用模型、不改写原文），并给出「我想再改一改」的入口。

5. **个人学习报告**（`#/learn/report`）
   ECharts 可视化（知识点正确率、不同信心档位的正确率）+ 盲点清单 + 优势清单 + 自评原文 + 对话关键反思 + 完整对话折叠 + 反思原文 + 迁移测试结果。
   导出：**PDF**（浏览器打印，已做打印样式）、**JSON**（单会话完整数据）、**CSV**（本次汇总 / 全部明细，带 BOM，Excel 直接打开）。

6. **无 AI 迁移测试**（`#/transfer`）
   3 道新题，**没有任何 AI 提示**：作答前自判掌握度 → 立即看对错 → 错的题必须自己写错误归因 → 最后写改进策略。
   结果只作为「观察线索」，报告里明确说明不能当作进步/退步的分数。

## 讲评后错题复盘（演示案例）

针对「老师已经讲评过、学生以为懂了」这个常见场景，单独做了一条可演示的闭环，入口在首页，**不改动上面六模块的任何流程**。

- **学生端** `#/review`：用题库里现有的「恒温恒容充入氩气」（`eq-c7`）还原当时的想法——选了什么、依据是什么、哪一步最没把握（都可以选「记不清」）→ 核对本题涉及的知识点与解题步骤 → 进入**预设分支**追问（分支 A：记住答案但理由对不上；分支 B：概念清楚但漏读条件；分支 C：判断与理由都成立；分支 D：记不清）→ 自判困难位置（概念 / 条件 / 推理）→ 拿到小结卡（我的原话、卡住的步骤、下一条练习建议）→ 做一道**无提示变式**（同温压缩容器体积），提交后才并排对照原题理由与新题理由，并分开标记「方向对不对」和「有没有说清浓度怎么变」。
- **教师端** `#/review/teacher`：参与人数、自报漏读条件人数、变式中仍沿用错误推理的人数，每个数字都标了分母；可展开一条匿名理由；附一句可直接在课上用的提问。
- **数据来源**：复盘记录独立存在 `chem-meta.reviews.v1`（仍匿名、仍在本机）。教师端的班级统计来自**明确标注为「模拟班级」的 24 条示例数据**，页面说明了它不是真实采集；「本机记录」表单独列出这台浏览器里真实走过的复盘，两者不合并。

验收脚本：`node scripts/e2e-review.mjs <CDP ws 地址>`，会实际走两遍并打印追问、变式证据与教师摘要数字。

## 快速开始

需要 Node.js 18+（推荐 20 或 22）。

```bash
npm install

# 开发模式：前端 5173，自动代理 /api 到 8787
npm run dev
# 另开一个终端启动接口服务（真实 AI 模式才需要）
npm start
```

打开 <http://127.0.0.1:5173> 即可使用，**不需要登录，也不需要任何密钥**——默认就是演示模式。

生产构建：

```bash
npm run build      # 类型检查 + 打包到 dist/
npm start          # 单进程启动：静态资源 + /api 接口，默认 http://127.0.0.1:8787
```

也可以一步完成：`npm run serve`。

## 部署成公网链接（别人打开就能用）

`http://127.0.0.1:8787` 里的 `127.0.0.1` 永远指“打开它的那台电脑自己”，**不能直接把本机地址发给别人**。要变成“发个网址就能用”，需要把服务放到一台有公网地址的机器上。

好消息是：**不配置任何模型密钥也能完整使用**——系统会自动跑演示模式，六个模块、报告、导出、迁移测试全部可用。

### 方式零：纯静态托管（连服务器都不需要，最快）

```bash
npm run build:static     # 产出 dist-static/，固定演示模式、无任何 /api 依赖
```

把 `dist-static` 整个文件夹拖到 <https://app.netlify.com/drop>，几十秒后就得到形如 `https://xxx.netlify.app` 的地址；也可以推到 GitHub 仓库开 Pages，或丢进学校任何静态空间。资源用相对路径（`base: './'`），放在子目录里也能正常打开。

这个版本：首页不显示“真实 AI 模式”，设置页没有密钥输入框，其余六个模块与导出功能完全一致。临时预览可以用 `npm run preview:static`。

### 方式一：Render 免费实例（需要真实 AI 时）

1. 把本目录推到 GitHub 仓库；
2. 打开 <https://render.com> → New → Blueprint → 选择该仓库；
3. `render.yaml` 会被自动读取，点 Deploy；
4. 几分钟后得到形如 `https://chem-meta-reflect.onrender.com` 的地址，直接发给别人即可。

注意：Render 免费实例闲置约 15 分钟会休眠，**第一次打开需要等 20–40 秒**唤醒；之后很快。需要长期稳定就用方式二或三。

### 方式二：任意 Docker 主机

```bash
docker build -t chem-meta .
docker run -d -p 8080:8080 --name chem-meta \
  -e OPENAI_BASE_URL=https://api.deepseek.com/v1 \
  -e OPENAI_MODEL=deepseek-chat \
  -e OPENAI_API_KEY=sk-... \
  chem-meta
```

打开 `http://<服务器IP>:8080`。镜像内已设置 `HOST=0.0.0.0`、`PUBLIC=1`、`PORT=8080`；不传 `OPENAI_*` 就是纯演示模式。

### 方式三：校园服务器 + Nginx

```bash
HOST=0.0.0.0 PORT=8787 npm start
```

Nginx 反代到 `127.0.0.1:8787`，注意 SSE 要关缓冲（见下方「部署提示」）。

### 公网模式下默认收紧了什么

- 设置 `PUBLIC=1` 后，`POST/DELETE /api/provider` 返回 403，**设置页不再显示密钥输入框**，只显示当前接口与模型的只读状态；
- 密钥只能通过服务端环境变量（`.env` 或平台的环境变量面板）提供，不会进入任何访客的浏览器；
- 每个访客的学习记录仍然只存在他自己的浏览器里，互不可见。

如果需要限制“谁能打开这个网址”，请在前面加一层 Basic Auth 或接入学校统一认证——本项目本身没有账号体系，任何人都能生成匿名会话。

> 教师需要汇总学生数据时，目前靠学生自己导出 CSV/JSON（报告页与设置页都有入口）。若要多班汇总，需要给后端加数据库与教师端，属于下一阶段工作。

## 放到 GitHub（顺带获得一个公网网址）

仓库里已经准备好了两样东西：`.gitignore`（挡住 `node_modules`、`dist`、`.env`）和 `.github/workflows/pages.yml`（推送后自动构建并发布静态演示版）。提交的文件约 55 个、1.5 MB。

**1. 安装 Git**（本机目前没有），二选一：

```powershell
winget install --id Git.Git -e --source winget
```

或从 <https://git-scm.com/download/win> 下载安装。装完重开终端，`git --version` 能显示版本即可。也可以直接用 GitHub Desktop（自带 Git 和图形界面）。

**2. 本地初始化并提交**

```bash
cd D:\harness\教育中的人工智能
git init -b main
git add .
git status --short        # 确认列表里没有 node_modules/ dist/ .env
git commit -m "feat: 高中化学 AI 学习反思与元认知培养系统"
```

首次提交前需要设置身份（只设一次）：

```bash
git config --global user.name "你的名字"
git config --global user.email "你的邮箱"
```

**3. 在 GitHub 上建仓库**：<https://github.com/new> → 填仓库名（如 `chem-meta-reflect`）→ **不要**勾选 “Add a README”（本地已有，避免冲突）→ 选 Public 或 Private 都行。

**4. 推送**

```bash
git remote add origin https://github.com/<你的用户名>/chem-meta-reflect.git
git push -u origin main
```

HTTPS 推送时 GitHub 不再接受账号密码，密码框里要填 **Personal Access Token**（<https://github.com/settings/tokens> → Fine-grained token → 勾选该仓库的 Contents: Read and write）。把 token 当成密码粘贴即可。

**5. 打开 GitHub Pages**：仓库 → Settings → Pages → Source 选 **GitHub Actions**。之后每次 `git push` 都会自动重新构建，几分钟后访问：

```
https://<你的用户名>.github.io/chem-meta-reflect/
```

这就是可以发给任何人的网址（纯静态演示版，六个模块全部可用）。想用真实 AI，则按上文「方式一/二」部署带 Node 的服务端——GitHub Pages 只是静态托管，没有 `/api`。

> 公开仓库也没关系：仓库里没有任何密钥，`.env` 已被忽略；真实 AI 的密钥只存在于部署平台的环境变量里。

## 演示模式与真实 AI

| | 演示模式（默认） | 真实 AI 模式 |
| --- | --- | --- |
| 依赖 | 无，纯前端 | 需要一个 OpenAI 兼容接口 |
| 对话逻辑 | 内置分支引擎：按回复特征（含糊/具体、是否归因、是否给出策略）决定追问、深入或收束 | 服务端构造系统提示词，流式返回 |
| 适用 | 课堂演示、无网络环境、研究与对比 | 真实教学使用 |

切换入口：首页开始新会话时选择，或「数据与设置」里修改默认模式；对话页右上角可随时切换引导强度（教师演示用），切换会先弹确认。

**真实 AI 的密钥只存在于服务端**：

- 前端把密钥 POST 到本机 Node 服务，服务端仅存于进程内存（或 `.env` 读取的环境变量），**不写入 localStorage，也不进前端 bundle**；
- 保存前会做一次最小请求验证连通性，失败会明确报错，不会伪装成可用；
- 调用失败时对话页会显示错误原因，并提供「重试」和「切换到演示模式」，切过去后会自动补上开场/接续回答，不会留下空白对话。

两种配置方式：

1. **页面上配置**：「数据与设置 → 真实 AI 模式」填写接口地址、模型名、密钥，点「保存并测试连接」。重启服务后失效。
2. **服务端环境变量**（推荐长期使用）：复制 `.env.example` 为 `.env`，填写后重启：

```ini
OPENAI_BASE_URL=https://api.deepseek.com/v1
OPENAI_MODEL=deepseek-chat
OPENAI_API_KEY=sk-...
```

（也支持 `LLM_BASE_URL` / `LLM_MODEL` / `LLM_API_KEY` 前缀。）

> 公开部署前请务必加上访问控制：能打开页面的人就能通过 `/api/provider` 配置你自己的密钥并消耗额度。本项目定位是教学原型，默认只监听 `127.0.0.1`。

## 渐进式脚手架

| 等级 | 环节 | 追问上限 | 时长大致 |
| --- | --- | --- | --- |
| 模式 1 完整引导 | 五个环节全开 | 每环节 2 次 | 8–12 分钟 |
| 模式 2 适度引导 | 五个环节，问得更少 | 每环节 1 次 | 5–8 分钟 |
| 模式 3 最小干预 | 只保留「认识差异 → 策略调整」 | 1 次 | 3–5 分钟 |

等级可以在开始时选，也可以对话中途由教师切换（演示模式），用于课堂对比「脚手架多少对反思深度的影响」。

## 目录结构

```
.
├── index.html
├── package.json
├── vite.config.ts              # 开发端口 5173，/api 代理到 8787
├── tailwind.config.js          # 品牌色 / 阴影 / 动画
├── .env.example
├── server/
│   ├── index.mjs               # Express：/api/provider、/api/chat(SSE)、静态站点
│   └── prompt.mjs              # 系统提示词与消息构造（十条硬约束）
├── src/
│   ├── main.tsx / App.tsx      # 路由（hash）、会话状态、步骤守卫
│   ├── types.ts                # 数据契约
│   ├── data/
│   │   ├── equilibrium.ts      # 化学平衡：7 个知识点、13 道题（完整演示单元）
│   │   ├── extraUnits.ts       # 化学反应速率 / 电离平衡 / 氧化还原（精简单元）
│   │   ├── transfer.ts         # 3 道无 AI 迁移题
│   │   └── index.ts            # 单元与题库汇总
│   ├── lib/
│   │   ├── storage.ts          # localStorage 读写、锁定保护、默认设置
│   │   ├── scoring.ts          # 判分、知识点统计（≥2 题证据规则）、校准、迁移分析
│   │   ├── reflection.ts       # 五个反思问题的具体度分析与反馈
│   │   ├── export.ts           # CSV / JSON 导出（CSV 带 BOM）
│   │   └── id.ts               # 匿名会话编号 CHEM-EQ-YYMMDD-XXXX
│   ├── ai/
│   │   ├── socratic.ts         # 演示模式分支对话引擎
│   │   └── client.ts           # /api 客户端、SSE 解析、错误类型
│   ├── components/             # ui / inputs / Stepper / EChart / KcTable / icons
│   └── pages/                  # Home / SelfAssessment / Verification / Socratic
│                               # Reflection / Report / Transfer / Settings
├── scripts/
│   ├── e2e.mjs                 # 基于 Chrome DevTools Protocol 的端到端测试
│   ├── see.mjs                 # 让文本模型“看”截图（可选，需视觉模型密钥）
│   └── check-shots.py          # 截图像素检查（可选）
└── docs/screenshots/
```

## 数据与隐私

- 每次学习自动生成匿名编号（如 `CHEM-EQ-261102-7F3K`），**不收集姓名、学号、班级、学校**。
- 数据保存在浏览器 `localStorage`（键名前缀 `chem-meta.`），不上传云端；换浏览器/清缓存会丢失，请及时导出。
- 「数据与设置」可查看会话列表、存储占用、逐条删除、一键清除全部（二次确认）、导出全部 CSV/JSON。
- 真实 AI 模式下，发送给模型的是：自评分、知识点勾选、作答与对错、对话历史——不含任何身份信息。

## 题库说明

- **化学平衡**（完整演示）：7 个知识点 `eq-state / eq-k-meaning / eq-qk / eq-shift / eq-rate-vs-shift / eq-conversion / eq-kcalc`，8 道概念辨析 + 5 道典型例题（含 2 道简答），每题带解析与知识点标签。
- **迁移测试**：3 道新题（平衡常数计算、温度对平衡的影响、合成氨条件选择的简答），不带任何提示。
- 其余三个单元为精简单元（3–5 题），用于验证流程通用性；页面上已标注「完整演示」标记。

知识点掌握度判定（`src/lib/scoring.ts`）：

| 证据 | 正确率 | 判定 |
| --- | --- | --- |
| < 2 题 | — | 证据不足（**不下结论**） |
| ≥ 2 题 | ≥ 80% | 已掌握 |
| ≥ 2 题 | 40%–79% | 部分掌握 |
| ≥ 2 题 | < 40% | 薄弱 |

另有「高估」标记：学生勾选了「已掌握」但证据显示未达成，或高信心题答错。

## 测试

```bash
npm run typecheck          # TypeScript 严格模式类型检查
npm run build              # 类型检查 + 生产构建
```

端到端测试（真实浏览器点击、填写、导出、刷新）：

```bash
# 1) 启动应用（生产模式）
npm run build && npm start

# 2) 启动带调试端口的 Chrome
"C:\Program Files\Google\Chrome\Application\chrome.exe" \
  --headless=new --remote-debugging-port=9222 \
  --user-data-dir=.tmp/chrome-profile about:blank

# 3) 取页面调试地址，运行测试
node scripts/e2e.mjs ws://127.0.0.1:9222/devtools/page/<PAGE_ID>
```

### 让文本模型检查截图（可选）

`scripts/see.mjs` 把截图发给支持图像输入的 OpenAI 兼容接口，返回结构化文字描述，纯文本模型也能据此做界面自查：

```bash
npm run see -- docs/screenshots/home.png
npm run see -- .tmp/e2e/05-report.png --prompt "重点看图表文字是否溢出、图例是否被裁掉"
```

密钥写在 `.env`（已被 `.gitignore` 忽略）：

```ini
VISION_API_KEY=你的密钥
VISION_BASE_URL=https://open.bigmodel.cn/api/paas/v4
VISION_MODEL=glm-4v-flash
```

`glm-4v-flash` 有免费额度；换阿里云百炼只需改成 `https://dashscope.aliyuncs.com/compatible-mode/v1` + `qwen-vl-plus`。注意这是“二手描述”，涉及像素级细节的结论仍应结合 DOM 断言与像素检查。

最近一次在**生产构建**上的结果：20 个检查项全部通过，浏览器控制台无 error。覆盖内容：

- 首页 → 自评锁定 → 13 题作答（含简答）→ 结果页 → 五环节对话 → 独立反思 → 报告 → 迁移测试 → 设置
- 自评锁定后只读、无法被改写
- 对话内容审计：不出现「正确答案/答案是/应该选」等泄题词，每条 AI 消息最多一个问句，学生原话逐字保留
- 反思原文与提交内容完全一致，未被改写
- 图表 canvas 实际绘制出像素；打印媒体下交互元素隐藏、打印页眉出现
- JSON / CSV 真实落盘，CSV 带 BOM 且包含对话列
- 刷新后数据仍在、自评锁定状态保留
- 390×844 移动端无横向溢出；无元素遮挡
- 真实 AI 未配置时明确报错 → 一键切到演示模式后对话继续
- 教师中途切换引导强度到「最小干预」

## 部署提示

- 单进程即可（Express 同时提供静态资源与 `/api`），前面挂 Nginx 时注意：**SSE 需要关闭缓冲**

  ```nginx
  location /api/chat {
    proxy_pass http://127.0.0.1:8787;
    proxy_buffering off;
    proxy_read_timeout 300s;
  }
  ```

- `PORT` 环境变量可改端口；服务默认只监听 `127.0.0.1`，需要对外时改监听地址并做好鉴权。
- 纯静态托管（只放 `dist/`）**不能**使用真实 AI 模式，因为 `/api/*` 代理不存在——这也是密钥不进前端的代价与保证。

## 设计边界（请如实告知使用者）

- 简答题用关键词匹配判分，只能作为粗略参考；结果页对简答题提供「人工复核」入口。
- 报告中的「迁移独立性提示值」是启发式合成指标，不是测评分数，**不用于评价学生或比较学生**。
- AI 反馈（对话与反思反馈）用于促进思考，不构成学业评价；教师仍需查看学生的原始文字。
- PDF 导出走浏览器打印（`Ctrl/Cmd + P` → 另存为 PDF），不需要额外依赖；打印时请保留背景图形以显示图表颜色。

## 许可

教学原型，供课堂教学与研究试用。使用真实模型接口时请遵守对应服务商的条款与学校的 AI 使用规范。