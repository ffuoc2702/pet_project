import { useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  BellRing,
  CalendarCheck,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { cn } from 'cn'
import { Link, NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from 'react-router'
import { Toaster } from 'sonner'
import { Jersey } from '@/components/jersey'
import { PlayerJersey } from '@/components/player'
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

type Destination = { to: string; label: string; icon: LucideIcon; ready: boolean }

/** Mọi đích điều hướng. Trang nào có route rồi thì đổi `ready` thành true. */
const destinations = {
  search: { to: '/', label: 'Tìm kèo', icon: Search, ready: true },
  mine: { to: '/my-listings', label: 'Kèo của tôi', icon: CalendarCheck, ready: true },
  watches: { to: '/watches', label: 'Theo dõi', icon: BellRing, ready: false },
  notifications: { to: '/notifications', label: 'Thông báo', icon: Bell, ready: false },
  account: { to: '/account', label: 'Tài khoản', icon: UserRound, ready: false },
  admin: { to: '/admin', label: 'Quản trị', icon: ShieldCheck, ready: false },
} satisfies Record<string, Destination>

const topNav: Destination[] = [destinations.search, destinations.mine, destinations.watches].filter(
  (item) => item.ready,
)
/** Ở điện thoại, thông báo nằm trong tầm ngón cái thay vì trên đầu trang. */
const bottomNav: Destination[] = [...topNav, destinations.notifications].filter((item) => item.ready)

/** Trang có thanh hành động riêng ở đáy cho cả luồng nhập, không cần thanh điều hướng chen vào. */
const focusedPages = /^\/listings\/(new|[^/]+\/edit)$/

export function Shell() {
  const { user, ready } = useSession()
  const { pathname } = useLocation()
  // Nối với GET /api/notifications/unread-count khi trang thông báo có mặt.
  const unread = 0
  const showBottomNav = user !== null && !focusedPages.test(pathname)
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-sun focus:px-4 focus:py-2 focus:font-semibold focus:text-sun-foreground"
      >
        Tới nội dung chính
      </a>
      <header className="border-b-4 border-sun bg-bar text-bar-foreground [--background:var(--bar)] [--ring:var(--sun)]">
        <div className="gutter flex h-16 items-center gap-1 sm:gap-2">
          <Link
            to="/"
            className={cn(
              'display mr-auto flex min-h-11 items-center gap-2 rounded-md text-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
              user && 'lg:mr-0',
            )}
            translate="no"
          >
            <Jersey filled className="size-7 text-sun" />
            Matching Sports
          </Link>
          {user && (
            <nav aria-label="Chính" className="mr-auto ml-6 flex h-full max-lg:hidden">
              {topNav.map((item) => (
                <TopLink key={item.to} item={item} />
              ))}
            </nav>
          )}
          <Button asChild variant="sun" className="max-lg:hidden">
            <Link to="/listings/new">
              <Plus aria-hidden="true" />
              Tạo kèo
            </Link>
          </Button>
          {ready && (user ? <UserActions user={user} unread={unread} /> : <GuestActions />)}
        </div>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <Footer />
      {showBottomNav && <BottomNav unread={unread} />}
      <Toaster position="top-center" richColors theme="system" />
      <ScrollRestoration />
    </div>
  )
}

function TopLink({ item }: { item: Destination }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className="group relative flex items-center rounded-md px-3 text-sm font-semibold whitespace-nowrap text-bar-muted transition-colors outline-none hover:text-bar-foreground focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset aria-[current=page]:text-bar-foreground xl:px-4"
    >
      {item.label}
      {/* Vạch vàng nối liền với sọc dưới thanh điều hướng. */}
      <span
        className="absolute inset-x-3 bottom-0 h-1.5 origin-bottom scale-y-0 rounded-t-sm bg-sun transition-transform duration-200 ease-out group-aria-[current=page]:scale-y-100 xl:inset-x-4"
        aria-hidden="true"
      />
    </NavLink>
  )
}

function BottomNav({ unread }: { unread: number }) {
  const half = Math.ceil(bottomNav.length / 2)
  return (
    <nav
      aria-label="Chính"
      data-bottom-nav
      className="sticky bottom-0 z-30 border-t bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-lg auto-cols-[minmax(0,1fr)] grid-flow-col items-stretch">
        {bottomNav.slice(0, half).map((item) => (
          <BottomLink
            key={item.to}
            item={item}
            unread={item.to === destinations.notifications.to ? unread : 0}
          />
        ))}
        <li className="grid place-items-center">
          <Link
            to="/listings/new"
            aria-label="Tạo kèo"
            className="board-edge grid h-12 w-14 place-items-center rounded-lg bg-sun text-sun-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
          >
            <Plus className="size-6" strokeWidth={2.5} aria-hidden="true" />
          </Link>
        </li>
        {bottomNav.slice(half).map((item) => (
          <BottomLink
            key={item.to}
            item={item}
            unread={item.to === destinations.notifications.to ? unread : 0}
          />
        ))}
      </ul>
    </nav>
  )
}

