//! Opening a file with its default app.
//!
//! The window cannot do it itself (no `opener:allow-open-path`): a script
//! that got into it could write a program into a folder and open it. The
//! window asks this command instead, and for a file the system would run,
//! install or mount the person confirms in a system dialog the page cannot
//! draw over or click.

use std::path::Path;

use tauri::{AppHandle, Runtime};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

use crate::paths;

/// Extensions the system runs, installs or mounts on open, lowercase.
#[cfg(target_os = "macos")]
const RUNS_ON_OPEN: &[&str] = &[
    "action",
    "app",
    "applescript",
    "bash",
    "bundle",
    "command",
    "csh",
    "dmg",
    "fileloc",
    "fish",
    "inetloc",
    "jar",
    "jxa",
    "kext",
    "ksh",
    "mobileconfig",
    "mpkg",
    "osax",
    "pkg",
    "pl",
    "plugin",
    "prefpane",
    "py",
    "qlgenerator",
    "rb",
    "saver",
    "scpt",
    "scptd",
    "sh",
    "shortcut",
    "terminal",
    "tool",
    "workflow",
    "zsh",
];

#[cfg(windows)]
const RUNS_ON_OPEN: &[&str] = &[
    "appinstaller",
    "application",
    "appref-ms",
    "appx",
    "bat",
    "chm",
    "cmd",
    "com",
    "cpl",
    "diagcab",
    "exe",
    "gadget",
    "hta",
    "inf",
    "jar",
    "js",
    "jse",
    "library-ms",
    "lnk",
    "msc",
    "msi",
    "msix",
    "msp",
    "mst",
    "pif",
    "ps1",
    "psc1",
    "py",
    "pyw",
    "reg",
    "scf",
    "scr",
    "settingcontent-ms",
    "url",
    "vbe",
    "vbs",
    "website",
    "wsf",
    "wsh",
];

#[cfg(all(unix, not(target_os = "macos")))]
const RUNS_ON_OPEN: &[&str] = &[
    "appimage",
    "bash",
    "deb",
    "desktop",
    "flatpakref",
    "jar",
    "pl",
    "py",
    "rb",
    "rpm",
    "run",
    "sh",
    "snap",
];

fn extension(path: &Path) -> Option<String> {
    path.extension()
        .map(|extension| extension.to_string_lossy().to_lowercase())
}

/// A file marked executable. With an extension the system picks the app by
/// the extension (a photo off a camera card is often marked executable and
/// still opens as a photo); without one it runs the file in a terminal.
#[cfg(unix)]
fn is_bare_executable(path: &Path) -> bool {
    use std::os::unix::fs::PermissionsExt;
    path.extension().is_none()
        && std::fs::metadata(path)
            .is_ok_and(|info| info.is_file() && info.permissions().mode() & 0o111 != 0)
}

#[cfg(not(unix))]
fn is_bare_executable(_path: &Path) -> bool {
    false
}

/// Opening this would run a program, install something or mount a disk.
pub fn runs_on_open(path: &Path) -> bool {
    extension(path).is_some_and(|extension| RUNS_ON_OPEN.contains(&extension.as_str()))
        || is_bare_executable(path)
}

struct Wording {
    title: &'static str,
    open: &'static str,
    cancel: &'static str,
}

/// The interface's language as the dialog has it: the client sends
/// `<html lang>` ("ru", "es", "de", "fr", "it", "pt", "ja", "zh", "en"); anything else asks in English
fn dialog_lang(lang: Option<&str>) -> &'static str {
    match lang.map(|lang| lang.split('-').next().unwrap_or(lang)) {
        Some("ru") => "ru",
        Some("es") => "es",
        Some("de") => "de",
        Some("fr") => "fr",
        Some("it") => "it",
        Some("pt") => "pt",
        Some("ja") => "ja",
        Some("zh") => "zh",
        _ => "en",
    }
}

fn wording(lang: Option<&str>) -> Wording {
    match dialog_lang(lang) {
        "ru" => Wording {
            title: "Открыть файл?",
            open: "Открыть",
            cancel: "Отмена",
        },
        "es" => Wording {
            title: "¿Abrir este archivo?",
            open: "Abrir",
            cancel: "Cancelar",
        },
        "de" => Wording {
            title: "Diese Datei öffnen?",
            open: "Öffnen",
            cancel: "Abbrechen",
        },
        "fr" => Wording {
            title: "Ouvrir ce fichier ?",
            open: "Ouvrir",
            cancel: "Annuler",
        },
        "it" => Wording {
            title: "Aprire questo file?",
            open: "Apri",
            cancel: "Annulla",
        },
        "pt" => Wording {
            title: "Abrir este arquivo?",
            open: "Abrir",
            cancel: "Cancelar",
        },
        "ja" => Wording {
            title: "このファイルを開きますか？",
            open: "開く",
            cancel: "キャンセル",
        },
        "zh" => Wording {
            title: "要打开此文件吗？",
            open: "打开",
            cancel: "取消",
        },
        _ => Wording {
            title: "Open this file?",
            open: "Open",
            cancel: "Cancel",
        },
    }
}

