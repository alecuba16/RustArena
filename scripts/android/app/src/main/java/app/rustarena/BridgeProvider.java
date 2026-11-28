package app.rustarena;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * Serves files the page handed to window.RustArena.shareFile to other apps (share
 * sheet targets), which cannot read this app's cache on their own. Plain framework
 * ContentProvider: no androidx FileProvider dependency, so the APK stays buildable
 * with aapt2 + d8 only. Read-only, one file at a time, cache dir only.
 */
public class BridgeProvider extends ContentProvider {
    public static final String AUTHORITY = "app.rustarena.files";

    /** Write the shared bytes to a fresh cache file and return it. */
    public static File stage(File cacheDir, String name, byte[] bytes) throws IOException {
        String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
        File shareDir = new File(cacheDir, "share");
        if (!shareDir.exists() && !shareDir.mkdirs()) throw new IOException("no cache dir");
        File f = new File(shareDir, System.currentTimeMillis() + "-" + safe);
        try (FileOutputStream out = new FileOutputStream(f)) {
            out.write(bytes);
        }
        return f;
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (!"r".equals(mode)) throw new FileNotFoundException("read only");
        File f = fileFor(uri);
        if (f == null) throw new FileNotFoundException("not found");
        try {
            return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
        } catch (IOException e) {
            throw new FileNotFoundException(f.getPath());
        }
    }

    @Override
    public String getType(Uri uri) {
        return guessMime(uri.getLastPathSegment());
    }

    private File fileFor(Uri uri) {
        File shareDir = new File(getContext().getCacheDir(), "share");
        File f = new File(shareDir, uri.getLastPathSegment());
        // Only files the bridge itself staged, inside the share dir: block path tricks.
        try {
            if (!f.getCanonicalPath().startsWith(shareDir.getCanonicalPath() + File.separator)) return null;
            if (!f.isFile()) return null;
            return f;
        } catch (IOException e) {
            return null;
        }
    }

    private static String guessMime(String name) {
        String n = name == null ? "" : name.toLowerCase();
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".json")) return "application/json";
        if (n.endsWith(".txt")) return "text/plain";
        if (n.endsWith(".svg")) return "image/svg+xml";
        return "application/octet-stream";
    }

    // Below: the minimum a read-only provider needs. Query supports OpenableColumns
    // because some share targets call query() instead of openFile() for size and name.

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        File f = fileFor(uri);
        if (f == null) return null;
        String[] cols = projection != null ? projection : new String[]{android.provider.OpenableColumns.DISPLAY_NAME, android.provider.OpenableColumns.SIZE};
        android.database.MatrixCursor c = new android.database.MatrixCursor(cols, 1);
        java.util.List<Object> row = new java.util.ArrayList<>(cols.length);
        for (String col : cols) {
            if (android.provider.OpenableColumns.DISPLAY_NAME.equals(col)) row.add(f.getName());
            else if (android.provider.OpenableColumns.SIZE.equals(col)) row.add(f.length());
            else row.add(null);
        }
        c.addRow(row);
        return c;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }
}