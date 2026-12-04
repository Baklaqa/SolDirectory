import { useState } from 'react';
import { bannerSrcSet, HERO_SIZES } from '../lib/bannerImg';

type Variant = 'care' | 'meeting' | 'team';

interface PhotoSlotProps {
  src: string; // a credited photo under /images/banners (see apps/web/IMAGE_RIGHTS.md)
  alt: string;
  variant?: Variant;
  className?: string;
  /** CSS object-position, to keep the subject in frame when the slot is cropped (e.g. '58% 50%'). */
  position?: string;
  /** The page's main picture above the fold: fetched first. */
  priority?: boolean;
  /** Below the fold: fetched only as the visitor gets near. */
  lazy?: boolean;
  /** How wide the picture is drawn, for choosing a copy (defaults to a half-width picture). */
  sizes?: string;
}

/**
 * Shows a credited photo (public/images/banners, listed in credits.json; see
 * apps/web/IMAGE_RIGHTS.md). If the file cannot load, it shows a finished-looking
 * illustration instead of an empty box. Never point it at a photo with no recorded source.
 */
export default function PhotoSlot({ src, alt, variant = 'care', className = '', position, priority, lazy, sizes }: PhotoSlotProps) {
  const [failed, setFailed] = useState(false);
  // If a smaller copy is missing, the original is used before giving up.
  const [original, setOriginal] = useState(false);
  const srcSet = original ? undefined : bannerSrcSet(src);

  if (!failed) {
    return (
      <img
        // Set before src, so the browser never starts on the large original.
        {...(priority ? ({ fetchpriority: 'high' } as object) : {})}
        loading={lazy ? 'lazy' : undefined}
        sizes={srcSet ? sizes ?? (priority ? HERO_SIZES : '(max-width: 900px) 100vw, 50vw') : undefined}
        srcSet={srcSet}
        src={src}
        alt={alt}
        className={className}
        style={{ objectFit: 'cover', objectPosition: position, width: '100%', height: '100%' }}
        onError={() => (srcSet ? setOriginal(true) : setFailed(true))}
      />
    );
  }

  return (
    <div className={className} style={{ position: 'relative', overflow: 'hidden', width: '100%', height: '100%' }}>
      <Illustration variant={variant} />
    </div>
  );
}

function Illustration({ variant }: { variant: Variant }) {
  if (variant === 'meeting') {
    return (
      <svg viewBox="0 0 400 400" style={{ width: '100%', height: '100%' }} preserveAspectRatio="xMidYMid slice">
        <rect width="400" height="400" fill="#F2F7FF" />
        <path d="M0 260 Q200 200 400 260 L400 400 L0 400 Z" fill="#DCE8FA" />
        <g transform="translate(120,150)">
          <circle cx="30" cy="30" r="26" fill="#1769E0" />
          <path d="M-5 200 Q-5 110 30 90 Q65 110 65 200 Z" fill="#1769E0" />
        </g>
        <g transform="translate(210,150)">
          <circle cx="30" cy="30" r="26" fill="#0B2D5C" />
          <path d="M-5 200 Q-5 110 30 90 Q65 110 65 200 Z" fill="#0B2D5C" />
        </g>
        <rect x="165" y="215" width="70" height="10" rx="5" fill="#2F80ED" />
      </svg>
    );
  }
  if (variant === 'team') {
    return (
      <svg viewBox="0 0 400 400" style={{ width: '100%', height: '100%' }} preserveAspectRatio="xMidYMid slice">
        <rect width="400" height="400" fill="#0B2D5C" />
        <circle cx="120" cy="180" r="34" fill="#1769E0" opacity="0.8" />
        <circle cx="210" cy="150" r="34" fill="#2F80ED" opacity="0.8" />
        <circle cx="290" cy="200" r="34" fill="#1769E0" opacity="0.6" />
        <path d="M60 320 Q200 260 340 320 L340 400 L60 400 Z" fill="#123A70" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 400 400" style={{ width: '100%', height: '100%' }} preserveAspectRatio="xMidYMid slice">
      <rect width="400" height="400" fill="#F2F7FF" />
      <circle cx="200" cy="140" r="150" fill="#DCE8FA" />
      <g transform="translate(90,190)">
        <circle cx="45" cy="30" r="28" fill="#1769E0" />
        <path d="M0 230 Q0 110 45 95 Q90 110 90 230 Z" fill="#1769E0" />
      </g>
      <g transform="translate(215,150)">
        <circle cx="40" cy="26" r="24" fill="#0B2D5C" />
        <path d="M0 210 Q-6 130 40 116 Q86 130 80 210 Z" fill="#0B2D5C" />
      </g>
      <path d="M140 260 Q200 235 260 260" stroke="#2F80ED" strokeWidth="4" strokeLinecap="round" fill="none" />
    </svg>
  );
}
