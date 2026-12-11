'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { DEMO } from '@wraipped/core';
import { Experience } from './Experience';

/** The example year. #hold&slide=4&t=2 freezes a page for screenshots and tests. */
export function DemoPlayer() {
  const router = useRouter();
  const [debug, setDebug] = useState<{ start: number; freezeAt: number | null } | undefined | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(location.hash.slice(1));
    setDebug(p.has('hold') ? { start: Number(p.get('slide')) || 0, freezeAt: p.has('t') ? Number(p.get('t')) : null } : undefined);
  }, []);
  const another = useCallback(() => router.push('/make'), [router]);
  if (debug === null) return null;
  return <Experience data={DEMO} onAnother={another} debug={debug} />;
}
