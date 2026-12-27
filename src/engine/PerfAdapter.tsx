import { useCallback, useRef } from 'react';
import { PerformanceMonitor } from '@react-three/drei';

export interface PerfAdapterProps {
  lowPowerGraphics: boolean;
  onDprChange: (dpr: number) => void;
}

/**
 * Gracefully lowers Canvas DPR on slower iPads without React thrashing
 * by stepping between discrete buckets with cooldown protection.
 */
export function PerfAdapter({ lowPowerGraphics, onDprChange }: PerfAdapterProps) {
  const currentDprRef = useRef<number>(lowPowerGraphics ? 1 : 2);
  const lastStepAtRef = useRef<number>(0);

  const handleDecline = useCallback(() => {
    if (lowPowerGraphics) return;
    const now = performance.now();
    if (now - lastStepAtRef.current < 2500) return;

    const prev = currentDprRef.current;
    const next = prev > 1.5 ? 1.5 : prev > 1.2 ? 1.15 : 1;
    if (next < prev) {
      currentDprRef.current = next;
      lastStepAtRef.current = now;
      onDprChange(next);
    }
  }, [lowPowerGraphics, onDprChange]);

  const handleIncline = useCallback(() => {
    if (lowPowerGraphics) return;
    const now = performance.now();
    if (now - lastStepAtRef.current < 5000) return;

    const prev = currentDprRef.current;
    const maxDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    const next = prev < 1.2 ? 1.5 : maxDpr;
    if (next > prev) {
      currentDprRef.current = next;
      lastStepAtRef.current = now;
      onDprChange(next);
    }
  }, [lowPowerGraphics, onDprChange]);

  if (lowPowerGraphics) return null;

  return (
    <PerformanceMonitor
      bounds={() => [42, 58]}
      flipflops={3}
      onDecline={handleDecline}
      onIncline={handleIncline}
    />
  );
}
