import { useEffect, useRef, useState } from 'preact/hooks';
import { unlockAlbum } from '../api';
import type { Dict } from '../i18n';

interface GateProps {
  slug: string;
  name: string;
  dict: Dict;
  initialLockSeconds: number;
  onUnlocked: () => void;
}

const PIN_LEN = 4;
const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function formatLock(seconds: number): string {
  const left = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function Gate({ slug, name, dict, initialLockSeconds, onUnlocked }: GateProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [lockLeft, setLockLeft] = useState(Math.max(0, Math.floor(initialLockSeconds || 0)));
  const [shaking, setShaking] = useState(false);

  const suffix = dict.gateTitleSuffix;
  const title = suffix && name && !name.endsWith(suffix) ? `${name}${suffix}` : name || dict.pageTitleFallback;

  useEffect(() => {
    document.title = name || dict.pageTitleFallback;
  }, [name, dict]);

  useEffect(() => {
    if (lockLeft <= 0) return;
    const timer = window.setInterval(() => {
      setLockLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockLeft > 0]);

  const locked = lockLeft > 0;

  async function submit(value: string) {
    setBusy(true);
    setError('');
    const res = await unlockAlbum(slug, value);
    if (res.ok) {
      onUnlocked();
      return;
    }
    if (res.locked && res.retry_after) {
      setLockLeft(res.retry_after);
      setPin('');
      setBusy(false);
      return;
    }
    setError(res.error === 'network_error' ? dict.gateNetwork : dict.gateError);
    setPin('');
    setShaking(true);
    setBusy(false);
  }

  function pushDigit(digit: string) {
    if (busy || locked || pin.length >= PIN_LEN) return;
    const next = pin + digit;
    setPin(next);
    setError('');
    if (next.length >= PIN_LEN) void submit(next);
  }

  function popDigit() {
    if (busy || locked || !pin.length) return;
    setPin(pin.slice(0, -1));
    setError('');
  }

  const keyHandlerRef = useRef<(key: string) => void>(() => {});
  keyHandlerRef.current = (key: string) => {
    if (key === 'del') popDigit();
    else pushDigit(key);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key >= '0' && event.key <= '9') {
        event.preventDefault();
        keyHandlerRef.current(event.key);
      } else if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault();
        keyHandlerRef.current('del');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const message = locked ? dict.gateRetry.replace('{time}', formatLock(lockLeft)) : error;

  return (
    <main class="gate-page" data-testid="album-gate">
      <div class="gate-brand">
        <h1 class="gate-title">{title}</h1>
        <p class="gate-sub">{dict.gateSub}</p>
      </div>
      <div
        class={`pin-dots ${shaking ? 'shake' : ''}`}
        aria-hidden="true"
        onAnimationEnd={() => setShaking(false)}
      >
        {Array.from({ length: PIN_LEN }).map((_, index) => (
          <span key={index} class={`pin-dot ${index < pin.length ? 'filled' : ''}`} />
        ))}
      </div>
      <p class={`gate-error ${message ? '' : 'hidden'}`} role="alert" data-testid="gate-error">
        {message}
      </p>
      <div class={`pin-pad ${locked ? 'is-locked' : ''}`} role="group" aria-label="PIN">
        {DIGITS.map((digit) => (
          <button
            key={digit}
            type="button"
            class="pin-key"
            data-digit={digit}
            disabled={busy || locked}
            onClick={() => pushDigit(digit)}
          >
            {digit}
          </button>
        ))}
        <span class="pin-key pin-key-spacer" aria-hidden="true" />
        <button
          type="button"
          class="pin-key"
          data-digit="0"
          disabled={busy || locked}
          onClick={() => pushDigit('0')}
        >
          0
        </button>
        <button
          type="button"
          class="pin-key pin-key-del"
          data-action="del"
          aria-label="delete"
          disabled={busy || locked}
          onClick={popDigit}
        >
          ⌫
        </button>
      </div>
    </main>
  );
}
