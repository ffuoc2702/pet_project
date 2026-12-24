import 'maplibre-gl/dist/maplibre-gl.css'
import { setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

// Bản ESM không tự tìm được tệp worker sau khi Vite đổi tên tệp.
setWorkerUrl(workerUrl)

export * from 'maplibre-gl'
