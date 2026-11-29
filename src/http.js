// Shared helpers: AppError and fetch with a hard timeout (never hangs).
export class AppError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export async function fetchJson(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    let body = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    return { status: res.status, ok: res.ok, body };
  } catch (err) {
    const error = new Error(err.name === 'AbortError' ? 'timeout' : 'network_error');
    error.code = err.name === 'AbortError' ? 'timeout' : 'network_error';
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
