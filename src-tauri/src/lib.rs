/// Version de l'application, lue depuis Cargo.toml.
/// Sert à vérifier que l'interface communique bien avec la partie Rust.
#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![app_version])
        .run(tauri::generate_context!())
        .expect("erreur au lancement d'Anymus");
}
