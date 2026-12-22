import { Errors as GitErrors } from 'isomorphic-git';
import { X, ArrowDown, ArrowUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Trans } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Link } from 'react-router-dom';
import { getSentryInstance } from '@/lib/sentry';
import { GitDivergedError } from '@/lib/errors/GitDivergedError';

interface SyncStepErrorProps {
  error: Error;
  onDismiss: () => void;
  onForcePull?: () => void;
  onForcePush: () => void;
  onPull?: () => void;
  remoteUrl?: URL;
  remoteName: string;
  /** Context for error messages - 'sync' for existing remotes, 'configure' for initial setup */
  context?: 'sync' | 'configure';
}

export function SyncStepError({ error, onDismiss, onForcePull, onForcePush, onPull, remoteName, remoteUrl, context = 'sync' }: SyncStepErrorProps) {
  const { t } = useTranslation();

  const renderForcePullButton = () => (
    <Button
      variant="outline"
      size="sm"
      onClick={onForcePull}
      className="w-full hover:bg-destructive-foreground/20 border-destructive-foreground/20"
    >
      <ArrowDown className="size-4" />
      {t('gitSyncForcePull')}
    </Button>
  );

  const renderForcePushButton = () => (
    <Button
      variant="outline"
      size="sm"
      onClick={onForcePush}
      className="w-full hover:bg-destructive-foreground/20 border-destructive-foreground/20"
    >
      <ArrowUp className="size-4" />
      {t('gitSyncForcePush')}
    </Button>
  );

  const renderPullButton = () => (
    <Button
      variant="outline"
      size="sm"
      onClick={onPull}
    >
      <ArrowDown className="size-4" />
      {t('gitSyncPull')}
    </Button>
  );

  const renderDismissButton = () => (
    <Button
      variant="ghost"
      size="icon"
      className="size-5 shrink-0 hover:bg-destructive-foreground/10"
      onClick={onDismiss}
    >
      <X className="size-4" />
    </Button>
  );

  // GitDivergedError - our own safety check caught a remote that has newer
  // changes (e.g. pushed from another device) that would be overwritten.
  if (error instanceof GitDivergedError) {
    return (
      <Alert variant="destructive">
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <AlertDescription className="text-sm flex-1">
              <strong>{t('gitSyncDivergedTitle')}</strong>{' '}
              {t('gitSyncDivergedBody', { remoteName })}
            </AlertDescription>
            {renderDismissButton()}
          </div>
          <div className="flex gap-2">
            {onPull && renderPullButton()}
            {renderForcePushButton()}
          </div>
        </div>
      </Alert>
    );
  }

  // MergeNotSupportedError - offer force pull or force push
  if (error instanceof GitErrors.MergeNotSupportedError) {
    return (
      <Alert variant="destructive">
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <AlertDescription className="text-sm flex-1">
              {t('gitSyncMergeNotSupported')}
            </AlertDescription>
            {renderDismissButton()}
          </div>
          <div className="flex gap-2">
            {renderForcePullButton()}
            {renderForcePushButton()}
          </div>
        </div>
      </Alert>
    );
  }

  // FastForwardError - offer force pull or force push
  if (error instanceof GitErrors.FastForwardError) {
    return (
      <Alert variant="destructive">
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <AlertDescription className="text-sm flex-1">
              {t('gitSyncFastForwardFailed')}
            </AlertDescription>
            {renderDismissButton()}
          </div>
          <div className="flex gap-2">
            {renderForcePullButton()}
            {renderForcePushButton()}
          </div>
        </div>
      </Alert>
    );
  }

  // PushRejectedError - remote has changes
  if (error instanceof GitErrors.PushRejectedError) {
    const message = context === 'configure'
      ? t('gitSyncPushRejectedConfigure', { remoteName })
      : t('gitSyncPushRejectedSync');

    return (
      <Alert variant="destructive">
        <div className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <AlertDescription className="text-sm flex-1">
              {message}
            </AlertDescription>
            {renderDismissButton()}
          </div>
          <div className="flex gap-2">
            {/* Only show Pull button in sync context (not during initial configure) */}
            {context === 'sync' && onPull && renderPullButton()}
            {renderForcePushButton()}
          </div>
        </div>
      </Alert>
    );
  }

  // HTTP errors
  if (error instanceof GitErrors.HttpError) {
    let message: React.ReactNode = t('gitSyncHttpError', {
      status: error.data.statusCode,
      statusMessage: error.data.statusMessage,
    });

    const settingsLink = (
      <Link to="/settings/git" className="underline">
        {t('settings')}
      </Link>
    );

    // Check if remoteUrl is a Nostr URL
    if (remoteUrl?.protocol === 'nostr:') {
      // This should never happen
      getSentryInstance()?.captureException(error);
      message = t('gitSyncHttpNostrError', { status: error.data.statusCode });
    } else if (remoteUrl && remoteUrl.protocol !== 'http:' && remoteUrl.protocol !== 'https:') {
      // Handle standard HTTP errors based on status code
      switch (error.data.statusCode) {
        case 401:
          message = context === 'configure'
            ? <Trans i18nKey="gitSyncAuthInvalid" values={{ remoteName }} components={{ settings: settingsLink }} />
            : <Trans i18nKey="gitSyncTokenInvalid" values={{ remoteName }} components={{ settings: settingsLink }} />;
          break;
        case 403:
          message = context === 'configure'
            ? t('gitSyncForbiddenPush', { remoteName })
            : <Trans
                i18nKey="gitSyncForbiddenAccess"
                values={{ remoteName }}
                components={{
                  remote: <a href={remoteUrl.origin} target="_blank" className="underline">{remoteName}</a>,
                }}
              />;
          break;
        case 404:
          if (context === 'configure') {
            message = t('gitSyncRepositoryNotFound', { remoteName });
          }
          break;
      }
    } else {
      // No remoteUrl available or it's a standard HTTP/HTTPS URL
      switch (error.data.statusCode) {
        case 401:
          message = <Trans i18nKey="gitSyncAuthInvalid" values={{ remoteName }} components={{ settings: settingsLink }} />;
          break;
        case 403:
          message = t('gitSyncForbiddenPush', { remoteName });
          break;
        case 404:
          if (context === 'configure') {
            message = t('gitSyncRepositoryNotFound', { remoteName });
          }
          break;
      }
    }

    return (
      <Alert variant="destructive">
        <div className="flex items-start justify-between gap-2">
          <AlertDescription className="text-sm flex-1">
            {message}
          </AlertDescription>
          {renderDismissButton()}
        </div>
      </Alert>
    );
  }

  // Generic error fallback
  return (
    <Alert variant="destructive">
      <div className="flex items-start justify-between gap-2">
        <AlertDescription className="text-sm flex-1 whitespace-pre overflow-x-auto">
          {error.message}
        </AlertDescription>
        {renderDismissButton()}
      </div>
    </Alert>
  );
}
