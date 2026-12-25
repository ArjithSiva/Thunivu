import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils.js';

export interface CheckboxProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
}

export function Checkbox({
  checked,
  onCheckedChange,
  children,
  id,
  required,
  disabled,
  className,
}: CheckboxProps) {
  return (
    <label
      htmlFor={id}
      className={cn(
        'flex min-h-11 cursor-pointer items-start gap-3 py-1 text-xs leading-relaxed text-ink select-none',
        disabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      <BaseCheckbox.Root
        id={id}
        checked={checked}
        onCheckedChange={(next) => onCheckedChange(Boolean(next))}
        required={required}
        disabled={disabled}
        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-line-strong bg-surface text-on-teal transition-colors hover:border-teal focus-visible:outline-2 focus-visible:outline-teal focus-visible:outline-offset-2 data-[checked]:border-teal data-[checked]:bg-teal"
      >
        <BaseCheckbox.Indicator className="flex items-center justify-center">
          <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden="true" />
        </BaseCheckbox.Indicator>
      </BaseCheckbox.Root>
      <span className="min-w-0 flex-1">{children}</span>
    </label>
  );
}
