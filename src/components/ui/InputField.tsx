import React from 'react';

export interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  icon?: string;
  error?: string;
}

export const InputField: React.FC<InputFieldProps> = ({
  label,
  icon,
  error,
  className = '',
  id,
  ...props
}) => {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="font-label text-label-md text-on-surface-variant">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {icon && (
          <span className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3 pointer-events-none">
            {icon}
          </span>
        )}
        <input
          id={id}
          data-component-id={icon ? 'input-field-icon' : 'input-field-text'}
          className={`w-full rounded bg-surface-container border border-outline-variant text-on-surface placeholder:text-on-surface-variant/60 font-body text-body-md py-2.5 ${
            icon ? 'pl-10 pr-4' : 'px-4'
          } focus:border-cyan focus:ring-1 focus:ring-cyan focus:outline-none ${className}`}
          {...props}
        />
      </div>
      {error && <span className="font-body text-body-sm text-error">{error}</span>}
    </div>
  );
};
