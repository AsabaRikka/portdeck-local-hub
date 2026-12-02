import type { Project } from '../types';

export async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `请求失败 (${res.status})`);
  }
  return data as T;
}

export function normalizeLocalUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.replace(/^(https?:\/\/)(?:127\.0\.0\.1|0\.0\.0\.0)(?::|\/|$)/i, (m, proto) =>
    m.replace(proto, proto).replace(/127\.0\.0\.1|0\.0\.0\.0/i, 'localhost')
  );
}

export function resolveFrontendUrl(project: Project): string | null {
  const { frontend, backend, runtime } = project;

  if (runtime.frontend.status === 'running' && runtime.frontend.detectedUrl) {
    return normalizeLocalUrl(runtime.frontend.detectedUrl);
  }
  if (runtime.combined.status === 'running' && runtime.combined.detectedUrl) {
    return normalizeLocalUrl(runtime.combined.detectedUrl);
  }

  if (frontend.type === 'integrated') {
    if (runtime.backend.status === 'running' && runtime.backend.detectedUrl) {
      return normalizeLocalUrl(runtime.backend.detectedUrl);
    }
    if (frontend.url) return normalizeLocalUrl(frontend.url);
    if (backend.port) return `http://localhost:${backend.port}`;
    if (frontend.port) return `http://localhost:${frontend.port}`;
    return null;
  }

  // Fullstack project whose backend directly serves built dist/ HTML when Vite dev server is stopped
  if (runtime.backend.status === 'running' && runtime.backend.detectedUrl && runtime.backend.liveTitle) {
    return normalizeLocalUrl(runtime.backend.detectedUrl);
  }

  if (frontend.type === 'static-html') {
    const entry = (frontend.entryFile || 'index.html').replace(/^\/+/, '');
    const encodedPath = entry
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');
    return `/preview/${encodeURIComponent(project.id)}/${encodedPath}`;
  }

  if (frontend.url) return normalizeLocalUrl(frontend.url);
  if (frontend.port) return `http://localhost:${frontend.port}`;
  return null;
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return '从未';
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const days = Math.floor(hr / 24);
  if (days < 30) return `${days} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}
