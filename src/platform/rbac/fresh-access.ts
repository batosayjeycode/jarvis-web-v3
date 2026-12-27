// A fresh server-side permission check before a sensitive action such as an export (legacy
// util/check-fresh-access.js): never cached, and any failure counts as "not allowed".
import type { HttpClient } from '@/platform/http';

export async function checkFreshAccess(http: HttpClient, roleKey: string, action = 'export-data'): Promise<boolean> {
  try {
    const response = await http.get<{ success?: unknown }>('/v2/check-permission', {
      params: { permission: roleKey, action },
    });
    return response.data.success === true;
  } catch {
    return false;
  }
}
