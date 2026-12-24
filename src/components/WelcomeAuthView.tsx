import {ArrowLeft, CheckCircle2, LogIn, UserCheck, Users} from 'lucide-react';
import {useState} from 'react';
import {safeApi, setSavedSessionUid} from '../lib/apiClient.ts';
import {signInWithGoogle} from '../lib/firebase.ts';
import type {SafeFamily, SafeProfile} from '../types/safecity.ts';

interface WelcomeAuthViewProps {
  onConnected: (profile: SafeProfile, family: SafeFamily | null) => void;
}

export function WelcomeAuthView({onConnected}: WelcomeAuthViewProps) {
  const [mode, setMode] = useState<'pick' | 'parent' | 'child'>('pick');
  const [name, setName] = useState('');
  const [familyCode, setFamilyCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleParentStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError('');
    setLoading(true);
    try {
      const res = await safeApi.registerParent(name.trim());
      setSavedSessionUid(res.profile.uid);
      onConnected(res.profile, res.family);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start.');
    } finally {
      setLoading(false);
    }
  };

  const handleChildJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !familyCode.trim()) return;
    setError('');
    setLoading(true);
    try {
      const res = await safeApi.registerChild(name.trim(), familyCode.trim().toUpperCase());
      setSavedSessionUid(res.profile.uid);
      onConnected(res.profile, res.family);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Wrong Family Code.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setLoading(true);
    try {
      setSavedSessionUid(null);
      await signInWithGoogle();
      const me = await safeApi.getMe();
      if (me.profile) {
        onConnected(me.profile, me.family);
      } else {
        setMode('parent');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In cancelled.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F2F7F4] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#D4E6DC] p-7 shadow-sm space-y-6">
        {/* Clean Brand Header */}
        <div className="text-center space-y-2">
          <img
            src="/assets/aistudio/Karachi_Safe_App_Icon_8fced072.png"
            alt="Karachi SAFE"
            className="mx-auto h-16 w-16 rounded-2xl object-contain bg-[#EBFBF3] p-1 shadow-xs"
          />
          <h1 className="text-2xl font-extrabold text-[#0B3D2E]">Karachi SAFE</h1>
          <p className="text-sm text-[#546B60]">
            Simple Family Alarm, Camera &amp; Phone Safety
          </p>
        </div>

        {error && (
          <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-medium text-[#B91C1C] text-center">
            {error}
          </div>
        )}

        {mode === 'pick' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('parent');
              }}
              className="w-full min-h-[76px] rounded-2xl bg-[#16A36A] hover:bg-[#128958] text-white px-5 flex items-center gap-4 text-left transition cursor-pointer shadow-xs"
            >
              <div className="h-12 w-12 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <div className="text-lg font-extrabold">Parent</div>
                <div className="text-xs text-white/90">Create code &amp; connect children</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('child');
              }}
              className="w-full min-h-[76px] rounded-2xl bg-[#EBFBF3] hover:bg-[#D5F6E5] border-2 border-[#16A36A] text-[#0B3D2E] px-5 flex items-center gap-4 text-left transition cursor-pointer"
            >
              <div className="h-12 w-12 rounded-xl bg-[#16A36A]/15 flex items-center justify-center shrink-0">
                <UserCheck className="h-6 w-6 text-[#16A36A]" />
              </div>
              <div>
                <div className="text-lg font-extrabold">Child</div>
                <div className="text-xs text-[#3B5E4C]">Enter Parent Code to connect</div>
              </div>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleGoogle}
              className="w-full min-h-[50px] rounded-2xl border border-[#CBDED4] hover:bg-[#F5F7F6] text-sm font-bold text-[#17221D] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <LogIn className="h-4 w-4 text-[#16A36A]" />
              Sign In with Google
            </button>
          </div>
        )}

        {mode === 'parent' && (
          <form onSubmit={handleParentStart} className="space-y-4">
            <button
              type="button"
              onClick={() => setMode('pick')}
              className="inline-flex items-center gap-1 text-sm font-bold text-[#16A36A] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <div>
              <h2 className="text-xl font-extrabold text-[#0B3D2E]">Parent Setup</h2>
              <p className="text-xs text-[#546B60] mt-0.5">
                Sirf apna naam likhein — aapko Family Code mil jayega.
              </p>
            </div>
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your Name"
              className="w-full rounded-2xl border border-[#CBDED4] px-4 py-3.5 text-base font-medium focus:border-[#16A36A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[54px] rounded-2xl bg-[#16A36A] hover:bg-[#128958] text-white font-extrabold text-base cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Creating...' : 'Get Family Code'}
            </button>
          </form>
        )}

        {mode === 'child' && (
          <form onSubmit={handleChildJoin} className="space-y-4">
            <button
              type="button"
              onClick={() => setMode('pick')}
              className="inline-flex items-center gap-1 text-sm font-bold text-[#16A36A] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <div>
              <h2 className="text-xl font-extrabold text-[#0B3D2E]">Child Connect</h2>
              <p className="text-xs text-[#546B60] mt-0.5">
                Apna naam aur Parent ka Family Code dalein.
              </p>
            </div>
            <input
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your Name"
              className="w-full rounded-2xl border border-[#CBDED4] px-4 py-3.5 text-base font-medium focus:border-[#16A36A] focus:outline-none"
            />
            <input
              required
              value={familyCode}
              onChange={(e) => setFamilyCode(e.target.value.toUpperCase())}
              placeholder="Family Code (e.g. SAFE-4829)"
              className="w-full rounded-2xl border border-[#CBDED4] px-4 py-3.5 text-base font-mono-tabular font-bold uppercase tracking-wider focus:border-[#16A36A] focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[54px] rounded-2xl bg-[#16A36A] hover:bg-[#128958] text-white font-extrabold text-base inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="h-5 w-5" />
              {loading ? 'Connecting...' : 'Connect to Family'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
