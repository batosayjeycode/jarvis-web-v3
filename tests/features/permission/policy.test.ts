// General Config > Permission > Password Policy Config: the rules' wording and limits, and the tab through the
// real app (load on open, edit dialog, legacy links).
import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import type { InternalAxiosRequestConfig } from 'axios';
import { start, type StartOptions } from '../../helpers/app-harness';
import { must } from '../../helpers/must';
import { sessionNamed } from '../../fixtures/sessions';
import { meaningOf, policyCellText, ruleOf, valueProblem } from '@/features/permission/model/password-policy';

enableAutoUnmount(afterEach);

describe('Password policy model', () => {
  it('each key has a plain name and a sentence for its value', () => {
    expect(ruleOf('characters').label).toBe('Minimum length');
    expect(meaningOf('characters', '8')).toBe('Passwords need at least 8 characters.');
    expect(meaningOf('uppercase', '1')).toBe('Passwords need at least 1 uppercase letter (A–Z).');
    expect(meaningOf('numeric', '0')).toBe('Numbers are not required.');
    expect(meaningOf('password_expiry_days', '90')).toBe(
      'Users must change their password when it is more than 90 days old.',
    );
    // jarvis-api: 0 blocks every previous password (users.js `> 0 ? n : 'All'`).
    expect(meaningOf('last_password_not_allowed', '0')).toBe('No previous password can be used again.');
    expect(meaningOf('last_password_not_allowed', '3')).toBe('The last 3 passwords cannot be used again.');
    expect(meaningOf('characters', 'abc')).toBe('');
    // An unknown key keeps legacy's title case and needs no sentence.
    expect(ruleOf('max_login_attempts').label).toBe('Max Login Attempts');
    expect(policyCellText({ id: '9', key: 'max_login_attempts', value: '5' }, 'meaning')).toBe('');
  });

  it('a value must be a whole number, at least 1 for the length and the expiry', () => {
    expect(valueProblem('characters', '')).toBe('Enter a value for Minimum length.');
    expect(valueProblem('characters', '8.5')).toBe('Use a whole number (0, 1, 2 …).');
    expect(valueProblem('characters', '-1')).toBe('Use a whole number (0, 1, 2 …).');
    expect(valueProblem('characters', '0')).toBe('Minimum length must be at least 1.');
    expect(valueProblem('password_expiry_days', '0')).toBe('Password expiry must be at least 1.');
    expect(valueProblem('special', '0')).toBeNull();
    expect(valueProblem('last_password_not_allowed', ' 5 ')).toBeNull();
    expect(valueProblem('characters', '10000')).toBe('Use a number up to 9,999.');
  });
});

// ---- The tab through the real app ----

const PATH = '/general-config/permission?section=password-policy-config';
const POLICY = 'general-config.password-policy-configuration';
const ROWS = [
  { id: 1, key: 'password_expiry_days', value: '90' },
  { id: 2, key: 'characters', value: '8' },
  { id: 3, key: 'lowercase', value: '1' },
  { id: 4, key: 'last_password_not_allowed', value: '0' },
];

function sessionWith(actions: Record<string, string>): object {
  const admin = sessionNamed('admin') as unknown as { role_permission: Record<string, unknown> };
  const rest = Object.fromEntries(
    Object.entries(admin.role_permission).filter(([k]) => !k.startsWith('general-config.')),
  );
  return { ...admin, role_permission: { ...rest, [POLICY]: actions }, country_code: [{ code: 'id' }] };
}

async function open(path: string, opts: { actions?: Record<string, string>; fail?: StartOptions['fail'] } = {}) {
  const app = await start(path, {
    storedUser: { id: 1, token: 't' },
    meSession: sessionWith(opts.actions ?? { read: '1', update: '1' }),
    respond: (c: InternalAxiosRequestConfig) => {
      if (c.url === '/v2/check-permission') return { success: true };
      if (c.url === '/password-policy-configs' && c.method === 'get') return { success: true, data: { data: ROWS } };
      if (c.url?.startsWith('/password-policy-configs/') && c.method === 'put') {
        const body = JSON.parse(String(c.data)) as { key: string; value: string };
        const id = Number(c.url.split('/').pop());
        return { success: true, data: { id, key: body.key, value: body.value } };
      }
      return undefined;
    },
    ...(opts.fail ? { fail: opts.fail } : {}),
  });
  await settle();
  const calls = (url: string, method = 'get') => app.requests.filter((r) => r.url === url && r.method === method);
  return { ...app, calls };
}

