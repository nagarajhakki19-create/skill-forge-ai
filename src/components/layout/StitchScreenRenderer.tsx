import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { resolveLegacyHref } from '../../routes/routes';

export interface StitchScreenData {
  id: string;
  title: string;
  styles: string;
  bodyHtml: string;
  scripts: string[];
}

interface StitchScreenRendererProps {
  screen: StitchScreenData;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const StitchScreenRenderer: React.FC<StitchScreenRendererProps> = ({ screen }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  useEffect(() => {
    document.title = screen.title || 'SkillForge AI';
    window.scrollTo(0, 0);
  }, [screen.id, screen.title]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Set HTML content directly so DOM nodes are fresh for inline scripts
    container.innerHTML = screen.bodyHtml;

    // Hydrate authenticated user identity into preserved Stitch header/welcome slots
    if (user) {
      const userMenuBtn = container.querySelector('#user-menu-btn');
      if (userMenuBtn) {
        const avatarEl = userMenuBtn.querySelector('div');
        const nameEl = userMenuBtn.querySelector('span.hidden, span.font-label');
        if (avatarEl && avatarEl.textContent && avatarEl.textContent.trim().length <= 3) {
          avatarEl.textContent = getInitials(user.name);
        }
        if (nameEl) {
          nameEl.textContent = user.name;
        }
      }
      const welcomeHeading = container.querySelector('h1');
      if (welcomeHeading && welcomeHeading.textContent?.startsWith('Welcome back,')) {
        welcomeHeading.textContent = `Welcome back, ${user.name}`;
      }
    }

    // Ensure SafeConnect Inbox link exists in the Student Dashboard sidebar
    if (screen.id === 'skillforge_ai_student_dashboard') {
      const nav = container.querySelector('aside nav[aria-label="Student Navigation"]');
      if (nav && !nav.querySelector('a[href="/messaging"]')) {
        const connectionsLink = nav.querySelector('a[href="/connections"]');
        const inboxLink = document.createElement('a');
        inboxLink.setAttribute('href', '/messaging');
        inboxLink.className =
          'flex items-center gap-3 px-3 py-2 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-label text-label-md transition-colors';
        inboxLink.innerHTML =
          '<span class="material-symbols-outlined text-[18px]">chat</span><span>SafeConnect Inbox</span>';
        if (connectionsLink && connectionsLink.parentNode === nav) {
          connectionsLink.insertAdjacentElement('afterend', inboxLink);
        } else {
          nav.appendChild(inboxLink);
        }
      }
    }

    // Ensure Assessment Integrity Review link exists in the Admin Overview / Dashboard sidebar
    if (
      screen.id === 'skillforge_ai_admin_command_center_overview' ||
      screen.id === 'skillforge_ai_admin_dashboard'
    ) {
      const adminNav = container.querySelector('aside nav');
      if (adminNav && !adminNav.querySelector('a[href="/admin/moderation?tab=integrity"]')) {
        const link = document.createElement('a');
        link.setAttribute('href', '/admin/moderation?tab=integrity');
        link.className =
          'flex items-center gap-3 px-3 py-2 rounded text-on-surface-variant hover:text-on-surface hover:bg-surface-container font-label text-label-md transition-colors';
        link.innerHTML =
          '<span class="material-symbols-outlined text-[18px]">fact_check</span><span>Assessment Integrity</span>';
        adminNav.appendChild(link);
      }
    }

    // Fallback for any external images that fail to load
    const imgs = container.querySelectorAll('img');
    imgs.forEach((img) => {
      img.addEventListener('error', () => {
        if (!img.dataset.fallbackApplied) {
          img.dataset.fallbackApplied = 'true';
          img.alt = img.alt || 'SkillForge AI';
          img.style.backgroundColor = '#1A202F';
        }
      });
    });

    // Execute screen-specific inline scripts
    const scriptElements: HTMLScriptElement[] = [];
    for (const code of screen.scripts) {
      try {
        const scriptEl = document.createElement('script');
        scriptEl.textContent = code;
        container.appendChild(scriptEl);
        scriptElements.push(scriptEl);
      } catch (err) {
        console.error(`[StitchScreenRenderer] Error running script for ${screen.id}:`, err);
      }
    }

    // Intercept internal link clicks for SPA routing and real logout
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const anchor = target?.closest('a');
      if (!anchor) return;

      const href = anchor.getAttribute('href');
      if (!href) return;

      const labelText = (anchor.textContent ?? '').trim().toLowerCase();
      const ariaLabel = (anchor.getAttribute('aria-label') ?? '').trim().toLowerCase();
      if (
        labelText === 'sign out' ||
        labelText === 'logout' ||
        ariaLabel === 'logout' ||
        anchor.hasAttribute('data-logout')
      ) {
        e.preventDefault();
        logout().finally(() => {
          navigate('/login', { replace: true });
        });
        return;
      }

      // External links, mailto, tel
      if (/^(https?:|mailto:|tel:)/i.test(href)) return;

      // In-page anchor
      if (href.startsWith('#')) {
        const id = href.slice(1);
        if (id) {
          const el = container.querySelector(`#${CSS.escape(id)}`);
          if (el) {
            e.preventDefault();
            el.scrollIntoView({ behavior: 'smooth' });
          }
        }
        return;
      }

      // Already rewritten SPA route
      if (href.startsWith('/')) {
        e.preventDefault();
        navigate(href);
        return;
      }

      // Legacy relative Stitch path fallback
      const resolved = resolveLegacyHref(href);
      if (resolved) {
        e.preventDefault();
        navigate(resolved);
      }
    };

    container.addEventListener('click', handleClick);

    return () => {
      container.removeEventListener('click', handleClick);
      const canvasEl = container.querySelector('canvas');
      if (canvasEl) {
        canvasEl.width = 0;
        canvasEl.height = 0;
      }
      scriptElements.forEach((s) => s.remove());
      container.innerHTML = '';
    };
  }, [screen, navigate, user, logout]);

  return (
    <>
      {screen.styles && <style dangerouslySetInnerHTML={{ __html: screen.styles }} />}
      <div ref={containerRef} className="stitch-screen-root min-h-screen" />
    </>
  );
};
