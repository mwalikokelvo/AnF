package com.coucou.workspace;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * Serves exactly one thing: the verified update APK in cacheDir/updates, to
 * Android's installer, under a per-intent read grant. No directory listing,
 * no other files, no writes. (Own provider instead of androidx FileProvider:
 * no new dependency for one file.)
 */
public class ApkProvider extends ContentProvider {
  static final String AUTHORITY = "com.coucou.workspace.apk";

  private File apk(Uri uri) {
    String name = uri.getLastPathSegment();
    if (name == null || !name.matches("AnF-Android-[0-9]+\\.[0-9]+\\.[0-9]+\\.apk")) return null;
    File dir = new File(getContext().getCacheDir(), "updates");
    File file = new File(dir, name);
    try {
      if (!file.getCanonicalPath().startsWith(dir.getCanonicalPath() + File.separator)) return null;
    } catch (Exception e) {
      return null;
    }
    return file.isFile() ? file : null;
  }

  @Override public boolean onCreate() { return true; }

  @Override public String getType(Uri uri) {
    return apk(uri) != null ? "application/vnd.android.package-archive" : null;
  }

  @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
    File file = apk(uri);
    if (file == null || !"r".equals(mode)) throw new FileNotFoundException("No verified update here.");
    return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
  }

  @Override public Cursor query(Uri uri, String[] projection, String selection,
                                String[] selectionArgs, String sortOrder) {
    File file = apk(uri);
    MatrixCursor cursor = new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE});
    if (file != null) cursor.addRow(new Object[]{file.getName(), file.length()});
    return cursor;
  }

  @Override public Uri insert(Uri uri, ContentValues values) { return null; }
  @Override public int delete(Uri uri, String selection, String[] selectionArgs) { return 0; }
  @Override public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) { return 0; }
}
