import type { TFunction } from 'i18next';
import type { IpcChannel } from '@shared/ipc-channels';
import type { IpcResponse } from '@shared/ipc-contract';

type Answer = IpcResponse<typeof IpcChannel.AppTakeVersionChange>;

/** What to say on the first start of another version (ADR 0038); null when nothing changed. */
export function versionNotice({ change, portable }: Answer, t: TFunction): string | null {
  if (change === null) return null;
  const said =
    change.from === null
      ? t('update.updated', { to: change.to })
      : t(change.kind === 'older' ? 'update.older' : 'update.updatedFrom', {
          from: change.from,
          to: change.to,
        });
  return portable ? `${said} ${t('update.portable')}` : said;
}
