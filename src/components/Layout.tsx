import { ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3, HousePlug, LayoutGrid, LogOut, User, Wrench } from 'lucide-react';
import { SupportBanner } from './SupportBanner';
import { useAuth } from '../contexts/AuthContext';

// "Thiết bị" stays selected on device pages too (/devices/..., /chargers/...).
const TABS = [
  {
    to: '/',
    label: 'Thiết bị',
    icon: LayoutGrid,
    match: (p: string) =>
      !p.startsWith('/home-assistant') &&
      !p.startsWith('/overview') &&
      !p.startsWith('/share') &&
      !p.startsWith('/tools'),
  },
  // "Tổng quan" holds two sub-tabs: Sản lượng (/overview) and Chia sẻ công suất (/share).
  {
    to: '/overview',
    label: 'Tổng quan',
    icon: BarChart3,
    match: (p: string) => p.startsWith('/overview') || p.startsWith('/share'),
  },
  { to: '/home-assistant', label: 'Home Assistant', icon: HousePlug, match: (p: string) => p.startsWith('/home-assistant') },
  { to: '/tools', label: 'Công cụ', icon: Wrench, match: (p: string) => p.startsWith('/tools') },
];

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-canvas">
      <SupportBanner className="relative z-30" />

      {/* Header */}
      <header className="relative z-20 border-b border-gray-200 bg-white/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            {/* Logo */}
            <Link to="/" className="flex items-center gap-2 min-w-0">
              <img src="/app/logo.svg" alt="" className="h-9 w-9 shrink-0" />
              <span className="text-lg font-bold text-gray-900 whitespace-nowrap sm:text-xl">
                Giabao Inverter
              </span>
            </Link>

            {/* User Menu */}
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              {user && (
                <>
                  <div className="flex items-center gap-2 min-w-0">
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || 'Người dùng'}
                        className="w-8 h-8 rounded-full shrink-0"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500 text-sm font-bold text-white">
                        {(user.displayName || user.email || '?').trim().charAt(0).toUpperCase() || <User className="h-4 w-4" />}
                      </span>
                    )}
                    <span className="text-sm text-gray-700 hidden sm:block truncate max-w-[16rem]" title={user.displayName || user.email || undefined}>
                      {user.displayName || user.email}
                    </span>
                  </div>
                  <button
                    onClick={handleSignOut}
                    aria-label="Đăng xuất"
                    className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900"
                  >
                    <LogOut className="w-5 h-5" />
                    <span className="hidden sm:block text-sm">Đăng xuất</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Section tabs (same sections as the mobile app's bottom bar) */}
      {user && (
        <nav aria-label="Mục chính" className="relative z-10 border-b border-gray-200 bg-white">
          <div className="mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 py-2 scrollbar-none sm:px-6 lg:px-8">
            {TABS.map(({ to, label, icon: Icon, match }) => {
              const on = match(pathname);
              return (
                <NavLink
                  key={to}
                  to={to}
                  aria-current={on ? 'page' : undefined}
                  className={`flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${
                    on ? 'bg-blue-50 text-blue-700' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${on ? 'text-blue-500' : ''}`} />
                  {label}
                </NavLink>
              );
            })}
          </div>
        </nav>
      )}

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
