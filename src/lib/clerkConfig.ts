export function isValidClerkPublishableKey(key?: string | null): boolean {
  if (!key) return false;
  const trimmed = key.trim();
  if (!trimmed.startsWith('pk_test_') && !trimmed.startsWith('pk_live_')) {
    return false;
  }
  if (
    trimmed.includes('placeholder') ||
    trimmed.includes('your_') ||
    trimmed.includes('REPLACE') ||
    trimmed.length < 24
  ) {
    return false;
  }
  return true;
}

export function isValidClerkSecretKey(key?: string | null): boolean {
  if (!key) return false;
  const trimmed = key.trim();
  if (!trimmed.startsWith('sk_test_') && !trimmed.startsWith('sk_live_')) {
    return false;
  }
  if (
    trimmed.includes('placeholder') ||
    trimmed.includes('your_') ||
    trimmed.includes('REPLACE') ||
    trimmed.length < 24
  ) {
    return false;
  }
  return true;
}
