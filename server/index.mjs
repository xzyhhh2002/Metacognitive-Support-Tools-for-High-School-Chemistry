import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { buildMessages, STAGE_LABELS } from './prompt.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 8787);
// 默认只监听本机；部署到云平台时设 HOST=0.0.0.0（平台通常还会注入 PORT）
const HOST = process.env.HOST || '127.0.0.1';
// 公网部署模式：默认禁止访客在页面上配置模型密钥，密钥只能由服务端环境变量提供
const PUBLIC_MODE = ['1', 'true', 'yes'].includes(String(process.env.PUBLIC || '').toLowerCase());
const ALLOW_RUNTIME_PROVIDER =
  String(process.env.ALLOW_RUNTIME_PROVIDER ?? (PUBLIC_MODE ? '0' : '1')) !== '0';

/* ------------------------------------------------------------------ */
/* 极简 .env 读取（不引入额外依赖）                                      */
/* ------------------------------------------------------------------ */

function loadDotEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, 'utf8');
  text.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const eq = trimmed.indexOf('=');
    if (eq === -1) return;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  });
}

loadDotEnv();

/* ------------------------------------------------------------------ */
/* 模型配置：密钥只存在于服务端进程内存或环境变量                        */
/* ------------------------------------------------------------------ */

/** @type {{baseUrl:string, model:string, apiKey:string, source:'runtime'|'server-env', configuredAt:string} | null} */
let provider = null;

const ENV_KEY = process.env.OPENAI_API_KEY || process.env.LLM_API_KEY || '';
const ENV_BASE = process.env.OPENAI_BASE_URL || process.env.LLM_BASE_URL || '';
const ENV_MODEL = process.env.OPENAI_MODEL || process.env.LLM_MODEL || '';

/** 识别用的视觉模型：与对话模型分开配置，缺省时不启用识别 */
const VISION_KEY = process.env.VISION_API_KEY || '';
const VISION_BASE = (process.env.VISION_BASE_URL || '').replace(/\/+$/, '');
const VISION_MODEL = process.env.VISION_MODEL || '';

function visionConfig() {
  if (VISION_KEY && VISION_BASE) {
    return { baseUrl: VISION_BASE, model: VISION_MODEL || 'glm-4v-flash', apiKey: VISION_KEY, source: 'server-env' };
  }
  if (provider && provider.visionCapable) {
    return { baseUrl: provider.baseUrl, model: provider.model, apiKey: provider.apiKey, source: provider.source };
  }
  return null;
}

if (ENV_KEY && ENV_BASE) {
  provider = {
    baseUrl: ENV_BASE.replace(/\/+$/, ''),
    model: ENV_MODEL || 'gpt-4o-mini',
    apiKey: ENV_KEY,
    source: 'server-env',
    configuredAt: new Date().toISOString(),
  };
  console.log(`[provider] 已从环境变量加载模型配置：${provider.baseUrl} / ${provider.model}`);
}

function publicProviderStatus() {
  const canConfigure = ALLOW_RUNTIME_PROVIDER;
  const vision = visionConfig();
  const visionStatus = {
    configured: !!vision,
    // 静态部署时前端据此显示“识别不可用，可手动补录”
    model: vision ? vision.model : '',
    message: vision ? '' : '未配置视觉模型，识别不可用；学生可直接手动录入题目。',
  };
  if (!provider) {
    return { configured: false, source: 'none', streaming: false, canConfigure, vision: visionStatus };
  }
  return {
    configured: true,
    source: provider.source,
    baseUrl: provider.baseUrl,
    model: provider.model,
    streaming: true,
    canConfigure,
    vision: visionStatus,
  };
}

function normalizeBaseUrl(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    throw new Error('接口地址格式不正确，应形如 https://api.deepseek.com/v1');
  }
  if (!['https:', 'http:'].includes(url.protocol)) {
    throw new Error('接口地址必须以 http:// 或 https:// 开头');
  }
  const host = url.hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (url.protocol === 'http:' && !isLocal) {
    throw new Error('出于安全考虑，远程接口必须使用 https；本机地址可以使用 http');
  }
  return url.toString().replace(/\/+$/, '');
}