function BottomLink({ item, unread }: { item: Destination; unread: number }) {
  const { icon: Icon } = item
  return (
    <li>
      <NavLink
        to={item.to}
        end={item.to === '/'}
        className="group relative flex h-full flex-col items-center justify-center gap-1 text-xs font-medium whitespace-nowrap text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset aria-[current=page]:font-bold aria-[current=page]:text-primary"
      >
        <span
          className="absolute top-0 h-1 w-10 rounded-b-sm bg-primary opacity-0 group-aria-[current=page]:opacity-100"
          aria-hidden="true"
        />
        <span className="relative">
          <Icon className="size-5 group-aria-[current=page]:stroke-[2.5]" aria-hidden="true" />
          <UnreadCount value={unread} className="-top-1.5 left-2.5" />
        </span>
        {item.label}
      </NavLink>
    </li>
  )
}

function GuestActions() {
  return (
    <Button
      asChild
      variant="ghost"
      className="border border-bar-muted hover:bg-white/10 hover:text-bar-foreground"
    >
      <Link to="/login">Đăng nhập</Link>
    </Button>
  )
}

function UserActions({ user, unread }: { user: Me; unread: number }) {
  return (
    <>
      {destinations.notifications.ready && <NotificationBell unread={unread} />}
      <AccountMenu user={user} />
    </>
  )
}

function NotificationBell({ unread }: { unread: number }) {
  return (
    <NavLink
      to={destinations.notifications.to}
      aria-label={unread > 0 ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'}
      className="relative grid size-11 shrink-0 max-lg:hidden place-items-center rounded-md outline-none hover:bg-white/10 focus-visible:ring-[3px] focus-visible:ring-ring aria-[current=page]:bg-white/15"
    >
      <Bell className="size-5" aria-hidden="true" />
      <UnreadCount value={unread} className="top-1 left-1/2" />
    </NavLink>
  )
}

function UnreadCount({ value, className }: { value: number; className: string }) {
  if (value === 0) return null
  return (
    <span
      className={cn(
        'absolute grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-sm bg-signal px-1 text-[0.6875rem] leading-none font-bold text-white tabular-nums ring-[1.5px] ring-white',
        className,
      )}
    >
      <span aria-hidden="true">{value > 99 ? '99+' : value}</span>
      <span className="sr-only">{value} chưa đọc, </span>
    </span>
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
        <button
          type="button"
          aria-label={`Tài khoản ${user.displayName}`}
          className="flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md px-1 text-sm font-semibold outline-none hover:bg-white/10 focus-visible:ring-[3px] focus-visible:ring-ring aria-expanded:bg-white/15 xl:pr-3"
        >
          <PlayerJersey
            name={user.displayName}
            className="size-9 text-sun [--primary-foreground:var(--sun-foreground)]"
          />
          <span className="max-w-32 truncate max-xl:hidden">{user.displayName}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-64">
        <DropdownMenuLabel className="px-3 py-2">
          <span className="block truncate font-semibold">{user.displayName}</span>
          <span className="block truncate font-normal text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <MenuLink item={destinations.account} />
        <MenuLink item={destinations.mine} />
        {canAdminister(user) && <MenuLink item={destinations.admin} />}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={logout}>
          <LogOut aria-hidden="true" />
          Đăng xuất
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Cờ quản trị do `GET /api/me` trả về; server vẫn kiểm tra lại ở mỗi API quản trị. */
const canAdminister = (user: Me & { isAdmin?: boolean }) => user.isAdmin === true

function MenuLink({ item }: { item: Destination }) {
  const { icon: Icon } = item
  if (!item.ready) return null
  return (
    <DropdownMenuItem asChild>
      <Link to={item.to}>
        <Icon aria-hidden="true" />
        {item.label}
      </Link>
    </DropdownMenuItem>
  )
}

function Footer() {
  const links = [
    { to: '/', label: 'Tìm kèo' },
    { to: '/listings/new', label: 'Tạo kèo' },
  ]
  return (
    <footer className="mt-20 bg-bar text-bar-foreground [--ring:var(--sun)]">
      <div className="gutter flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-8">
        <p className="display text-2xl text-sun">Gặp nhau trên sân</p>
        <ul className="-mx-3 flex">
          {links.map((link) => (
            <li key={link.to}>
              <Link
                to={link.to}
                className={cn(
                  'flex h-11 items-center rounded-md px-3 text-sm font-semibold text-bar-muted underline-offset-4 outline-none',
                  'hover:text-bar-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring',
                )}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  )
}
