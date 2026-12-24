import type {
  EmergencyCategory,
  EmergencyContact,
  GpsPoint,
  SmsDeliveryStatus,
} from '../types/emergency';

export function detectPlatform(): 'ios' | 'android' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

export function buildGoogleMapsLink(lat: number, lng: number): string {
  return `https://maps.google.com/?q=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function formatSmsTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function buildEmergencySmsBody(params: {
  senderName: string;
  category: EmergencyCategory;
  location: GpsPoint | null;
  timestampIso: string;
  batteryLevelPercent?: number | null;
  batteryWarningNote?: string;
}): string {
  const {senderName, category, location, timestampIso, batteryLevelPercent, batteryWarningNote} =
    params;

  const lines = [
    'SAFE EMERGENCY!',
    `${senderName.trim() || 'User'} needs help.`,
    `Emergency: ${category}.`,
  ];

  if (location) {
    const coords = `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`;
    lines.push(`Last GPS Location: ${coords} (±${Math.round(location.accuracyMeters)}m)`);
    lines.push(`Time: ${formatSmsTimestamp(timestampIso)}`);
    lines.push(`Map: ${buildGoogleMapsLink(location.latitude, location.longitude)}`);
  } else {
    lines.push('Last GPS Location: Unavailable (waiting for GPS fix)');
    lines.push(`Time: ${formatSmsTimestamp(timestampIso)}`);
  }

  if (typeof batteryLevelPercent === 'number' && batteryLevelPercent <= 20) {
    lines.push(
      `Battery: ${Math.round(batteryLevelPercent)}%${batteryWarningNote ? ` (${batteryWarningNote})` : ''}`,
    );
  }

  return lines.join('\n');
}

export function buildNativeSmsUri(recipients: string[], body: string): string {
  const cleaned = recipients.map((r) => r.replace(/[^\d+]/g, '')).filter(Boolean);
  const platform = detectPlatform();
  const encodedBody = encodeURIComponent(body);

  if (cleaned.length === 0) {
    return platform === 'ios' ? `sms:&body=${encodedBody}` : `sms:?body=${encodedBody}`;
  }

  const joined = cleaned.join(',');
  if (platform === 'ios') {
    // iOS Safari & Messages require '&body=' separator when addressing recipients
    return `sms:${joined}&body=${encodedBody}`;
  }
  return `sms:${joined}?body=${encodedBody}`;
}

export function getSmsTargets(contacts: EmergencyContact[]): EmergencyContact[] {
  return contacts.filter((c) => c.verified && c.notifyBySms && c.phone.trim().length > 0);
}

export function getSmsStatusLabel(status: SmsDeliveryStatus): string {
  switch (status) {
    case 'not_required':
      return 'Not required (Internet ON)';
    case 'composer_ready':
      return 'Ready — awaiting user send';
    case 'composer_opened_awaiting_user':
      return 'SMS app opened — unconfirmed';
    case 'sent_unconfirmed':
      return 'Marked sent (carrier unconfirmed)';
    case 'carrier_unavailable':
      return 'Blocked — no cellular network';
    case 'failed':
      return 'SMS launch failed';
  }
}

export function getSmsPlatformRestrictionNote(platform: 'ios' | 'android' | 'desktop'): string {
  if (platform === 'ios') {
    return 'iOS restricts silent background SMS. SAFE opens the pre-filled Messages composer so you can tap Send with one touch. Delivery confirmation is not exposed by iOS web/UIKit APIs.';
  }
  if (platform === 'android') {
    return 'On Android Web/PWA, SAFE launches the default SMS app with all pre-verified numbers and coordinates filled in. In the native Android build, SmsManager with SEND_SMS permission enables direct transmission with delivery PendingIntent receipts.';
  }
  return 'Desktop browsers cannot send cellular SMS directly. SAFE prepares the exact emergency message with Google Maps link so you can open a paired SMS app or copy it to any messaging fallback.';
}
