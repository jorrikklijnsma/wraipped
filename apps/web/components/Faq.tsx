import type { ReactNode } from 'react';

/** Native details/summary styled as a DaisyUI collapse: works without JavaScript. */
export function Faq({ items }: { items: { q: string; a: ReactNode }[] }) {
  return (
    <div className="flex flex-col border-t border-ink/15">
      {items.map(({ q, a }) => (
        <details key={q} className="collapse collapse-plus rounded-none border-b border-ink/15">
          <summary className="collapse-title px-0 text-xl font-semibold tracking-[-0.02em]">{q}</summary>
          <div className="collapse-content px-0 text-lg leading-relaxed text-ink/80"><div className="max-w-[62ch]">{a}</div></div>
        </details>
      ))}
    </div>
  );
}
