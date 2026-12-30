// API client keeping session Bearer tokens strictly in JS memory (never localStorage/sessionStorage)

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function normalizeApiBaseUrl(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}

function looksLikeHtml(text: string): boolean {
  const sample = text.trim().slice(0, 512).toLowerCase();
  if (!sample) return false;
  return (
    sample.startsWith('<!doctype html') ||
    sample.startsWith('<html') ||
    sample.includes('<head>') ||
    sample.includes('<body') ||
    /<(meta|title|script|style|div|main|h1|h2|p)\b/.test(sample)
  );
}

function getFriendlyErrorMessage(status: number, rawMessage?: string): string {
  const cleaned = typeof rawMessage === 'string' ? rawMessage.trim() : '';
  if (cleaned && !looksLikeHtml(cleaned) && cleaned.length <= 320) {
    return cleaned;
  }
  if (status === 404) {
    return 'Unable to reach the ReUseHub data service (404). If this site is deployed on Netlify, please make sure the backend server is running and connected via VITE_API_BASE_URL or an /api/* proxy.';
  }
  if (status === 401) {
    return 'Please sign in to continue.';
  }
  if (status === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (status >= 502 && status <= 504) {
    return 'The ReUseHub server is temporarily unavailable. Please try again in a moment.';
  }
  if (status >= 500) {
    return 'The server encountered an error while processing your request. Please try again shortly.';
  }
  return `Unable to complete your request (HTTP ${status}). Please try again.`;
}

export async function apiRequest<T = any>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined | null>;
  } = {},
): Promise<T> {
  const resolvedBase = API_BASE_URL || window.location.origin;
  const url = new URL(path, `${resolvedBase}/`);
  if (options.query) {
    for (const [key, val] of Object.entries(options.query)) {
      if (val !== undefined && val !== null && val !== '') {
        url.searchParams.set(key, String(val));
      }
    }
  }

  const requestUrl = API_BASE_URL ? url.toString() : `${url.pathname}${url.search}`;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let response: Response;
  try {
    response = await fetch(requestUrl, {
      method: options.method || (options.body !== undefined ? 'POST' : 'GET'),
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(
      'Unable to connect to the ReUseHub server. Please check your internet connection or verify that the backend API is running.',
      0,
    );
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const isJson = contentType.includes('application/json') || contentType.includes('+json');

  if (!isJson) {
    const text = await response.text().catch(() => '');
    if (!response.ok) {
      throw new ApiError(
        getFriendlyErrorMessage(response.status, looksLikeHtml(text) ? undefined : text),
        response.status,
      );
    }
    throw new ApiError(
      'The ReUseHub API returned an unexpected web page instead of data. Please verify that your backend server is running and connected via VITE_API_BASE_URL or an /api/* proxy.',
      response.status,
    );
  }

  let data: any = null;
  try {
    data = await response.json();
  } catch {
    throw new ApiError(getFriendlyErrorMessage(response.status), response.status);
  }

  if (!response.ok) {
    throw new ApiError(getFriendlyErrorMessage(response.status, data?.error), response.status);
  }

  return data as T;
}

// Safe client-side image compression for uploads (converts images to bounded JPEG data URLs)
export async function readAndCompressImage(file: File, maxDimension = 1000, quality = 0.78): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Please upload a JPEG, PNG, WebP, or GIF image.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Image must be smaller than 8 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const scale = Math.min(maxDimension / width, maxDimension / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const output = canvas.toDataURL('image/jpeg', quality);
      if (output.length > 2_200_000) {
        reject(new Error('Compressed image is still too large. Please try a smaller photo.'));
        return;
      }
      resolve(output);
    };
    img.onerror = () => reject(new Error('Invalid image file.'));
    img.src = dataUrl;
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function isDeadlinePassed(iso: string | null | undefined): boolean {
  if (!iso) return false;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) && ms <= Date.now();
}

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
}
