import { useAuthStore } from '@/features/auth/authStore';
import type { ApiHata } from './types';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');
export const API_PREFIX = '/api/v1';

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type Json = Record<string, unknown> | unknown[];

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: Json | FormData;
  query?: Record<string, string | number | boolean | undefined | null>;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = `${BASE_URL}${API_PREFIX}${path}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

/** FastAPI hata gövdesini okunur bir mesaja çevirir (fetch ve XHR ortak). */
function hataMesaji(status: number, govde: string): string {
  try {
    const data = JSON.parse(govde) as Partial<ApiHata> & { detail?: unknown };
    if (typeof data.detail === 'string') return data.detail;
    // FastAPI doğrulama hataları: detail bir dizi olarak gelir
    if (Array.isArray(data.detail)) return 'Gönderilen bilgiler geçersiz.';
  } catch {
    /* gövde JSON değil */
  }
  if (status >= 500) return 'Sunucuya şu an ulaşılamıyor. Biraz sonra tekrar dene.';
  return `İstek başarısız oldu (${status}).`;
}

async function readError(res: Response): Promise<string> {
  return hataMesaji(res.status, await res.text().catch(() => ''));
}

export interface YuklemeIlerlemesi {
  yuklenen: number;
  toplam: number;
}

/**
 * Dosya yükleme: fetch yükleme ilerlemesi vermediği için XMLHttpRequest kullanır.
 * `api` ile aynı kurallar: JWT, 401'de oturum kapatma, aynı hata mesajları.
 * signal iptal edilince istek durur ve AbortError (DOMException) fırlatılır.
 */
export function apiYukle<T>(
  path: string,
  form: FormData,
  { onIlerleme, signal }: { onIlerleme?: (i: YuklemeIlerlemesi) => void; signal?: AbortSignal } = {},
): Promise<T> {
  const token = useAuthStore.getState().token;
  return new Promise<T>((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Yükleme iptal edildi.', 'AbortError'));
    const xhr = new XMLHttpRequest();
    xhr.open('POST', buildUrl(path));
    xhr.setRequestHeader('Accept', 'application/json');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onIlerleme?.({ yuklenen: e.loaded, toplam: e.total });
    };
    xhr.onload = () => {
      if (xhr.status === 401 && token) useAuthStore.getState().logout();
      if (xhr.status < 200 || xhr.status >= 300) return reject(new ApiError(xhr.status, hataMesaji(xhr.status, xhr.responseText)));
      try {
        resolve((xhr.status === 204 ? undefined : JSON.parse(xhr.responseText)) as T);
      } catch {
        reject(new ApiError(xhr.status, 'Sunucu yanıtı okunamadı.'));
      }
    };
    xhr.onerror = () => reject(new ApiError(0, 'Bağlantı koptu; yükleme tamamlanamadı.'));
    xhr.onabort = () => reject(new DOMException('Yükleme iptal edildi.', 'AbortError'));
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(form);
  });
}

/**
 * Tüm API çağrılarının geçtiği tek nokta: JWT ekler, 401'de oturumu kapatır,
 * FastAPI hata gövdesini okunur bir mesaja çevirir.
 */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, query, headers, ...rest } = options;
  const token = useAuthStore.getState().token;
  const isForm = body instanceof FormData;

  const res = await fetch(buildUrl(path, query), {
    ...rest,
    headers: {
      Accept: 'application/json',
      ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });

  if (res.status === 401 && token) {
    useAuthStore.getState().logout();
  }
  if (!res.ok) throw new ApiError(res.status, await readError(res));
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/**
 * WebSocket üzerinden `/api/v1/asistan/ws` uç noktasına soru gönderir.
 * Bağlantı kurulamazsa (ör. MSW sahte veri kipi) otomatik olarak HTTP POST'a geri düşer.
 */
export async function asistanWsSor<T, B extends object>(
  body: B,
  httpYedek: (b: B) => Promise<T>,
): Promise<T> {
  if (import.meta.env.VITE_USE_MOCKS === 'true' || typeof WebSocket === 'undefined') {
    return httpYedek(body);
  }
  const token = useAuthStore.getState().token;
  if (!token) {
    return httpYedek(body);
  }

  const protokol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const taban = BASE_URL
    ? BASE_URL.replace(/^http/, 'ws')
    : `${protokol}//${window.location.host}`;
  const wsUrl = `${taban}${API_PREFIX}/asistan/ws?token=${encodeURIComponent(token)}`;

  return new Promise<T>((resolve, reject) => {
    let tamamlandi = false;
    let acildi = false;
    const ws = new WebSocket(wsUrl);

    const zamanAsimi = window.setTimeout(() => {
      if (!tamamlandi) {
        tamamlandi = true;
        ws.close();
        httpYedek(body).then(resolve).catch(reject);
      }
    }, 25_000);

    ws.onopen = () => {
      acildi = true;
      ws.send(JSON.stringify({ ...body, istek_id: Date.now() }));
    };

    ws.onmessage = (olay) => {
      try {
        const veri = JSON.parse(String(olay.data)) as {
          tip?: string;
          mesaj?: T;
          status?: number;
          detail?: string;
        };
        if (veri.tip === 'yaziyor') return;
        if (veri.tip === 'yanit' && veri.mesaj !== undefined) {
          tamamlandi = true;
          window.clearTimeout(zamanAsimi);
          ws.close();
          resolve(veri.mesaj);
        } else if (veri.tip === 'hata') {
          tamamlandi = true;
          window.clearTimeout(zamanAsimi);
          ws.close();
          const durum = veri.status ?? 500;
          if (durum === 401) useAuthStore.getState().logout();
          reject(new ApiError(durum, veri.detail ?? 'Asistan yanıt üretemedi.'));
        }
      } catch {
        /* yoksay */
      }
    };

    ws.onerror = () => {
      if (!tamamlandi) {
        tamamlandi = true;
        window.clearTimeout(zamanAsimi);
        try {
          ws.close();
        } catch {
          /* yoksay */
        }
        // WebSocket kurulamadıysa HTTP POST yedeğiyle devam et
        httpYedek(body).then(resolve).catch(reject);
      }
    };

    ws.onclose = () => {
      if (!tamamlandi) {
        tamamlandi = true;
        window.clearTimeout(zamanAsimi);
        if (!acildi) {
          httpYedek(body).then(resolve).catch(reject);
        } else {
          reject(new ApiError(503, 'Asistan bağlantısı kesildi. Tekrar dene.'));
        }
      }
    };
  });
}
