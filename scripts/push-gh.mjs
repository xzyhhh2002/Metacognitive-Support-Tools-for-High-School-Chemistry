#!/usr/bin/env node
/**
 * 用 GitHub REST API 提交文件，不需要本地安装 git。
 *
 * 前置：
 *   1) 项目根目录新建 .gh-token，内容为 fine-grained PAT（一行，无引号）
 *      权限：Contents: Read and write（推 workflow 文件还需 Workflows: Read and write）
 *   2) 知道仓库的 owner/name 与分支（默认 main）
 *
 * 用法：
 *   node scripts/push-gh.mjs --repo owner/name
 *   node scripts/push-gh.mjs --repo owner/name --dry-run
 *   node scripts/push-gh.mjs --repo owner/name --branch main \
 *     --files src/pages/Home.tsx,docs/screenshots/home.png \
 *     --message "style: 精简首页文案"
 */
import fs from 'node:fs';
import path from 'node:path';

const API = 'https://api.github.com';
const DEFAULT_FILES = ['src/pages/Home.tsx', 'docs/screenshots/home.png'];

function parseArgs(argv) {
  const out = { repo: '', branch: '', files: [], message: '', dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--repo') out.repo = argv[++i] ?? '';
    else if (a === '--branch') out.branch = argv[++i] ?? '';
    else if (a === '--message') out.message = argv[++i] ?? '';
    else if (a === '--files') out.files = (argv[++i] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--dry-run') out.dryRun = true;
    else if (a.startsWith('--repo=')) out.repo = a.slice(7);
    else if (a.startsWith('--branch=')) out.branch = a.slice(9);
    else if (a.startsWith('--message=')) out.message = a.slice(10);
    else if (a.startsWith('--files=')) out.files = a.slice(8).split(',').map((s) => s.trim()).filter(Boolean);
  }
  if (!out.files.length) out.files = DEFAULT_FILES;
  return out;
}

function readToken() {
  const file = path.join(process.cwd(), '.gh-token');
  if (fs.existsSync(file)) return fs.readFileSync(file, 'utf8').trim();
  return (process.env.GH_TOKEN || '').trim();
}

async function api(token, method, url, body) {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${token}`,
      'x-github-api-version': '2022-11-28',
      'user-agent': 'chem-meta-reflect-push',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg = data?.message || text.slice(0, 200);
    const err = new Error(`${method} ${url} -> ${res.status} ${msg}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.repo || !args.repo.includes('/')) {
    console.error('缺少 --repo owner/name，例如：node scripts/push-gh.mjs --repo zhangsan/chem-meta-reflect');
    process.exit(2);
  }
  const token = readToken();
  if (!token) {
    console.error(
      [
        '没有找到令牌。',
        '',
        '在项目根目录新建 .gh-token，内容只放令牌本身（一行、无引号）：',
        `  ${path.join(process.cwd(), '.gh-token')}`,
        '',
        '令牌生成：https://github.com/settings/tokens?type=beta',
        '权限：Contents: Read and write；推 workflow 文件时再加 Workflows: Read and write',
      ].join('\n'),
    );
    process.exit(3);
  }

  const missing = args.files.filter((f) => !fs.existsSync(f));
  if (missing.length) {
    console.error(`本地找不到这些文件：\n  ${missing.join('\n  ')}`);
    process.exit(2);
  }

  const repo = await api(token, 'GET', `/repos/${args.repo}`);
  const branch = args.branch || repo.default_branch || 'main';
  console.log(`仓库：${repo.full_name}（${repo.private ? '私有' : '公开'}）  默认分支：${branch}`);

  const ref = await api(token, 'GET', `/repos/${args.repo}/git/ref/heads/${branch}`);
  const headSha = ref.object.sha;
  const headCommit = await api(token, 'GET', `/repos/${args.repo}/git/commits/${headSha}`);
  const baseTree = headCommit.tree.sha;
  console.log(`当前提交：${headSha.slice(0, 7)}`);

  const tree = [];
  for (const file of args.files) {
    const buf = fs.readFileSync(file);
    // 不要靠扩展名猜：按扩展名判断会把 .traineddata / .wasm 当成文本，
    // UTF-8 编码会破坏二进制（曾导致线上语言包损坏、OCR 初始化失败）。
    // 这里用“UTF-8 往返是否一致”来判断。
    const roundTrip = Buffer.from(buf.toString('utf8'), 'utf8');
    const isText = roundTrip.length === buf.length && roundTrip.equals(buf);
    const content = isText ? buf.toString('utf8') : buf.toString('base64');
    const blob = await api(token, 'POST', `/repos/${args.repo}/git/blobs`, {
      content,
      encoding: isText ? 'utf-8' : 'base64',
    });
    tree.push({ path: file.split(path.sep).join('/'), mode: '100644', type: 'blob', sha: blob.sha });
    console.log(`  + ${file}  (${(buf.length / 1024).toFixed(1)} KB, ${isText ? 'text' : 'binary'})`);
  }

  if (args.dryRun) {
    console.log('\n--dry-run：已确认令牌与仓库可用，未写入任何内容。');
    return;
  }

  const newTree = await api(token, 'POST', `/repos/${args.repo}/git/trees`, { base_tree: baseTree, tree });
  const message = args.message || `chore: 更新 ${args.files.length} 个文件`;
  const commit = await api(token, 'POST', `/repos/${args.repo}/git/commits`, {
    message,
    tree: newTree.sha,
    parents: [headSha],
  });
  await api(token, 'PATCH', `/repos/${args.repo}/git/refs/heads/${branch}`, { sha: commit.sha });

  console.log(`\n已提交：${message}`);
  console.log(`https://github.com/${args.repo}/commit/${commit.sha}`);
  console.log('如果仓库启用了 GitHub Pages，会自动重新构建。');
}

main().catch((err) => {
  const hint =
    err.status === 401
      ? '令牌无效或已过期'
      : err.status === 403
        ? '权限不足：Contents 需要 Read and write；推 .github/workflows 还需 Workflows: Read and write'
        : err.status === 404
          ? '仓库不存在，或令牌没有勾选这个仓库'
          : '';
  console.error(`失败：${hint ? hint + ' —— ' : ''}${err.message}`);
  // 不要在这里 process.exit：fetch 的连接句柄尚未关闭，Windows 上会触发 libuv 断言
  process.exitCode = 1;
});