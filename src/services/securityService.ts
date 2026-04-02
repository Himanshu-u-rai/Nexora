import Constants from 'expo-constants';
import * as Application from 'expo-application';
import { Platform } from 'react-native';

type IntegrityStatus = {
  ok: boolean;
  reason?: string;
};

type RuntimeIdentity = {
  appId: string;
  projectId: string;
  appVersion: string;
  buildVersion: string;
  platform: typeof Platform.OS;
};

const EXPECTED_ANDROID_APP_ID = 'com.nexora.app';
const EXPECTED_IOS_APP_ID = 'com.nexora.app';
const EXPECTED_EAS_PROJECT_ID = 'f7a998ba-0065-4824-985d-7f9399bd84c7';

// Optional backend endpoint for stronger attestation (e.g. Play Integrity verdict validation).
const INTEGRITY_ENDPOINT = '';
const INTEGRITY_TIMEOUT_MS = 5000;
const FAIL_OPEN_ON_NETWORK_ERROR = true;

function isDevelopmentLikeRuntime() {
  return __DEV__ || Constants.appOwnership === 'expo';
}

function getRuntimeIdentity(): RuntimeIdentity {
  const appId = Application.applicationId ?? '';
  const projectId =
    Constants.easConfig?.projectId ??
    (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)
      ?.eas?.projectId ??
    '';

  return {
    appId,
    projectId,
    appVersion: Application.nativeApplicationVersion ?? '',
    buildVersion: Application.nativeBuildVersion ?? '',
    platform: Platform.OS,
  };
}

function validateIdentity(identity: RuntimeIdentity): IntegrityStatus {
  if (!identity.appId) {
    return {
      ok: false,
      reason: 'Unable to verify app identity.',
    };
  }

  if (identity.platform === 'android' && identity.appId !== EXPECTED_ANDROID_APP_ID) {
    return {
      ok: false,
      reason: 'Package identity mismatch detected.',
    };
  }

  if (identity.platform === 'ios' && identity.appId !== EXPECTED_IOS_APP_ID) {
    return {
      ok: false,
      reason: 'Bundle identity mismatch detected.',
    };
  }

  if (EXPECTED_EAS_PROJECT_ID && identity.projectId !== EXPECTED_EAS_PROJECT_ID) {
    return {
      ok: false,
      reason: 'Build project identity mismatch detected.',
    };
  }

  return { ok: true };
}

async function validateWithServer(identity: RuntimeIdentity): Promise<IntegrityStatus> {
  if (!INTEGRITY_ENDPOINT) {
    return { ok: true };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), INTEGRITY_TIMEOUT_MS);

  try {
    const response = await fetch(INTEGRITY_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(identity),
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        reason: 'Integrity server validation failed.',
      };
    }

    const payload = (await response.json()) as { valid?: boolean; reason?: string };
    if (!payload.valid) {
      return {
        ok: false,
        reason: payload.reason || 'Untrusted application package detected.',
      };
    }

    return { ok: true };
  } catch {
    if (FAIL_OPEN_ON_NETWORK_ERROR) {
      return { ok: true };
    }

    return {
      ok: false,
      reason: 'Could not complete integrity verification.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function verifyAppIntegrity(): Promise<IntegrityStatus> {
  // Do not block development or Expo Go runtime.
  if (isDevelopmentLikeRuntime()) {
    return { ok: true };
  }

  const identity = getRuntimeIdentity();
  const localCheck = validateIdentity(identity);
  if (!localCheck.ok) {
    return localCheck;
  }

  return validateWithServer(identity);
}
