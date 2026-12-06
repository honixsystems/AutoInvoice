//! Export des factures : PDF (+ facture électronique Peppol UBL) et export comptable en ZIP.
//!
//! L'écriture se fait côté Rust : les fichiers XML à côté des PDF et les archives ne sont pas
//! dans le périmètre de fichiers autorisé au frontend.
use base64::Engine;
use serde::Deserialize;
use serde_json::Value;
use std::fs::File;
use std::io::Write;
use std::path::Path;
use zip::write::SimpleFileOptions;

use crate::typst::{render_pdf, PdfOptions};

/// Emplacement, dans le XML Peppol, du PDF encodé en base64 (pièce jointe visuelle).
const PDF_PLACEHOLDER: &str = "{{PDF_BASE64}}";

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InvoiceExport {
    /// Nom de fichier sans extension, ex. "facture-2026-0001"
    pub file_name: String,
    pub template: String,
    pub data: Value,
    #[serde(default)]
    pub options: PdfOptions,
    /// Facture Peppol UBL, enregistrée à côté du PDF
    pub xml: Option<String>,
}

struct RenderedInvoice {
    pdf: Vec<u8>,
    xml: Option<String>,
}

fn render(app: &tauri::AppHandle, invoice: &InvoiceExport) -> Result<RenderedInvoice, String> {
    let pdf = render_pdf(app, &invoice.template, invoice.data.clone(), &invoice.options)?;
    let xml = invoice.xml.as_ref().map(|xml| {
        xml.replace(PDF_PLACEHOLDER, &base64::engine::general_purpose::STANDARD.encode(&pdf))
    });
    Ok(RenderedInvoice { pdf, xml })
}

/// Génère la facture et l'enregistre à `pdf_path`. Renvoie le chemin du XML Peppol s'il y en a un.
#[tauri::command]
pub fn export_invoice(
    app: tauri::AppHandle,
    pdf_path: String,
    invoice: InvoiceExport,
) -> Result<Option<String>, String> {
    let rendered = render(&app, &invoice)?;
    std::fs::write(&pdf_path, &rendered.pdf).map_err(|e| format!("Écriture du PDF : {e}"))?;
    match rendered.xml {
        Some(xml) => {
            let xml_path = Path::new(&pdf_path).with_extension("xml");
            std::fs::write(&xml_path, xml).map_err(|e| format!("Écriture du XML : {e}"))?;
            Ok(Some(xml_path.to_string_lossy().into_owned()))
        }
        None => Ok(None),
    }
}

/// Export comptable : une archive ZIP avec les PDF (et XML) de chaque facture et un récapitulatif.
#[tauri::command]
pub fn export_accounting(
    app: tauri::AppHandle,
    zip_path: String,
    invoices: Vec<InvoiceExport>,
    spreadsheet: Vec<u8>,
    spreadsheet_name: String,
) -> Result<usize, String> {
    let file = File::create(&zip_path).map_err(|e| format!("Création de l'archive : {e}"))?;
    let mut zip = zip::ZipWriter::new(file);
    let options = SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    let io = |e: std::io::Error| e.to_string();
    let zip_err = |e: zip::result::ZipError| e.to_string();

    zip.start_file(&spreadsheet_name, options).map_err(zip_err)?;
    zip.write_all(&spreadsheet).map_err(io)?;

    for invoice in &invoices {
        let rendered = render(&app, invoice).map_err(|e| format!("{} : {e}", invoice.file_name))?;
        zip.start_file(format!("factures/{}.pdf", invoice.file_name), options).map_err(zip_err)?;
        zip.write_all(&rendered.pdf).map_err(io)?;
        if let Some(xml) = rendered.xml {
            zip.start_file(format!("factures/{}.xml", invoice.file_name), options).map_err(zip_err)?;
            zip.write_all(xml.as_bytes()).map_err(io)?;
        }
    }
    zip.finish().map_err(zip_err)?;
    Ok(invoices.len())
}
