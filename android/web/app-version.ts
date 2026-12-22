import tauriConf from '../../windows/src-tauri/tauri.conf.json' with { type: 'json' };

// One version truth: tauri.conf.json is what the release workflow checks and
// what android/build.gradle stamps into the APK as versionName, so the label
// and the update check read it too (android/package.json had drifted behind).
export const androidVersion: string = tauriConf.version;

export function androidVersionLabel(): string {
  return `AnF ${androidVersion} · Android`;
}
