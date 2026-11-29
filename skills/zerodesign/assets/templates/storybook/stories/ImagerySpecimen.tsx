import React from 'react';

export function ImagerySpecimen() {
  return (
    <div className="zd-imagery">
      {['wide', 'narrow'].map((crop) => (
        <figure key={crop}>
          <svg className={`zd-image zd-image-${crop}`} viewBox="0 0 640 360"
            preserveAspectRatio="xMidYMid slice" role="img" aria-label="A circular focal subject above layered hills">
            <rect width="640" height="360" className="zd-image-sky" />
            <circle cx="320" cy="120" r="55" className="zd-image-subject" />
            <path d="M0 280 Q160 120 320 260 T640 240 V360 H0Z" className="zd-image-hill" />
          </svg>
          <figcaption>{crop === 'wide' ? 'Wide crop, focal subject centered' : 'Narrow crop, subject preserved'}</figcaption>
        </figure>
      ))}
    </div>
  );
}
