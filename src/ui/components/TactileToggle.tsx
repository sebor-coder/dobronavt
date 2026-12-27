import { motion } from 'framer-motion';
import { audioEngine } from '@/audio/AudioEngine';

export interface TactileToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  onLabel?: string;
  offLabel?: string;
  accentColor?: string;
  disabled?: boolean;
  className?: string;
}

export function TactileToggle({
  checked,
  onChange,
  label,
  description,
  onLabel,
  offLabel,
  accentColor = '#2EE6A6',
  disabled = false,
  className = '',
}: TactileToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        audioEngine.unlock();
        audioEngine.playSfx('ui_tap');
        onChange(!checked);
      }}
      className={`flex min-h-[56px] w-full items-center justify-between gap-4 rounded-[18px] px-2 text-left transition-opacity cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5] disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      {(label || description) && (
        <div className="min-w-0 flex-1">
          {label && (
            <div className="font-display text-[16px] font-semibold text-[#F4F7FC]">
              {label}
            </div>
          )}
          {description && (
            <div className="mt-0.5 text-[13px] leading-snug text-[#B8C6E0]">
              {description}
            </div>
          )}
        </div>
      )}

      <div className="flex shrink-0 items-center gap-2.5">
        {(offLabel || onLabel) && (
          <span
            className="text-[13px] font-bold"
            style={{ color: checked ? accentColor : '#B8C6E0' }}
          >
            {checked ? onLabel ?? 'Вкл' : offLabel ?? 'Выкл'}
          </span>
        )}
        <div
          className="relative flex h-[36px] w-[68px] items-center rounded-full border p-[3px] transition-colors"
          style={{
            backgroundColor: checked ? accentColor : '#0F172B',
            borderColor: checked ? 'rgba(255,255,255,0.45)' : 'rgba(184,198,224,0.32)',
          }}
        >
          <motion.span
            layout
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            className="block h-[28px] w-[28px] rounded-full bg-[#F4F7FC] shadow-[0_2px_6px_rgba(5,9,24,0.45)]"
            style={{ marginLeft: checked ? '32px' : '0px' }}
          />
        </div>
      </div>
    </button>
  );
}
