//! Sauvegarde et restauration des données (base, paramètres, logo).
//!
//! - Avant chaque mise à jour de l'app, la base est copiée telle quelle (filet de sécurité
//!   avant les migrations).
//! - Une sauvegarde est une archive ZIP : autoinvoice.db (copie cohérente faite par l'app avec
//!   VACUUM INTO), les paramètres JSON, le logo et un manifest.json.
//! - Une restauration est préparée (fichiers extraits dans un dossier d'attente) puis appliquée
//!   au redémarrage suivant, avant que la base ne soit ouverte.
use serde::Serialize;
use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use tauri::Manager;
use zip::write::SimpleFileOptions;

const DB_FILE: &str = "autoinvoice.db";
const SETTINGS_FILES: [&str; 2] = ["company-settings.json", "app-settings.json"];
const LOGO_FILE: &str = "logo.png";
const PENDING_DIR: &str = "restauration-en-attente";
const VERSION_FILE: &str = "derniere-version.txt";

struct Paths {
    /// Dossier de la base SQLite (tauri-plugin-sql utilise app_config_dir)
    db_dir: PathBuf,
    /// Dossier des paramètres (tauri-plugin-store utilise app_data_dir)
    data_dir: PathBuf,
    /// Dossier du logo (BaseDirectory.AppLocalData)
    local_dir: PathBuf,
}

fn paths(app: &tauri::AppHandle) -> Result<Paths, String> {
    let p = app.path();
    Ok(Paths {
        db_dir: p.app_config_dir().map_err(|e| e.to_string())?,
        data_dir: p.app_data_dir().map_err(|e| e.to_string())?,
        local_dir: p.app_local_data_dir().map_err(|e| e.to_string())?,
    })
}

fn backups_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = paths(app)?.data_dir.join("backups");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn timestamp() -> String {
    chrono::Local::now().format("%Y-%m-%d_%H-%M-%S").to_string()
}

/// Copie la base et ses fichiers WAL/SHM dans `dest`.
fn copy_database(db_dir: &Path, dest: &Path) -> Result<(), String> {
    fs::create_dir_all(dest).map_err(|e| e.to_string())?;
    for suffix in ["", "-wal", "-shm"] {
        let name = format!("{DB_FILE}{suffix}");
        let source = db_dir.join(&name);
        if source.exists() {
            fs::copy(&source, dest.join(&name)).map_err(|e| format!("Copie de {name} : {e}"))?;
        }
    }
    Ok(())
}

/// Au démarrage : copie de la base si la version de l'app a changé depuis le dernier lancement.
pub fn backup_before_update(app: &tauri::AppHandle) -> Result<(), String> {
    let p = paths(app)?;
    let current = app.package_info().version.to_string();
    let version_file = p.data_dir.join(VERSION_FILE);
    let previous = fs::read_to_string(&version_file).ok().map(|v| v.trim().to_string());

    if previous.as_deref() != Some(current.as_str()) && p.db_dir.join(DB_FILE).exists() {
        let label = previous.unwrap_or_else(|| "precedente".into());
        let dest = backups_path(app)?.join(format!("avant-mise-a-jour-v{label}_{}", timestamp()));
        copy_database(&p.db_dir, &dest)?;
    }
    fs::create_dir_all(&p.data_dir).map_err(|e| e.to_string())?;
    fs::write(&version_file, current).map_err(|e| e.to_string())
}

/// Au démarrage : applique une restauration préparée lors de la session précédente.
pub fn apply_pending_restore(app: &tauri::AppHandle) -> Result<(), String> {
    let p = paths(app)?;
    let pending = p.data_dir.join(PENDING_DIR);
    if !pending.join(DB_FILE).exists() {
        return Ok(());
    }
    // On garde les données actuelles au cas où
    let safety = backups_path(app)?.join(format!("avant-restauration_{}", timestamp()));
    copy_database(&p.db_dir, &safety)?;

    fs::create_dir_all(&p.db_dir).map_err(|e| e.to_string())?;
    for suffix in ["-wal", "-shm"] {
        let _ = fs::remove_file(p.db_dir.join(format!("{DB_FILE}{suffix}")));
    }
    fs::copy(pending.join(DB_FILE), p.db_dir.join(DB_FILE)).map_err(|e| e.to_string())?;
    for name in SETTINGS_FILES {
        if pending.join(name).exists() {
            fs::copy(pending.join(name), p.data_dir.join(name)).map_err(|e| e.to_string())?;
        }
    }
    let logo = p.local_dir.join(LOGO_FILE);
    if pending.join(LOGO_FILE).exists() {
        fs::create_dir_all(&p.local_dir).map_err(|e| e.to_string())?;
        fs::copy(pending.join(LOGO_FILE), &logo).map_err(|e| e.to_string())?;
    } else {
        let _ = fs::remove_file(&logo);
    }
    fs::remove_dir_all(&pending).map_err(|e| e.to_string())
}

/// Dossier des sauvegardes automatiques (créé si besoin).
#[tauri::command]
pub fn backups_dir(app: tauri::AppHandle) -> Result<String, String> {
    Ok(backups_path(&app)?.to_string_lossy().into_owned())
}

