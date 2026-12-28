import { useEffect, useId, useState } from 'react';
import { motion } from 'framer-motion';
import type { OrbiMood } from '@/types';

export interface OrbiAvatarProps {
  mood: OrbiMood;
  variant?: 'portrait' | 'full';
  size?: number;
  reducedMotion?: boolean;
  className?: string;
}

/**
 * Approved Orbi D1 «Космический Витязь» character.
 * Faithfully modeled after docs/art/concept-orbi-d1-cosmic-vityaz.jpg.
 * Strictly NO weapons — warm, friendly bogatyr-explorer droid.
 */
export function OrbiAvatar({
  mood,
  variant = 'full',
  size = 180,
  reducedMotion = false,
  className = '',
}: OrbiAvatarProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const id = (name: string) => `${uid}-${name}`;

  const [isBlinking, setIsBlinking] = useState(false);

  // Occasional natural blink for living eyes when awake & motion enabled
  useEffect(() => {
    if (reducedMotion || mood === 'sleeping' || mood === 'happy') {
      setIsBlinking(false);
      return;
    }

    let timeoutId: number | null = null;
    const intervalId = window.setInterval(() => {
      setIsBlinking(true);
      timeoutId = window.setTimeout(() => setIsBlinking(false), 150);
    }, 3900);

    return () => {
      window.clearInterval(intervalId);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [mood, reducedMotion]);

  const isPortrait = variant === 'portrait';
  const isDad = mood === 'dad-transmission';
  const isSleeping = mood === 'sleeping';
  const isHappy = mood === 'happy';
  const isAmazed = mood === 'amazed';
  const isCurious = mood === 'curious';
  const isThinking = mood === 'thinking';

  const viewBox = isPortrait ? '38 4 144 148' : '0 0 220 264';
  const aspectWidth = isPortrait ? size : Math.round(size * (220 / 264));
  const aspectHeight = size;

  const headRotate = isCurious ? -6 : isThinking ? 5.5 : isSleeping ? 4 : isHappy ? -1.5 : 0;
  const beaconColor = isDad
    ? '#FFD166'
    : isAmazed
      ? '#FFF0B0'
      : isThinking
        ? '#7CECF7'
        : isSleeping
          ? '#D49A42'
          : '#FFB84D';

  const capeMainOpacity = isSleeping ? 0.24 : isDad ? 0.52 : 0.4;
  const breatheDuration = isSleeping ? 4 : 3.2;

  const bodyAnimate = reducedMotion
    ? { y: 0, scaleY: 1 }
    : isHappy
      ? { y: [0, -6, 0, -3, 0], scaleY: [1, 1.02, 1] }
      : isSleeping
        ? { y: [0, 1.8, 0], scaleY: [0.992, 1.012, 0.992] }
        : { y: [0, -2.5, 0], scaleY: [1, 1.008, 1] };

  const bodyTransition = reducedMotion
    ? { duration: 0.2 }
    : {
        duration: isHappy ? 1.8 : breatheDuration,
        repeat: Infinity,
        ease: 'easeInOut' as const,
      };

  const capeAnimate = reducedMotion
    ? { skewX: 0, scaleX: 1 }
    : {
        skewX: isHappy ? [-3, 4, -3] : [-1.8, 2.2, -1.8],
        scaleX: isHappy ? [0.98, 1.05, 0.98] : [0.99, 1.02, 0.99],
      };

  const renderLeftEye = () => {
    if (isSleeping) {
      return (
        <path
          d="M 86 78 Q 93.5 83.5 101 78"
          fill="none"
          stroke="#7A654B"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      );
    }
    if (isHappy) {
      return (
        <path
          d="M 85.5 79 Q 93.5 70.5 101.5 79"
          fill="none"
          stroke="#4A3E31"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      );
    }
    if (isBlinking) {
      return (
        <line
          x1="86.5"
          y1="77.5"
          x2="100.5"
          y2="77.5"
          stroke="#9E7328"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      );
    }
    if (isAmazed) {
      return (
        <g>
          <circle cx="93.5" cy="77" r="7.8" fill={`url(#${id}-eye)`} filter={`url(#${id}-glow)`} />
          <circle cx="93.5" cy="77" r="5.6" fill="none" stroke="#FFF9D6" strokeWidth="1.2" opacity="0.85" />
          {/* Sparkling 4-point star inside eye */}
          <path
            d="M 93.5 71.2 L 95 75.5 L 99.2 77 L 95 78.5 L 93.5 82.8 L 92 78.5 L 87.8 77 L 92 75.5 Z"
            fill="#FFFDF2"
          />
        </g>
      );
    }
    return (
      <g>
        <ellipse
          cx="93.5"
          cy="77"
          rx="7.2"
          ry={isCurious ? 7.6 : 6.7}
          fill={`url(#${id}-eye)`}
          filter={`url(#${id}-glow)`}
        />
        <ellipse cx="93.5" cy="77" rx="4.2" ry="3.8" fill="#FFF7CC" opacity="0.9" />
        <circle cx={isThinking ? 95.2 : 91.4} cy={isThinking ? 74.6 : 74.8} r="1.9" fill="#FFFFFF" />
      </g>
    );
  };

  const renderRightEye = () => {
    if (isSleeping) {
      return (
        <path
          d="M 119 78 Q 126.5 83.5 134 78"
          fill="none"
          stroke="#7A654B"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
      );
    }
    if (isHappy) {
      return (
        <path
          d="M 118.5 79 Q 126.5 70.5 134.5 79"
          fill="none"
          stroke="#4A3E31"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      );
    }
    if (isBlinking) {
      return (
        <line
          x1="119.5"
          y1="77.5"
          x2="133.5"
          y2="77.5"
          stroke="#9E7328"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      );
    }
    if (isAmazed) {
      return (
        <g>
          <circle cx="126.5" cy="77" r="7.8" fill={`url(#${id}-eye)`} filter={`url(#${id}-glow)`} />
          <circle cx="126.5" cy="77" r="5.6" fill="none" stroke="#FFF9D6" strokeWidth="1.2" opacity="0.85" />
          <path
            d="M 126.5 71.2 L 128 75.5 L 132.2 77 L 128 78.5 L 126.5 82.8 L 125 78.5 L 120.8 77 L 125 75.5 Z"
            fill="#FFFDF2"
          />
        </g>
      );
    }
    return (
      <g>
        <ellipse
          cx="126.5"
          cy="77"
          rx="7.2"
          ry={isCurious ? 6.8 : 6.7}
          fill={`url(#${id}-eye)`}
          filter={`url(#${id}-glow)`}
        />
        <ellipse cx="126.5" cy="77" rx="4.2" ry="3.8" fill="#FFF7CC" opacity="0.9" />
        <circle cx={isThinking ? 128.2 : 124.4} cy={isThinking ? 74.6 : 74.8} r="1.9" fill="#FFFFFF" />
      </g>
    );
  };

  const renderMouth = () => {
    if (isHappy) {
      return (
        <g>
          <path
            d="M 96 90 Q 110 105 124 90 Q 110 92.5 96 90 Z"
            fill="#3B4256"
            stroke="#5D5141"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M 101 94.5 Q 110 100.5 119 94.5" fill="none" stroke="#F0ECE1" strokeWidth="2.1" strokeLinecap="round" opacity="0.9" />
        </g>
      );
    }
    if (isAmazed) {
      return (
        <ellipse
          cx="110"
          cy="94"
          rx="7.5"
          ry="8.2"
          fill="#3B4256"
          stroke="#5D5141"
          strokeWidth="1.6"
        />
      );
    }
    if (isCurious) {
      return (
        <path
          d="M 100 91.5 Q 110 99 120.5 90.5"
          fill="none"
          stroke="#55493A"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      );
    }
    if (isThinking) {
      return (
        <path
          d="M 101.5 93.5 Q 109.5 91.5 117.5 93.5"
          fill="none"
          stroke="#5D5141"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
      );
    }
    if (isSleeping) {
      return (
        <path
          d="M 103 93.2 Q 110 95.8 117 93.2"
          fill="none"
          stroke="#7A654B"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
      );
    }
    if (isDad) {
      return (
        <path
          d="M 98.5 90.5 Q 110 99.5 121.5 90.5"
          fill="none"
          stroke="#55493A"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      );
    }
    return (
      <path
        d="M 99.5 91 Q 110 98 120.5 91"
        fill="none"
        stroke="#55493A"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    );
  };

  return (
    <svg
      width={aspectWidth}
      height={aspectHeight}
      viewBox={viewBox}
      fill="none"
      role="img"
      aria-label="Орби — Космический Витязь"
      className={className}
      style={{ overflow: 'visible' }}
    >
      <defs>
        {/* Matte ivory ceramic armor */}
        <linearGradient id={id('ceramic')} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFDF7" />
          <stop offset="52%" stopColor="#F0ECE1" />
          <stop offset="100%" stopColor="#C8C0AE" />
        </linearGradient>

        <linearGradient id={id('ceramic-vert')} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFDF7" />
          <stop offset="60%" stopColor="#EFEBE0" />
          <stop offset="100%" stopColor="#C5BCA9" />
        </linearGradient>

        {/* Deep space-blue undersuit & joints */}
        <linearGradient id={id('suit')} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#3B537D" />
          <stop offset="55%" stopColor="#243452" />
          <stop offset="100%" stopColor="#162034" />
        </linearGradient>

        {/* Brass dome helmet & trim */}
        <linearGradient id={id('brass')} x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#F5C451" />
          <stop offset="48%" stopColor="#D9A74A" />
          <stop offset="100%" stopColor="#946B24" />
        </linearGradient>

        <linearGradient id={id('brass-band')} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#A67A2C" />
          <stop offset="30%" stopColor="#F5C451" />
          <stop offset="70%" stopColor="#D9A74A" />
          <stop offset="100%" stopColor="#946B24" />
        </linearGradient>

        {/* Glowing golden eyes */}
        <radialGradient id={id('eye')} cx="45%" cy="42%" r="60%">
          <stop offset="0%" stopColor="#FFF9D6" />
          <stop offset="58%" stopColor={isDad ? '#FFD166' : '#FFB84D'} />
          <stop offset="100%" stopColor={isSleeping ? '#9E7328' : '#E08C1F'} />
        </radialGradient>

        {/* Amber 4-point compass emblem */}
        <radialGradient id={id('compass')} cx="50%" cy="45%" r="58%">
          <stop offset="0%" stopColor="#FFF0B0" />
          <stop offset="55%" stopColor={isDad ? '#FFD166' : '#FFB84D'} />
          <stop offset="100%" stopColor="#D9821E" />
        </radialGradient>

        {/* Translucent cyan holographic cape */}
        <linearGradient id={id('cape')} x1="50%" y1="0%" x2="50%" y2="100%">
          <stop offset="0%" stopColor={isDad ? '#88F5FF' : '#58EEFA'} stopOpacity={capeMainOpacity + 0.12} />
          <stop offset="58%" stopColor="#45E6F5" stopOpacity={capeMainOpacity} />
          <stop offset="100%" stopColor={isDad ? '#FFD166' : '#1CB5C9'} stopOpacity="0.12" />
        </linearGradient>

        {/* Mini holographic ringed planet */}
        <radialGradient id={id('holo-planet')} cx="35%" cy="35%" r="68%">
          <stop offset="0%" stopColor="#C4FDFF" />
          <stop offset="55%" stopColor="#45E6F5" />
          <stop offset="100%" stopColor="#126880" />
        </radialGradient>

        {/* Soft glow filters */}
        <filter id={id('glow')} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="2.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <filter id={id('soft-glow')} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="4.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        {/* Cape shimmer clip */}
        <radialGradient id={id('shadow')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#45E6F5" stopOpacity={isSleeping ? '0.18' : '0.32'} />
          <stop offset="100%" stopColor="#45E6F5" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Soft ground / hover glow (full variant) */}
      {!isPortrait && (
        <ellipse
          cx="110"
          cy="251"
          rx={isHappy ? 42 : 48}
          ry="7.5"
          fill={`url(#${id('shadow')})`}
        />
      )}

      {/* Main animated character group */}
      <motion.g
        style={{ transformOrigin: '110px 140px' }}
        animate={bodyAnimate}
        transition={bodyTransition}
      >
        {/* Translucent Cyan Holographic Cape (behind torso & legs) */}
        <motion.g
          style={{ transformOrigin: '110px 112px' }}
          animate={capeAnimate}
          transition={
            reducedMotion
              ? { duration: 0.2 }
              : { duration: isHappy ? 1.4 : 3.6, repeat: Infinity, ease: 'easeInOut' }
          }
        >
          <path
            d={
              isPortrait
                ? 'M 72 112 Q 52 132 45 154 L 175 154 Q 168 132 148 112 Z'
                : 'M 76 112 C 58 136 42 172 34 214 Q 68 208 94 222 Q 110 212 126 222 Q 152 208 186 214 C 178 172 162 136 144 112 Z'
            }
            fill={`url(#${id('cape')})`}
            stroke={isDad ? '#FFD166' : '#7FF5FF'}
            strokeWidth="1.2"
            strokeOpacity={isSleeping ? 0.25 : 0.65}
          />
          {!isPortrait && (
            <>
              <path
                d="M 88 124 Q 76 168 62 212"
                stroke="#B8FAFF"
                strokeWidth="1"
                strokeOpacity="0.35"
              />
              <path
                d="M 132 124 Q 144 168 158 212"
                stroke="#B8FAFF"
                strokeWidth="1"
                strokeOpacity="0.35"
              />
            </>
          )}
        </motion.g>

        {/* Full-body Legs & Ceramic Boots */}
        {!isPortrait && (
          <g>
            {/* Left Leg */}
            <g transform={isHappy ? 'rotate(-10 92 184)' : undefined}>
              {/* Hip undersuit */}
              <rect x="81" y="176" width="22" height="16" rx="7" fill={`url(#${id('suit')})`} />
              {/* Thigh armor */}
              <rect
                x="78"
                y="184"
                width="27"
                height="24"
                rx="9"
                fill={`url(#${id('ceramic')})`}
                stroke="#8F8573"
                strokeWidth="1.6"
              />
              {/* Knee joint */}
              <ellipse cx="91.5" cy="211" rx="11" ry="6.5" fill={`url(#${id('suit')})`} />
              <ellipse cx="91.5" cy="210" rx="7" ry="4" fill={`url(#${id('ceramic')})`} stroke="#8F8573" strokeWidth="1.2" />
              {/* Shin armor */}
              <path
                d="M 79 213 L 104 213 L 106 234 L 77 234 Z"
                fill={`url(#${id('ceramic')})`}
                stroke="#8F8573"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              {/* Brass ankle trim */}
              <rect x="76.5" y="230" width="30" height="5" rx="2.5" fill={`url(#${id('brass-band')})`} stroke="#7D5A1C" strokeWidth="1.1" />
              {/* Boot */}
              <path
                d="M 74 235 L 107 235 L 110 245 Q 110 249 104 249 L 73 249 Q 68 249 69 243 Z"
                fill={`url(#${id('ceramic-vert')})`}
                stroke="#8F8573"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path d="M 73 245 L 106 245" stroke="#243452" strokeWidth="2.2" strokeLinecap="round" />
            </g>

            {/* Right Leg */}
            <g transform={isHappy ? 'rotate(10 128 184)' : undefined}>
              <rect x="117" y="176" width="22" height="16" rx="7" fill={`url(#${id('suit')})`} />
              <rect
                x="115"
                y="184"
                width="27"
                height="24"
                rx="9"
                fill={`url(#${id('ceramic')})`}
                stroke="#8F8573"
                strokeWidth="1.6"
              />
              <ellipse cx="128.5" cy="211" rx="11" ry="6.5" fill={`url(#${id('suit')})`} />
              <ellipse cx="128.5" cy="210" rx="7" ry="4" fill={`url(#${id('ceramic')})`} stroke="#8F8573" strokeWidth="1.2" />
              <path
                d="M 116 213 L 141 213 L 143 234 L 114 234 Z"
                fill={`url(#${id('ceramic')})`}
                stroke="#8F8573"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <rect x="113.5" y="230" width="30" height="5" rx="2.5" fill={`url(#${id('brass-band')})`} stroke="#7D5A1C" strokeWidth="1.1" />
              <path
                d="M 113 235 L 146 235 L 151 243 Q 152 249 147 249 L 116 249 Q 110 249 110 245 Z"
                fill={`url(#${id('ceramic-vert')})`}
                stroke="#8F8573"
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path d="M 114 245 L 147 245" stroke="#243452" strokeWidth="2.2" strokeLinecap="round" />
            </g>

            {/* Pelvis / Belt */}
            <path
              d="M 79 166 L 141 166 L 138 184 Q 110 192 82 184 Z"
              fill={`url(#${id('ceramic-vert')})`}
              stroke="#8F8573"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <rect x="78" y="162" width="64" height="8" rx="3.5" fill={`url(#${id('brass-band')})`} stroke="#7D5A1C" strokeWidth="1.3" />
            <rect x="102" y="160.5" width="16" height="11" rx="3" fill={`url(#${id('brass')})`} stroke="#7D5A1C" strokeWidth="1.3" />
            <circle cx="110" cy="166" r="2.2" fill="#FFF0B0" />
          </g>
        )}

        {/* Torso / Undersuit waist */}
        <path
          d={isPortrait ? 'M 75 110 L 145 110 L 142 152 L 78 152 Z' : 'M 78 110 L 142 110 L 138 164 L 82 164 Z'}
          fill={`url(#${id('suit')})`}
        />

        {/* Arms (Full variant only — strictly open hands, NO weapons) */}
        {!isPortrait && (
          <>
            {/* Viewer-Left Arm */}
            <g transform="translate(68 124)">
              <motion.g
                style={{ transformOrigin: '0px 0px' }}
                animate={
                  isHappy
                    ? { rotate: reducedMotion ? 132 : [126, 138, 126] }
                    : isCurious
                      ? { rotate: 42 }
                      : isThinking
                        ? { rotate: 8 }
                        : { rotate: 16 }
                }
                transition={
                  isHappy && !reducedMotion
                    ? { duration: 1.1, repeat: Infinity, ease: 'easeInOut' }
                    : { duration: 0.45, ease: 'easeOut' }
                }
              >
                {/* Undersuit shoulder joint */}
                <circle cx="0" cy="2" r="9.5" fill={`url(#${id('suit')})`} />
                {/* Upper arm ceramic */}
                <rect x="-11" y="4" width="21" height="22" rx="9" fill={`url(#${id('ceramic')})`} stroke="#8F8573" strokeWidth="1.6" />
                {/* Elbow */}
                <circle cx="-0.5" cy="28" r="7.5" fill={`url(#${id('suit')})`} />
                {/* Forearm gauntlet */}
                <rect x="-11.5" y="29" width="22" height="23" rx="9" fill={`url(#${id('ceramic')})`} stroke="#8F8573" strokeWidth="1.6" />
                {/* Brass cuff */}
                <rect x="-12" y="46" width="23" height="5" rx="2.5" fill={`url(#${id('brass-band')})`} stroke="#7D5A1C" strokeWidth="1.1" />
                {/* Friendly rounded open hand */}
                <ellipse cx="-0.5" cy="58" rx="9.5" ry="8.5" fill={`url(#${id('suit')})`} stroke="#162034" strokeWidth="1.2" />
                <ellipse cx="-0.5" cy="57" rx="5.5" ry="3.8" fill="#46608D" opacity="0.55" />
              </motion.g>
            </g>

            {/* Viewer-Right Arm */}
            <g transform="translate(152 124)">
              <motion.g
                style={{ transformOrigin: '0px 0px' }}
                animate={
                  isHappy
                    ? { rotate: reducedMotion ? -132 : [-126, -138, -126] }
                    : isThinking
                      ? { rotate: -135 }
                      : isCurious
                        ? { rotate: -18 }
                        : { rotate: -16 }
                }
                transition={
                  isHappy && !reducedMotion
                    ? { duration: 1.1, repeat: Infinity, ease: 'easeInOut' }
                    : { duration: 0.45, ease: 'easeOut' }
                }
              >
                <circle cx="0" cy="2" r="9.5" fill={`url(#${id('suit')})`} />
                <rect x="-10" y="4" width="21" height="22" rx="9" fill={`url(#${id('ceramic')})`} stroke="#8F8573" strokeWidth="1.6" />
                <circle cx="0.5" cy="28" r="7.5" fill={`url(#${id('suit')})`} />
                <rect x="-10.5" y="29" width="22" height="23" rx="9" fill={`url(#${id('ceramic')})`} stroke="#8F8573" strokeWidth="1.6" />
                <rect x="-11" y="46" width="23" height="5" rx="2.5" fill={`url(#${id('brass-band')})`} stroke="#7D5A1C" strokeWidth="1.1" />
                <ellipse cx="0.5" cy="58" rx="9.5" ry="8.5" fill={`url(#${id('suit')})`} stroke="#162034" strokeWidth="1.2" />
                <ellipse cx="0.5" cy="57" rx="5.5" ry="3.8" fill="#46608D" opacity="0.55" />
              </motion.g>
            </g>
          </>
        )}

        {/* Sculpted Ceramic Chest Cuirass */}
        <path
          d="M 72 108 Q 110 102 148 108 L 146 138 Q 142 152 110 156 Q 78 152 74 138 Z"
          fill={`url(#${id('ceramic-vert')})`}
          stroke="#8F8573"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {/* Brass Collar Trim */}
        <path
          d="M 80 108 Q 110 116 140 108"
          fill="none"
          stroke={`url(#${id('brass-band')})`}
          strokeWidth="4.5"
          strokeLinecap="round"
        />

        {/* Folk-Inspired Geometric Etchings on Chest (Slavic-futurist diamonds/chevrons) */}
        <g stroke="#A6844E" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" opacity="0.72">
          {/* Left diamond motif */}
          <path d="M 83 130 L 90 123 L 96 130 L 90 137 Z" fill="none" />
          <path d="M 80 130 L 83 130 M 90 120 L 90 123 M 90 137 L 90 140" />
          <path d="M 86 119 L 92 119 L 95 123" fill="none" />
          <path d="M 86 141 L 92 141 L 95 137" fill="none" />
          {/* Right diamond motif */}
          <path d="M 137 130 L 130 123 L 124 130 L 130 137 Z" fill="none" />
          <path d="M 140 130 L 137 130 M 130 120 L 130 123 M 130 137 L 130 140" />
          <path d="M 134 119 L 128 119 L 125 123" fill="none" />
          <path d="M 134 141 L 128 141 L 125 137" fill="none" />
        </g>

        {/* Signature Amber 4-Point Star Compass Emblem on Chest */}
        <motion.g
          style={{ transformOrigin: '110px 130px' }}
          animate={
            reducedMotion
              ? { scale: 1, opacity: 1 }
              : isDad
                ? { scale: [1, 1.12, 1], opacity: [0.95, 1, 0.95] }
                : isHappy
                  ? { scale: [1, 1.09, 1], opacity: 1 }
                  : isSleeping
                    ? { scale: [0.97, 1.01, 0.97], opacity: [0.62, 0.78, 0.62] }
                    : { scale: [1, 1.04, 1], opacity: [0.92, 1, 0.92] }
          }
          transition={{ duration: isDad ? 1.3 : breatheDuration, repeat: Infinity, ease: 'easeInOut' }}
        >
          {/* Outer brass socket */}
          <circle cx="110" cy="130" r="13.5" fill="none" stroke={`url(#${id('brass')})`} strokeWidth="2.2" />
          <circle cx="110" cy="130" r="10.2" fill={isDad ? '#FFD166' : '#FFB84D'} opacity={isSleeping ? 0.14 : 0.28} />
          {/* 4-point star compass */}
          <path
            d="M 110 113.5 L 114.2 125.8 L 126.5 130 L 114.2 134.2 L 110 146.5 L 105.8 134.2 L 93.5 130 L 105.8 125.8 Z"
            fill={`url(#${id('compass')})`}
            stroke="#8F631F"
            strokeWidth="1.2"
            strokeLinejoin="round"
            filter={isSleeping ? undefined : `url(#${id('glow')})`}
          />
          <circle cx="110" cy="130" r="3.4" fill="#FFFDF2" />
        </motion.g>

        {/* Broad Curved Pauldrons (Shoulder Armor) with Turquoise Cape Clasps */}
        <g>
          {/* Left clasp */}
          <path d="M 74 106 Q 82 103 86 110 L 82 117 Q 74 116 70 112 Z" fill="#35B8CC" stroke="#1E7B8C" strokeWidth="1.2" />
          {/* Right clasp */}
          <path d="M 146 106 Q 138 103 134 110 L 138 117 Q 146 116 150 112 Z" fill="#35B8CC" stroke="#1E7B8C" strokeWidth="1.2" />

          {/* Left Pauldron */}
          <path
            d="M 80 109 C 60 108 50 119 52 134 Q 63 137 78 130 Z"
            fill={`url(#${id('ceramic')})`}
            stroke="#8F8573"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M 53 128 Q 64 132 77 126"
            fill="none"
            stroke={`url(#${id('brass-band')})`}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="66" cy="117" r="1.6" fill="#D9A74A" />
          <circle cx="72" cy="114.5" r="1.4" fill="#D9A74A" />

          {/* Right Pauldron */}
          <path
            d="M 140 109 C 160 108 170 119 168 134 Q 157 137 142 130 Z"
            fill={`url(#${id('ceramic')})`}
            stroke="#8F8573"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path
            d="M 167 128 Q 156 132 143 126"
            fill="none"
            stroke={`url(#${id('brass-band')})`}
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <circle cx="154" cy="117" r="1.6" fill="#D9A74A" />
          <circle cx="148" cy="114.5" r="1.4" fill="#D9A74A" />
        </g>

        {/* Neck Joint */}
        <rect x="98" y="99" width="24" height="12" rx="4" fill={`url(#${id('suit')})`} />

        {/* HEAD + BRASS SHISHAK HELMET */}
        <motion.g
          style={{ transformOrigin: '110px 98px' }}
          animate={{ rotate: headRotate }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
        >
          {/* Side Brass Ear Discs */}
          <g>
            <ellipse cx="71" cy="76" rx="7.5" ry="12" fill={`url(#${id('brass')})`} stroke="#7D5A1C" strokeWidth="1.6" />
            <ellipse cx="70" cy="76" rx="3.4" ry="6.2" fill="#9E7328" />
            <ellipse cx="149" cy="76" rx="7.5" ry="12" fill={`url(#${id('brass')})`} stroke="#7D5A1C" strokeWidth="1.6" />
            <ellipse cx="150" cy="76" rx="3.4" ry="6.2" fill="#9E7328" />
          </g>

          {/* Outer Helmet Dome (Ceramic with brass trim) */}
          <path
            d="M 72 78 C 68 42 86 27 110 26 C 134 27 152 42 148 78 L 146 93 Q 134 105 110 106 Q 86 105 74 93 Z"
            fill={`url(#${id('ceramic-vert')})`}
            stroke="#8F8573"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />

          {/* Subtle helmet dome seam lines */}
          <path d="M 110 27 L 110 47" stroke="#C0B5A0" strokeWidth="1.4" opacity="0.8" />
          <path d="M 88 33 Q 84 44 83 56" stroke="#C0B5A0" strokeWidth="1.2" opacity="0.6" />
          <path d="M 132 33 Q 136 44 137 56" stroke="#C0B5A0" strokeWidth="1.2" opacity="0.6" />

          {/* Shishak Brass Conical Spire Base & Antenna */}
          <path
            d="M 97 31 Q 110 18 123 31 Z"
            fill={`url(#${id('brass')})`}
            stroke="#7D5A1C"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <rect x="108.4" y="13" width="3.2" height="11" rx="1.4" fill={`url(#${id('brass')})`} />

          {/* Expanding HQ Gold Radio Waves during dad-transmission */}
          {isDad && (
            <g>
              {[0, 1, 2].map((i) => (
                <motion.circle
                  key={i}
                  cx="110"
                  cy="12"
                  r="6"
                  fill="none"
                  stroke="#FFD166"
                  strokeWidth="2.2"
                  initial={{ scale: 0.7, opacity: 0.9 }}
                  animate={
                    reducedMotion
                      ? { scale: 1.5 + i * 0.7, opacity: 0.45 - i * 0.1 }
                      : { scale: [0.6, 2.8], opacity: [0.9, 0] }
                  }
                  transition={{
                    duration: 1.8,
                    repeat: Infinity,
                    delay: i * 0.55,
                    ease: 'easeOut',
                  }}
                  style={{ transformOrigin: '110px 12px' }}
                />
              ))}
            </g>
          )}

          {/* Beacon Orb at Spire Tip */}
          <motion.circle
            cx="110"
            cy="12"
            r={isAmazed || isDad ? 5.2 : 4.2}
            fill={beaconColor}
            filter={isSleeping ? undefined : `url(#${id('soft-glow')})`}
            animate={
              reducedMotion
                ? { scale: 1, opacity: 1 }
                : isAmazed || isDad
                  ? { scale: [1, 1.32, 1], opacity: [0.9, 1, 0.9] }
                  : isSleeping
                    ? { scale: [0.9, 1.05, 0.9], opacity: [0.45, 0.75, 0.45] }
                    : { scale: [0.95, 1.12, 0.95], opacity: [0.85, 1, 0.85] }
            }
            transition={{ duration: isAmazed ? 0.9 : 2.2, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformOrigin: '110px 12px' }}
          />
          <circle cx="108.8" cy="10.7" r="1.4" fill="#FFFDF5" opacity="0.9" />

          {/* Warm Open Robot Face Frame */}
          <path
            d="M 80 62 Q 110 56 140 62 L 139 90 Q 134 102 110 103 Q 86 102 81 90 Z"
            fill="#FFFDF7"
            stroke="#ABA08B"
            strokeWidth="1.6"
          />
          {/* Subtle faceplate shading & cheek seams */}
          <path d="M 82 88 Q 110 104 138 88" fill="#E9E2D2" opacity="0.55" />
          <path d="M 81 82 Q 87 83 89 90 L 90 98" fill="none" stroke="#CCC3B1" strokeWidth="1.2" />
          <path d="M 139 82 Q 133 83 131 90 L 130 98" fill="none" stroke="#CCC3B1" strokeWidth="1.2" />
          {/* Delicate chin panel */}
          <path d="M 103 102 L 117 102 L 114 99 L 106 99 Z" fill="#D8CFBE" opacity="0.7" />

          {/* Brass Shishak Brow Band with Rivets */}
          <path
            d="M 73 56 Q 110 47 147 56 L 146 66 Q 110 57 74 66 Z"
            fill={`url(#${id('brass-band')})`}
            stroke="#7D5A1C"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          {[82, 92, 128, 138].map((rx) => (
            <circle key={rx} cx={rx} cy={rx < 95 || rx > 125 ? 59 : 57.5} r="1.5" fill="#FFF0B0" opacity="0.85" />
          ))}

          {/* Pointed Diamond Crest / Subtle Brow Ridge */}
          <path
            d="M 110 34 L 119 52 L 110 67 L 101 52 Z"
            fill={`url(#${id('brass')})`}
            stroke="#7D5A1C"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path d="M 110 38 L 114 52 L 110 63 L 106 52 Z" fill="#FFE8A3" opacity="0.5" />

          {/* Expressive Eyebrows */}
          <motion.path
            d="M 86 67 Q 93.5 63.5 100 66.5"
            fill="none"
            stroke="#7D684E"
            strokeWidth="2.5"
            strokeLinecap="round"
            animate={{
              y: isAmazed ? -3.2 : isCurious ? -2.2 : isThinking ? -1.8 : isHappy ? -1.5 : isSleeping ? 2 : 0,
            }}
            transition={{ duration: 0.3 }}
          />
          <motion.path
            d="M 120 66.5 Q 126.5 63.5 134 67"
            fill="none"
            stroke="#7D684E"
            strokeWidth="2.5"
            strokeLinecap="round"
            animate={{
              y: isAmazed ? -3.2 : isCurious ? 0.8 : isThinking ? 1.5 : isHappy ? -1.5 : isSleeping ? 2 : 0,
            }}
            transition={{ duration: 0.3 }}
          />

          {/* Glowing Golden Eyes */}
          {renderLeftEye()}
          {renderRightEye()}

          {/* Soft tiny nose ridge */}
          <path
            d="M 108 82 Q 110 85 112 82"
            fill="none"
            stroke="#C7BAA5"
            strokeWidth="1.6"
            strokeLinecap="round"
          />

          {/* Expressive Warm Smile / Mouth */}
          {renderMouth()}
        </motion.g>

        {/* Mood Prop: Floating Tiny Cyan Holographic Ringed Planet (curious, hidden in tight portrait medallion) */}
        {isCurious && !isPortrait && (
          <g transform="translate(32 114)">
            <motion.g
              animate={reducedMotion ? { y: 0 } : { y: [0, -5.5, 0] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
            >
              <circle cx="0" cy="0" r="14" fill="#45E6F5" opacity="0.14" filter={`url(#${id('soft-glow')})`} />
              {/* Back ring */}
              <path
                d="M -18 2 A 18 5.5 -14 0 1 18 -2"
                fill="none"
                stroke="#7FF5FF"
                strokeWidth="2.1"
                opacity="0.7"
              />
              <circle cx="0" cy="0" r="8.5" fill={`url(#${id('holo-planet')})`} stroke="#A6FBFF" strokeWidth="0.9" />
              {/* Planet band stripe */}
              <path d="M -7.5 1 Q 0 3.5 7.5 -1" fill="none" stroke="#CFFEFF" strokeWidth="1.2" opacity="0.6" />
              {/* Front ring */}
              <path
                d="M -18 2 A 18 5.5 -14 0 0 18 -2"
                fill="none"
                stroke="#A8FAFF"
                strokeWidth="2.3"
              />
            </motion.g>
          </g>
        )}

        {/* Mood Prop: Sparkling Star Accents (amazed) */}
        {isAmazed && (
          <g fill="#FFF0B0" filter={`url(#${id('glow')})`}>
            <motion.path
              d="M 56 48 L 58.2 53.8 L 64 56 L 58.2 58.2 L 56 64 L 53.8 58.2 L 48 56 L 53.8 53.8 Z"
              animate={reducedMotion ? { scale: 1 } : { scale: [0.7, 1.15, 0.7], opacity: [0.6, 1, 0.6] }}
              transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '56px 56px' }}
            />
            <motion.path
              d="M 164 42 L 165.8 46.8 L 170.5 48.5 L 165.8 50.2 L 164 55 L 162.2 50.2 L 157.5 48.5 L 162.2 46.8 Z"
              animate={reducedMotion ? { scale: 1 } : { scale: [1.1, 0.65, 1.1], opacity: [1, 0.55, 1] }}
              transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
              style={{ transformOrigin: '164px 48.5px' }}
            />
          </g>
        )}

        {/* Mood Prop: Subtle Thought Dots (thinking) */}
        {isThinking && (
          <g fill="#7CECF7">
            {[
              { cx: 155, cy: 52, r: 2.3, delay: 0 },
              { cx: 162, cy: 44, r: 3.1, delay: 0.25 },
              { cx: 170, cy: 35, r: 4, delay: 0.5 },
            ].map((dot) => (
              <motion.circle
                key={dot.cx}
                cx={dot.cx}
                cy={dot.cy}
                r={dot.r}
                opacity="0.85"
                animate={reducedMotion ? { opacity: 0.8 } : { opacity: [0.35, 1, 0.35], y: [0, -2, 0] }}
                transition={{ duration: 1.8, repeat: Infinity, delay: dot.delay, ease: 'easeInOut' }}
              />
            ))}
          </g>
        )}

        {/* Mood Prop: Peaceful floating Zzz (sleeping) */}
        {isSleeping && (
          <g fill="#FFE6B8" opacity="0.72" fontFamily="Rubik, sans-serif" fontWeight="700">
            <motion.text
              x="152"
              y="52"
              fontSize="12"
              animate={reducedMotion ? { opacity: 0.7 } : { y: [52, 42], opacity: [0.2, 0.85, 0] }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeOut' }}
            >
              z
            </motion.text>
            <motion.text
              x="162"
              y="38"
              fontSize="15"
              animate={reducedMotion ? { opacity: 0.55 } : { y: [40, 28], opacity: [0.15, 0.8, 0] }}
              transition={{ duration: 3.4, repeat: Infinity, delay: 1.4, ease: 'easeOut' }}
            >
              Z
            </motion.text>
          </g>
        )}
      </motion.g>
    </svg>
  );
}
