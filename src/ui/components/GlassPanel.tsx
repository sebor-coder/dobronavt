import type { HTMLAttributes, ReactNode } from 'react';

export type GlassVariant = 'glass' | 'elevated' | 'tile';

export interface GlassPanelProps extends HTMLAttributes<HTMLDivElement> {
  variant?: GlassVariant;
  rounded?: 'sm' | 'md' | 'lg' | 'xl';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  children: ReactNode;
}

const VARIANT_CLASSES: Record<GlassVariant, string> = {
  glass: 'cockpit-glass',
  elevated: 'cockpit-elevated',
  tile: 'cockpit-tile',
};

const ROUNDED_CLASSES: Record<NonNullable<GlassPanelProps['rounded']>, string> = {
  sm: 'rounded-[16px]',
  md: 'rounded-[20px]',
  lg: 'rounded-[24px]',
  xl: 'rounded-[28px]',
};

const PADDING_CLASSES: Record<NonNullable<GlassPanelProps['padding']>, string> = {
  none: 'p-0',
  sm: 'p-3',
  md: 'p-4',
  lg: 'p-6',
};

/**
 * Glass cockpit container.
 * Remember to keep at most 2–3 simultaneous backdrop-filter panels (`glass` / `elevated`).
 * Use `variant="tile"` for nested cards and inner sections.
 */
export function GlassPanel({
  variant = 'glass',
  rounded,
  padding = 'md',
  className = '',
  children,
  ...rest
}: GlassPanelProps) {
  const defaultRounded =
    variant === 'glass' ? 'lg' : variant === 'elevated' ? 'md' : 'sm';
  const radiusClass = ROUNDED_CLASSES[rounded ?? defaultRounded];

  return (
    <div
      className={`${VARIANT_CLASSES[variant]} ${radiusClass} ${PADDING_CLASSES[padding]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
