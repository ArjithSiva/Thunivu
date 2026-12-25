import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../lib/utils.js';

type ButtonVariant = 'primary' | 'outline' | 'danger' | 'ghost' | 'amber';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'bg-teal text-on-teal border border-teal hover:bg-teal-deep hover:border-teal-deep',
  outline: 'bg-surface text-teal-deep border border-teal hover:bg-paper',
  danger: 'bg-surface text-brick border border-brick hover:bg-brick hover:text-on-brick',
  ghost: 'bg-transparent text-ink border border-transparent hover:bg-surface hover:border-line',
  amber: 'bg-amber text-on-amber border border-amber hover:opacity-90',
};

export function Button({
  variant = 'primary',
  fullWidth = false,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variantClasses[variant],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    />
  );
}
