import { Select as BaseSelect } from '@base-ui/react/select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils.js';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  label?: string;
  ariaLabel?: string;
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  triggerClassName?: string;
}

export function Select({
  label,
  ariaLabel,
  id,
  value,
  onValueChange,
  options,
  placeholder = 'Select an option',
  disabled = false,
  className,
  triggerClassName,
}: SelectProps) {
  const selectId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
  const selectedLabel = options.find((o) => o.value === value)?.label ?? placeholder;

  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <label htmlFor={selectId} className="block text-xs font-semibold text-ink">
          {label}
        </label>
      )}
      <BaseSelect.Root
        value={value}
        onValueChange={(next) => {
          if (typeof next === 'string') {
            onValueChange(next);
          }
        }}
        disabled={disabled}
      >
        <BaseSelect.Trigger
          id={selectId}
          aria-label={ariaLabel ?? label}
          className={cn(
            'group relative flex min-h-11 w-full items-center justify-between rounded-lg border border-line-strong bg-surface py-2 pl-3.5 pr-10 text-left text-sm text-ink transition-colors hover:border-teal focus-visible:outline-2 focus-visible:outline-teal focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-55',
            triggerClassName,
          )}
        >
          <span className="truncate">{selectedLabel}</span>
          <ChevronDown
            className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted transition-transform duration-150 group-data-[popup-open]:rotate-180"
            aria-hidden="true"
          />
        </BaseSelect.Trigger>
        <BaseSelect.Portal>
          <BaseSelect.Positioner sideOffset={6} alignItemWithTrigger={false} className="z-50">
            <BaseSelect.Popup className="max-h-72 min-w-[var(--anchor-width)] overflow-y-auto rounded-xl border border-line-strong bg-surface p-1.5 text-ink shadow-md outline-none">
              <BaseSelect.List className="space-y-0.5">
                {options.map((opt) => (
                  <BaseSelect.Item
                    key={opt.value}
                    value={opt.value}
                    className="flex min-h-10 cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm text-ink outline-none select-none data-[highlighted]:bg-teal/15 data-[highlighted]:text-teal-deep data-[selected]:bg-teal data-[selected]:font-semibold data-[selected]:text-on-teal"
                  >
                    <BaseSelect.ItemText className="truncate">{opt.label}</BaseSelect.ItemText>
                    <BaseSelect.ItemIndicator>
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </BaseSelect.ItemIndicator>
                  </BaseSelect.Item>
                ))}
              </BaseSelect.List>
            </BaseSelect.Popup>
          </BaseSelect.Positioner>
        </BaseSelect.Portal>
      </BaseSelect.Root>
    </div>
  );
}
