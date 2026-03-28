export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 10);
}

export function generateShortId(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
}

export function generateDeviceId(): string {
  const stored = localStorage.getItem('airchat-device-id');
  if (stored) return stored;
  const id = 'DEV-' + generateShortId() + '-' + generateShortId();
  localStorage.setItem('airchat-device-id', id);
  return id;
}
