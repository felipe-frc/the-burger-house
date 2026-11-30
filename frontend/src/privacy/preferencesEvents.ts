export const OPEN_PRIVACY = 'burger-house-open-privacy';
export function openPrivacyPreferences() { window.dispatchEvent(new Event(OPEN_PRIVACY)); }
