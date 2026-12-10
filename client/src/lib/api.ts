function normalizeApiBaseUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || "/api").trim().replace(/\/+$/, "");
  if (!trimmed || trimmed === "/api") {
    return "/api";
  }

  if (/^https?:\/\//i.test(trimmed)) {
    const parsed = new URL(trimmed);
    if (parsed.pathname === "" || parsed.pathname === "/") {
      parsed.pathname = "/api";
    }
    return parsed.toString().replace(/\/+$/, "");
  }

  return trimmed;
}

const API_BASE_URL = normalizeApiBaseUrl(import.meta.env?.VITE_API_URL);

export type QueryParamValue = string | number | boolean | null | undefined;

export interface ApiRequestConfig {
  params?: Record<string, QueryParamValue>;
  headers?: Record<string, string>;
  responseType?: "json" | "blob";
  signal?: AbortSignal;
}

export interface ApiClientResponse<T> {
  data: T;
  status: number;
  headers: Headers;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly data?: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

function buildUrl(
  endpoint: string,
  params?: Record<string, QueryParamValue>
): string {
  const basePath = /^https?:\/\//i.test(endpoint)
    ? endpoint
    : `${API_BASE_URL}/${endpoint.replace(/^\/+/, "")}`;

  if (!params) {
    return basePath;
  }

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    searchParams.set(key, String(value));
  }

  const qs = searchParams.toString();
  if (!qs) {
    return basePath;
  }

  return `${basePath}${basePath.includes("?") ? "&" : "?"}${qs}`;
}

async function parseErrorBody(response: Response): Promise<unknown> {
  try {
    const text = await response.text();
    if (!text) return undefined;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  } catch {
    return undefined;
  }
}

function extractMessageFromData(data: unknown): string | undefined {
  if (typeof data === "object" && data !== null) {
    const record = data as { error?: unknown; message?: unknown };
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error;
    }
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message;
    }
  }
  return undefined;
}

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  endpoint: string,
  body?: unknown,
  config: ApiRequestConfig = {}
): Promise<ApiClientResponse<T>> {
  const url = buildUrl(endpoint, config.params);
  const headers = new Headers(config.headers);
  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  if (isFormData) {
    headers.delete("Content-Type");
  } else if (body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    method,
    credentials: "include",
    headers,
    signal: config.signal,
    body:
      body === undefined
        ? undefined
        : isFormData
          ? body
          : JSON.stringify(body),
  });

  if (!response.ok) {
    const errorData = await parseErrorBody(response);
    const errorMessage =
      extractMessageFromData(errorData) ||
      response.statusText ||
      `Request failed with status ${response.status}`;
    throw new ApiError(errorMessage, response.status, errorData);
  }

  if (config.responseType === "blob") {
    const blob = await response.blob();
    return {
      data: blob as T,
      status: response.status,
      headers: response.headers,
    };
  }

  if (response.status === 204) {
    return {
      data: undefined as T,
      status: response.status,
      headers: response.headers,
    };
  }

  const text = await response.text();
  const data = text ? (JSON.parse(text) as T) : (undefined as T);

  return {
    data,
    status: response.status,
    headers: response.headers,
  };
}

export const api = {
  get<T>(endpoint: string, config?: ApiRequestConfig) {
    return request<T>("GET", endpoint, undefined, config);
  },
  post<T>(endpoint: string, body?: unknown, config?: ApiRequestConfig) {
    return request<T>("POST", endpoint, body, config);
  },
  patch<T>(endpoint: string, body?: unknown, config?: ApiRequestConfig) {
    return request<T>("PATCH", endpoint, body, config);
  },
  put<T>(endpoint: string, body?: unknown, config?: ApiRequestConfig) {
    return request<T>("PUT", endpoint, body, config);
  },
  delete<T>(endpoint: string, config?: ApiRequestConfig) {
    return request<T>("DELETE", endpoint, undefined, config);
  },
  all<T extends readonly unknown[]>(
    requests: readonly [...{ [K in keyof T]: Promise<T[K]> }]
  ): Promise<T> {
    return Promise.all(requests) as Promise<T>;
  },
};

export function getErrorMessage(
  error: unknown,
  fallback = "Something went wrong"
): string {
  if (isApiError(error)) {
    return extractMessageFromData(error.data) || error.message || fallback;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return fallback;
}
