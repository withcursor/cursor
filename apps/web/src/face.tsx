import React from 'react';

/* Procedural captain faces — original deterministic geometric identity system.
   A face is a soft body shape plus two expressive eyes, readable at 18px and
   still clean at 64px. Identity is derived from a stable seed (the captain's
   photo library id, falling back to the captain id), so the same captain
   always renders the same face. State drives eye morphology and motion only;
   unknown state renders calm, never fake liveliness. */

export type FaceState = 'idle' | 'working' | 'needs' | 'done' | 'failed' | 'calm';

export interface FaceIdentity {
  shape: 0 | 1 | 2; // 0 blob-round, 1 rounded-square, 2 wide-oval
  shade: number; // body shade step 0..3 within neutral greys
  eyeGap: number; // px offset half-distance between eye centers at 24px box
  eyeScale: number; // eye size multiplier
  phase: number; // deterministic animation phase offset 0..1
}

export function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function faceIdentity(seed: string): FaceIdentity {
  const h = hashSeed(seed || 'faceless');
  const shapes: Array<0 | 1 | 2> = [0, 1, 2];
  return {
    shape: shapes[h % 3],
    shade: (h >> 3) % 4,
    eyeGap: 4.6 + ((h >> 5) % 3) * 0.4,
    eyeScale: 1 + ((h >> 8) % 3) * 0.12,
    phase: ((h >> 11) % 100) / 100,
  };
}

/** Map real captain/crew signals to one presence state. No invention: unknown inputs yield calm. */
export function faceState(input: {
  captainStatus?: string | null;
  crewStatuses?: string[];
  hasOpenApproval?: boolean;
  recentlyCompleted?: boolean;
}): FaceState {
  const crew = input.crewStatuses ?? [];
  const bad = (s: string) => ['failed', 'error', 'stopped'].includes(s);
  const busy = (s: string) => ['running', 'working', 'active', 'queued', 'pending'].includes(s);
  if (input.hasOpenApproval || crew.some((s) => ['waiting', 'needs', 'blocked'].includes(s))) return 'needs';
  if (busy(input.captainStatus ?? '') || crew.some(busy)) return 'working';
  if (bad(input.captainStatus ?? '') || crew.some(bad)) return 'failed';
  if (input.recentlyCompleted || input.captainStatus === 'done' || input.captainStatus === 'completed') return 'done';
  if (input.captainStatus === 'idle' || crew.length > 0) return 'idle';
  return 'calm';
}

const BODY_SHADES = ['#262626', '#2b2b2b', '#303030', '#242424'];
const EYE = '#d8d8d8';

function bodyPath(shape: 0 | 1 | 2): string {
  if (shape === 1) return 'M5 4.5 Q12 2.8 19 4.5 Q21.2 12 19 19.5 Q12 21.2 5 19.5 Q2.8 12 5 4.5 Z';
  if (shape === 2) return 'M4 6 Q12 3.2 20 6 Q22 12 20 18 Q12 20.8 4 18 Q2 12 4 6 Z';
  return 'M12 3.4 Q19.4 3.8 20.2 12 Q19.4 20.2 12 20.6 Q4.6 20.2 3.8 12 Q4.6 3.8 12 3.4 Z';
}

export function faceAria(title: string, state: FaceState): string {
  if (state === 'needs') return `${title} needs you`;
  const word = { idle: 'idle', working: 'working', done: 'done', failed: 'failed', calm: 'resting' }[state as Exclude<FaceState,'needs'>];
  return `${title} is ${word}`;
}

export function CaptainFace({ seed, state, title, size = 20, live = true }: {
  seed: string;
  state: FaceState;
  title: string;
  size?: number;
  live?: boolean;
}) {
  const id = faceIdentity(seed);
  const gap = id.eyeGap;
  const ex = 1.45 * id.eyeScale;
  const ey = state === 'done' ? 1.1 : state === 'failed' ? 0.9 : state === 'needs' ? 2.35 : 2.0;
  const eyeY = state === 'failed' ? 11.6 : 10.6;
  const cls = `cface cface-${state}${live ? ' cface-live' : ''}`;
  const style = { width: size, height: size, animationDelay: `${-id.phase * 7}s` } as React.CSSProperties;
  const leftEye = id.eyeGap ? 12 - gap : 8;
  const rightEye = 12 + gap;
  const happy = state === 'done';
  const droop = state === 'failed';
  return (
    <svg className={cls} style={style} viewBox="0 0 24 24" role="img" aria-label={faceAria(title, state)}>
      <path className="cface-body" d={bodyPath(id.shape)} fill={BODY_SHADES[id.shade]} stroke={state === 'needs' ? 'var(--c-needs)' : 'var(--c-border-strong,rgba(255,255,255,.14))'} strokeWidth={state === 'needs' ? 1.1 : 0.75} />
      <g className="cface-eyes">
        {happy ? (
          <>
            <path d={`M${leftEye - ex} ${eyeY} Q${leftEye} ${eyeY - 2.2} ${leftEye + ex} ${eyeY}`} stroke={EYE} strokeWidth="1.3" fill="none" strokeLinecap="round" />
            <path d={`M${rightEye - ex} ${eyeY} Q${rightEye} ${eyeY - 2.2} ${rightEye + ex} ${eyeY}`} stroke={EYE} strokeWidth="1.3" fill="none" strokeLinecap="round" />
          </>
        ) : droop ? (
          <>
            <path d={`M${leftEye - ex} ${eyeY - 1} L${leftEye + ex} ${eyeY}`} stroke={EYE} strokeWidth="1.3" strokeLinecap="round" />
            <path d={`M${rightEye - ex} ${eyeY} L${rightEye + ex} ${eyeY - 1}`} stroke={EYE} strokeWidth="1.3" strokeLinecap="round" />
          </>
        ) : (
          <>
            <ellipse className="cface-eye" cx={leftEye} cy={eyeY} rx={ex} ry={ey * id.eyeScale} fill={EYE} />
            <ellipse className="cface-eye" cx={rightEye} cy={eyeY} rx={ex} ry={ey * id.eyeScale} fill={EYE} />
          </>
        )}
      </g>
      {state === 'working' && <circle className="cface-mouth" cx="12" cy="15.6" r="0.9" fill="none" stroke={EYE} strokeWidth="1" opacity="0.8" />}
      {state === 'idle' && <path d={`M10.6 15.4 Q12 16 13.4 15.4`} stroke={EYE} strokeWidth="1" fill="none" strokeLinecap="round" opacity="0.55" />}
    </svg>
  );
}
