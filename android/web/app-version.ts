import tauriConf from '../../windows/src-tauri/tauri.conf.json' with { type: 'json' };

// One version truth: tauri.conf.json is what the release workflow checks and
// what android/build.gradle stamps into the APK as versionName, so the label
// and the update check read it too (android/package.json had drifted behind).
export const androidVersion: string = tauriConf.version;

// The full shipped build identity (`0.1.67` or `0.1.67-christmas-preview.2`),
// stamped by the release workflow through scripts/build-android.mjs. Empty
// in unstamped builds; the update check then falls back to the identity
// persisted on the device, and finally to unknown (offered plain once).
declare const __ANF_BUILD_IDENTITY__: string;
export const androidBuildStamp: string =
  typeof __ANF_BUILD_IDENTITY__ === 'string' ? __ANF_BUILD_IDENTITY__ : '';

export function androidVersionLabel(): string {
  return `AnF ${androidVersion} · Android`;
}
