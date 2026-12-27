import fixture from '../../fixtures/legacy/http.interceptor.json';
import { decode } from '../../fixtures/decode';
import {
  MAX_TIMEOUT,
  MAX_TIMEOUT_CSV,
  QUERY_RETRY_ACTION,
  applyRequestRules,
  classifyError,
  isRouteBound,
  type ErrorShape,
  type RequestShape,
} from '@/platform/http';

const ctx = {
  token: fixture.requestContext.token,
  activeCountry: fixture.requestContext.activeCountry,
  href: 'https://jarvis.example.test/current?section=s',
};

class FormDataLike {
  field = 'v';
}

type RequestCase = { case: string; input: RequestShape; output: Record<string, unknown>; cancelable: boolean };
const requestCases = (decode(fixture.request) as (RequestCase | { case: string; headers: object })[]).filter(
  (c): c is RequestCase => 'input' in c,
);

describe('request rules match the legacy interceptor (http.interceptor.json)', () => {
  it('constants', () => {
    expect({ MAX_TIMEOUT, MAX_TIMEOUT_CSV, QUERY_RETRY_ACTION }).toEqual({
      MAX_TIMEOUT: fixture.constants.MAX_TIMEOUT,
      MAX_TIMEOUT_CSV: fixture.constants.MAX_TIMEOUT_CSV,
      QUERY_RETRY_ACTION: fixture.constants.QUERY_RETRY_ACTION,
    });
  });

  it.each(requestCases.map((c) => [c.case, c] as const))('%s', (_name, c) => {
    const nonPlain = c.case === 'PATCH non-plain body';
    const input = nonPlain ? { ...c.input, data: new FormDataLike() } : c.input;
    const out = applyRequestRules(input, ctx);
    const { data: expectedData, ...expected } = c.output;
    const { data, ...actual } = out;
    expect(actual).toEqual(expected);
    if (nonPlain)
      expect(data).toBe(input.data); // untouched: same instance, no country_code
    else expect(data).toStrictEqual(expectedData);
    expect(isRouteBound(input)).toBe(c.cancelable);
  });

  it('GET without token sends no Authorization header', () => {
    const last = fixture.request.at(-1) as { headers: object };
    expect(
      applyRequestRules<RequestShape>({ method: 'get', url: 'https://api.jarvis.test/v2/x' }, { ...ctx, token: null })
        .headers,
    ).toEqual(last.headers);
  });

  it('does not mutate the caller config', () => {
    const input = { method: 'post', url: 'https://api.jarvis.test/v2/x', data: { a: 1 }, params: { p: 1 } };
    const copy = structuredClone(input);
    applyRequestRules(input, ctx);
    expect(input).toEqual(copy);
  });
});

// Inputs mirror the harness (legacy-harness/capture.mjs, responseError cases); outputs are the fixture.
const errorInputs: Record<string, { error: ErrorShape; offline?: boolean }> = {
  '401': {
    error: {
      message: 'Request failed with status code 401',
      response: { status: 401, config: { url: 'https://api.jarvis.test/v2/x' }, data: {} },
    },
  },
  '403 with data.message': {
    error: {
      message: 'x',
      response: {
        status: 403,
        config: { url: 'https://api.jarvis.test/v2/x' },
        data: { message: 'Forbidden for you' },
      },
    },
  },
  '404 with data.data.message': {
    error: {
      message: 'x',
      response: {
        status: 404,
        config: { url: 'https://api.jarvis.test/v2/x' },
        data: { data: { message: 'Not here' } },
      },
    },
  },
  '422 Import has failed message suppressed': {
    error: {
      message: 'x',
      response: {
        status: 422,
        config: { url: 'https://api.jarvis.test/v2/x' },
        data: { message: 'Import has failed. Row 3' },
      },
    },
  },
  '408 with retry action': {
    error: {
      message: 'x',
      response: {
        status: 408,
        config: { url: 'https://api.jarvis.test/v2/x?a=1&has-retry-action-error=onDownloadCsv' },
        data: {},
      },
    },
  },
  '500 without retry action': {
    error: { message: 'x', response: { status: 500, config: { url: 'https://api.jarvis.test/v2/x?a=1' }, data: {} } },
  },
  '504 with retry action and message': {
    error: {
      message: 'x',
      response: {
        status: 504,
        config: { url: 'https://api.jarvis.test/v2/x?has-retry-action-error=getData' },
        data: { message: 'Gateway Timeout' },
      },
    },
  },
  'timeout (no response)': { error: { message: 'timeout of 600000ms exceeded' } },
  'network error while offline': { error: { message: 'Network Error' }, offline: true },
  'network error while online': { error: { message: 'Network Error' } },
};

type ErrorCase = {
  case: string;
  modalReqTimeout: boolean;
  methodReqTimeout: unknown;
  events: { event: string; type?: string; message?: string }[];
};

describe('error handling matches the legacy interceptor', () => {
  it.each((decode(fixture.responseError) as ErrorCase[]).map((c) => [c.case, c] as const))('%s', (name, c) => {
    const input = errorInputs[name];
    expect(input, `no input for ${name}`).toBeDefined();
    if (!input) return;
    const outcome = classifyError(input.error, { navigatorOnline: !input.offline, appOnline: true });

    // Legacy root data starts at { modalReqTimeout: false, methodReqTimeout: '' }; null = untouched.
    expect(outcome.timeoutDialog?.open ?? false).toBe(c.modalReqTimeout);
    expect(outcome.timeoutDialog ? outcome.timeoutDialog.action : '').toStrictEqual(c.methodReqTimeout);

    const events: unknown[] = [];
    if (outcome.offline) events.push({ event: 'toast.error', message: 'Please check your internet connection.' });
    if (outcome.unauthorized) events.push({ event: 'store.commit', type: 'loggedin', payload: false });
    if (outcome.toast) events.push({ event: 'toast.error', message: outcome.toast });
    expect(events).toEqual(c.events);
  });
});
