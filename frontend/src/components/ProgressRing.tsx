import React from 'react';

interface ProgressRingProps {
  checked: number;
  total: number;
  label: string;
  showLabel?: boolean;
  showValue?: boolean;
}

const SIZE = 40;
const STROKE = 4;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const ProgressRing: React.FC<ProgressRingProps> = ({ checked, total, label, showLabel = true, showValue = true }) => {
  const safeTotal = total > 0 ? total : 0;
  const ratio = safeTotal > 0 ? Math.min(checked / safeTotal, 1) : 0;
  const offset = CIRCUMFERENCE * (1 - ratio);
  const isComplete = safeTotal > 0 && checked >= safeTotal;

  return (
    <div className="progress-ring-row" role="status" aria-label={label} title={label}>
      <div
        className={`progress-ring${isComplete ? ' is-complete' : ''}`}
        aria-hidden="true"
      >
        <svg
          className="progress-ring-svg"
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
        >
          <circle
            className="progress-ring-track"
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
          />
          <circle
            className="progress-ring-fill"
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            strokeWidth={STROKE}
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={offset}
            strokeLinecap="round"
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </svg>
        {showValue && (
          <span className="progress-ring-value">
            {safeTotal > 0 ? `${checked}` : '0'}
          </span>
        )}
      </div>
      {showLabel && <span className="progress-ring-label">{label}</span>}
    </div>
  );
};

export default ProgressRing;