fn question(lang: Option<&str>, name: &str) -> String {
    match dialog_lang(lang) {
        "ru" => format!("«{name}» может запускать программы на этом компьютере. Открывайте, только если знаете, откуда этот файл."),
        "es" => format!("«{name}» puede ejecutar programas en esta computadora. Ábrelo solo si sabes de dónde viene."),
        "de" => format!("„{name}“ kann Programme auf diesem Computer ausführen. Öffne die Datei nur, wenn du weißt, woher sie kommt."),
        "fr" => format!("« {name} » peut exécuter des programmes sur cet ordinateur. Ne l’ouvrez que si vous savez d’où il vient."),
        "it" => format!("«{name}» può eseguire programmi su questo computer. Aprilo solo se sai da dove viene."),
        "pt" => format!("“{name}” pode executar programas neste computador. Abra-o só se você souber de onde ele veio."),
        "ja" => format!("「{name}」は、このコンピュータでプログラムを実行する可能性があります。入手元が分かっている場合にのみ開いてください。"),
        "zh" => format!("“{name}”可能会在此电脑上运行程序。只有在你知道它来自哪里时才打开。"),
        _ => format!("“{name}” can run programs on this computer. Open it only if you know where it came from."),
    }
}

/// Opens a file or folder with its default app. A file that runs on open
/// waits for the person's yes; a no opens nothing and is not an error.
#[tauri::command]
pub async fn open_path<R: Runtime>(
    app: AppHandle<R>,
    path: String,
    lang: Option<String>,
) -> Result<(), String> {
    let resolved = paths::readable(&app, &path)?;
    if runs_on_open(&resolved) {
        // a link is asked about under the name of what it opens
        let name = resolved
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_else(|| path.clone());
        let words = wording(lang.as_deref());
        let dialog = app
            .dialog()
            .message(question(lang.as_deref(), &name))
            .title(words.title)
            .kind(MessageDialogKind::Warning)
            .buttons(MessageDialogButtons::OkCancelCustom(
                words.open.to_string(),
                words.cancel.to_string(),
            ));
        let confirmed = tauri::async_runtime::spawn_blocking(move || dialog.blocking_show())
            .await
            .map_err(|error| error.to_string())?;
        if !confirmed {
            return Ok(());
        }
    }
    // the path as it was given: the check above followed links to see what
    // would really open, the system follows them again on its own
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_extension_decides_in_any_letter_case() {
        #[cfg(target_os = "macos")]
        {
            assert!(runs_on_open(Path::new("/Users/ann/Desktop/Fix.command")));
            assert!(runs_on_open(Path::new("/Users/ann/Desktop/Game.APP")));
            assert!(runs_on_open(Path::new("/Users/ann/Downloads/setup.pkg")));
        }
        #[cfg(windows)]
        {
            assert!(runs_on_open(Path::new("C:\\Users\\ann\\Desktop\\setup.EXE")));
            assert!(runs_on_open(Path::new("C:\\Users\\ann\\Desktop\\run.bat")));
        }
        assert!(!runs_on_open(Path::new("/Users/ann/Desktop/photo.jpg")));
        assert!(!runs_on_open(Path::new("/Users/ann/Desktop/notes.txt")));
        assert!(!runs_on_open(Path::new("/Users/ann/Desktop/Folder")));
    }

    #[test]
    fn the_dialog_asks_in_the_interface_language() {
        assert_eq!(wording(Some("ru")).open, "Открыть");
        assert_eq!(wording(Some("es")).title, "¿Abrir este archivo?");
        assert_eq!(wording(Some("de-AT")).cancel, "Abbrechen");
        assert_eq!(wording(Some("fr-CA")).open, "Ouvrir");
        assert_eq!(wording(Some("it-CH")).cancel, "Annulla");
        assert_eq!(wording(Some("pt-BR")).cancel, "Cancelar");
        assert_eq!(wording(Some("ja-JP")).cancel, "キャンセル");
        assert_eq!(wording(Some("zh-CN")).cancel, "取消");
        assert_eq!(wording(Some("ko")).open, "Open");
        assert_eq!(wording(None).title, "Open this file?");
        assert!(question(Some("de"), "Fix.command").starts_with("„Fix.command“"));
        assert!(question(Some("fr"), "setup.pkg").starts_with("« setup.pkg »"));
        assert!(question(Some("zh"), "setup.pkg").starts_with("“setup.pkg”"));
        assert!(question(Some("ja"), "setup.pkg").starts_with("「setup.pkg」"));
        assert!(question(Some("pt"), "setup.pkg").starts_with("“setup.pkg”"));
        assert!(question(Some("it"), "setup.pkg").starts_with("«setup.pkg»"));
        assert!(question(Some("es"), "setup.pkg").contains("esta computadora"));
    }

    #[cfg(unix)]
    #[test]
    fn an_executable_file_without_an_extension_runs_and_a_marked_photo_does_not() {
        use std::os::unix::fs::PermissionsExt;
        let dir = std::env::temp_dir().join(format!("pile-launch-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let executable = std::fs::Permissions::from_mode(0o755);

        let tool = dir.join("tool");
        std::fs::write(&tool, "#!/bin/sh\n").unwrap();
        std::fs::set_permissions(&tool, executable.clone()).unwrap();
        let photo = dir.join("photo.jpg");
        std::fs::write(&photo, "jpeg").unwrap();
        std::fs::set_permissions(&photo, executable).unwrap();
        let readme = dir.join("README");
        std::fs::write(&readme, "text").unwrap();

        assert!(runs_on_open(&tool));
        assert!(!runs_on_open(&photo));
        assert!(!runs_on_open(&readme));
        // a folder is listed, not run, whatever its mode says
        assert!(!runs_on_open(&dir));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
