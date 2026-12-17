import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from 'react-i18next';

interface SnapshotToggleProps {
  checked: boolean;
  onChange: (enabled: boolean) => void;
  /** Element id — must be unique when two forms are mounted at once. */
  id?: string;
}

/**
 * "Keep a version snapshot" switch, shared by every nsite-based deploy form.
 *
 * Snapshots are a NIP-5A concept (kind 5128): they only exist where a site
 * manifest is published, i.e. for nsite and the npanel gateway built on top of
 * it. Deploy providers without a manifest (Netlify, Vercel, Cloudflare, Deno,
 * Railway) have nothing to snapshot, so this control is not shown there.
 *
 * This switch only decides whether a deploy *also* records a snapshot. Taking
 * a snapshot without deploying lives in the snapshot button next to Deploy,
 * which is also where the history is.
 */
export function SnapshotToggle({ checked, onChange, id = 'publish-snapshot' }: SnapshotToggleProps) {
  const { t } = useTranslation();

  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
      <div className="space-y-1">
        <Label htmlFor={id} className="cursor-pointer">
          {t('snapshotToggleLabel')}
        </Label>
        <p className="text-xs text-muted-foreground">{t('snapshotToggleDescription')}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
