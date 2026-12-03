import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NeuralBackground } from '../ui/NeuralBackground';

interface StudentShellProps {
  children: React.ReactNode;
  headerRight?: React.ReactNode;
}

const NAV_ITEMS = [
  { to: '/student/dashboard', icon: 'dashboard', label: 'Overview' },
  { to: '/student/profile', icon: 'person', label: 'My Profile' },
  { to: '/explore-students', icon: 'travel_explore', label: 'Explore Students' },
  { to: '/ai-matching', icon: 'auto_awesome', label: 'AI Skill Matching' },
  { to: '/skill-exchange', icon: 'swap_horiz', label: 'Skill Exchange' },
  { to: '/connections', icon: 'diversity_3', label: 'Connections' },
  { to: '/messaging', icon: 'chat', label: 'SafeConnect Inbox' },
  { to: '/mentorship', icon: 'school', label: 'Mentorship' },
  { to: '/teamforge', icon: 'groups', label: 'TeamForge' },
  { to: '/projects', icon: 'folder_managed', label: 'Project Hub' },
  { to: '/proof-of-work', icon: 'verified', label: 'Proof of Work' },
  { to: '/resources', icon: 'menu_book', label: 'Resource Library' },
  { to: '/events', icon: 'event', label: 'Events' },
  { to: '/notifications', icon: 'notifications', label: 'Notifications' },
  { to: '/proof-of-work/privacy', icon: 'settings', label: 'Settings' },
];

function getInitials(name?: string): string {
  if (!name) return 'SF';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const StudentShell: React.FC<StudentShellProps> = ({ children, headerRight }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = headerSearch.trim();
      navigate(q ? `/explore-students?search=${encodeURIComponent(q)}` : '/explore-students');
    }
  };

  return (
    <div className="relative min-h-screen bg-background text-on-background">
      <NeuralBackground />

      <div className="relative z-10 min-h-screen flex">
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-40 bg-background/80 lg:hidden"
          />
        )}

        <aside
          className={`fixed lg:static inset-y-0 left-0 z-50 w-64 min-h-screen bg-surface border-r border-outline-variant flex flex-col justify-between transition-transform duration-surface-enter ${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          <div className="p-5 flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <Link to="/" className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-md bg-primary-container border border-electric-violet/50 flex items-center justify-center">
                  <span className="material-symbols-outlined text-cyan text-[18px]">hub</span>
                </div>
                <span className="font-headline text-title-md text-on-surface">SkillForge AI</span>
              </Link>
              <button
                type="button"
                aria-label="Close sidebar"
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <nav aria-label="Student Navigation" className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setSidebarOpen(false)}
                    className={
                      active
                        ? 'flex items-center gap-3 px-3 py-2 rounded bg-primary-container border border-electric-violet/50 text-on-primary-container font-label text-label-md'
                        : 'flex items-center gap-3 px-3 py-2 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-label text-label-md transition-colors'
                    }
                  >
                    <span className="material-symbols-outlined text-[18px]">{item.icon}</span>
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="p-4 border-t border-outline-variant">
            <div className="bg-surface-container rounded-md p-3 border border-outline-variant flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-label text-label-sm text-on-surface truncate">Student Graph</p>
                <p className="font-mono text-label-sm text-cyan truncate">
                  {user?.profile?.college || 'SkillForge Campus'}
                </p>
              </div>
              <span className="material-symbols-outlined text-cyan text-[18px]">verified</span>
            </div>
          </div>
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-30 h-16 bg-surface/90 backdrop-blur-md border-b border-outline-variant px-gutter-md md:px-gutter-lg flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1 max-w-md">
              <button
                type="button"
                aria-label="Open navigation"
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded bg-surface-container border border-outline-variant text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">menu</span>
              </button>
              <div className="relative flex items-center w-full">
                <span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 pointer-events-none">
                  search
                </span>
                <input
                  type="search"
                  value={headerSearch}
                  onChange={(e) => setHeaderSearch(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search students, skills, or projects..."
                  className="w-full rounded bg-surface-container-low border border-outline-variant pl-9 pr-3 py-1.5 text-body-md text-on-surface placeholder:text-outline focus:border-cyan focus:ring-1 focus:ring-cyan focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-3">
              {headerRight}
              <Link
                to="/notifications"
                aria-label="Notifications"
                className="relative inline-flex items-center justify-center w-10 h-10 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-electric-violet transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">notifications</span>
              </Link>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setUserMenuOpen((prev) => !prev)}
                  className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded bg-surface-container border border-outline-variant hover:border-electric-violet transition-colors"
                >
                  <div className="w-7 h-7 rounded-full bg-primary text-on-primary flex items-center justify-center font-headline text-label-sm">
                    {getInitials(user?.name)}
                  </div>
                  <span className="hidden sm:inline font-label text-label-md text-on-surface">
                    {user?.name || 'Student'}
                  </span>
                  <span className="material-symbols-outlined text-[16px] text-on-surface-variant">
                    expand_more
                  </span>
                </button>
                {userMenuOpen && (
                  <div className="absolute right-0 mt-2 w-48 bg-surface-container border border-outline-variant rounded-lg p-2 z-50 flex flex-col gap-1">
                    <Link
                      to="/portfolio"
                      onClick={() => setUserMenuOpen(false)}
                      className="px-3 py-2 rounded hover:bg-surface-container-high font-body text-body-sm text-on-surface"
                    >
                      Shareable Portfolio
                    </Link>
                    <Link
                      to="/proof-of-work/privacy"
                      onClick={() => setUserMenuOpen(false)}
                      className="px-3 py-2 rounded hover:bg-surface-container-high font-body text-body-sm text-on-surface"
                    >
                      Privacy Settings
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="text-left px-3 py-2 rounded hover:bg-surface-container-high font-body text-body-sm text-error"
                    >
                      Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </header>

          {children}
        </div>
      </div>
    </div>
  );
};
