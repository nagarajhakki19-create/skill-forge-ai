import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { registrationApi, storage } from '../services/registrationApi';
import { StitchPageWrapper } from './StitchPageWrapper';

export const StudentLoginPage: React.FC = () => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshUser } = useAuth();
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const container = wrapperRef.current;
    if (!container) return;

    // If opened on /admin/login, sync Stitch UI role tab to Administrator after mount
    const syncAdminTabTimer = window.setTimeout(() => {
      if (location.pathname === '/admin/login') {
        const adminTabBtn = container.querySelector('#role-admin') as HTMLButtonElement | null;
        if (adminTabBtn && adminTabBtn.getAttribute('aria-selected') !== 'true') {
          adminTabBtn.click();
        }
      }
    }, 50);

    const handleForgotClick = (e: MouseEvent) => {
      const link = (e.target as HTMLElement | null)?.closest('#forgot-link');
      if (!link) return;
      e.preventDefault();
      e.stopPropagation();
      navigate('/forgot-password');
    };

    const handleSubmit = async (e: Event) => {
      const form = (e.target as HTMLElement)?.closest('#login-form');
      if (!form) return;

      e.preventDefault();
      e.stopPropagation();
      setAuthError(null);

      const emailEl = form.querySelector('#login-email') as HTMLInputElement | null;
      const pwdEl = form.querySelector('#login-password') as HTMLInputElement | null;
      const adminTab = container.querySelector('#role-admin');
      const isAdminPortal =
        location.pathname === '/admin/login' || adminTab?.getAttribute('aria-selected') === 'true';

      const email = emailEl?.value.trim() || '';
      const password = pwdEl?.value || '';

      if (!email || !password) {
        setAuthError('Please enter both your email and password.');
        return;
      }

      try {
        const res = await registrationApi.login(email, password, isAdminPortal ? 'ADMIN' : 'STUDENT');
        storage.setAuthToken(res.token);
        if (res.student.canAccessAdmin) {
          localStorage.setItem('sf_admin_token', res.token);
        } else {
          localStorage.removeItem('sf_admin_token');
        }
        await refreshUser();

        const redirectFrom = (location.state as { from?: string } | null)?.from;
        if (
          redirectFrom &&
          redirectFrom !== '/login' &&
          redirectFrom !== '/admin/login' &&
          !(redirectFrom.startsWith('/admin') && !res.student.canAccessAdmin)
        ) {
          navigate(redirectFrom, { replace: true });
        } else if (isAdminPortal && res.student.canAccessAdmin) {
          navigate('/admin/overview', { replace: true });
        } else {
          navigate('/student/dashboard', { replace: true });
        }
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Invalid credentials or registration assessment not completed.'
        );
      }
    };

    // Capture phase ensures our real backend auth runs instead of Stitch's mock timeout
    container.addEventListener('submit', handleSubmit, true);
    container.addEventListener('click', handleForgotClick, true);
    return () => {
      window.clearTimeout(syncAdminTabTimer);
      container.removeEventListener('submit', handleSubmit, true);
      container.removeEventListener('click', handleForgotClick, true);
    };
  }, [navigate, location.pathname, location.state, refreshUser]);

  return (
    <div ref={wrapperRef} className="relative">
      {authError && (
        <div
          role="alert"
          className="fixed top-4 right-4 z-[95] max-w-md rounded-md bg-error-container border border-error px-4 py-3 text-on-error-container shadow-xl flex items-center gap-2.5"
        >
          <span className="material-symbols-outlined text-[18px] text-error">error</span>
          <span className="font-body text-body-sm">{authError}</span>
        </div>
      )}
      <StitchPageWrapper screenId="skillforge_ai_student_login" />
    </div>
  );
};
