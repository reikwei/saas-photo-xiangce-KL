import type { Dict } from '../i18n';
import { IconAlert, IconPause, IconSearch } from '../icons';

type StateKind = 'suspended' | 'notfound' | 'error';

interface StateViewProps {
  kind: StateKind;
  dict: Dict;
  onRetry?: () => void;
}

export function StateView({ kind, dict, onRetry }: StateViewProps) {
  const title =
    kind === 'suspended'
      ? dict.suspendedTitle
      : kind === 'notfound'
        ? dict.notFoundTitle
        : dict.errorTitle;
  const body =
    kind === 'suspended'
      ? dict.suspendedBody
      : kind === 'notfound'
        ? dict.notFoundBody
        : dict.errorBody;

  return (
    <main class="state-page">
      <div class="state-icon">
        {kind === 'suspended' ? (
          <IconPause size={30} />
        ) : kind === 'notfound' ? (
          <IconSearch size={30} />
        ) : (
          <IconAlert size={30} />
        )}
      </div>
      <h1 class="state-title">{title}</h1>
      <p class="state-body">{body}</p>
      {kind === 'error' && onRetry && (
        <button type="button" class="state-btn" onClick={onRetry}>
          {dict.retry}
        </button>
      )}
    </main>
  );
}
