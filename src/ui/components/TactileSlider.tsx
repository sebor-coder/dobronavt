import { useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { audioEngine } from '@/audio/AudioEngine';

export interface SliderMarker {
  value: number;
  label?: string;
  color?: string;
}

export interface TactileSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  onChangeEnd?: (value: number) => void;
  label?: string;
  valueLabel?: string;
  accentColor?: string;
  trackGradient?: string;
  markers?: SliderMarker[];
  disabled?: boolean;
  sfxOnTick?: boolean;
  className?: string;
}

export function TactileSlider({
  value,
  min,
  max,
  step = 0.01,
  onChange,
  onChangeEnd,
  label,
  valueLabel,
  accentColor = '#38D9F5',
  trackGradient,
  markers = [],
  disabled = false,
  sfxOnTick = true,
  className = '',
}: TactileSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const lastTickAtRef = useRef(0);
  const lastTickStepRef = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.min(max, Math.max(min, value));
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  function computeValue(clientX: number): number {
    const el = trackRef.current;
    if (!el || max <= min) return clamped;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const raw = min + ratio * (max - min);
    const snapped = step > 0 ? Math.round((raw - min) / step) * step + min : raw;
    const fixed = Number(snapped.toFixed(6));
    return Math.min(max, Math.max(min, fixed));
  }

  function maybePlayTick(next: number) {
    if (!sfxOnTick) return;
    const now = performance.now();
    const bucket = Math.round(((next - min) / Math.max(0.0001, max - min)) * 12);
    if (bucket !== lastTickStepRef.current && now - lastTickAtRef.current >= 70) {
      lastTickStepRef.current = bucket;
      lastTickAtRef.current = now;
      audioEngine.playSfx('slider_tick');
    }
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (disabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    audioEngine.unlock();
    const next = computeValue(e.clientX);
    if (next !== clamped) {
      onChange(next);
      maybePlayTick(next);
    }
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging || disabled) return;
    const next = computeValue(e.clientX);
    if (next !== clamped) {
      onChange(next);
      maybePlayTick(next);
    }
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    const next = computeValue(e.clientX);
    onChangeEnd?.(next);
  }

  return (
    <div className={`w-full select-none ${disabled ? 'opacity-45' : ''} ${className}`}>
      {(label || valueLabel) && (
        <div className="mb-1.5 flex items-baseline justify-between gap-3 px-0.5">
          {label && (
            <span className="font-display text-[15px] font-semibold text-[#F4F7FC]">
              {label}
            </span>
          )}
          {valueLabel && (
            <span
              className="tabular-nums text-[15px] font-bold"
              style={{ color: accentColor }}
            >
              {valueLabel}
            </span>
          )}
        </div>
      )}

      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        aria-disabled={disabled}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (disabled) return;
          const jump = step > 0 ? step : (max - min) / 20;
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            const next = Math.min(max, Number((clamped + jump).toFixed(6)));
            onChange(next);
            onChangeEnd?.(next);
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            const next = Math.max(min, Number((clamped - jump).toFixed(6)));
            onChange(next);
            onChangeEnd?.(next);
          }
        }}
        className="game-slider relative flex h-[64px] w-full cursor-pointer items-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38D9F5]"
        style={{ touchAction: 'none' }}
      >
        {/* Track */}
        <div
          className="relative h-[14px] w-full overflow-hidden rounded-full border border-[#B8C6E0]/25 bg-[#0F172B]"
          style={trackGradient ? { background: trackGradient } : undefined}
        >
          {!trackGradient && (
            <div
              className="h-full rounded-full transition-[width] duration-75"
              style={{
                width: `${pct}%`,
                background: `linear-gradient(90deg, ${accentColor}AA, ${accentColor})`,
              }}
            />
          )}
        </div>

        {/* Optional Markers */}
        {markers.map((marker) => {
          const mPct =
            max > min ? Math.min(100, Math.max(0, ((marker.value - min) / (max - min)) * 100)) : 0;
          return (
            <div
              key={`${marker.value}-${marker.label ?? ''}`}
              className="pointer-events-none absolute top-1/2 -translate-x-1/2"
              style={{ left: `${mPct}%` }}
            >
              <div
                className="mx-auto -mt-[11px] h-[22px] w-[3px] rounded-full"
                style={{ backgroundColor: marker.color ?? 'rgba(244, 247, 252, 0.55)' }}
              />
              {marker.label && (
                <span className="mt-2 block whitespace-nowrap text-center text-[11px] font-bold text-[#B8C6E0]">
                  {marker.label}
                </span>
              )}
            </div>
          );
        })}

        {/* Thumb */}
        <div
          className="pointer-events-none absolute top-1/2 h-[38px] w-[38px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#F4F7FC] shadow-[0_4px_14px_rgba(5,9,24,0.65)] transition-transform duration-100"
          style={{
            left: `${pct}%`,
            backgroundColor: accentColor,
            transform: `translate(-50%, -50%) scale(${dragging ? 1.12 : 1})`,
          }}
        >
          <span className="block h-full w-full rounded-full shadow-[inset_0_2px_4px_rgba(255,255,255,0.45)]" />
        </div>
      </div>
    </div>
  );
}
