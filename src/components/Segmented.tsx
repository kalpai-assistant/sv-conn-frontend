import type { ReactNode } from "react";
import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";

import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
}

/**
 * A view switch: two to four mutually exclusive views of one screen (Active /
 * Past, Today / This week / This month). SVC-526 F1.
 *
 * Built on the Radix radio-group primitive, imported directly so ui/ stays
 * untouched (R7). Radix supplies role="radiogroup" / "radio", aria-checked,
 * roving focus and the arrow keys, which move focus and select together.
 *
 * Selected is a solid primary fill on a muted track: the bookings pattern
 * that replaced the white-card-on-grey treatment, which measured 1.1–1.2:1 on
 * device (SVC-526 C3). Form choices that get submitted use ChoiceCards.
 *
 * More than three options switch to a dense label (text-xs, may wrap to two
 * lines): at text-sm "This month" overflows a quarter of a 339 px phone
 * (SVC-525).
 */
export function Segmented<T extends string>({
  value,
  onValueChange,
  options,
  label,
  className,
}: {
  value: T;
  onValueChange: (value: T) => void;
  options: readonly SegmentedOption<T>[];
  /** Accessible name of the group. */
  label: string;
  className?: string;
}) {
  const dense = options.length > 3;
  return (
    <RadioGroupPrimitive.Root
      value={value}
      onValueChange={(v) => onValueChange(v as T)}
      aria-label={label}
      orientation="horizontal"
      loop
      className={cn("flex gap-1 rounded-lg bg-muted p-1", className)}
    >
      {options.map((option) => (
        <RadioGroupPrimitive.Item
          key={option.value}
          value={option.value}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center rounded-lg font-medium transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
            "data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground",
            "data-[state=unchecked]:text-muted-foreground data-[state=unchecked]:hover:text-foreground",
            dense ? "px-1 text-xs leading-tight" : "whitespace-nowrap px-2 text-sm",
          )}
        >
          {option.label}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  );
}
