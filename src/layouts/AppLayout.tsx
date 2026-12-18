import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Clock, Coins, Heart, Home, LayoutGrid, LogIn, LogOut, Palette, ScanFace, Settings, Shield, Sparkles, Wand2 } from 'lucide-react';
import { Logo, D3Badge } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { useAuth } from '@/context/AuthContext';
import { useAppData } from '@/context/AppDataContext';
import { cn } from '@/lib/cn';

const NAV = [
  { to: '/app', label: 'Home', icon: Home, end: true },
  { to: '/app/studio', label: 'Studio', icon: Wand2 },
  { to: '/app/scan', label: 'Face scan', icon: ScanFace },
  { to: '/app/styles', label: 'Hairstyles', icon: LayoutGrid },
  { to: '/app/colour', label: 'Colour', icon: Palette },
  { to: '/app/recommendations', label: 'For you', icon: Sparkles },
  { to: '/app/favourites', label: 'Favourites', icon: Heart },
  { to: '/app/history', label: 'History', icon: Clock },
  { to: '/app/credits', label: 'Credits', icon: Coins },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];
const MOBILE = ['/app', '/app/styles', '/app/studio', '/app/scan', '/app/history'];

export function AppLayout() {
  const { user, profile, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const { credits, billingEnabled } = useAppData();
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[260px_1fr]">
      {/* Desktop sidebar */}
      <aside className="safe-top sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface/50 p-5 md:flex">
        <Logo to="/app" />
        <nav className="mt-8 flex flex-1 flex-col gap-1">
          {NAV.filter((n) => billingEnabled || n.to !== '/app/credits').map(({ to, label, icon: I, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => cn('flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition', isActive ? 'bg-text text-bg' : 'text-muted hover:bg-surface-2 hover:text-text')}>
              <I className="size-[18px]" />{label}
              {to === '/app/credits' && credits !== null && <span className="ml-auto rounded-full gold-bg px-2 py-0.5 text-xs font-bold text-[#1a120b]">{credits}</span>}
            </NavLink>
          ))}
          {isAdmin && (
            <NavLink to="/admin" className="mt-2 flex items-center gap-3 rounded-2xl border border-dashed border-line px-3.5 py-2.5 text-sm font-semibold text-accent hover:bg-surface-2">
              <Shield className="size-[18px]" />Admin
            </NavLink>
          )}
        </nav>
        <div className="space-y-4">
          {user ? (
            <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
              <div className="grid size-9 place-items-center rounded-full gold-bg font-display font-semibold text-[#1a120b]">{(profile?.display_name ?? user.email ?? '?')[0]?.toUpperCase()}</div>
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{profile?.display_name ?? 'You'}</p><p className="truncate text-xs text-muted">{user.email}</p></div>
              <button onClick={async () => { await signOut(); navigate('/'); }} aria-label="Sign out" className="text-muted hover:text-text"><LogOut className="size-4" /></button>
            </div>
          ) : (
            <NavLink to="/auth" className="flex items-center gap-2 rounded-2xl bg-surface-2 p-3 text-sm font-semibold"><LogIn className="size-4" />Sign in to save looks</NavLink>
          )}
          <div className="flex items-center justify-between"><D3Badge /><ThemeToggle /></div>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Mobile top bar */}
        <header className="safe-top sticky top-0 z-40 border-b border-line/60 bg-bg/80 backdrop-blur-xl md:hidden">
          <div className="safe-x flex h-14 items-center justify-between px-4">
          <Logo to="/app" />
          <div className="flex items-center gap-2">
            {user && billingEnabled && credits !== null && <NavLink to="/app/credits" aria-label={`${credits} credits`} className="flex h-10 items-center gap-1 rounded-xl border border-line px-2.5 text-sm font-bold"><Coins className="size-4 text-accent" />{credits}</NavLink>}
            {isAdmin && <NavLink to="/admin" aria-label="Admin" className="grid size-10 place-items-center rounded-xl border border-line text-accent"><Shield className="size-4" /></NavLink>}
            <NavLink to={user ? '/app/settings' : '/auth'} aria-label={user ? 'Settings' : 'Sign in'} className="grid size-10 place-items-center rounded-xl border border-line text-muted">{user ? <Settings className="size-4" /> : <LogIn className="size-4" />}</NavLink>
            <ThemeToggle />
          </div>
          </div>
        </header>
        <main className="safe-x mx-auto max-w-6xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 md:pb-12 md:pt-10">
          <Outlet />
        </main>
        {/* Mobile bottom tabs */}
        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 backdrop-blur-xl md:hidden" aria-label="Primary">
          <div className="mx-auto grid max-w-md grid-cols-5">
            {MOBILE.map((to) => {
              const item = NAV.find((n) => n.to === to)!;
              const I = item.icon;
              const isStudio = to === '/app/studio';
              return (
                <NavLink key={to} to={to} end={item.end} className={({ isActive }) => cn('flex flex-col items-center gap-1 pt-2 text-[11px] font-semibold', isActive ? 'text-text' : 'text-muted')}>
                  {({ isActive }) => (
                    <>
                      <span className={cn('grid place-items-center rounded-2xl transition', isStudio ? 'gold-bg -mt-5 size-12 text-[#1a120b] shadow-lg' : cn('size-8', isActive && 'bg-surface-2'))}><I className="size-5" /></span>
                      {item.label}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
