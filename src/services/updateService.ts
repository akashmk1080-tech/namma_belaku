import { Linking, Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Application from 'expo-application';
import { supabase } from '../lib/supabaseClient';

/**
 * Dynamically resolves the real installed application version and version code from Android runtime.
 * Falls back to 1.3.0 / 4 for standalone release builds if native values are uninitialized.
 */
export const CURRENT_APP_VERSION: string = Application.nativeApplicationVersion || '1.3.0';
export const CURRENT_VERSION_CODE: number = Application.nativeBuildVersion
  ? parseInt(Application.nativeBuildVersion, 10) || 4
  : 4;

export interface AppRelease {
  id?: string;
  version: string;
  version_code: number;
  title: string;
  release_notes: string;
  apk_url: string;
  is_mandatory: boolean;
  created_at?: string;
}

export interface UpdateCheckResult {
  updateAvailable: boolean;
  currentVersion: string;
  currentVersionCode: number;
  release: AppRelease | null;
}

export interface DownloadProgressCallback {
  (progressRatio: number, bytesDownloaded: number, totalBytes: number): void;
}

/**
 * Checks Supabase for the latest published app release.
 * Compares against the installed version_code dynamically.
 */
export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const currentVersion = Application.nativeApplicationVersion || CURRENT_APP_VERSION;
  const currentVersionCode = Application.nativeBuildVersion
    ? parseInt(Application.nativeBuildVersion, 10) || CURRENT_VERSION_CODE
    : CURRENT_VERSION_CODE;

  // Web browsers always load the latest hosted bundle directly from the domain
  if (Platform.OS === 'web') {
    return {
      updateAvailable: false,
      currentVersion,
      currentVersionCode,
      release: null,
    };
  }

  try {
    const { data, error } = await supabase
      .from('app_releases')
      .select('*')
      .order('version_code', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      // Table doesn't exist yet or no releases posted
      return {
        updateAvailable: false,
        currentVersion,
        currentVersionCode,
        release: null,
      };
    }

    const latestRelease = data as AppRelease;
    const isNewer = latestRelease.version_code > currentVersionCode;

    return {
      updateAvailable: isNewer,
      currentVersion,
      currentVersionCode,
      release: latestRelease,
    };
  } catch (err) {
    console.warn('[UpdateService] Check error:', err);
    return {
      updateAvailable: false,
      currentVersion,
      currentVersionCode,
      release: null,
    };
  }
}

/**
 * Downloads the APK directly inside the app without opening Chrome/external browser.
 * Emits real-time progress events.
 * Once downloaded, obtains a content:// URI via FileProvider and triggers the Android Package Installer.
 */
export async function downloadAndInstallApk(
  url: string,
  onProgress?: DownloadProgressCallback
): Promise<{ success: boolean; error?: string }> {
  try {
    if (Platform.OS !== 'android') {
      const canOpen = await Linking.canOpenURL(url);
      if (canOpen) {
        await Linking.openURL(url);
        return { success: true };
      }
      return { success: false, error: 'Cannot open update package on this platform' };
    }

    const cacheDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
    if (!cacheDir) {
      throw new Error('Device storage directory unavailable');
    }

    const destinationFile = `${cacheDir}namma-belaku-update.apk`;

    // Clean up any previously incomplete download
    try {
      const existing = await FileSystem.getInfoAsync(destinationFile);
      if (existing.exists) {
        await FileSystem.deleteAsync(destinationFile, { idempotent: true });
      }
    } catch (cleanupErr) {
      console.warn('[UpdateService] Note during cache cleanup:', cleanupErr);
    }

    // Initialize in-app download resumable with progress tracking
    const downloadResumable = FileSystem.createDownloadResumable(
      url,
      destinationFile,
      {},
      (downloadProgress) => {
        const total = downloadProgress.totalBytesExpectedToWrite;
        const written = downloadProgress.totalBytesWritten;
        const ratio = total > 0 ? written / total : 0;
        if (onProgress) {
          onProgress(Math.min(ratio, 1), written, total);
        }
      }
    );

    const downloadResult = await downloadResumable.downloadAsync();
    if (!downloadResult || !downloadResult.uri) {
      throw new Error('Download terminated unexpectedly.');
    }

    // Convert file:// path to content:// URI via FileSystem FileProvider
    const contentUri = await FileSystem.getContentUriAsync(downloadResult.uri);

    // Launch Android Package Installer activity directly
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
      type: 'application/vnd.android.package-archive',
    });

    return { success: true };
  } catch (err: any) {
    console.warn('[UpdateService] Direct install error:', err);
    // Graceful fallback to default browser if in-app intent is blocked by system
    try {
      const can = await Linking.canOpenURL(url);
      if (can) {
        await Linking.openURL(url);
        return { success: true };
      }
    } catch (linkErr) {
      console.warn('[UpdateService] Fallback link error:', linkErr);
    }
    return { success: false, error: err?.message || 'Failed to download and install update' };
  }
}
