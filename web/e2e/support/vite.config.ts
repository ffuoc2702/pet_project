import { defineConfig, mergeConfig } from 'vite'
import base from '../../vite.config.ts'
import { API_URL, WEB_PORT } from './env.ts'

/** Cấu hình Vite của dự án, chỉ đổi cổng, API đích và cache để chạy song song với bản dev. */
export default mergeConfig(
  base,
  defineConfig({
    cacheDir: 'node_modules/.cache/e2e/vite',
    server: { port: WEB_PORT, strictPort: true, hmr: false, proxy: { '/api': API_URL } },
  }),
)
