import type { IsoDate } from "../dates";
import type { Booking, CalendarNight, Property, Quote, ReserveInput, StayInput } from "../types";
import { getLang, T } from "../lang";

/** What the client needs from its surroundings: the browser, or the simulated server. */
export type Transport = {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  readCsrfToken: () => string | null;
};

export type Exchange = {
  id: number;
  method: string;
  path: string;
  status: number | null;
  ms: number;
  requestHeaders: Record<string, string>;
  requestBody: unknown;
  responseHeaders: Record<string, string>;
  responseBody: unknown;
  at: number;
  note?: string;
};

export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: FieldErrors = {},
    readonly body: Record<string, unknown> = {},
    /** Seconds to wait, from the Retry-After header. */
    readonly retryAfter = 0,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

/** No response arrived. The server may or may not have done the work. */
export class NetworkError extends Error {
  constructor() {
    super(T("Could not reach the server.", "ارتباط با سرور برقرار نشد."));
    this.name = "NetworkError";
  }
}

type Options = {
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

const TIMEOUT_MS = 12_000;

/** Tokens and phone numbers must not end up readable in a log. */
function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        if (key === "guest_phone" && typeof item === "string") return [key, `${item.slice(0, 4)}•••${item.slice(-2)}`];
        if (key === "password") return [key, "••••••"];
        return [key, redact(item)];
      }),
    );
  }
  return value;
}

export function createApiClient(transport: Transport, onExchange: (exchange: Exchange) => void = () => {}) {
  let sequence = 0;
  let refreshing: Promise<void> | null = null;

  async function send(method: string, path: string, { body, headers = {}, signal }: Options, note?: string): Promise<{ status: number; data: unknown; retryAfter: number }> {
    const requestHeaders: Record<string, string> = { Accept: "application/json", "Accept-Language": getLang(), ...headers };
    if (body !== undefined) requestHeaders["Content-Type"] = "application/json";

    const token = method === "GET" ? null : transport.readCsrfToken();
    if (token) requestHeaders["X-XSRF-TOKEN"] = token;

    const started = performance.now();
    const log = (status: number | null, responseBody: unknown, responseHeaders: Record<string, string> = {}) =>
      onExchange({
        id: ++sequence,
        method,
        path,
        status,
        ms: Math.round(performance.now() - started),
        requestHeaders: { ...requestHeaders, ...(token ? { "X-XSRF-TOKEN": `${token.slice(0, 8)}…` } : {}) },
        requestBody: redact(body),
        responseHeaders,
        responseBody: redact(responseBody),
        at: Date.now(),
        note,
      });

    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    let response: Response;
    let data: unknown;

    try {
      response = await transport.fetch(path, {
        method,
        headers: requestHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: "same-origin",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      const text = await response.text();
      data = text ? JSON.parse(text) : null;
    } catch {
      // The caller cancelled on purpose, e.g. a newer price request replaced this one.
      if (signal?.aborted) throw signal.reason;
      log(null, null);
      throw new NetworkError();
    }

    const retryAfter = response.headers.get("Retry-After");
    log(response.status, data, retryAfter ? { "Retry-After": retryAfter } : {});
    return { status: response.status, data, retryAfter: Number(retryAfter) || 0 };
  }

  /** Several requests can hit 419 together; they share one refresh. */
  function refreshCsrf(): Promise<void> {
    refreshing ??= send("GET", "/sanctum/csrf-cookie", {}, T("Silent token refresh", "تازه‌سازی بی‌صدای توکن"))
      .then(() => undefined)
      .finally(() => {
        refreshing = null;
      });
    return refreshing;
  }

  async function request<T>(method: string, path: string, options: Options = {}): Promise<T> {
    if (method !== "GET" && !transport.readCsrfToken()) await refreshCsrf();

    let result = await send(method, path, options);

    // 419 means the request was refused before it ran, so repeating it once is safe.
    if (result.status === 419) {
      await refreshCsrf();
      result = await send(method, path, options, T("Automatic retry after 419", "تکرار خودکار پس از 419"));
    }

    if (result.status >= 200 && result.status < 300) return result.data as T;

    const body = (result.data ?? {}) as Record<string, unknown>;
    throw new ApiError(
      result.status,
      typeof body.code === "string" ? body.code : `HTTP_${result.status}`,
      typeof body.message === "string" && result.status < 500 ? body.message : T("Something went wrong on the server. Please try again.", "خطایی در سرور رخ داد. لطفاً دوباره تلاش کنید."),
      (body.errors as FieldErrors | undefined) ?? {},
      body,
      result.retryAfter,
    );
  }

  const unwrap = <T>(response: { data: T }): T => response.data;
  const v1 = "/api/v1";

  return {
    property: (code: string) => request<{ data: Property }>("GET", `${v1}/properties/${code}`).then(unwrap),

    availability: (code: string, from: IsoDate, to: IsoDate) =>
      request<{ data: CalendarNight[] }>("GET", `${v1}/properties/${code}/availability?from=${from}&to=${to}`).then(unwrap),

    calculatePrice: (input: StayInput, signal?: AbortSignal) =>
      request<{ data: Quote }>("POST", `${v1}/bookings/calculate-price`, { body: input, signal }).then(unwrap),

    /** After a lost response the same key is sent again, so the server cannot book twice. */
    reserve: async (input: ReserveInput, idempotencyKey: string): Promise<Booking> => {
      const attempt = () =>
        request<{ data: Booking }>("POST", `${v1}/bookings/reserve`, {
          body: input,
          headers: { "Idempotency-Key": idempotencyKey },
        }).then(unwrap);
      try {
        return await attempt();
      } catch (error) {
        if (error instanceof NetworkError) return attempt();
        throw error;
      }
    },

    pay: (code: string, guestPhone: string) =>
      request<{ data: Booking }>("POST", `${v1}/bookings/${code}/demo-pay`, { body: { guest_phone: guestPhone } }).then(unwrap),

    hostLogin: (email: string, password: string) => request<null>("POST", `${v1}/host/session`, { body: { email, password } }),

    updateWeekendPrice: (code: string, weekendPrice: number) =>
      request<{ data: Property }>("PATCH", `${v1}/host/properties/${code}/rates`, { body: { weekend_price: weekendPrice } }).then(unwrap),

    updateNight: (code: string, night: IsoDate, change: { blocked?: boolean; price?: number | null }) =>
      request<{ data: CalendarNight }>("PATCH", `${v1}/host/properties/${code}/nights/${night}`, { body: change }).then(unwrap),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export const browserTransport: Transport = {
  fetch: (url, init) => fetch(url, init),
  readCsrfToken: () => {
    const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : null;
  },
};