async function probeProvider(cfg) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: [{ role: 'user', content: 'ping' }],
        max_tokens: 1,
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`接口返回 HTTP ${res.status}：${text.slice(0, 240) || '无响应内容'}`);
    }
    return true;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* 应用                                                                */
/* ------------------------------------------------------------------ */

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, mode: 'chem-meta-reflect', now: new Date().toISOString() });
});

app.get('/api/provider', (_req, res) => {
  res.set('cache-control', 'no-store');
  res.json(publicProviderStatus());
});

app.post('/api/provider', async (req, res) => {
  if (!ALLOW_RUNTIME_PROVIDER) {
    return res.status(403).json({
      code: 'provider_locked',
      message: '服务端已固定模型配置，页面上不允许修改。',
    });
  }
  const { baseUrl, model, apiKey } = req.body || {};
  if (!baseUrl || !model || !apiKey) {
    return res.status(400).json({ code: 'invalid_input', message: '请填写接口地址、模型名称和密钥。' });
  }
  let normalized;
  try {
    normalized = normalizeBaseUrl(baseUrl);
  } catch (err) {
    return res.status(400).json({ code: 'invalid_url', message: err.message });
  }
  const candidate = {
    baseUrl: normalized,
    model: String(model).trim(),
    apiKey: String(apiKey).trim(),
    source: 'runtime',
    configuredAt: new Date().toISOString(),
  };
  try {
    await probeProvider(candidate);
  } catch (err) {
    const message =
      err.name === 'AbortError'
        ? '连接模型接口超时（25 秒），请检查网络或接口地址。'
        : `无法连接模型接口：${err.message}`;
    console.warn('[provider] 配置校验失败：', message);
    return res.status(400).json({ code: 'probe_failed', message });
  }
  provider = candidate;
  console.log(`[provider] 运行时模型配置已生效：${candidate.baseUrl} / ${candidate.model}`);
  res.json(publicProviderStatus());
});

app.delete('/api/provider', (_req, res) => {
  if (!ALLOW_RUNTIME_PROVIDER) {
    return res.status(403).json({ code: 'provider_locked', message: '服务端已固定模型配置。' });
  }
  if (provider && provider.source === 'runtime') provider = null;
  res.json(publicProviderStatus());
});

/* --------------------------- 错题识别（视觉模型代理） --------------------------- */

const OCR_PROMPT = `你是一个帮助学生录入错题的照片识别工具。请只输出一个 JSON 对象，不要输出任何解释文字或 Markdown 代码块。

图片是一道高中化学题（可能来自试卷或练习册）。请识别并输出：
{
  "stem": "题干原文，把化学式写成普通文本，例如 N2、H2、NH3、NO2，不要用上下标字符",
  "options": [{"key": "A", "text": "选项原文"}],
  "conditions": ["题干里出现的条件短语，例如 恒温", "恒容密闭容器", "充入少量氩气"],
  "equations": ["题中出现的化学方程式，箭头用 <=> 表示，例如 N2 + 3H2 <=> 2NH3"],
  "kcHints": ["这道题可能涉及的知识点关键词，例如 平衡移动", "浓度对平衡的影响"],
  "uncertain": ["你不确定的字段名，例如 options", "equations"],
  "notes": "给学生的简短提示：哪些地方需要他核对，例如 上下标、平衡箭头、图表"
}

要求：
1. 看不清的内容留空，并把对应字段名写进 uncertain，不要猜测；
2. 图表、坐标轴、表格无法用文字精确表达时，在 notes 中明确说明“图无法识别，请对照原图”；
3. 如果图片里没有题目，stem 留空、uncertain 写 ["stem"]。`;

