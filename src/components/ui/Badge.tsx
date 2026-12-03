import React from 'react';

export interface BadgeProps {
  variant?: 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'neutral';
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const Badge: React.FC<BadgeProps> = ({
  variant = 'primary',
  dot = false,
  children,
  className = '',
}) => {
  const styles: Record<NonNullable<BadgeProps['variant']>, string> = {
    primary: 'bg-primary-container text-on-primary-container border-electric-violet/30',
    secondary: 'bg-secondary-container text-on-secondary-container border-cyan/30',
    success: 'bg-success/15 text-success border-success/30',
    warning: 'bg-warning/15 text-warning border-warning/30',
    error: 'bg-error-container text-on-error-container border-error/30',
    neutral: 'bg-surface-container-high text-on-surface-variant border-outline-variant',
  };

  return (
    <span
      data-component-id="badge-numeric"
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-label text-label-sm ${styles[variant]} ${className}`}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
};
