use serde::Deserialize;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_opener::OpenerExt;
use url::Url;

const EMBEDDED_CONFIG: &str = include_str!("../app-config.json");
const WINDOW_LABEL: &str = "main";

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
struct AppConfig {
    base_url: String,
    start_path: String,
    allowed_paths: Vec<String>,
}

/// Reads app-config.json (baked in at build time). VOKE_BASE_URL overrides the site address.
fn load_config() -> AppConfig {
    let mut cfg: AppConfig =
        serde_json::from_str(EMBEDDED_CONFIG).expect("app-config.json is invalid");
    if let Ok(v) = std::env::var("VOKE_BASE_URL") {
        if Url::parse(&v).is_ok() {
            cfg.base_url = v;
        }
    }
    cfg.base_url = cfg.base_url.trim_end_matches('/').to_string();
    cfg
}

/// Host without "www." so tryvoke.in and www.tryvoke.in count as the same site.
fn bare_host(url: &Url) -> Option<String> {
    url.host_str()
        .map(|h| h.trim_start_matches("www.").to_ascii_lowercase())
}

fn path_allowed(cfg: &AppConfig, path: &str) -> bool {
    cfg.allowed_paths
        .iter()
        .any(|p| path == p || path.starts_with(&format!("{p}/")))
}

fn is_valid_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= 128
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

/// Maps a voke:// link to a page inside the site. Unknown or unsafe links return None.
///   voke://interview/<driveId> -> /college/assessment/<driveId>
///   voke://voice               -> /voice-assistant
///   voke://elite               -> /elite-prep
fn link_to_path(link: &Url) -> Option<String> {
    if link.scheme() != "voke" {
        return None;
    }
    let host = link.host_str()?.to_ascii_lowercase();
    let rest = link.path().trim_matches('/');
    match host.as_str() {
        "interview" if is_valid_id(rest) => Some(format!("/college/assessment/{rest}")),
        "voice" => Some("/voice-assistant".to_string()),
        "elite" => Some("/elite-prep".to_string()),
        _ => None,
    }
}

/// Sign-in pages that must stay inside the app, so the session lands in this window.
fn is_sign_in(url: &Url) -> bool {
    if url.scheme() != "https" {
        return false;
    }
    let path = url.path();
    match url.host_str() {
        Some("ubktoscausselrtpuxux.supabase.co") => path.starts_with("/auth/v1/"),
        Some("accounts.google.com") => true,
        Some("github.com") => {
            path == "/login" || path.starts_with("/login/") || path.starts_with("/sessions/")
        }
        _ => false,
    }
}

/// Remote-control, screen-share and recording programs that are not allowed during an interview.
const BLOCKED_PROGRAMS: &[&str] = &[
    "anydesk.exe",
    "teamviewer.exe",
    "rustdesk.exe",
    "parsecd.exe",
    "ultraviewer_desktop.exe",
    "quickassist.exe",
    "obs64.exe",
    "obs32.exe",
    "cpthost.exe", // Zoom screen sharing
];

/// Picks blocked program names out of `tasklist /FO CSV /NH` output.
fn blocked_in(tasklist_csv: &str) -> Vec<&'static str> {
    let running: Vec<String> = tasklist_csv
        .lines()
        .filter_map(|line| line.split('"').nth(1))
        .map(str::to_ascii_lowercase)
        .collect();
    BLOCKED_PROGRAMS
        .iter()
        .copied()
        .filter(|name| running.iter().any(|r| r == name))
        .collect()
}

/// Covers the page while a blocked program is running, and uncovers it once closed.
#[cfg(windows)]
fn watch_programs(app: AppHandle) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    std::thread::spawn(move || loop {
        let output = std::process::Command::new("tasklist")
            .args(["/FO", "CSV", "/NH"])
            .creation_flags(CREATE_NO_WINDOW)
            .output();
        if let (Ok(out), Some(window)) = (output, app.get_webview_window(WINDOW_LABEL)) {
            let found = blocked_in(&String::from_utf8_lossy(&out.stdout));
            let message = if found.is_empty() {
                String::new()
            } else {
                format!("Close these programs to continue: {}", found.join(", "))
            };
            if let Ok(text) = serde_json::to_string(&message) {
                let _ = window.eval(&format!(
                    "(()=>{{let e=document.getElementById('voke-block');const t={text};\
                     if(!t){{e&&e.remove();return}}\
                     if(!e){{e=document.createElement('div');e.id='voke-block';\
                     e.style.cssText='position:fixed;inset:0;z-index:2147483647;background:#0b0b10;color:#fff;display:grid;place-items:center;font:20px system-ui;text-align:center;padding:24px';\
                     document.documentElement.appendChild(e)}}e.textContent=t}})()"
                ));
            }
        }
        std::thread::sleep(std::time::Duration::from_secs(5));
    });
}

