import React, {useState} from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Phone,
  Plus,
  Smartphone,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  KARACHI_HELPLINES,
  type EmergencyContact,
  type UserProfile,
} from '../types/emergency';
import {createClientId} from '../lib/formatters';

interface ContactsSetupViewProps {
  profile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  contacts: EmergencyContact[];
  onUpdateContacts: (contacts: EmergencyContact[]) => void;
}

const ANDROID_SNIPPET = `// Android Native Bridge (Kotlin)
// Permissions: ACCESS_FINE_LOCATION, ACCESS_BACKGROUND_LOCATION,
//              FOREGROUND_SERVICE_LOCATION, SEND_SMS
class SafeOfflineEmergencyService : LifecycleService() {
  fun sendEmergencySms(numbers: List<String>, message: String) {
    val sms = getSystemService(SmsManager::class.java)
    numbers.forEach { phone ->
      val sentIntent = PendingIntent.getBroadcast(
        this, phone.hashCode(), Intent("SAFE_SMS_SENT"),
        PendingIntent.FLAG_IMMUTABLE
      )
      val deliveredIntent = PendingIntent.getBroadcast(
        this, phone.hashCode() + 1, Intent("SAFE_SMS_DELIVERED"),
        PendingIntent.FLAG_IMMUTABLE
      )
      sms.sendMultipartTextMessage(
        phone, null, sms.divideMessage(message),
        arrayListOf(sentIntent), arrayListOf(deliveredIntent)
      )
    }
  }
  // Storage: SQLCipher + Android Keystore EncryptedSharedPreferences
  // Recovery: WorkManager NetworkType.CONNECTED + idempotencyKey header
}`;

const IOS_SNIPPET = `// iOS Native Bridge (Swift)
// Info.plist: NSLocationWhenInUseUsageDescription,
//             NSLocationAlwaysAndWhenInUseUsageDescription, UIBackgroundModes: [location]
final class SafeOfflineController: NSObject, MFMessageComposeViewControllerDelegate {
  // iOS prohibits silent background SMS. Always present the authorized composer.
  func presentEmergencySms(recipients: [String], body: String, from vc: UIViewController) {
    guard MFMessageComposeViewController.canSendText() else { return }
    let composer = MFMessageComposeViewController()
    composer.recipients = recipients
    composer.body = body
    composer.messageComposeDelegate = self
    vc.present(composer, animated: true)
  }
  func messageComposeViewController(_ controller: MFMessageComposeViewController,
                                    didFinishWith result: MessageComposeResult) {
    // result == .sent indicates handoff to carrier, NOT confirmed delivery.
    controller.dismiss(animated: true)
  }
  // Storage: Keychain Services + SQLCipher encrypted CoreData/SQLite
  // Recovery: NWPathMonitor + BGProcessingTask with idempotencyKey deduplication
}`;

