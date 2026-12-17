use std::path::PathBuf;

use tower_http::services::{ServeDir, ServeFile};

/// Resolve the frontend build directory.
///
/// Order: `STUDY_TRACKER_WEB_DIR`, the repository build path, then the
/// installed systemd path.
fn resolve_web_dir() -> PathBuf {
    let candidates = [
        std::env::var_os("STUDY_TRACKER_WEB_DIR").map(PathBuf::from),
        Some(
            PathBuf::from(env!("CARGO_MANIFEST_DIR"))
                .join("..")
                .join("web")
                .join("dist"),
        ),
        Some(PathBuf::from("/usr/local/share/StudyTrackerd/web")),
    ];

    for dir in candidates.into_iter().flatten() {
        if dir.join("index.html").is_file() {
            return dir;
        }
    }

    PathBuf::from("/usr/local/share/StudyTrackerd/web")
}

/// Serve static frontend files, falling back to `index.html`.
pub(super) fn static_files() -> ServeDir<ServeFile> {
    let web_dir = resolve_web_dir();
    tracing::info!("Serving web frontend from {}", web_dir.display());
    let index_file = ServeFile::new(web_dir.join("index.html"));
    ServeDir::new(web_dir).fallback(index_file)
}
