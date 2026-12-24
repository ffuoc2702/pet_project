import { useQueryClient } from '@tanstack/react-query'
import { CalendarCheck, LogOut, Plus } from 'lucide-react'
import { Link, NavLink, Outlet, ScrollRestoration, useNavigate } from 'react-router'
import { Toaster } from 'sonner'
import { Jersey } from '@/components/jersey'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { api } from '@/lib/api'
import { clearSession, useSession, type Me } from '@/lib/session'

export function Shell() {
  const { user, ready } = useSession()
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Tới nội dung chính
      </a>
      <header className="border-b bg-background">
        <div className="gutter flex h-16 items-center gap-2 sm:gap-4">
          <Link to="/" className="display mr-auto flex items-center gap-2 text-xl" translate="no">
            <Jersey filled className="size-7 text-primary" />
            <span className="max-[400px]:sr-only">Matching Sports</span>
          </Link>
          <Button asChild variant={user ? 'default' : 'ghost'}>
            <NavLink to="/listings/new">
              <Plus aria-hidden="true" />
              Tạo kèo
            </NavLink>
          </Button>
          {ready && (user ? <AccountMenu user={user} /> : <GuestActions />)}
        </div>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="mt-20 border-t">
        <p className="gutter py-6 text-sm text-muted-foreground">Matching Sports. Gặp nhau trên sân.</p>
      </footer>
      <Toaster position="top-center" richColors theme="system" />
      <ScrollRestoration />
    </div>
  )
}

function GuestActions() {
  return (
    <Button asChild>
      <Link to="/login">Đăng nhập</Link>
    </Button>
  )
}

function AccountMenu({ user }: { user: Me }) {
  const navigate = useNavigate()
  const queries = useQueryClient()

  async function logout() {
    await api.POST('/api/auth/logout').catch(() => undefined)
    clearSession()
    queries.clear()
    navigate('/')
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="max-w-40" aria-label={`Tài khoản ${user.displayName}`}>
          <span className="truncate">{user.displayName}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
          {user.email}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="h-11">
          <Link to="/my-listings">
            <CalendarCheck aria-hidden="true" />
            Kèo của tôi
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={logout} className="h-11">
          <LogOut aria-hidden="true" />
          Đăng xuất
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
