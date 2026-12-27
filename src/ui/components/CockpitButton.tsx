import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';

export type CockpitButtonVariant = 'primary' | 'secondary' | 'branch' | 'ghost' | 'danger';
export type CockpitButtonSize = 'sm' | 'md' | 'lg';

export interface CockpitButtonProps
  extends Omit<
    ButtonHTMLAttributes<HTMLButtonElement>,
    'onAnimationStart' | 'onDrag' | 'onDragStart' | 'onDragEnd'
  > {
  variant?: CockpitButtonVariant;
  size?: CockpitButtonSize;
  active?: boolean;
  branchColor?: string;
  sfxId?: string | null;
  icon?: ReactNode;
  children?: ReactNode;
}

const SIZE_CLASSES: Record<CockpitButtonSize, string> = {
  sm: 'min-h-[48px] min-w-[48px] px-4 py-2 text-[15px] rounded-[16px] gap-2',
  md: 'min-h-[56px] min-w-[56px] px-5 py-2.5 text-[17px] rounded-[18px] gap-2.5',
  lg: 'min-h-[68px] min-w-[68px] px-7 py-3.5 text-[20px] rounded-[22px] gap-3',
};

export function CockpitButton({
  variant = 'secondary',
  size = 'md',
  active = false,
  branchColor = '#38D9F5',
  sfxId = 'ui_tap',
  icon,
  children,
  className = '',
  style,
  disabled,
  type = 'button',
  onClick,
  ...rest
}: CockpitButtonProps) {
  let variantClass = '';
  let dynamicStyle: CSSProperties = { ...style };

  switch (variant) {
    case 'primary':
      variantClass =
        'bg-[#F5A623] text-[#131926] border border-[#FFD78A]/70 shadow-[0_6px_20px_rgba(245,166,35,0.34),inset_0_2px_0_rgba(255,255,255,0.38)] hover:bg-[#FFB53B]';
      break;
    case 'secondary':
      variantClass = active
        ? 'bg-[#263861] text-[#F4F7FC] border border-[#5BC8FF]/65 shadow-[0_4px_16px_rgba(56,217,245,0.2),inset_0_1px_0_rgba(255,255,255,0.24)]'
        : 'cockpit-tile text-[#F4F7FC] hover:bg-[#223359]';
      break;
    case 'branch':
      variantClass = active
        ? 'text-[#0B1524] border shadow-[0_6px_18px_rgba(0,0,0,0.28),inset_0_1px_0_rgba(255,255,255,0.45)]'
        : 'cockpit-tile text-[#F4F7FC] hover:bg-[#223359]';
      dynamicStyle = {
        ...dynamicStyle,
        borderColor: active ? '#FFFFFF99' : `${branchColor}66`,
        ...(active
          ? { backgroundColor: branchColor, boxShadow: `0 6px 20px ${branchColor}45` }
          : {}),
      };
      break;
    case 'ghost':
      variantClass = active
        ? 'bg-[#223359]/80 text-[#F4F7FC] border border-[#B8C6E0]/35'
        : 'bg-transparent text-[#B8C6E0] border border-transparent hover:bg-[#1B2847]/65 hover:text-[#F4F7FC]';
      break;
    case 'danger':
      variantClass = active
        ? 'bg-[#C94A38] text-[#F4F7FC] border border-[#FF9E8E]/70 shadow-[0_6px_18px_rgba(201,74,56,0.35)]'
        : 'bg-[#3A1E24]/90 text-[#FFB5A8] border border-[#FF6B57]/45 hover:bg-[#4A252D]';
      break;
  }

  return (
    <motion.button
      type={type}
      disabled={disabled}
      whileTap={disabled ? undefined : { scale: 0.95, y: 2 }}
      transition={{ duration: 0.12, ease: 'easeOut' }}
      onClick={(e) => {
        if (!disabled && sfxId) {
          audioEngine.unlock();
          audioEngine.playSfx(sfxId);
        }
        onClick?.(e);
      }}
      style={dynamicStyle}
      className={`font-display inline-flex select-none items-center justify-center font-semibold leading-none tracking-[0.01em] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5] disabled:cursor-not-allowed disabled:opacity-45 ${SIZE_CLASSES[size]} ${variantClass} ${className}`}
      {...rest}
    >
      {icon && <span className="inline-flex shrink-0 items-center justify-center">{icon}</span>}
      {children}
    </motion.button>
  );
}
