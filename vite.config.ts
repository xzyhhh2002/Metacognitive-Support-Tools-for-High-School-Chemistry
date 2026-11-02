import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 开发服务器通过 /api 代理到本地 Node 服务，避免把任何密钥暴露在前端代码中。
export default defineConfig(({ mode }) => {
  // `--mode static`：产出纯前端演示版，资源用相对路径，可放到任意静态托管的子目录
  const isStatic = mode === 'static';
  return {
    plugins: [react()],
    base: isStatic ? './' : '/',
    server: {
      port: 5173,
      // 忽略编辑器/工具产生的原子写入临时目录，避免文件监听崩溃
      watch: {
        ignored: ['**/.*.tmpdir/**', '**/*.tmp', '**/node_modules/**', '**/dist/**'],
      },
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8787',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: isStatic ? 'dist-static' : 'dist',
      sourcemap: false,
    },
  };
});