export const ContactsSetupView: React.FC<ContactsSetupViewProps> = ({
  profile,
  onUpdateProfile,
  contacts,
  onUpdateContacts,
}) => {
  const [newName, setNewName] = useState('');
  const [newRelation, setNewRelation] = useState('Family');
  const [newPhone, setNewPhone] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [platformTab, setPlatformTab] = useState<'android' | 'ios'>('android');
  const [copiedCode, setCopiedCode] = useState(false);

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = newPhone.replace(/[^\d+]/g, '');
    if (!newName.trim() || cleanedPhone.length < 7) {
      setFormError('Enter a contact name and a valid phone number (with country code, e.g. +923001234567).');
      return;
    }
    const created: EmergencyContact = {
      id: createClientId('contact'),
      name: newName.trim(),
      relationship: newRelation.trim() || 'Family',
      phone: cleanedPhone,
      verified: true,
      isPrimary: contacts.length === 0,
      notifyBySms: true,
    };
    onUpdateContacts([...contacts, created]);
    setNewName('');
    setNewPhone('');
    setFormError(null);
  };

  const toggleField = (id: string, field: 'verified' | 'notifyBySms') => {
    onUpdateContacts(
      contacts.map((c) => (c.id === id ? {...c, [field]: !c[field]} : c)),
    );
  };

  const setPrimary = (id: string) => {
    onUpdateContacts(
      contacts.map((c) => ({...c, isPrimary: c.id === id})),
    );
  };

  const removeContact = (id: string) => {
    onUpdateContacts(contacts.filter((c) => c.id !== id));
  };

  const handleCopyCode = async () => {
    const code = platformTab === 'android' ? ANDROID_SNIPPET : IOS_SNIPPET;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#DDE2DD] pb-5">
        <div className="text-xs text-[#4B554D]">
          {contacts.filter((c) => c.verified && c.notifyBySms).length} pre-verified SMS recipients · Stored encrypted on device
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#111812] sm:text-3xl [text-wrap:balance]">
          Emergency Contacts & Platform Setup
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-[#4B554D]">
          Manage your sender name for SOS messages, verify emergency contacts, review Karachi helplines, and inspect native Android & iOS integration code.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Sender Profile + Add Contact */}
        <section className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-[#DDE2DD] bg-white p-6">
            <h2 className="text-base font-bold text-[#111812]">Sender Profile</h2>
            <p className="mt-1 text-xs text-[#4B554D]">
              Used verbatim in offline SMS messages (for example: &ldquo;{profile.fullName || 'Ali'} needs help.&rdquo;).
            </p>
            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="sender-name" className="block text-xs font-semibold text-[#364038]">
                  Full name
                </label>
                <input
                  id="sender-name"
                  type="text"
                  value={profile.fullName}
                  onChange={(e) => onUpdateProfile({...profile, fullName: e.target.value})}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-[#C8D1C9] bg-white px-3 text-sm text-[#111812] focus:border-[#15803D] focus:outline-none"
                  placeholder="Ali Ahmed"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sender-city" className="block text-xs font-semibold text-[#364038]">
                    City
                  </label>
                  <input
                    id="sender-city"
                    type="text"
                    value={profile.city}
                    onChange={(e) => onUpdateProfile({...profile, city: e.target.value})}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#C8D1C9] bg-white px-3 text-sm text-[#111812] focus:border-[#15803D] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="sender-blood" className="block text-xs font-semibold text-[#364038]">
                    Blood group
                  </label>
                  <input
                    id="sender-blood"
                    type="text"
                    value={profile.bloodGroup ?? ''}
                    onChange={(e) => onUpdateProfile({...profile, bloodGroup: e.target.value})}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#C8D1C9] bg-white px-3 text-sm text-[#111812] focus:border-[#15803D] focus:outline-none"
                    placeholder="O+"
                  />
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={handleAddContact} className="rounded-2xl border border-[#DDE2DD] bg-white p-6">
            <h2 className="text-base font-bold text-[#111812]">Add Verified Contact</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold text-[#364038]">
                  Contact name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-[#C8D1C9] bg-white px-3 text-sm text-[#111812] focus:border-[#15803D] focus:outline-none"
                  placeholder="Bilal Khan (Brother)"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-rel" className="block text-xs font-semibold text-[#364038]">
                    Relationship
                  </label>
                  <input
                    id="contact-rel"
                    type="text"
                    value={newRelation}
                    onChange={(e) => setNewRelation(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#C8D1C9] bg-white px-3 text-sm text-[#111812] focus:border-[#15803D] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-phone" className="block text-xs font-semibold text-[#364038]">
                    Mobile number
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-[#C8D1C9] bg-white px-3 font-mono-tabular text-sm text-[#111812] focus:border-[#15803D] focus:outline-none"
                    placeholder="+923001234567"
                  />
                </div>
              </div>
              {formError && <p className="text-xs text-[#B91C1C]">{formError}</p>}
              <button
                type="submit"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#166534] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Save & verify contact
              </button>
            </div>
          </form>
        </section>

        {/* Right Column: Contacts List + Helplines */}
        <section className="space-y-6 lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-[#DDE2DD] bg-white">
            <div className="flex items-center justify-between border-b border-[#EAEFEA] px-6 py-4">
              <h2 className="text-base font-bold text-[#111812]">
                Pre-Verified Emergency Contacts
              </h2>
              <UserCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            </div>

            {contacts.length === 0 ? (
              <p className="px-6 py-10 text-center text-xs text-[#4B554D]">
                No emergency contacts saved. Add at least one parent or guardian so SMS SOS can pre-fill their number offline.
              </p>
            ) : (
              <ul className="divide-y divide-[#EAEFEA]">
                {contacts.map((c) => (
                  <li key={c.id} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#111812]">{c.name}</span>
                        {c.isPrimary && (
                          <span className="text-xs font-semibold text-[#15803D]">Primary</span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#4B554D]">
                        <span>{c.relationship}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">{c.phone}</span>
                        <span aria-hidden="true">·</span>
                        <span>{c.verified ? 'Verified' : 'Unverified'}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleField(c.id, 'notifyBySms')}
                        className={`min-h-[34px] rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                          c.notifyBySms
                            ? 'border-[#15803D] bg-[#F1F9F3] text-[#14532D]'
                            : 'border-[#C8D1C9] bg-white text-[#556057]'
                        }`}
                      >
                        SMS: {c.notifyBySms ? 'On' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleField(c.id, 'verified')}
                        className={`min-h-[34px] rounded-md border px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                          c.verified
                            ? 'border-[#C8D1C9] bg-white text-[#111812]'
                            : 'border-[#EAD4A5] bg-[#FEF9EC] text-[#92400E]'
                        }`}
                      >
                        {c.verified ? 'Verified' : 'Mark verified'}
                      </button>
                      {!c.isPrimary && (
                        <button
                          type="button"
                          onClick={() => setPrimary(c.id)}
                          className="min-h-[34px] px-2 text-xs font-semibold text-[#4B554D] hover:text-[#111812] cursor-pointer whitespace-nowrap"
                        >
                          Make primary
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => removeContact(c.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#556057] hover:bg-[#FEE2E2] hover:text-[#B91C1C] cursor-pointer"
                        aria-label={`Remove ${c.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Native Helplines */}
          <div className="rounded-2xl border border-[#DDE2DD] bg-white p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#111812]">Karachi Emergency Helplines</h2>
              <Phone className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
            </div>
            <div className="mt-4 divide-y divide-[#EAEFEA]">
              {KARACHI_HELPLINES.map((h) => (
                <div key={h.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <div className="text-sm font-semibold text-[#111812]">{h.label}</div>
                    <div className="text-xs text-[#556057]">{h.description}</div>
                  </div>
                  <a
                    href={`tel:${h.number}`}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6B8B8] bg-[#FEF2F2] px-3 py-1.5 font-mono-tabular text-xs font-bold text-[#B91C1C] hover:bg-[#FDE8E8] whitespace-nowrap shrink-0"
                  >
                    Call {h.number}
                  </a>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Android & iOS Platform-Specific Implementation Contracts */}
      <div className="rounded-2xl border border-[#DDE2DD] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#111812]">
                Android & iOS Native Implementation Contracts
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#4B554D]">
              This web PWA enforces real AES-GCM encrypted IndexedDB, Geolocation API, Battery API, Wake Lock, and platform-specific SMS/Dialer URIs. Use these native bridges when packaging for Google Play or App Store.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg bg-[#E9EDE9] p-1">
              <button
                type="button"
                onClick={() => setPlatformTab('android')}
                className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  platformTab === 'android'
                    ? 'bg-white text-[#111812] shadow-sm'
                    : 'text-[#4B554D] hover:text-[#111812]'
                }`}
              >
                Android (Kotlin)
              </button>
              <button
                type="button"
                onClick={() => setPlatformTab('ios')}
                className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  platformTab === 'ios'
                    ? 'bg-white text-[#111812] shadow-sm'
                    : 'text-[#4B554D] hover:text-[#111812]'
                }`}
              >
                iOS (Swift)
              </button>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#C8D1C9] bg-white px-3 py-1.5 text-xs font-semibold text-[#111812] hover:bg-[#F2F4F2] cursor-pointer whitespace-nowrap"
            >
              {copiedCode ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>

        <pre className="mt-4 overflow-x-auto rounded-xl bg-[#111812] p-4 font-mono-tabular text-xs leading-relaxed text-[#E4ECE5]">
          {platformTab === 'android' ? ANDROID_SNIPPET : IOS_SNIPPET}
        </pre>

        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[#EAEFEA] pt-4 text-xs text-[#4B554D] md:grid-cols-2">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" aria-hidden="true" />
            <span>
              <strong>Android:</strong> Supports Foreground Service GPS, runtime <code className="font-mono-tabular">SEND_SMS</code> with delivery <code className="font-mono-tabular">PendingIntent</code>, and <code className="font-mono-tabular">WorkManager</code> recovery sync.
            </span>
          </div>
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#15803D]" aria-hidden="true" />
            <span>
              <strong>iOS:</strong> Uses <code className="font-mono-tabular">CoreLocation</code> background mode, authorized <code className="font-mono-tabular">MFMessageComposeViewController</code> (no silent background SMS allowed by Apple), and <code className="font-mono-tabular">NWPathMonitor</code> sync recovery.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
