mod backup;
mod export;
mod facturx;
mod migrations;
mod typst;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_sql::Builder::new()
                .add_migrations("sqlite:autoinvoice.db", migrations::get_migrations())
                .build(),
        )
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_store::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // Avant que la base ne soit ouverte par l'app : restauration demandée, puis copie de
            // sécurité si l'app vient d'être mise à jour (les migrations vont s'appliquer).
            if let Err(e) = backup::apply_pending_restore(app.handle()) {
                eprintln!("Restauration de la sauvegarde impossible : {e}");
            }
            if let Err(e) = backup::backup_before_update(app.handle()) {
                eprintln!("Copie de sécurité avant mise à jour impossible : {e}");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            typst::generate_pdf,
            export::export_invoice,
            export::export_accounting,
            backup::backups_dir,
            backup::create_backup,
            backup::list_backups,
            backup::prune_backups,
            backup::prepare_restore
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
