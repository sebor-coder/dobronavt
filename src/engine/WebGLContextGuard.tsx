import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';

export interface WebGLContextGuardProps {
  onContextLost: (lost: boolean) => void;
}

/**
 * Intercepts WebGL context loss/restoration (common when iPadOS Safari backgrounds
 * a PWA tab) so the user never sees a blank black canvas.
 */
export function WebGLContextGuard({ onContextLost }: WebGLContextGuardProps) {
  const { gl } = useThree();

  useEffect(() => {
    const canvas = gl.domElement;

    const handleLost = (e: Event) => {
      e.preventDefault();
      onContextLost(true);
    };

    const handleRestored = () => {
      onContextLost(false);
    };

    canvas.addEventListener('webglcontextlost', handleLost, false);
    canvas.addEventListener('webglcontextrestored', handleRestored, false);

    return () => {
      canvas.removeEventListener('webglcontextlost', handleLost, false);
      canvas.removeEventListener('webglcontextrestored', handleRestored, false);
    };
  }, [gl, onContextLost]);

  return null;
}

export interface ContextLostOverlayProps {
  visible: boolean;
}

/**
 * Calm Russian recovery overlay displayed while WebGL reloads.
 */
export function ContextLostOverlay({ visible }: ContextLostOverlayProps) {
  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1128]/95 px-6 text-center backdrop-blur-md"
      role="status"
      aria-live="polite"
    >
      <div className="max-w-md rounded-3xl border border-[#4FD8F7]/35 bg-[#161E42]/90 p-7 shadow-2xl">
        <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-[#4FD8F7]/25 border-t-[#4FD8F7]" />
        <p className="text-xl font-bold text-[#EEF4FF]">
          Перезагружаем голопроектор, Капитан!
        </p>
        <p className="mt-2 text-base text-[#A8BCE6]">
          Прогресс сохранён — сейчас вернёмся в космос.
        </p>
      </div>
    </div>
  );
}
