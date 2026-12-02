import { NavLink, Outlet } from 'react-router-dom';
import { ArrowLeft, Banknote, Flag, FolderTree, LayoutDashboard, Scissors, SlidersHorizontal, Users } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { cn } from '@/lib/cn';

const NAV = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/hairstyles', label: 'Hairstyles', icon: Scissors },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/payments', label: 'Payments', icon: Banknote },
  { to: '/admin/reports', label: 'Reports', icon: Flag },
  { to: '/admin/settings', label: 'Settings', icon: SlidersHorizontal },
];

export default function AdminLayout() {
  return (
    <div className="min-h-dvh">
      <header className="safe-top safe-x sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3"><Logo to="/admin" /><span className="rounded-full gold-bg px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#1a120b]">Admin</span></div>
          <div className="flex items-center gap-2">
            <NavLink to="/app" className="hidden items-center gap-1.5 text-sm font-semibold text-muted hover:text-text sm:flex"><ArrowLeft className="size-4" />Back to app</NavLink>
            <ThemeToggle />
          </div>
        </div>
        <nav className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2 sm:px-6">
          {NAV.map(({ to, label, icon: I, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => cn('flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold', isActive ? 'bg-text text-bg' : 'text-muted hover:bg-surface-2 hover:text-text')}>
              <I className="size-4" />{label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6"><Outlet /></main>
    </div>
  );
}
