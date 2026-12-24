import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { router } from './app/router'
import './index.css'
import { ApiError } from './lib/api'
import { restoreSession } from './lib/session'

void restoreSession()

const queries = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Lỗi nghiệp vụ thử lại cũng vô ích; chỉ thử lại khi mạng chập chờn.
      retry: (count, error) => count < 2 && error instanceof ApiError && error.code === 'NETWORK',
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
