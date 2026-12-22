import { useState, useEffect, useRef, useCallback } from 'react';
import { AlertCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { SnapshotToggle } from './SnapshotToggle';

interface NsiteDeployFormProps {
  /** Human-readable project name — used to default the title */
  projectName: string;
  /** 'root' = kind 15128 (no d tag), 'named' = kind 35128 (d tag) */
  siteType: 'root' | 'named';
  /** Persisted values from a previous deployment */
  savedSiteTitle?: string;
  savedSiteDescription?: string;
  /** Present only when the project was previously deployed with a dedicated keypair (v1) */
  savedNsec?: string;
  /** Whether to also publish a NIP-5A snapshot (kind 5128) of each deploy */
  publishSnapshot?: boolean;
  /** Persisted snapshot preference from a previous deployment */
  savedPublishSnapshot?: boolean;
  onSiteTypeChange: (type: 'root' | 'named') => void;
  onSiteTitleChange: (title: string) => void;
  onSiteDescriptionChange: (description: string) => void;
  onPublishSnapshotChange?: (enabled: boolean) => void;
}

export function NsiteDeployForm({
  projectName,
  siteType,
  savedSiteTitle,
  savedSiteDescription,
  savedNsec,
  publishSnapshot = false,
  savedPublishSnapshot,
  onSiteTypeChange,
  onSiteTitleChange,
  onSiteDescriptionChange,
  onPublishSnapshotChange,
}: NsiteDeployFormProps) {
  const { t } = useTranslation();
  const [siteTitle, setSiteTitle] = useState(savedSiteTitle ?? projectName);
  const [siteDescription, setSiteDescription] = useState(savedSiteDescription ?? '');

  // On mount: sync all saved values to parent and set defaults.
  const initializedRef = useRef(false);
  const stableSyncToParent = useCallback(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;

    if (savedSiteDescription) onSiteDescriptionChange(savedSiteDescription);

    // Restore the snapshot preference so it doesn't have to be re-enabled on
    // every deploy.
    if (savedPublishSnapshot && onPublishSnapshotChange) onPublishSnapshotChange(true);

    const initialTitle = savedSiteTitle ?? projectName;
    if (initialTitle !== siteTitle) setSiteTitle(initialTitle);
    onSiteTitleChange(initialTitle);
  }, [savedSiteDescription, savedSiteTitle, savedPublishSnapshot, siteTitle, projectName, onSiteDescriptionChange, onPublishSnapshotChange, onSiteTitleChange]);

  useEffect(() => {
    stableSyncToParent();
  }, [stableSyncToParent]);

  const handleSiteTitleChange = (value: string) => {
    setSiteTitle(value);
    onSiteTitleChange(value);
  };

  const handleSiteDescriptionChange = (value: string) => {
    setSiteDescription(value);
    onSiteDescriptionChange(value);
  };

  return (
    <div className="space-y-4">

      {/* Migration notice */}
      {savedNsec && (
        <Alert>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <strong>{t('nsiteMigrationTitle')}</strong> {t('nsiteMigrationBody')}
          </AlertDescription>
        </Alert>
      )}

      {/* Site type toggle */}
      <div className="space-y-2">
        <Label>{t('nsiteSiteType')}</Label>
        <ToggleGroup
          type="single"
          value={siteType}
          onValueChange={(val) => { if (val) onSiteTypeChange(val as 'root' | 'named'); }}
          className="justify-start"
        >
          <ToggleGroupItem value="named" className="text-xs">
            {t('nsiteNamedSite')}
          </ToggleGroupItem>
          <ToggleGroupItem value="root" className="text-xs">
            {t('nsiteRootSite')}
          </ToggleGroupItem>
        </ToggleGroup>
        <p className="text-xs text-muted-foreground">
          {siteType === 'root'
            ? t('nsiteRootSiteHint')
            : t('nsiteNamedSiteHint')}
        </p>
      </div>

      {/* Site title */}
      <div className="space-y-2">
        <Label htmlFor="nsite-title">{t('nsiteSiteTitle')}</Label>
        <Input
          id="nsite-title"
          value={siteTitle}
          onChange={(e) => handleSiteTitleChange(e.target.value)}
          placeholder={t('nsiteSiteTitlePlaceholder')}
        />
        <p className="text-xs text-muted-foreground">
          {siteType === 'named'
            ? t('nsiteSiteTitleHintNamed')
            : t('nsiteSiteTitleHintRoot')}
        </p>
      </div>

      {/* Site description */}
      <div className="space-y-2">
        <Label htmlFor="nsite-description">
          {t('nsiteDescription')}{' '}
          <span className="text-muted-foreground font-normal">{t('nsiteOptional')}</span>
        </Label>
        <Textarea
          id="nsite-description"
          value={siteDescription}
          onChange={(e) => handleSiteDescriptionChange(e.target.value)}
          placeholder={t('nsiteDescriptionPlaceholder')}
          rows={3}
        />
      </div>

      {/* Version snapshots (NIP-5A kind 5128) */}
      {onPublishSnapshotChange && (
        <SnapshotToggle
          id="nsite-snapshot"
          checked={publishSnapshot}
          onChange={onPublishSnapshotChange}
        />
      )}
    </div>
  );
}
