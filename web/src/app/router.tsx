import { createBrowserRouter, Navigate, Outlet, useLocation } from 'react-router'
import { useSession } from '@/lib/session'
import { SearchPage } from '@/features/listings/search-page'
import { NotFoundPage } from './not-found-page'
import { Shell } from './shell'

function RequireUser() {
  const { user, ready } = useSession()
  const location = useLocation()
  if (!ready) return null
  if (user) return <Outlet />
  return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
}

/** Trang tìm kèo nằm trong bundle đầu tiên; các trang khác tải khi cần. */
export const router = createBrowserRouter([
  {
    element: <Shell />,
    HydrateFallback: () => null,
    children: [
      { path: '/', element: <SearchPage /> },
      {
        path: '/login',
        lazy: async () => ({ Component: (await import('@/features/auth/login-page')).LoginPage }),
      },
      {
        path: '/register',
        lazy: async () => ({ Component: (await import('@/features/auth/register-page')).RegisterPage }),
      },
      {
        path: '/verify-email',
        lazy: async () => ({
          Component: (await import('@/features/auth/verify-email-page')).VerifyEmailPage,
        }),
      },
      {
        path: '/forgot-password',
        lazy: async () => ({
          Component: (await import('@/features/auth/forgot-password-page')).ForgotPasswordPage,
        }),
      },
      {
        path: '/listings/:id',
        lazy: async () => ({ Component: (await import('@/features/listings/detail-page')).ListingPage }),
      },
      {
        element: <RequireUser />,
        children: [
          {
            path: '/listings/new',
            lazy: async () => ({
              Component: (await import('@/features/listings/create-page')).CreateListingPage,
            }),
          },
          {
            path: '/listings/:id/edit',
            lazy: async () => ({
              Component: (await import('@/features/listings/edit-page')).EditListingPage,
            }),
          },
          {
            path: '/notifications',
            lazy: async () => ({
              Component: (await import('@/features/notifications/notifications-page')).NotificationsPage,
            }),
          },
          {
            path: '/watches',
            lazy: async () => ({ Component: (await import('@/features/watches/watches-page')).WatchesPage }),
          },
          {
            path: '/account',
            lazy: async () => ({ Component: (await import('@/features/account/account-page')).AccountPage }),
          },
          {
            path: '/admin',
            lazy: async () => ({ Component: (await import('@/features/admin/admin-page')).AdminPage }),
          },
          {
            path: '/my-listings',
            lazy: async () => ({
              Component: (await import('@/features/listings/my-listings-page')).MyListingsPage,
            }),
          },
        ],
      },
      // Trang xem component chỉ có khi phát triển; bản build bỏ hẳn nhánh này.
      ...(import.meta.env.DEV
        ? [
            {
              path: '/dev/components',
              lazy: async () => ({ Component: (await import('@/components/dev/gallery-page')).GalleryPage }),
            },
          ]
        : []),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
