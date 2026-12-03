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

        if (isAdminPortal && res.student.canAccessAdmin) {
          navigate('/admin/overview');
        } else {
          navigate('/student/dashboard');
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
    return () => container.removeEventListener('submit', handleSubmit, true);
  }, [navigate, location.pathname, refreshUser]);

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
