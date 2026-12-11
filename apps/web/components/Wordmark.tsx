import { WORDMARK } from '@/lib/wordmark';

/** The outlined wordmark, coloured by currentColor so it works on every background. */
export function Wordmark({ className }: { className?: string }) {
  return <span className={className} role="img" aria-label="Wraipped" dangerouslySetInnerHTML={{ __html: WORDMARK.replace('<svg ', '<svg aria-hidden="true" style="display:block;width:100%;height:auto" ') }} />;
}
