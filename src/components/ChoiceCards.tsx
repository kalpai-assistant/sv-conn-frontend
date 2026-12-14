import type { ReactNode } from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";

import { cn } from "@/lib/utils";

export interface ChoiceOption<T extends string> {
  value: T;
  label: ReactNode;
  caption?: ReactNode;
  icon?: ReactNode;
}

/**
 * A form choice the user submits (how to pay, where payouts go): stacked cards
 * with a radio circle, a label and an optional caption. SVC-526 F1.
 *
 * Not a Segmented control: a solid primary fill here would stack a second
 * block of brand blue above the primary button it feeds ("Book & pay"), and
 * the choice needs room for a caption that says what it means.
 *
 * Radix radio-group primitive, imported directly (ui/ stays untouched, R7):
 * role="radiogroup" / "radio", aria-checked, roving focus, arrow keys.
 *
 * Selected: a 2 px primary border and a filled primary dot. Unselected: the
 * card keeps its 2 px border in the border colour, so nothing shifts when the
 * choice changes, and an empty circle in the muted text colour. The circle is
 * the state indicator; border / input measure 1.27:1 against the card, too
 * faint for one, so it uses muted-foreground (6:1).
 */
export function ChoiceCards<T extends string>({
  value,
  onValueChange,
  options,
  label,
  disabled = false,
  className,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly ChoiceOption<T>[];
  /** Accessible name of the group. */
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={(v) => onValueChange(v as T)}
      aria-label={label}
      disabled={disabled}
      loop
      className={cn("grid gap-2", className)}
    >
      {options.map((option) => (
        <RadioGroupPrimitive.Item
          key={option.value}
          value={option.value}
          className={cn(
            "group flex min-h-14 w-full items-center gap-3 rounded-lg border-2 bg-card p-3 text-left transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "data-[state=checked]:border-primary data-[state=unchecked]:border-border",
          )}
        >
          <span
            aria-hidden
            className="flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground group-data-[state=checked]:border-primary"
          >
            <RadioGroupPrimitive.Indicator className="size-2.5 rounded-full bg-primary" />
          </span>
          {option.icon && (
            <span aria-hidden className="shrink-0 text-muted-foreground">
              {option.icon}
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-foreground">{option.label}</span>
            {option.caption && (
              <span className="block text-xs font-medium text-muted-foreground">
                {option.caption}
              </span>
            )}
          </span>
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  );
}
