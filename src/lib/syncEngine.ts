import type {
  EmergencyContact,
  EmergencyEvent,
  GpsPoint,
  ServerStateSnapshot,
  SyncBatchRequest,
  SyncBatchResponse,
  TheftCommand,
} from '../types/emergency';

export async function probeServerHealth(timeoutMs = 3500): Promise<{
  reachable: boolean;
  serverTime: string | null;
  latencyMs: number | null;
}> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      return {reachable: false, serverTime: null, latencyMs: null};
    }
    const data = (await res.json()) as {ok?: boolean; serverTime?: string};
    return {
      reachable: Boolean(data.ok),
      serverTime: data.serverTime ?? new Date().toISOString(),
      latencyMs: Math.round(performance.now() - start),
    };
  } catch {
    return {reachable: false, serverTime: null, latencyMs: null};
  } finally {
    window.clearTimeout(timer);
  }
}

export async function uploadSyncBatch(params: {
  events: EmergencyEvent[];
  points: GpsPoint[];
  contacts: EmergencyContact[];
}): Promise<SyncBatchResponse> {
  const payload: SyncBatchRequest = {
    events: params.events,
    points: params.points,
    contacts: params.contacts,
    clientTimestamp: new Date().toISOString(),
  };

  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    throw new Error(`Sync failed with HTTP ${res.status}`);
  }

  return (await res.json()) as SyncBatchResponse;
}

export async function fetchServerEmergencies(): Promise<ServerStateSnapshot | null> {
  try {
    const res = await fetch('/api/emergencies', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerStateSnapshot;
  } catch {
    return null;
  }
}

export async function deleteServerEmergency(idempotencyKey: string): Promise<boolean> {
  try {
    const res = await fetch(`/api/emergencies/${encodeURIComponent(idempotencyKey)}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function dispatchTheftCommand(command: TheftCommand): Promise<{
  ok: boolean;
  command?: TheftCommand;
}> {
  try {
    const res = await fetch('/api/theft/command', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(command),
    });
    if (!res.ok) return {ok: false};
    const data = (await res.json()) as {ok?: boolean; command?: TheftCommand};
    return {ok: Boolean(data.ok), command: data.command};
  } catch {
    return {ok: false};
  }
}

export async function fetchTheftCommands(): Promise<TheftCommand[]> {
  try {
    const res = await fetch('/api/theft/commands', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {commands?: TheftCommand[]};
    return Array.isArray(data.commands) ? data.commands : [];
  } catch {
    return [];
  }
}
