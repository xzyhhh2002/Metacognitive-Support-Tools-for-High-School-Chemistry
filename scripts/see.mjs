#!/usr/bin/env node
/**
 * 让纯文本模型“看见”截图的最小工具。
 *
 * 原理：把图片以 base64 发给一个支持图像输入的 OpenAI 兼容接口，
 * 由视觉模型输出结构化的文字描述，再由文本模型阅读这段描述。
 *
 * 用法：
 *   node scripts/see.mjs <图片路径> [--prompt "关注什么"]
 *   npm run see -- docs/screenshots/home.png
 *
 * 配置（写在项目根目录 .env，已被 .gitignore 忽略）：
 *   VISION_API_KEY=xxxx
 *   VISION_BASE_URL=https://open.bigmodel.cn/api/paas/v4   # 默认
 *   VISION_MODEL=glm-4v-flash                              # 默认，免费额度
 *
 * 换其他服务只需改这三个变量，例如阿里云百炼：
 *   VISION_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
 *   VISION_MODEL=qwen-vl-plus
 */
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_PROMPT = `这是一张网页或应用界面的截图，请用中文客观描述，供无法看图的工程师做 UI 验收：
1) 页面类型与整体结构（从上到下有哪些区块）；
2) 关键文字内容（标题、按钮、标签、数据、提示语，按出现顺序列出）；
3) 视觉问题：文字截断、元素重叠、内容溢出、被遮挡、异常空白、对齐不齐、间距明显不一致；
4) 图表类区域：坐标轴、图例、数据是否可读；
5) 配色与可读性：低对比度、灰度文字过浅等；
6) 结论：如果只能改三处，你会改哪三处。
没有发现问题的项请写“未见明显问题”，不要臆测截图里没有的内容。`;

function loadEnv() {
  const file = path.join(process.cwd(), '.env');
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function parseArgs(argv) {
  const out = { file: '', prompt: DEFAULT_PROMPT, model: '', json: false };
  const rest = [];
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--prompt') out.prompt = argv[++i] ?? DEFAULT_PROMPT;
    else if (a === '--model') out.model = argv[++i] ?? '';
    else if (a === '--json') out.json = true;
    else if (a.startsWith('--prompt=')) out.prompt = a.slice('--prompt='.length);
    else if (a.startsWith('--model=')) out.model = a.slice('--model='.length);
    else rest.push(a);
  }
  out.file = rest[0] ?? '';
  return out;
}

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

async function main() {
  loadEnv();
  const args = parseArgs(process.argv.slice(2));

  if (!args.file) {
    console.error('用法：node scripts/see.mjs <图片路径> [--prompt "关注什么"] [--model glm-4v-flash]');
    process.exit(2);
  }
  if (!fs.existsSync(args.file)) {
    console.error(`找不到图片：${args.file}`);
    process.exit(2);
  }

  const apiKey = process.env.VISION_API_KEY || process.env.OPENAI_API_KEY || '';
  const baseUrl = (process.env.VISION_BASE_URL || 'https://open.bigmodel.cn/api/paas/v4').replace(/\/+$/, '');
  const model = args.model || process.env.VISION_MODEL || 'glm-4v-flash';

  if (!apiKey) {
    console.error(
      [
        '没有可用的视觉模型密钥。',
        '',
        '在项目根目录新建 .env（已被 .gitignore 忽略），写入：',
        '  VISION_API_KEY=你的密钥',
        '  VISION_MODEL=glm-4v-flash',
        '  VISION_BASE_URL=https://open.bigmodel.cn/api/paas/v4',
        '',
        '免费额度申请：https://open.bigmodel.cn （智谱开放平台，glm-4v-flash 免费）',
        '也可改用阿里云百炼：VISION_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1',
      ].join('\n'),
    );
    process.exit(3);
  }

  const ext = path.extname(args.file).toLowerCase();
  const mime = MIME[ext];
  if (!mime) {
    console.error(`不支持的图片格式：${ext}（支持 png/jpg/webp/gif）`);
    process.exit(2);
  }
  const stat = fs.statSync(args.file);
  if (stat.size > 8 * 1024 * 1024) {
    console.error(`图片过大（${(stat.size / 1024 / 1024).toFixed(1)} MB），请先压缩到 8 MB 以内。`);
    process.exit(2);
  }

  const dataUrl = `data:${mime};base64,${fs.readFileSync(args.file).toString('base64')}`;
  const body = {
    model,
    temperature: 0.2,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image_url', image_url: { url: dataUrl } },
          { type: 'text', text: args.prompt },
        ],
      },
    ],
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const raw = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      /* 非 JSON 响应 */
    }

    if (!res.ok) {
      const detail = parsed?.error?.message || parsed?.message || raw.slice(0, 300);
      const hint =
        res.status === 401
          ? '密钥无效或已过期'
          : res.status === 429
            ? '额度/频率超限'
            : res.status === 404
              ? '接口地址或模型名不对'
              : '调用失败';
      console.error(`${hint}（HTTP ${res.status}）：${detail}`);
      process.exitCode = 1;
      return;
    }

    const text = parsed?.choices?.[0]?.message?.content;
    const answer = Array.isArray(text)
      ? text.map((p) => (typeof p === 'string' ? p : p?.text ?? '')).join('\n')
      : text;
    if (!answer) {
      console.error(`接口返回了空内容：${raw.slice(0, 300)}`);
      process.exitCode = 1;
      return;
    }

    if (args.json) {
      console.log(JSON.stringify({ model, file: args.file, answer }, null, 2));
    } else {
      console.log(`[${model}] ${args.file}\n`);
      console.log(answer.trim());
    }
  } catch (err) {
    clearTimeout(timer);
    if (err.name === 'AbortError') {
      console.error('请求超时（90 秒），图片可能过大或网络不通。');
      process.exitCode = 1;
      return;
    }
    console.error(`请求失败：${err.message}`);
    process.exitCode = 1;
  }
}

main();