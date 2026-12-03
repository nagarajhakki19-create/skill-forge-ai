import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'elevated' | 'action' | 'interactive';
  children: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  variant = 'elevated',
  children,
  className = '',
  ...props
}) => {
  const base = 'rounded-lg bg-surface border border-outline-variant p-6';
  const variants: Record<NonNullable<CardProps['variant']>, string> = {
    elevated: 'bg-surface-container',
    action: 'bg-surface-container hover:border-electric-violet/60 transition-colors duration-card-lift',
    interactive:
      'bg-surface-container hover:-translate-y-0.5 hover:border-cyan/60 transition-all duration-card-lift cursor-pointer',
  };

  return (
    <div data-component-id={`card-${variant}`} className={`${base} ${variants[variant]} ${className}`} {...props}>
      {children}
    </div>
  );
};
