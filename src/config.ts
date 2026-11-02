/**
 * 构建期开关。
 *
 * 纯前端演示版（`npm run build:static`）会设置 VITE_STATIC_DEMO=1：
 * 产出的静态文件没有任何 /api 依赖，强制使用演示模式，可直接丢到
 * GitHub Pages / Netlify / 任意静态空间，实现“发个网址就能用”。
 */
export const STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === '1';