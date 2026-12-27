const ENCODING = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function ulid(now: number = Date.now()): string {
  let time = Math.max(0, Math.floor(now));
  const timeChars = new Array<string>(10);
  for (let i = 9; i >= 0; i--) {
    timeChars[i] = ENCODING[time % 32];
    time = Math.floor(time / 32);
  }
  const rand = crypto.getRandomValues(new Uint8Array(16));
  let out = timeChars.join('');
  for (let i = 0; i < rand.length; i++) {
    out += ENCODING[rand[i] % 32];
  }
  return out;
}
