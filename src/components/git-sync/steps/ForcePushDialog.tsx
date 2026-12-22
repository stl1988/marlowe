import { AlertTriangle } from 'lucide-react';
import { useTranslation, Trans } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

interface ForcePushDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  remoteName: string;
}

export function ForcePushDialog({
  open,
  onOpenChange,
  onConfirm,
  remoteName,
}: ForcePushDialogProps) {
  const { t } = useTranslation();

  const handleConfirm = () => {
    onOpenChange(false);
    onConfirm();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-destructive" />
            {t('gitSyncForcePushTitle', { remoteName })}
          </DialogTitle>
          <DialogDescription className="space-y-3">
            <p>
              <Trans
                i18nKey="gitSyncForcePushBody"
                values={{ remoteName }}
                components={{ overwrite: <strong className="text-destructive" /> }}
              />
            </p>
            <div className="rounded-md bg-destructive/10 p-3 text-sm border border-destructive/20">
              <p className="font-medium text-destructive mb-1">
                {t('gitSyncForcePushDeletedHeading', { remoteName })}
              </p>
              <ul className="list-disc list-outside space-y-1 text-muted-foreground ml-5">
                <li>{t('gitSyncForcePushDeletedCommits', { remoteName })}</li>
                <li>{t('gitSyncForcePushDeletedWork')}</li>
                <li>{t('gitSyncForcePushDeletedHistory')}</li>
              </ul>
            </div>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('gitSyncCancel')}
          </Button>
          <Button
            onClick={handleConfirm}
            variant="destructive"
            className="gap-2"
          >
            <AlertTriangle className="h-4 w-4" />
            {t('gitSyncForcePush')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
