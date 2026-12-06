use serde::Deserialize;
use serde_json::Value;
use std::fs;
use std::fs::read;
use tauri::Manager;
use typst::ecow::EcoVec;
use typst::foundations::{Array, Dict, IntoValue, Str};
use typst_as_lib::cached_file_resolver::IntoCachedFileResolver;
use typst_as_lib::file_resolver::FileSystemResolver;
use typst_as_lib::TypstEngine;

use crate::facturx;

/// Options de génération envoyées par l'app.
#[derive(Debug, Default, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PdfOptions {
    /// Produire un PDF/A-3b (archivage, obligatoire pour Factur-X)
    #[serde(default)]
    pub pdf_a: bool,
    /// Ajouter les métadonnées Factur-X (le XML est joint par le modèle, cf. config.attachment)
    #[serde(default)]
    pub facturx: Option<FacturxOptions>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FacturxOptions {
    pub file_name: String,
    pub conformance: String,
}

/// Génère le PDF d'une facture (aperçu dans l'app).
#[tauri::command]
pub fn generate_pdf(
    app: tauri::AppHandle,
    template_name: &str,
    data: Value,
    options: Option<PdfOptions>,
) -> Result<Vec<u8>, String> {
    render_pdf(&app, template_name, data, &options.unwrap_or_default())
}

/// Compile un modèle Typst avec les données de la facture et renvoie le PDF.
pub fn render_pdf(
    app: &tauri::AppHandle,
    template_name: &str,
    data: Value,
    options: &PdfOptions,
) -> Result<Vec<u8>, String> {
    let template_content = load_template(app, template_name)?;
    let resource_dir = app.path().resource_dir().map_err(|e| e.to_string())?;
    let typst_dir = resource_dir.join("resources/typst");
    let template_id = format!(
        "{}/resources/typst/templates/{}.typ",
        resource_dir.display(),
        template_name
    );
    let fonts = ["Geist-Regular.ttf", "Geist-SemiBold.ttf"]
        .iter()
        .map(|name| read(typst_dir.join("fonts").join(name)).map_err(|e| format!("Police {name} : {e}")))
        .collect::<Result<Vec<_>, _>>()?;
    let dict = convert_json_to_dict(data)?;

    let mut builder = TypstEngine::builder()
        .fonts(fonts)
        .add_file_resolver(
            FileSystemResolver::new(typst_dir.join("templates"))
                .local_package_root(typst_dir.join("packages"))
                .into_cached(),
        )
        .with_static_source_file_resolver([(template_id.as_str(), template_content.as_str())]);
    builder.comemo_evict_max_age(Some(60_000));
    let engine = builder.build();

    let doc = engine
        .compile_with_input(template_id.as_str(), dict)
        .output
        .map_err(|errors| format!("Erreur de compilation Typst :\n{:?}", errors))?;

    let mut pdf_options = typst_pdf::PdfOptions::default();
    if options.pdf_a || options.facturx.is_some() {
        pdf_options.standards = typst_pdf::PdfStandards::new(&[typst_pdf::PdfStandard::A_3b])
            .map_err(|e| e.to_string())?;
    }
    let pdf = typst_pdf::pdf(&doc, &pdf_options).map_err(|e| format!("Erreur PDF : {:?}", e))?;

    match &options.facturx {
        Some(fx) => facturx::add_facturx_metadata(&pdf, &fx.file_name, &fx.conformance),
        None => Ok(pdf),
    }
}

fn convert_json_to_dict(value: Value) -> Result<Dict, String> {
    match value {
        Value::Object(map) => {
            let mut dict = Dict::new();
            for (key, value) in map {
                dict.insert(Str::from(key), convert_json_to_value(value)?);
            }
            Ok(dict)
        }
        _ => Err("Les données doivent être un objet JSON".to_string()),
    }
}

fn convert_json_to_value(value: Value) -> Result<typst::foundations::Value, String> {
    match value {
        Value::Null => Ok(typst::foundations::Value::None),
        Value::Bool(b) => Ok(b.into_value()),
        Value::Number(n) => {
            if let Some(i) = n.as_i64() {
                Ok(i.into_value())
            } else if let Some(f) = n.as_f64() {
                Ok(f.into_value())
            } else {
                Err("Nombre non supporté".to_string())
            }
        }
        Value::String(s) => Ok(s.into_value()),
        Value::Array(arr) => {
            // Vérifier si c'est un tableau d'octets (Uint8Array). Un tableau vide reste un
            // tableau (liste vide), sauf s'il s'agit d'un logo absent : les modèles gèrent les deux.
            if !arr.is_empty()
                && arr
                    .iter()
                    .all(|v| v.is_number() && v.as_i64().map_or(false, |n| n >= 0 && n <= 255))
            {
                // Convertir en bytes
                let bytes: Vec<u8> = arr
                    .iter()
                    .filter_map(|v| v.as_i64().map(|n| n as u8))
                    .collect();
                Ok(typst::foundations::Value::Bytes(
                    typst::foundations::Bytes::new(bytes),
                ))
            } else {
                // Traitement normal pour les autres types de tableaux
                let values: Result<Vec<_>, _> =
                    arr.into_iter().map(convert_json_to_value).collect();
                match values {
                    Ok(v) => Ok(typst::foundations::Value::Array(Array::from(EcoVec::from(
                        v,
                    )))),
                    Err(e) => Err(e),
                }
            }
        }
        Value::Object(map) => {
            let dict = convert_json_to_dict(Value::Object(map))?;
            Ok(dict.into_value())
        }
    }
}

fn load_template(app: &tauri::AppHandle, template_name: &str) -> Result<String, String> {
    println!("Chargement du template: {}", template_name);
    let template_path = format!("resources/typst/templates/{}.typ", template_name);
    let tauri_path = app.path().resource_dir().unwrap().join(template_path);
    println!("Chemin du template: {}", tauri_path.display());

    match fs::read_to_string(&tauri_path) {
        Ok(content) => {
            println!(
                "Template chargé avec succès, taille: {} octets",
                content.len()
            );
            Ok(content)
        }
        Err(e) => {
            println!("Erreur lors du chargement du template: {}", e);
            Err(format!(
                "Erreur lors du chargement du template {}: {}",
                template_name, e
            ))
        }
    }
}
