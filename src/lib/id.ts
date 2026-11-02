/** 生成匿名会话编号，例如 CHEM-251102-7Q4K。不含任何身份信息。 */
export function createSessionId(unitPrefix = 'EQ'): string {
  const d = new Date();
  const yy = String(d.getFullYear()).slice(2);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let tail = '';
  const buf = new Uint8Array(4);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < 4; i += 1) tail += alphabet[buf[i] % alphabet.length];
  } else {
    for (let i = 0; i < 4; i += 1) {
      tail += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `CHEM-${unitPrefix}-${yy}${mm}${dd}-${tail}`;
}

export function createId(prefix = 't'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}