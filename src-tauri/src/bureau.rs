//! Intégration au bureau Windows (V2.5, étape 11) : effet Mica sombre sous Windows 11, icône dans la
//! zone de notification avec son menu, raccourci global qui ouvre la capture depuis n'importe quelle
//! application. Les extensions utilisées sont les extensions officielles de Tauri 2.

use std::str::FromStr;
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::window::{Effect, EffectsBuilder};
use tauri::{AppHandle, Emitter, Manager, WebviewWindow};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

/// Événements envoyés à l'interface.
pub const EVT_CAPTURE: &str = "anymus://capture";
pub const EVT_FOCUS: &str = "anymus://focus";

/// État de l'intégration : Mica posé ou non, raccourci global actif.
pub struct Bureau {
    pub mica: bool,
    pub raccourci: Mutex<Option<String>>,
}

/// Affiche la fenêtre principale et lui donne le focus (depuis la zone de notification ou le raccourci).
pub fn montrer(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// Windows 11 = Windows 10.0 à partir de la version 22000. Lue dans le registre, sans fenêtre de console.
#[cfg(windows)]
fn windows_11() -> bool {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let sortie = std::process::Command::new("reg")
        .args(["query", r"HKLM\SOFTWARE\Microsoft\Windows NT\CurrentVersion", "/v", "CurrentBuildNumber"])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
    let Ok(sortie) = sortie else { return false };
    String::from_utf8_lossy(&sortie.stdout)
        .split_whitespace()
        .last()
        .and_then(|n| n.parse::<u32>().ok())
        .is_some_and(|n| n >= 22000)
}

#[cfg(not(windows))]
fn windows_11() -> bool {
    false
}

/// Mica sombre sous Windows 11 (neutre, sans reflet coloré). Renvoie faux sous Windows 10 ou en cas
/// d'échec : l'interface garde alors son fond opaque #0A0A0C.
pub fn poser_mica(w: &WebviewWindow) -> bool {
    windows_11() && w.set_effects(EffectsBuilder::new().effect(Effect::MicaDark).build()).is_ok()
}

/// Icône Anymus dans la zone de notification : Ouvrir, Capturer, Focus 25 min, Quitter.
/// Un clic gauche sur l'icône affiche la fenêtre.
pub fn installer_zone(app: &AppHandle) -> tauri::Result<()> {
    let ouvrir = MenuItem::with_id(app, "ouvrir", "Ouvrir Anymus", true, None::<&str>)?;
    let capturer = MenuItem::with_id(app, "capturer", "Capturer…", true, None::<&str>)?;
    let focus = MenuItem::with_id(app, "focus25", "Focus 25 min", true, None::<&str>)?;
    let separateur = PredefinedMenuItem::separator(app)?;
    let quitter = MenuItem::with_id(app, "quitter", "Quitter", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&ouvrir, &capturer, &focus, &separateur, &quitter])?;
    let mut b = TrayIconBuilder::with_id("anymus")
        .tooltip("Anymus")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| match e.id().as_ref() {
            "ouvrir" => montrer(app),
            "capturer" => {
                montrer(app);
                let _ = app.emit(EVT_CAPTURE, ());
            }
            "focus25" => {
                montrer(app);
                let _ = app.emit(EVT_FOCUS, 25);
            }
            "quitter" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                montrer(tray.app_handle());
            }
        });
    if let Some(icone) = app.default_window_icon() {
        b = b.icon(icone.clone());
    }
    b.build(app)?;
    Ok(())
}

/// Extension du raccourci global : quel que soit le raccourci enregistré, il ouvre la capture.
pub fn extension_raccourci() -> tauri::plugin::TauriPlugin<tauri::Wry> {
    tauri_plugin_global_shortcut::Builder::new()
        .with_handler(|app, _raccourci, evt| {
            if evt.state == ShortcutState::Pressed {
                montrer(app);
                let _ = app.emit(EVT_CAPTURE, ());
            }
        })
        .build()
}

/// Lit un raccourci écrit comme « Ctrl+Shift+Space ».
pub fn lire_raccourci(texte: &str) -> Result<Shortcut, String> {
    Shortcut::from_str(texte).map_err(|_| "raccourci_invalide".to_string())
}

/// Enregistre le raccourci global. Le nouveau est d'abord enregistré, puis l'ancien retiré : si
/// Windows refuse le nouveau (déjà pris par une autre application), l'ancien reste actif.
pub fn enregistrer_raccourci(app: &AppHandle, texte: &str) -> Result<(), String> {
    let nouveau = lire_raccourci(texte)?;
    let gs = app.global_shortcut();
    let etat = app.state::<Bureau>();
    let mut actuel = etat.raccourci.lock().map_err(|_| "base_verrouillee".to_string())?;
    let ancien = actuel.as_deref().and_then(|t| lire_raccourci(t).ok());
    if ancien != Some(nouveau) {
        gs.register(nouveau).map_err(|_| "raccourci_indisponible".to_string())?;
        if let Some(a) = ancien {
            let _ = gs.unregister(a);
        }
    }
    *actuel = Some(texte.to_string());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn raccourcis_lus() {
        assert!(lire_raccourci("Ctrl+Shift+Space").is_ok());
        assert!(lire_raccourci("Alt+F2").is_ok());
        assert_eq!(lire_raccourci("Ctrl+Shift+Space"), lire_raccourci("ctrl+shift+space"));
        assert!(lire_raccourci("Ctrl+").is_err());
        assert!(lire_raccourci("n'importe quoi").is_err());
    }
}