function extractJson(text) {
  if (!text) return null;
  const cleaned = String(text)
    .replace(/^\s*```(?:json)?/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return null;
    try {
      return JSON.parse(cleaned.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

app.post('/api/ocr', async (req, res) => {
  const image = req.body?.image;
  if (typeof image !== 'string' || !/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(image)) {
    return res.status(400).json({ code: 'invalid_image', message: '请提供 data:image/... 格式的图片数据。' });
  }
  if (image.length > 12 * 1024 * 1024) {
    return res.status(413).json({ code: 'image_too_large', message: '图片过大，请压缩到 8 MB 以内再上传。' });
  }

  const vision = visionConfig();
  if (!vision) {
    return res.status(501).json({
      code: 'ocr_not_configured',
      message: '服务端未配置视觉模型，识别暂不可用。你仍然可以看着原图手动录入题目，继续复盘。',
    });
  }

  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90000);
  try {
    const upstream = await fetch(`${vision.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${vision.apiKey}`,
      },
      body: JSON.stringify({
        model: vision.model,
        temperature: 0.1,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'image_url', image_url: { url: image } },
              { type: 'text', text: OCR_PROMPT },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });
    const raw = await upstream.text();
    if (!upstream.ok) {
      console.warn('[ocr] 上游失败：', upstream.status, raw.slice(0, 200));
      return res.status(502).json({
        code: 'ocr_upstream_failed',
        message: `识别服务返回 HTTP ${upstream.status}。你可以手动录入题目，继续复盘。`,
      });
    }
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    const content = parsed?.choices?.[0]?.message?.content;
    const text = Array.isArray(content)
      ? content.map((p) => (typeof p === 'string' ? p : p?.text ?? '')).join('\n')
      : content;
    const fields = extractJson(text);
    if (!fields) {
      return res.status(502).json({
        code: 'ocr_unparsable',
        message: '识别结果无法解析。你可以手动录入题目，继续复盘。',
      });
    }
    console.log(`[ocr] 识别完成 ${Date.now() - started}ms  模型=${vision.model}`);
    res.json({
      ok: true,
      model: vision.model,
      elapsedMs: Date.now() - started,
      fields: {
        stem: typeof fields.stem === 'string' ? fields.stem : '',
        options: Array.isArray(fields.options)
          ? fields.options
              .filter((o) => o && typeof o.text === 'string')
              .map((o, i) => ({ key: String(o.key || 'ABCD'[i] || 'A'), text: o.text }))
          : [],
        conditions: Array.isArray(fields.conditions) ? fields.conditions.filter((c) => typeof c === 'string') : [],
        equations: Array.isArray(fields.equations) ? fields.equations.filter((c) => typeof c === 'string') : [],
        kcHints: Array.isArray(fields.kcHints) ? fields.kcHints.filter((c) => typeof c === 'string') : [],
        uncertain: Array.isArray(fields.uncertain) ? fields.uncertain.filter((c) => typeof c === 'string') : [],
        notes: typeof fields.notes === 'string' ? fields.notes : '',
      },
    });
  } catch (err) {
    const timedOut = err.name === 'AbortError';
    console.warn('[ocr] 请求失败：', timedOut ? 'timeout' : err.message);
    return res.status(502).json({
      code: timedOut ? 'ocr_timeout' : 'ocr_failed',
      message: timedOut
        ? '识别超时（90 秒）。你可以手动录入题目，继续复盘。'
        : `识别失败：${err.message}。你可以手动录入题目，继续复盘。`,
    });
  } finally {
    clearTimeout(timer);
  }
});

/* --------------------------- 流式对话 --------------------------- */

const STAGE_RE = /^\s*\[\[\s*stage\s*[:：]\s*(gap|locate|attribute|deep|strategy|done)\s*\]\]\s*/i;

app.post('/api/chat', async (req, res) => {
  const ctx = req.body?.context;
  if (!ctx || typeof ctx !== 'object') {
    return res.status(400).json({ code: 'invalid_body', message: '缺少对话上下文。' });
  }
  if (!provider) {
    return res.status(501).json({
      code: 'not_configured',
      message: ALLOW_RUNTIME_PROVIDER
        ? '当前没有可用的真实模型配置。请在“数据与设置”页填写服务端模型接口，或切换到演示模式。'
        : '服务端尚未配置真实模型。请联系课程管理员，或直接使用演示模式（功能完整，无需密钥）。',
    });
  }

  const messages = buildMessages(ctx, ctx.turns);
  const started = Date.now();

  res.status(200);
  res.set({
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
    'x-accel-buffering': 'no',
  });
  res.flushHeaders?.();

  const send = (obj) => {
    if (res.writableEnded) return;
    res.write(`data: ${JSON.stringify(obj)}\n\n`);
  };

  const controller = new AbortController();
  const abortTimer = setTimeout(() => controller.abort(), 90000);
  req.on('close', () => controller.abort());

  let pending = '';
  let markerDone = false;
  let stageSent = ctx.stage && STAGE_LABELS[ctx.stage] ? ctx.stage : 'gap';
  let full = '';

  const flushMarker = (force = false) => {
    if (markerDone) return;
    const m = pending.match(STAGE_RE);
    if (m) {
      markerDone = true;
      stageSent = m[1].toLowerCase();
      pending = pending.slice(m[0].length);
      send({ type: 'meta', stage: stageSent });
      if (pending) {
        send({ type: 'delta', delta: pending });
        full += pending;
        pending = '';
      }
      return;
    }
    if (force || pending.length > 48) {
      markerDone = true;
      send({ type: 'meta', stage: stageSent });
      if (pending) {
        send({ type: 'delta', delta: pending });
        full += pending;
        pending = '';
      }
    }
  };

  try {
    const upstream = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        model: provider.model,
        messages,
        stream: true,
        temperature: 0.6,
        max_tokens: 420,
        presence_penalty: 0.2,
        frequency_penalty: 0.2,
      }),
      signal: controller.signal,
    });

    if (!upstream.ok || !upstream.body) {
      const text = await upstream.text().catch(() => '');
      send({
        type: 'error',
        code: `upstream_${upstream.status}`,
        message: `模型接口返回 HTTP ${upstream.status}：${text.slice(0, 300) || '无内容'}`,
      });
      return res.end();
    }

    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of upstream.body) {
      buffer += decoder.decode(chunk, { stream: true });
      let nl = buffer.indexOf('\n');
      while (nl !== -1) {
        const line = buffer.slice(0, nl).trim();
        buffer = buffer.slice(nl + 1);
        nl = buffer.indexOf('\n');
        if (!line || !line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;
        let obj;
        try {
          obj = JSON.parse(payload);
        } catch {
          continue;
        }
        const delta = obj?.choices?.[0]?.delta;
        const piece = delta?.content ?? '';
        if (piece) {
          if (!markerDone) {
            pending += piece;
            flushMarker();
          } else {
            full += piece;
            send({ type: 'delta', delta: piece });
          }
        }
      }
    }
    flushMarker(true);

    if (!full.trim()) {
      send({
        type: 'error',
        code: 'empty_reply',
        message: '模型没有产出可用内容，可能触发了内容策略，或该接口与 OpenAI 格式不完全兼容。',
      });
    } else {
      send({ type: 'done', stage: stageSent, ms: Date.now() - started });
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      send({ type: 'error', code: 'aborted', message: '请求已中断（超时、或页面已离开）。' });
    } else {
      send({
        type: 'error',
        code: 'network_error',
        message: `调用模型接口失败：${err.message}`,
      });
    }
  } finally {
    clearTimeout(abortTimer);
    res.end();
  }
});

/* --------------------------- 静态资源 --------------------------- */

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res
      .status(200)
      .type('html')
      .send(
        '<h1>尚未构建前端</h1><p>请先运行 <code>npm run build</code>，或在开发时运行 <code>npm run dev</code>（Vite 开发服务器端口 5173）。</p>',
      );
  });
}

app.use((req, res) => {
  res.status(404).json({ code: 'not_found', message: `未找到 ${req.method} ${req.path}` });
});

app.listen(PORT, HOST, () => {
  const shownHost = HOST === '0.0.0.0' || HOST === '::' ? 'localhost' : HOST;
  console.log('');
  console.log('  化学元认知 · AI 学习反思系统');
  console.log(`  访问地址：http://${shownHost}:${PORT}`);
  if (HOST === '0.0.0.0' || HOST === '::') {
    Object.values(os.networkInterfaces())
      .flat()
      .filter((n) => n && String(n.family) === 'IPv4' && !n.internal)
      .forEach((n) => console.log(`  局域网：http://${n.address}:${PORT}`));
  }
  console.log(`  监听：${HOST === '0.0.0.0' ? '所有网卡（同网段可访问）' : '仅本机'}`);
  console.log(
    `  真实 AI：${
      provider
        ? `已配置（${provider.model}，${provider.source === 'server-env' ? '环境变量' : '运行时'}）`
        : '未配置（演示模式可直接使用）'
    }`,
  );
  if (!ALLOW_RUNTIME_PROVIDER) console.log('  页面配置模型：已禁用（密钥只能由服务端环境变量提供）');
  console.log('');
});