import type { Dict } from '../i18n';
import type { Lang, PublicZone } from '../types';
import { IconOutcall } from '../icons';

interface HeaderProps {
  shopName: string;
  zones: PublicZone[];
  showAll: boolean;
  showOutcall: boolean;
  zoneId: string | null;
  outcallOnly: boolean;
  lang: Lang;
  langs: Lang[];
  dict: Dict;
  onLangChange: (lang: Lang) => void;
  onZoneChange: (zoneId: string | null) => void;
  onOutcallToggle: () => void;
}

export function Header({
  shopName,
  zones,
  showAll,
  showOutcall,
  zoneId,
  outcallOnly,
  lang,
  langs,
  dict,
  onLangChange,
  onZoneChange,
  onOutcallToggle,
}: HeaderProps) {
  const showTabs = showAll || zones.length > 0 || showOutcall;
  return (
    <header class="topbar">
      <div class="topbar-inner">
        <div class="topbar-row">
          <div class="brand" title={shopName}>
            {shopName}
          </div>
          {langs.length > 1 && (
            <div class="lang-switch" role="group" aria-label="Language">
              {langs.map((item) => (
                <button
                  key={item}
                  type="button"
                  class={`lang-btn ${lang === item ? 'active' : ''}`}
                  aria-pressed={lang === item}
                  onClick={() => onLangChange(item)}
                >
                  {item === 'zh' ? '中文' : item === 'ms' ? 'BM' : 'EN'}
                </button>
              ))}
            </div>
          )}
        </div>
        {showTabs && (
          <nav class="tabs" aria-label="Categories">
            {showAll && (
              <button
                type="button"
                class={`tab ${zoneId === null ? 'active' : ''}`}
                aria-pressed={zoneId === null}
                onClick={() => onZoneChange(null)}
              >
                {dict.all}
              </button>
            )}
            {zones.map((zone) => (
              <button
                key={zone.id}
                type="button"
                class={`tab ${zoneId === zone.id ? 'active' : ''}`}
                aria-pressed={zoneId === zone.id}
                onClick={() => onZoneChange(zone.id)}
              >
                {zone.name}
              </button>
            ))}
            {showAll && showOutcall && <span class="tab-sep" aria-hidden="true" />}
            {showOutcall && (
              <button
                type="button"
                class={`chip ${outcallOnly ? 'active' : ''}`}
                aria-pressed={outcallOnly}
                onClick={onOutcallToggle}
              >
                <IconOutcall size={13} />
                {dict.outcall}
              </button>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}
