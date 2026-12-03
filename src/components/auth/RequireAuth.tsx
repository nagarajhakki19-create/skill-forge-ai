import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { registrationApi, storage } from '../../services/registrationApi';

interface RequireAuthProps {
  requireAdmin?: boolean;
  children: React.ReactNode;
}

export const RequireAuth: React.FC<RequireAuthProps> = ({ requireAdmin = false, children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [status, setStatus] = useState<'checking' | 'allowed' | 'denied'>('checking');

  useEffect(() => {
    let active = true;

    const verify = async () => {
      const token = requireAdmin
        ? localStorage.getItem('sf_admin_token') || storage.getAuthToken()
        : storage.getAuthToken() || localStorage.getItem('sf_admin_token');

      if (!token) {
        const regId = storage.getRegSessionId();
        if (regId && !requireAdmin) {
          navigate('/register/assessment', { replace: true });
        } else {
          navigate(requireAdmin ? '/admin/login' : '/login', {
            replace: true,
            state: { from: location.pathname },
          });
        }
        if (active) setStatus('denied');
        return;
      }

      try {
        const me = await registrationApi.getMe(token);
        if (!active) return;

        if (!me.ok || !me.authenticated || !me.user) {
          storage.clearAuthToken();
          localStorage.removeItem('sf_admin_token');
          navigate(requireAdmin ? '/admin/login' : '/login', { replace: true });
          setStatus('denied');
          return;
        }

        if (requireAdmin && !me.user.canAccessAdmin) {
          navigate('/admin/login', { replace: true });
          setStatus('denied');
          return;
        }

        setStatus('allowed');
      } catch {
        if (!active) return;
        navigate(requireAdmin ? '/admin/login' : '/login', { replace: true });
        setStatus('denied');
      }
    };

    verify();
    return () => {
      active = false;
    };
  }, [navigate, requireAdmin, location.pathname]);

  if (status !== 'allowed') {
    return (
      <div className="min-h-screen bg-background text-on-surface flex items-center justify-center">
        <div className="font-label text-label-lg text-on-surface-variant">
          Verifying SkillForge AI session...
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