const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) await flushPromises();
}
const dialog = (): HTMLElement => must(document.body.querySelector<HTMLElement>('[role="dialog"]'), 'dialog');
const dialogButton = (label: string): HTMLButtonElement =>
  must(
    [...dialog().querySelectorAll<HTMLButtonElement>('button')].find((b) => text(b) === label),
    label,
  );
async function type(value: string): Promise<void> {
  const input = must(dialog().querySelector<HTMLInputElement>('input'), 'input');
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
  await settle();
}

describe('Password Policy Config tab', () => {
  it('opens in v3 and lists every rule on opening, with what its value means', async () => {
    const { wrapper, calls } = await open(PATH);
    expect(calls('/password-policy-configs')).toHaveLength(1);
    const rows = wrapper.findAll('tbody tr').map((r) => text(r.element));
    expect(rows).toHaveLength(4);
    expect(rows[0]).toContain('Password expiry');
    expect(rows[0]).toContain('password_expiry_days');
    expect(rows[0]).toContain('Users must change their password when it is more than 90 days old.');
    expect(rows[3]).toContain('No previous password can be used again.');
    expect(wrapper.findAll('thead th').map((h) => text(h.element))).toEqual([
      'Rule',
      'Value',
      'What it means',
      'Action',
    ]);
  });

  it('read-only access shows no Edit', async () => {
    const { wrapper } = await open(PATH, { actions: { read: '1' } });
    expect(wrapper.findAll('thead th').map((h) => text(h.element))).not.toContain('Action');
    expect(wrapper.find('button[aria-label^="Edit"]').exists()).toBe(false);
  });

  it('Edit saves the new value with its key, updates the row without reloading, and says so', async () => {
    const { wrapper, calls, session } = await open(PATH);
    await wrapper.find('button[aria-label="Edit Minimum length"]').trigger('click');
    await settle();
    expect(text(dialog().querySelector('h2'))).toBe('Edit Minimum length');
    expect(text(dialog())).toContain('Now: 8 · Passwords need at least 8 characters.');
    await type('12');
    expect(text(dialog())).toContain('Passwords need at least 12 characters.');
    dialogButton('Save').click();
    await settle();
    const put = calls('/password-policy-configs/2', 'put');
    expect(put).toHaveLength(1);
    expect(JSON.parse(String(must(put[0]).data))).toMatchObject({ key: 'characters', value: '12' });
    expect(calls('/password-policy-configs')).toHaveLength(1);
    expect(text(must(wrapper.findAll('tbody tr')[1]).element)).toContain('Passwords need at least 12 characters.');
    expect(session.toasts.map((t) => t.message)).toContain('Minimum length saved.');
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it('an invalid value is explained and cannot be saved', async () => {
    const { wrapper, calls } = await open(PATH);
    await wrapper.find('button[aria-label="Edit Password expiry"]').trigger('click');
    await settle();
    await type('0');
    expect(text(dialog())).toContain('Password expiry must be at least 1.');
    expect(dialogButton('Save').disabled).toBe(true);
    await type('1.5');
    expect(text(dialog())).toContain('Use a whole number');
    expect(calls('/password-policy-configs/1', 'put')).toHaveLength(0);
  });

  it('a failed save keeps the dialog open and says so', async () => {
    const { wrapper, session } = await open(PATH, {
      fail: (c) => (c.method === 'put' ? 500 : undefined),
    });
    await wrapper.find('button[aria-label="Edit Lowercase letters"]').trigger('click');
    await settle();
    await type('2');
    dialogButton('Save').click();
    await settle();
    expect(session.toasts.map((t) => t.message)).toContain('Lowercase letters could not be saved. Please try again.');
    expect(document.body.querySelector('#policy-edit-form')).not.toBeNull();
  });

  it('the legacy page and its edit link open this tab (the edit link with that rule open)', async () => {
    const list = await open('/general-config/password-policy-configuration');
    expect(list.router.currentRoute.value.query).toMatchObject({ section: 'password-policy-config' });
    expect(list.wrapper.findAll('tbody tr')).toHaveLength(4);
    list.wrapper.unmount();

    const edit = await open('/general-config/password-policy-configuration/update?id_password_policy_configuration=2');
    expect(edit.router.currentRoute.value.path).toBe('/general-config/permission');
    expect(text(dialog().querySelector('h2'))).toBe('Edit Minimum length');
    // The id leaves the URL so a reload does not open it again.
    expect(edit.router.currentRoute.value.query).not.toHaveProperty('id_password_policy_configuration');
    expect(edit.router.currentRoute.value.query).toMatchObject({ section: 'password-policy-config' });
  });
});
