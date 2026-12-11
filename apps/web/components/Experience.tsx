'use client';
import { useEffect, useRef, useState } from 'react';
import type { Wrapped } from '@wraipped/core';

interface Props {
  data: Wrapped;
  /** Shows "Use another file" inside the player. */
  onAnother?: () => void;
  /** Page and time to freeze on, for screenshots (#hold&slide=3&t=2). */
  debug?: { start: number; freezeAt: number | null };
}

/**
 * Full-screen host for the player. The player (three.js, the synth, the video encoder) is loaded
 * only here, so the marketing pages stay light.
 */
export function Experience({ data, onAnother, debug }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let handle: { destroy(): void } | null = null;
    document.documentElement.style.overflow = 'hidden';
    import('@wraipped/player')
      .then(async ({ mountExperience, fontsReady }) => {
        await fontsReady();
        if (alive && ref.current) handle = mountExperience(ref.current, data, { onAnother, debug });
      })
      .catch(err => {
        console.error('Wraipped player:', err);
        if (alive) setFailed('The player could not load. Reload the page, or try another browser.');
      });
    return () => {
      alive = false;
      handle?.destroy();
      document.documentElement.style.overflow = '';
    };
  }, [data, onAnother, debug]);

  return (
    <div className="fixed inset-0 z-50 bg-paper">
      {failed ? <p className="grid h-full place-items-center p-10 text-center font-mono">{failed}</p> : <div ref={ref} className="h-full w-full" />}
    </div>
  );
}
