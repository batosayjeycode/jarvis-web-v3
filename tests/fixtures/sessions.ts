import fixture from './legacy/sessions.json';
import type { Session } from '@/platform/auth';

export const SESSIONS = fixture.sessions as unknown as Record<string, Session>;
export const SESSION_NAMES = Object.keys(SESSIONS);
export const sessionNamed = (name: string): Session => {
  const s = SESSIONS[name];
  if (!s) throw new Error(`unknown fixture session ${name}`);
  return s;
};