/// Crée une archive de sauvegarde à `dest_path` à partir de la copie de la base `snapshot_path`
/// (faite par l'app avec VACUUM INTO). La copie temporaire est supprimée ensuite.
#[tauri::command]
pub fn create_backup(app: tauri::AppHandle, snapshot_path: String, dest_path: String) -> Result<(), String> {
    let p = paths(&app)?;
    let result = (|| -> Result<(), String> {
        let file = fs::File::create(&dest_path).map_err(|e| format!("Création de la sauvegarde : {e}"))?;
        let mut zip = zip::ZipWriter::new(file);
        let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        let mut add = |name: &str, path: &Path| -> Result<(), String> {
            let data = fs::read(path).map_err(|e| format!("Lecture de {name} : {e}"))?;
            zip.start_file(name, options).map_err(|e| e.to_string())?;
            zip.write_all(&data).map_err(|e| e.to_string())
        };
        add(DB_FILE, Path::new(&snapshot_path))?;
        for name in SETTINGS_FILES {
            let path = p.data_dir.join(name);
            if path.exists() {
                add(name, &path)?;
            }
        }
        let logo = p.local_dir.join(LOGO_FILE);
        if logo.exists() {
            add(LOGO_FILE, &logo)?;
        }
        let manifest = serde_json::json!({
            "application": "AutoInvoice",
            "version": app.package_info().version.to_string(),
            "createdAt": chrono::Local::now().to_rfc3339(),
        });
        zip.start_file("manifest.json", options).map_err(|e| e.to_string())?;
        zip.write_all(manifest.to_string().as_bytes()).map_err(|e| e.to_string())?;
        zip.finish().map_err(|e| e.to_string())?;
        Ok(())
    })();
    let _ = fs::remove_file(&snapshot_path);
    if result.is_err() {
        let _ = fs::remove_file(&dest_path);
    }
    result
}

#[derive(Serialize)]
pub struct BackupFile {
    name: String,
    path: String,
    size: u64,
    /// Date de modification (secondes depuis 1970)
    modified: u64,
}

/// Liste les archives de sauvegarde du dossier des sauvegardes, des plus récentes aux plus anciennes.
#[tauri::command]
pub fn list_backups(app: tauri::AppHandle) -> Result<Vec<BackupFile>, String> {
    let mut files: Vec<BackupFile> = fs::read_dir(backups_path(&app)?)
        .map_err(|e| e.to_string())?
        .filter_map(|entry| entry.ok())
        .filter(|entry| entry.path().extension().is_some_and(|ext| ext == "zip"))
        .filter_map(|entry| {
            let meta = entry.metadata().ok()?;
            Some(BackupFile {
                name: entry.file_name().to_string_lossy().into_owned(),
                path: entry.path().to_string_lossy().into_owned(),
                size: meta.len(),
                modified: meta
                    .modified()
                    .ok()?
                    .duration_since(std::time::UNIX_EPOCH)
                    .ok()?
                    .as_secs(),
            })
        })
        .collect();
    files.sort_by(|a, b| b.modified.cmp(&a.modified));
    Ok(files)
}

/// Supprime les sauvegardes automatiques (préfixe donné) au-delà des `keep` plus récentes.
#[tauri::command]
pub fn prune_backups(app: tauri::AppHandle, prefix: String, keep: usize) -> Result<usize, String> {
    let old: Vec<BackupFile> = list_backups(app)?
        .into_iter()
        .filter(|f| f.name.starts_with(&prefix))
        .skip(keep)
        .collect();
    for file in &old {
        fs::remove_file(&file.path).map_err(|e| e.to_string())?;
    }
    Ok(old.len())
}

/// Vérifie une archive de sauvegarde et la prépare pour être appliquée au prochain démarrage.
#[tauri::command]
pub fn prepare_restore(app: tauri::AppHandle, source_path: String) -> Result<(), String> {
    let p = paths(&app)?;
    let file = fs::File::open(&source_path).map_err(|e| format!("Ouverture de la sauvegarde : {e}"))?;
    let mut archive = zip::ZipArchive::new(file).map_err(|_| "Ce fichier n'est pas une sauvegarde AutoInvoice valide.".to_string())?;

    // La base doit être une vraie base SQLite
    let mut header = [0u8; 16];
    archive
        .by_name(DB_FILE)
        .map_err(|_| "La sauvegarde ne contient pas de base de données.".to_string())?
        .read_exact(&mut header)
        .map_err(|e| e.to_string())?;
    if &header != b"SQLite format 3\0" {
        return Err("La base de données de la sauvegarde est invalide.".into());
    }

    let pending = p.data_dir.join(PENDING_DIR);
    let _ = fs::remove_dir_all(&pending);
    fs::create_dir_all(&pending).map_err(|e| e.to_string())?;
    for name in [DB_FILE, SETTINGS_FILES[0], SETTINGS_FILES[1], LOGO_FILE] {
        if let Ok(mut entry) = archive.by_name(name) {
            let mut data = Vec::new();
            entry.read_to_end(&mut data).map_err(|e| e.to_string())?;
            fs::write(pending.join(name), data).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}
