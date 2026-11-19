import { ensureAuthenticatedSession, getSessionToken, sessionFailureMessage } from './session';
import { parseSavedPreferences, parseCustomRoutine, parseDiaryEntry, restoreDiaryEntry, type SavedSkinPreferences, type CustomRoutine, type DiaryEntry } from '../retention';
import { File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { readBrowserValue, removeBrowserValue, writeBrowserValue } from '../platformStorage';

const LOCAL_DIARY_KEY = 'skinsnap_diary_entries';
const LOCAL_CUSTOM_ROUTINE_KEY = 'skinsnap_custom_routine';
const LOCAL_ROUTINE_HISTORY_KEY = 'skinsnap_routine_history';

function localCustomRoutineFile(): File {
  return new File(Paths.document, LOCAL_CUSTOM_ROUTINE_KEY + '.json');
}

async function readLocalCustomRoutine(): Promise<CustomRoutine | null> {
  const raw = Platform.OS === 'web'
    ? readBrowserValue(LOCAL_CUSTOM_ROUTINE_KEY)
    : localCustomRoutineFile().exists ? await localCustomRoutineFile().text() : null;
  if (!raw) return null;
  return parseCustomRoutine(JSON.parse(raw));
}

async function writeLocalCustomRoutine(value: CustomRoutine): Promise<void> {
  const raw = JSON.stringify(parseCustomRoutine(value));
  if (Platform.OS === 'web') {
    writeBrowserValue(LOCAL_CUSTOM_ROUTINE_KEY, raw);
    return;
  }
  const file = localCustomRoutineFile();
  if (!file.exists) file.create({ intermediates: true });
  await file.write(raw, { encoding: 'utf8' });
}

async function deleteLocalCustomRoutine(): Promise<void> {
  if (Platform.OS === 'web') {
    removeBrowserValue(LOCAL_CUSTOM_ROUTINE_KEY);
    return;
  }
  const file = localCustomRoutineFile();
  if (file.exists) file.delete();
}

function localDiaryFile(): File {
  return new File(Paths.document, LOCAL_DIARY_KEY + '.json');
}

async function readLocalDiary(): Promise<DiaryEntry[]> {
  const raw = Platform.OS === 'web'
    ? readBrowserValue(LOCAL_DIARY_KEY)
    : localDiaryFile().exists ? await localDiaryFile().text() : null;
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error('Your on-device diary data could not be read safely.');
  return parsed.map(item => restoreDiaryEntry(item).entry);
}

async function writeLocalDiary(entries: DiaryEntry[]): Promise<void> {
  const raw = JSON.stringify(entries);
  if (Platform.OS === 'web') {
    writeBrowserValue(LOCAL_DIARY_KEY, raw);
    return;
  }
  const file = localDiaryFile();
  if (!file.exists) file.create({ intermediates: true });
  await file.write(raw, { encoding: 'utf8' });
}

async function request(path: string, method = 'GET', body?: unknown): Promise<unknown> {
  const session = await ensureAuthenticatedSession();
  if (!session.valid) throw new Error(sessionFailureMessage(session));
  const token = await getSessionToken();
  const base = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
  if (!token || !base?.startsWith('https://')) throw new Error('Your secure account could not be verified.');
  let response: Response;
  try {
    response = await fetch(`${base}/v1/${path}`, { method, signal: AbortSignal.timeout(20000), headers: {
      Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  } catch { throw new Error('Connection unavailable. Changes are not confirmed saved. Keep this screen open and retry.'); }
  if (response.status === 401) throw new Error('Your session expired. Please reconnect or sign in.');
  if (response.status === 503) {
    const payload: unknown = await response.json().catch(() => null);
    const code = payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>).error
      : undefined;
    if (code === 'retention-not-enabled') {
      throw new Error('Diary and saved preferences are not enabled on the service yet. Your existing analysis still works. Your changes were not saved.');
    }
    if (code === 'database-unavailable') {
      throw new Error('The secure data service could not complete this request. Your changes were not confirmed saved. Please retry.');
    }
    if (code === 'database-schema-not-ready') {
      throw new Error('The secure data service is missing a required database update. Your changes were not saved. Please try again later.');
    }
    throw new Error('The service is temporarily unavailable. Your changes were not confirmed saved. Please retry.');
  }
  if (response.status === 404) throw new Error('This app feature is not available on the current server version. Your changes were not saved.');
  if (!response.ok) throw new Error('The change could not be confirmed. Check your input and retry.');
  return response.json();
}
function data(v: unknown): unknown { return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>).data : undefined; }
export async function loadSkinPreferences(): Promise<SavedSkinPreferences | null> {
  const v = data(await request('preferences')); return v == null ? null : parseSavedPreferences(v);
}
export async function saveSkinPreferences(value: SavedSkinPreferences): Promise<void> { await request('preferences', 'PUT', parseSavedPreferences(value)); }
export async function resetSkinPreferences(): Promise<void> { await request('preferences', 'DELETE'); }
export async function loadCustomRoutine(): Promise<CustomRoutine | null> {
  return readLocalCustomRoutine();
}
export async function saveCustomRoutine(value: CustomRoutine): Promise<void> {
  const routine = parseCustomRoutine(value);
  const previous = await readLocalCustomRoutine();
  if (previous && JSON.stringify(previous) !== JSON.stringify(routine)) {
    const historyFile = new File(Paths.document, LOCAL_ROUTINE_HISTORY_KEY + '.json');
    const rawHistory = Platform.OS === 'web'
      ? readBrowserValue(LOCAL_ROUTINE_HISTORY_KEY)
      : historyFile.exists ? await historyFile.text() : null;
    let history: CustomRoutine[] = [];
    if (rawHistory) {
      try {
        const parsed: unknown = JSON.parse(rawHistory);
        if (Array.isArray(parsed)) {
          history = parsed.filter((item): item is CustomRoutine => {
            try { parseCustomRoutine(item); return true; } catch { return false; }
          }).slice(0, 19);
        }
      } catch {}
    }
    history.unshift(previous);
    const historyRaw = JSON.stringify(history);
    if (Platform.OS === 'web') writeBrowserValue(LOCAL_ROUTINE_HISTORY_KEY, historyRaw);
    else {
      if (!historyFile.exists) historyFile.create({ intermediates: true });
      await historyFile.write(historyRaw, { encoding: 'utf8' });
    }
  }
  await writeLocalCustomRoutine(routine);
}
export async function deleteCustomRoutine(): Promise<void> {
  await deleteLocalCustomRoutine();
}
export async function loadDiary(): Promise<{ entries: DiaryEntry[]; recovered: number; skipped: number }> {
  return { entries: await readLocalDiary(), recovered: 0, skipped: 0 };
}
export async function saveDiary(value: DiaryEntry): Promise<void> {
  const entry = parseDiaryEntry(value);
  const entries = (await readLocalDiary()).filter(item => item.date !== entry.date);
  await writeLocalDiary([...entries, entry]);
}
export async function deleteDiary(date: string): Promise<void> {
  await writeLocalDiary((await readLocalDiary()).filter(item => item.date !== date));
}
export async function loadDiaryEntry(date: string): Promise<DiaryEntry | null> {
  const entries = await readLocalDiary();
  return entries.find(entry => entry.date === date) ?? null;
}
