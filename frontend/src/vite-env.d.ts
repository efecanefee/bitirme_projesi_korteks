/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_USE_MOCKS?: string;
  /** Sunucudaki SENKRON_ARALIGI_DK ile aynı (dakika); eski veri uyarısı bunun iki katında çıkar */
  readonly VITE_SENKRON_ARALIGI_DK?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
