import { type ReactNode, useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '@/store/useAppStore';
import { PerfAdapter } from './PerfAdapter';
import { Starfield } from './Starfield';
import { ContextLostOverlay, WebGLContextGuard } from './WebGLContextGuard';

export interface SpaceCanvasProps {
  children?: ReactNode;
  className?: string;
}

/**
 * Single shared WebGL <Canvas> for the entire Dobronavt PWA.
 * - Strict indigo backdrop (#0B1128), zero pure #000000
 * - Capped DPR [1, 2] with graceful adaptive downscaling
 * - Pauses heavy animation automatically when portrait, in Parent Center, or tab hidden
 * - Zero post-processing / EffectComposer
 */
export function SpaceCanvas({ children, className }: SpaceCanvasProps) {
  const lowPowerGraphics = useAppStore((s) => s.settings.lowPowerGraphics);
  const isPortrait = useAppStore((s) => s.isPortrait);
  const activeView = useAppStore((s) => s.activeView);

  const [docHidden, setDocHidden] = useState(
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [contextLost, setContextLost] = useState(false);
  const [adaptiveMaxDpr, setAdaptiveMaxDpr] = useState(2);

  useEffect(() => {
    const onVisibility = () => setDocHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const paused = isPortrait || activeView === 'parent' || docHidden;
  const dpr: [number, number] = lowPowerGraphics ? [1, 1] : [1, Math.min(2, adaptiveMaxDpr)];

  return (
    <div
      className={className ?? 'fixed inset-0 h-full w-full select-none'}
      style={{ backgroundColor: '#0B1128', touchAction: 'none' }}
    >
      <Canvas
        dpr={dpr}
        frameloop={paused ? 'demand' : 'always'}
        camera={{ fov: 40, near: 0.1, far: 180, position: [0, 4.8, 11.4] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.12,
          alpha: false,
        }}
      >
        <color attach="background" args={['#0B1128']} />
        <WebGLContextGuard onContextLost={setContextLost} />
        <PerfAdapter lowPowerGraphics={lowPowerGraphics} onDprChange={setAdaptiveMaxDpr} />
        <Starfield paused={paused} />
        {children}
      </Canvas>
      <ContextLostOverlay visible={contextLost} />
    </div>
  );
}
