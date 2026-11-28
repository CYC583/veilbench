import { fetchAndActivate, getBoolean, getNumber, getString, getValue } from 'firebase/remote-config';
import type { RemoteHybridConfig } from '../types/hybrid';
import {
  DEFAULT_CLOUD_DEEP_MODEL,
  DEFAULT_CLOUD_FALLBACK_MODEL,
  DEFAULT_CLOUD_MODEL,
  DEFAULT_MAX_ON_DEVICE_CHARS,
  DEFAULT_TEMPLATE_VERSION,
  MAX_ON_DEVICE_CHARS_LIMIT,
  MIN_ON_DEVICE_CHARS,
} from './defaults';
import { getFirebaseServices } from './firebase';

export const DEFAULT_REMOTE_HYBRID_CONFIG: RemoteHybridConfig = {
  maxOnDeviceChars: DEFAULT_MAX_ON_DEVICE_CHARS,
  cloudModelName: DEFAULT_CLOUD_MODEL,
  // Failover uses a separate high-quota lite bucket; higher-tier flash is reserved for Cloud Deep.
  cloudFallbackModelName: DEFAULT_CLOUD_FALLBACK_MODEL,
  cloudDeepModelName: DEFAULT_CLOUD_DEEP_MODEL,
  strictPiiBlockEnabled: true,
  useServerPromptTemplate: false,
  templateVersion: DEFAULT_TEMPLATE_VERSION,
  demoCacheOnly: false,
  configSource: 'default',
};

/** Clamps Remote Config numeric values to safe operational bounds (VB-176). */
export function clampOnDeviceChars(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_MAX_ON_DEVICE_CHARS;
  return Math.max(MIN_ON_DEVICE_CHARS, Math.min(MAX_ON_DEVICE_CHARS_LIMIT, Math.round(raw)));
}

/** Accepts a JSON array of model names; anything malformed falls back to "no extra models". */
function parseModelList(raw: string): string[] | undefined {
  if (!raw.trim()) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return undefined;
    const names = parsed.filter((v): v is string => typeof v === 'string' && v.trim() !== '');
    return names.length ? names.map((n) => n.trim()) : undefined;
  } catch {
    return undefined;
  }
}

/** {"medical":"on_device_only"} — unknown values are ignored so a typo can never widen access. */
function parseRoutingPolicy(raw: string): RemoteHybridConfig['routingPolicy'] {
  if (!raw.trim()) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return undefined;
    const entries = Object.entries(parsed).filter(([, v]) => v === 'on_device_only');
    return entries.length ? (Object.fromEntries(entries) as RemoteHybridConfig['routingPolicy']) : undefined;
  } catch {
    return undefined;
  }
}

export const REMOTE_CONFIG_KEYS = [
  'cloud_model_name',
  'cloud_fallback_model_name',
  'cloud_deep_model_name',
  'cloud_model_fallbacks',
  'max_on_device_chars',
  'strict_pii_block_enabled',
  'routing_policy',
  'use_server_prompt_template',
  'template_version',
  'demo_cache_only',
] as const;

export interface RemoteConfigParamView {
  key: string;
  value: string;
  /** Where the active value came from: 'remote' (Console), 'default' (in-app), or 'static' (unset). */
  source: 'remote' | 'default' | 'static';
}

/** Read-only view of the active Remote Config parameters for the X-Ray panel. */
export function describeRemoteConfig(): RemoteConfigParamView[] {
  const { remoteConfig } = getFirebaseServices();
  if (!remoteConfig) return [];
  return REMOTE_CONFIG_KEYS.map((key) => {
    const v = getValue(remoteConfig, key);
    return { key, value: v.asString(), source: v.getSource() };
  });
}

export async function loadRemoteHybridConfig(): Promise<RemoteHybridConfig> {
  const { remoteConfig } = getFirebaseServices();
  if (!remoteConfig) {
    return DEFAULT_REMOTE_HYBRID_CONFIG;
  }

  try {
    await fetchAndActivate(remoteConfig);
    const maxOnDeviceChars = clampOnDeviceChars(getNumber(remoteConfig, 'max_on_device_chars'));
    const cloudModelName = getString(remoteConfig, 'cloud_model_name').trim() || DEFAULT_CLOUD_MODEL;
    // VB-034: strictPiiBlockEnabled can never be weakened remotely; always true.
    const strictPiiBlockEnabled = true;
    const cloudFallbackModelName = getString(remoteConfig, 'cloud_fallback_model_name').trim() || undefined;
    const cloudDeepModelName = getString(remoteConfig, 'cloud_deep_model_name').trim() || undefined;
    const cloudModelFallbacks = parseModelList(getString(remoteConfig, 'cloud_model_fallbacks'));
    const routingPolicy = parseRoutingPolicy(getString(remoteConfig, 'routing_policy'));
    const useServerPromptTemplate = getBoolean(remoteConfig, 'use_server_prompt_template');
    const templateVersion = getString(remoteConfig, 'template_version').trim() || DEFAULT_TEMPLATE_VERSION;
    const demoCacheOnly = getBoolean(remoteConfig, 'demo_cache_only');

    return {
      maxOnDeviceChars,
      cloudModelName,
      cloudFallbackModelName,
      cloudDeepModelName,
      cloudModelFallbacks,
      routingPolicy,
      strictPiiBlockEnabled,
      useServerPromptTemplate,
      templateVersion,
      demoCacheOnly,
      configSource: 'remote',
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return DEFAULT_REMOTE_HYBRID_CONFIG;
  }
}
