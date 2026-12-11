import { Icon, type IconName } from './Icon';

/** Where each provider hides the export. Shared by /make and /guide. */
export const PROVIDERS: { id: string; name: string; steps: string[]; wait: string; file: string; note?: string }[] = [
  {
    id: 'chatgpt', name: 'ChatGPT',
    steps: ['Open ChatGPT on the web or desktop and click your name in the corner.', 'Go to Settings, then Data controls.', 'Click Export data, then Confirm export.'],
    wait: 'An email with a download link arrives. Usually within the hour, OpenAI says it can take up to 7 days. The link works for 24 hours.',
    file: 'A zip with conversations.json (big accounts get conversations-000.json, -001 and so on).',
    note: 'Not available in ChatGPT Business or Enterprise workspaces. The phone app has the same button under Data controls.',
  },
  {
    id: 'claude', name: 'Claude',
    steps: ['Open claude.ai or Claude Desktop and click your name in the corner.', 'Go to Settings, then Privacy.', 'Click Export data.'],
    wait: 'An email with a download link arrives, often within minutes. The link works for 24 hours and sometimes only once, so download right away.',
    file: 'A zip with conversations.json and users.json.',
    note: 'The phone apps can’t export. On a Team or Enterprise plan the button shows up once an owner turns on “Allow members to export their own data”.',
  },
];

export function ExportSteps({ id, compact = false }: { id: string; compact?: boolean }) {
  const p = PROVIDERS.find(x => x.id === id)!;
  const rows: [IconName, string][] = [...p.steps.map((s): [IconName, string] => ['arrow-right', s]), ['mail', p.wait], ['zip', p.file]];
  return (
    <ol className="flex flex-col gap-4">
      {rows.map(([icon, text], i) => (
        <li key={i} className="grid grid-cols-[28px_1fr] gap-3">
          <Icon name={icon} size={22} className="mt-0.5" />
          <span className={compact ? 'text-base' : 'text-lg'}>{text}</span>
        </li>
      ))}
      {p.note && <li className="ml-[40px] font-mono text-sm text-ink/70">{p.note}</li>}
    </ol>
  );
}
