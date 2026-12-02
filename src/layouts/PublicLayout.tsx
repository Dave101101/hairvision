import { Link, NavLink, Outlet } from 'react-router-dom';
import { Logo, D3Badge } from '@/components/Logo';
import { ThemeToggle } from '@/components/ThemeToggle';
import { ButtonLink } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';

export function PublicLayout() {
  const { user } = useAuth();
  return (
    <div className="min-h-dvh">
      <header className="safe-top safe-x sticky top-0 z-40 border-b border-line/60 bg-bg/75 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-7 text-sm font-medium text-muted md:flex">
            <a href="/#how" className="hover:text-text">How it works</a>
            <NavLink to="/app/styles" className="hover:text-text">Styles</NavLink>
            <NavLink to="/app/scan" className="hover:text-text">Face scanner</NavLink>
            <a href="/#privacy" className="hover:text-text">Privacy</a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {user ? <ButtonLink to="/app" size="sm">Open studio</ButtonLink> : (
              <>
                <Link to="/auth" className="hidden px-3 text-sm font-semibold text-muted hover:text-text sm:block">Sign in</Link>
                <ButtonLink to="/auth?mode=signup" size="sm" variant="gold">Get started</ButtonLink>
              </>
            )}
          </div>
        </div>
      </header>
      <Outlet />
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <Logo />
            <p className="max-w-sm text-sm text-muted">The AI hairstyle studio built for every texture — from Lagos to London.</p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <Link to="/app/styles" className="hover:text-text">Hairstyles</Link>
            <Link to="/app/scan" className="hover:text-text">Face scanner</Link>
            <Link to="/privacy" className="hover:text-text">Privacy</Link>
            <Link to="/auth" className="hover:text-text">Account</Link>
          </div>
          <D3Badge />
        </div>
      </footer>
    </div>
  );
}