fn go_to(app: &AppHandle, cfg: &AppConfig, path: &str) {
    let Some(window) = app.get_webview_window(WINDOW_LABEL) else {
        return;
    };
    let target = format!("{}{}", cfg.base_url, path);
    if let Ok(js) = serde_json::to_string(&target) {
        let _ = window.eval(&format!("window.location.assign({js})"));
    }
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

fn handle_links(app: &AppHandle, cfg: &AppConfig, urls: &[Url]) {
    if let Some(path) = urls.iter().find_map(link_to_path) {
        go_to(app, cfg, &path);
    }
}

fn create_window(
    app: &AppHandle,
    cfg: &AppConfig,
    path: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    let site = bare_host(&Url::parse(&cfg.base_url)?);
    let target: Url = format!("{}{}", cfg.base_url, path).parse()?;
    let nav_cfg = cfg.clone();
    let nav_app = app.clone();

    WebviewWindowBuilder::new(app, WINDOW_LABEL, WebviewUrl::External(target))
        .title("Voke Interview")
        .inner_size(1280.0, 800.0)
        .min_inner_size(960.0, 640.0)
        // Lets the website know it runs inside the desktop app.
        .initialization_script("window.__VOKE_DESKTOP__ = true;")
        // Screen share and recording tools see a black window.
        .content_protected(true)
        .on_navigation(move |url| {
            let is_web = matches!(url.scheme(), "http" | "https");
            if is_web && bare_host(url) == site {
                return path_allowed(&nav_cfg, url.path());
            }
            if is_sign_in(url) {
                return true;
            }
            // Other websites open in the system browser.
            if is_web {
                let _ = nav_app.opener().open_url(url.as_str(), None::<&str>);
            }
            false
        })
        .build()?;
    Ok(())
}

/// Called by the website when the interview is fully finished (result, video and feedback saved).
#[tauri::command]
fn finish_interview(app: AppHandle) {
    app.exit(0);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_blocked_programs_only() {
        let csv = "\"AnyDesk.exe\",\"1\"\n\"TeamViewer_Service.exe\",\"2\"\n\"chrome.exe\",\"3\"";
        assert_eq!(blocked_in(csv), vec!["anydesk.exe"]);
    }

    #[test]
    fn allows_only_sign_in_pages() {
        let ok = |s: &str| is_sign_in(&Url::parse(s).unwrap());
        assert!(ok("https://accounts.google.com/o/oauth2/auth"));
        assert!(ok("https://github.com/login/oauth/authorize"));
        assert!(!ok("https://github.com/someone/repo"));
        assert!(!ok("http://accounts.google.com/"));
    }
}

pub fn run() {
    let cfg = load_config();

    tauri::Builder::default()
        // Must be first: a second launch with a link is passed to the running app.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(w) = app.get_webview_window(WINDOW_LABEL) {
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![finish_interview])
        .setup(move |app| {
            // In development the installer has not registered voke:// yet.
            #[cfg(all(debug_assertions, any(windows, target_os = "linux")))]
            app.deep_link().register_all()?;

            // Only the configured site may call finish_interview.
            let base = Url::parse(&cfg.base_url)?;
            let host = base.host_str().unwrap_or_default().to_string();
            let bare = host.trim_start_matches("www.").to_string();
            let origin = |h: &str| format!("{}://{}/*", base.scheme(), h);
            app.add_capability(
                serde_json::json!({
                    "identifier": "remote-site",
                    "windows": [WINDOW_LABEL],
                    "remote": { "urls": [origin(&bare), origin(&format!("www.{bare}"))] },
                    "permissions": ["allow-finish-interview"]
                })
                .to_string(),
            )?;

            let handle = app.handle().clone();
            let start_path = app
                .deep_link()
                .get_current()?
                .and_then(|urls| urls.iter().find_map(link_to_path))
                .unwrap_or_else(|| cfg.start_path.clone());
            create_window(&handle, &cfg, &start_path)?;
            #[cfg(windows)]
            watch_programs(handle.clone());

            let (h, c) = (handle.clone(), cfg.clone());
            app.deep_link()
                .on_open_url(move |event| handle_links(&h, &c, &event.urls()));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the Voke desktop app");
}
