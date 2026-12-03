import React, { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { MISSING_SCREENS, STITCH_ROUTES } from '../../routes/routes';
import { Badge } from '../ui/Badge';
import { InputField } from '../ui/InputField';

export const RouteNavigatorModal: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const currentRoute = STITCH_ROUTES.find((r) => r.path === location.pathname);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = STITCH_ROUTES.filter(
      (r) =>
        !q ||
        r.title.toLowerCase().includes(q) ||
        r.path.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
    );
    const map = new Map<string, typeof STITCH_ROUTES>();
    for (const item of filtered) {
      const list = map.get(item.category) ?? [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [query]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open SkillForge AI Route Navigator"
        className="fixed bottom-4 right-4 z-[90] inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-surface-container/95 backdrop-blur-md border border-outline-variant hover:border-cyan text-on-surface shadow-lg transition-colors duration-state-change"
      >
        <span className="w-2 h-2 rounded-full bg-cyan animate-pulse" />
        <span className="font-label text-label-sm">
          {currentRoute ? currentRoute.title : 'Route Navigator'} ({STITCH_ROUTES.length})
        </span>
        <span className="material-symbols-outlined text-[16px] text-on-surface-variant">apps</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[100] bg-background/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[85vh] rounded-xl bg-surface border border-outline-variant flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-outline-variant flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="font-headline text-headline-md text-on-surface">
                    SkillForge AI — All Integrated Screens
                  </h2>
                  {user ? (
                    <Badge variant="success" dot>
                      {user.name} ({user.role})
                    </Badge>
                  ) : (
                    <Badge variant="neutral" dot>
                      Guest · Not Signed In
                    </Badge>
                  )}
                </div>
                <p className="font-body text-body-sm text-on-surface-variant mt-1">
                  {STITCH_ROUTES.length} Stitch screens wired with session-backed authentication &amp; RBAC.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {user ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      setOpen(false);
                      navigate('/login');
                    }}
                    className="px-3 py-1.5 rounded bg-error-container border border-error/40 text-on-error-container font-label text-label-sm hover:opacity-90"
                  >
                    Sign Out
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      navigate('/login');
                    }}
                    className="px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-electric-violet"
                  >
                    Sign In
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close navigator"
                  className="w-9 h-9 rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface flex items-center justify-center"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
            </div>

            <div className="p-4 border-b border-outline-variant bg-surface-container-low">
              <InputField
                icon="search"
                placeholder="Filter 93 screens by name, route, or stage (e.g. teamforge, admin, proof)..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
              />
            </div>

            <div className="p-5 overflow-y-auto space-y-6">
              {grouped.map(([category, items]) => (
                <div key={category}>
                  <h3 className="font-label text-label-md uppercase tracking-wider text-cyan mb-2.5">
                    {category} ({items.length})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {items.map((item) => {
                      const active = item.path === location.pathname;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            navigate(item.path);
                            setOpen(false);
                          }}
                          className={`text-left px-3 py-2.5 rounded border transition-colors duration-state-change ${
                            active
                              ? 'bg-primary-container border-electric-violet text-on-primary-container'
                              : 'bg-surface-container border-outline-variant hover:border-cyan/60 text-on-surface'
                          }`}
                        >
                          <div className="font-label text-label-md truncate">{item.title}</div>
                          <div className="font-mono text-[11px] text-on-surface-variant truncate mt-0.5">
                            {item.path}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div>
                <h3 className="font-label text-label-md uppercase tracking-wider text-warning mb-2.5">
                  Missing from Stitch Export ({MISSING_SCREENS.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MISSING_SCREENS.map((m) => (
                    <button
                      key={m.path}
                      type="button"
                      onClick={() => {
                        navigate(m.path);
                        setOpen(false);
                      }}
                      className="text-left px-3 py-2.5 rounded border border-warning/30 bg-warning/5 hover:border-warning text-on-surface"
                    >
                      <div className="font-label text-label-md">{m.title}</div>
                      <div className="font-body text-body-sm text-on-surface-variant">{m.reason}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
