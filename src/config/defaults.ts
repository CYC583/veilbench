/**
 * VB-164: Single source of truth for Firebase Remote Config & AI Logic defaults.
 * Shared by firebase.ts and remoteConfig.ts so model names never drift.
 */
export const DEFAULT_MAX_ON_DEVICE_CHARS = 7500;
export const MIN_ON_DEVICE_CHARS = 1000;
export const MAX_ON_DEVICE_CHARS_LIMIT = 32000;

export const DEFAULT_CLOUD_MODEL = 'gemini-3.5-flash-lite';
export const DEFAULT_CLOUD_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
export const DEFAULT_CLOUD_DEEP_MODEL = 'gemini-3.6-flash';
export const DEFAULT_TEMPLATE_VERSION = 'v2';

export const REMOTE_CONFIG_DEFAULTS = {
  max_on_device_chars: DEFAULT_MAX_ON_DEVICE_CHARS,
  cloud_model_name: DEFAULT_CLOUD_MODEL,
  cloud_fallback_model_name: DEFAULT_CLOUD_FALLBACK_MODEL,
  cloud_deep_model_name: DEFAULT_CLOUD_DEEP_MODEL,
  strict_pii_block_enabled: true,
  use_server_prompt_template: false,
  template_version: DEFAULT_TEMPLATE_VERSION,
  demo_cache_only: false,
} as const;
