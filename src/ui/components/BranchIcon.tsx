import {
  ArrowUp,
  Atom,
  CircleDot,
  Compass,
  Feather,
  Flame,
  Footprints,
  Globe,
  Layers,
  Maximize2,
  Moon,
  Mountain,
  Orbit,
  Radio,
  Rocket,
  Scan,
  Shield,
  Sparkles,
  Sun,
  Thermometer,
  Wrench,
  Zap,
} from 'lucide-react';
import type { InterestBranch } from '@/types';
import { BRANCH_META } from '@/data/branches';

export interface BranchIconProps {
  branch?: InterestBranch;
  iconKey?: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
  className?: string;
}

export function BranchIcon({
  branch,
  iconKey,
  size = 24,
  color,
  strokeWidth = 2.1,
  className = '',
}: BranchIconProps) {
  const finalColor = color ?? (branch ? BRANCH_META[branch].colorHex : 'currentColor');
  const commonProps = { size, color: finalColor, strokeWidth, className };

  if (iconKey) {
    switch (iconKey) {
      case 'orbit':
        return <Orbit {...commonProps} />;
      case 'feather':
        return <Feather {...commonProps} />;
      case 'rocket':
        return <Rocket {...commonProps} />;
      case 'wrench':
        return <Wrench {...commonProps} />;
      case 'zap':
        return <Zap {...commonProps} />;
      case 'arrow-up':
        return <ArrowUp {...commonProps} />;
      case 'footprints':
        return <Footprints {...commonProps} />;
      case 'circle-dot':
        return <CircleDot {...commonProps} />;
      case 'moon':
        return <Moon {...commonProps} />;
      case 'flame':
        return <Flame {...commonProps} />;
      case 'globe':
        return <Globe {...commonProps} />;
      case 'sparkles':
        return <Sparkles {...commonProps} />;
      case 'sun':
        return <Sun {...commonProps} />;
      case 'layers':
        return <Layers {...commonProps} />;
      case 'maximize':
        return <Maximize2 {...commonProps} />;
      case 'thermometer':
        return <Thermometer {...commonProps} />;
      case 'mountain':
        return <Mountain {...commonProps} />;
      case 'radio':
        return <Radio {...commonProps} />;
      case 'compass':
        return <Compass {...commonProps} />;
      case 'scan':
        return <Scan {...commonProps} />;
      case 'shield':
        return <Shield {...commonProps} />;
      default:
        break;
    }
  }

  switch (branch) {
    case 'rocketry':
      return <Rocket {...commonProps} />;
    case 'physics':
      return <Atom {...commonProps} />;
    case 'planets':
      return <Globe {...commonProps} />;
    case 'deep_space':
      return <Sparkles {...commonProps} />;
    default:
      return <Orbit {...commonProps} />;
  }
}
