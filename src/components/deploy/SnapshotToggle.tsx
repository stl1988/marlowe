import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from 'react-i18next';

interface SnapshotToggleProps {
  checked: boolean;
  onChange: (enabled: boolean) => void;
  /** Element id — must be unique when two forms are mounted at once. */
  id?: string;
  /**
   * Whether to record this version without redeploying the site. Only
   * meaningful while {@link checked} is on, so the switch is disabled otherwise.
   */
  snapshotOnly?: boolean;
  onSnapshotOnlyChange?: (enabled: boolean) => void;
  /** Suffix for the nested switch's id, so two forms never collide. */
  snapshotOnlyId?: string;
}

/**
 * "Keep a version snapshot" switch, shared by every nsite-based deploy form.
 *
 * Snapshots are a NIP-5A concept (kind 5128): they only exist where a site
 * manifest is published, i.e. for nsite and the npanel gateway built on top of
 * it. Deploy providers without a manifest (Netlify, Vercel, Cloudflare, Deno,
 * Railway) have nothing to snapshot, so this control is not shown there.
 *
 * When `onSnapshotOnlyChange` is supplied, a second switch offers the
 * snapshot-only mode: record the current build as a snapshot without uploading
 * files or republishing the manifest. It is nested visually because it modifies
 * the first switch rather than standing on its own.
 */
export function SnapshotToggle({
  checked,
  onChange,
  id = 'publish-snapshot',
  snapshotOnly = false,
  onSnapshotOnlyChange,
  snapshotOnlyId = 'snapshot-only',
}: SnapshotToggleProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <Label htmlFor={id} className="cursor-pointer">
            {t('snapshotToggleLabel')}
          </Label>
          <p className="text-xs text-muted-foreground">{t('snapshotToggleDescription')}</p>
        </div>
        <Switch id={id} checked={checked} onCheckedChange={onChange} />
      </div>

      {onSnapshotOnlyChange && checked && (
        <div className="flex items-start justify-between gap-4 border-t pt-2">
          <div className="space-y-1">
            <Label htmlFor={snapshotOnlyId} className="cursor-pointer text-xs">
              {t('snapshotOnlyLabel')}
            </Label>
            <p className="text-xs text-muted-foreground">{t('snapshotOnlyDescription')}</p>
          </div>
          <Switch
            id={snapshotOnlyId}
            checked={snapshotOnly}
            onCheckedChange={onSnapshotOnlyChange}
          />
        </div>
      )}
    </div>
  );
}
