import { useId, useState } from 'react';
import { cn } from '@/lib/utils';

interface LogoMarkProps {
    size?: number;
    className?: string;
    animated?: boolean;
    hovered?: boolean;
}

export const LogoMark = ({ size, className, animated = true, hovered }: LogoMarkProps) => {
    const rawId = useId();
    const uid = rawId.replace(/:/g, '');
    const chalkId = `ns-chalk-${uid}`;
    const clipId = `ns-globe-${uid}`;
    const [localHover, setLocalHover] = useState(false);
    const isPinFloating = animated && (hovered ?? localHover);

    return (
        <svg
            viewBox="0 0 120 120"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            style={size ? { width: size, height: size } : undefined}
            className={cn("shrink-0 select-none", className)}
            onMouseEnter={hovered === undefined ? () => setLocalHover(true) : undefined}
            onMouseLeave={hovered === undefined ? () => setLocalHover(false) : undefined}
            role="img"
            aria-label="Next Stop"
        >
            <defs>
                <filter id={chalkId} x="-5%" y="-5%" width="110%" height="110%">
                    <feTurbulence type="fractalNoise" baseFrequency="0.065" numOctaves="3" result="noise" />
                    <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
                </filter>
                <clipPath id={clipId}>
                    <circle cx="60" cy="60" r="41" />
                </clipPath>
            </defs>

            <rect x="5" y="5" width="110" height="110" rx="26" fill="#090a0f" filter={`url(#${chalkId})`} />

            {/* Twinkling stars (slow, calm night-sky twinkle) */}
            <g>
                <path d="M18 16 L20 21 L25 21 L21 24 L22.5 29 L18 26 L13.5 29 L15 24 L11 21 L16 21 Z" fill="#facc15">
                    {animated && (
                        <animate attributeName="opacity" values="0.45;1;0.45" dur="7.5s" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" repeatCount="indefinite" />
                    )}
                </path>
                <path d="M101 16 L102.5 19.5 L106 19.5 L103 21.8 L104 25.2 L101 23 L98 25.2 L99 21.8 L96 19.5 L99.5 19.5 Z" fill="#ffffff">
                    {animated && (
                        <animate attributeName="opacity" values="1;0.35;1" dur="9.2s" begin="1.5s" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" repeatCount="indefinite" />
                    )}
                </path>
                <path d="M100 94 L101.8 98 L106 98 L102.6 100.5 L103.8 104.5 L100 102 L96.2 104.5 L97.4 100.5 L94 98 L98.2 98 Z" fill="#facc15">
                    {animated && (
                        <animate attributeName="opacity" values="0.4;1;0.4" dur="8.4s" begin="3.2s" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" repeatCount="indefinite" />
                    )}
                </path>
                <circle cx="20" cy="96" r="2.2" fill="#ffffff">
                    {animated && (
                        <animate attributeName="opacity" values="0.9;0.35;0.9" dur="10.5s" begin="2.1s" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" repeatCount="indefinite" />
                    )}
                </circle>
                <circle cx="66" cy="11" r="1.8" fill="#facc15">
                    {animated && (
                        <animate attributeName="opacity" values="0.35;1;0.35" dur="8.8s" begin="4.5s" calcMode="spline" keySplines="0.42 0 0.58 1; 0.42 0 0.58 1" repeatCount="indefinite" />
                    )}
                </circle>
            </g>

            {/* Globe */}
            <g clipPath={`url(#${clipId})`} filter={`url(#${chalkId})`}>
                <circle cx="60" cy="60" r="41" fill="#1d74b8" />
                <path d="M22 44 C32 30, 50 34, 49 48 C48 58, 38 61, 41 72 C44 82, 32 88, 24 80 Z" fill="#2ea44f" />
                <path d="M71 26 C84 26, 98 40, 96 56 C94 68, 82 76, 74 68 C67 61, 69 48, 72 40 Z" fill="#34a853" />
                <path d="M46 76 C56 72, 74 78, 70 92 C64 98, 48 94, 46 76 Z" fill="#46b963" />
                <ellipse cx="60" cy="60" rx="20" ry="41" stroke="#f8fafc" strokeWidth="3.2" fill="none" opacity="0.88" />
                <line x1="19" y1="60" x2="101" y2="60" stroke="#f8fafc" strokeWidth="3.2" opacity="0.88" />
                <path d="M24 39 Q60 49 96 39" stroke="#f8fafc" strokeWidth="2.8" fill="none" opacity="0.85" />
                <path d="M24 81 Q60 71 96 81" stroke="#f8fafc" strokeWidth="2.8" fill="none" opacity="0.85" />
            </g>
            <circle cx="60" cy="60" r="41" stroke="#f8fafc" strokeWidth="3.2" filter={`url(#${chalkId})`} />

            {/* Floating Sketch Pin (animates only on hover) */}
            <g>
                {isPinFloating && (
                    <animateTransform
                        attributeName="transform"
                        type="translate"
                        values="0 0; 0 -4.5; 0 0"
                        dur="1.4s"
                        calcMode="spline"
                        keySplines="0.42 0 0.58 1; 0.42 0 0.58 1"
                        repeatCount="indefinite"
                    />
                )}
                <g filter={`url(#${chalkId})`}>
                    <path d="M60 27 C46.5 27 37.5 37 37.5 49.5 C37.5 65 60 86 60 86 C60 86 82.5 65 82.5 49.5 C82.5 37 73.5 27 60 27 Z" fill="#ef2d17" stroke="#160907" strokeWidth="2.8" />
                    <path d="M46 37 C52 31, 66 31, 73 38" stroke="#fb923c" strokeWidth="3.5" strokeLinecap="round" opacity="0.75" />
                    <circle cx="60" cy="48.5" r="9.5" fill="#ffd60a" stroke="#160907" strokeWidth="2.4" />
                </g>
            </g>
        </svg>
    );
};

interface LogoProps {
    className?: string;
    textClassName?: string;
    showIcon?: boolean;
    showText?: boolean;
    iconSize?: number;
    variant?: 'default' | 'large' | 'small';
}

export const Logo = ({
    className,
    textClassName,
    showIcon = true,
    showText = true,
    iconSize = 32,
    variant = 'default'
}: LogoProps) => {
    const [hovered, setHovered] = useState(false);

    return (
        <div
            className={cn("flex items-center gap-2", className)}
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
        >
            {showIcon && (
                <LogoMark size={iconSize} className="rounded-lg" hovered={hovered} />
            )}
            {showText && (
                <span
                    style={{ fontFamily: "'Pacifico', cursive" }}
                    className={cn(
                        "font-normal tracking-wide bg-gradient-to-r from-[#FFBA08] via-[#E85D04] to-[#DC2F02] bg-clip-text text-transparent pb-1",
                        variant === 'large' && "text-4xl",
                        variant === 'default' && "text-2xl",
                        variant === 'small' && "text-xl",
                        textClassName
                    )}
                >
                    Next Stop
                </span>
            )}
        </div>
    );
};
