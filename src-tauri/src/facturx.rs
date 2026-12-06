//! Métadonnées Factur-X d'un PDF/A-3 produit par Typst.
//!
//! Typst sait produire un PDF/A-3b avec le XML de la facture en pièce jointe, mais pas
//! ajouter les métadonnées XMP propres à Factur-X (espace de noms `fx` et schéma
//! d'extension PDF/A). On les ajoute par mise à jour incrémentale : le PDF d'origine
//! reste intact et une nouvelle version du flux XMP est ajoutée en fin de fichier,
//! comme le prévoit la norme PDF.

const FX_NAMESPACE: &str = "urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#";

/// Ajoute les métadonnées Factur-X. `conformance` : "MINIMUM", "BASIC WL", "BASIC",
/// "EN 16931" ou "EXTENDED".
pub fn add_facturx_metadata(pdf: &[u8], file_name: &str, conformance: &str) -> Result<Vec<u8>, String> {
    let trailer_pos = rfind(pdf, b"trailer").ok_or("PDF sans trailer")?;
    let trailer = &pdf[trailer_pos..];
    let root = reference_after(trailer, b"/Root").ok_or("Trailer sans /Root")?;
    let size = number_after(trailer, b"/Size").ok_or("Trailer sans /Size")?;
    let prev_xref = number_after(trailer, b"startxref").ok_or("PDF sans startxref")?;
    let info = reference_after(trailer, b"/Info");
    let id = raw_array_after(trailer, b"/ID");

    let catalog = object_body(pdf, root).ok_or("Catalogue introuvable")?;
    let metadata = reference_after(catalog, b"/Metadata").ok_or("Catalogue sans /Metadata")?;
    let metadata_body = object_body(pdf, metadata).ok_or("Flux XMP introuvable")?;
    let xmp = stream_content(metadata_body).ok_or("Flux XMP illisible")?;
    let xmp = std::str::from_utf8(xmp).map_err(|_| "XMP non UTF-8")?;
    if xmp.contains(FX_NAMESPACE) {
        return Ok(pdf.to_vec());
    }
    let new_xmp = patch_xmp(xmp, file_name, conformance)?;

    // Mise à jour incrémentale : nouvel objet XMP (même numéro), xref et trailer
    let mut out = pdf.to_vec();
    if !out.ends_with(b"\n") {
        out.push(b'\n');
    }
    let object_offset = out.len();
    out.extend_from_slice(
        format!(
            "{} 0 obj\n<< /Type /Metadata /Subtype /XML /Length {} >>\nstream\n",
            metadata,
            new_xmp.len()
        )
        .as_bytes(),
    );
    out.extend_from_slice(new_xmp.as_bytes());
    out.extend_from_slice(b"\nendstream\nendobj\n");

    let xref_offset = out.len();
    let mut trailer = format!("/Size {} /Root {} 0 R /Prev {}", size, root, prev_xref);
    if let Some(info) = info {
        trailer.push_str(&format!(" /Info {} 0 R", info));
    }
    if let Some(id) = id {
        trailer.push_str(&format!(" /ID {}", id));
    }
    out.extend_from_slice(
        format!(
            "xref\n0 1\n0000000000 65535 f \n{} 1\n{:010} 00000 n \ntrailer\n<< {} >>\nstartxref\n{}\n%%EOF\n",
            metadata, object_offset, trailer, xref_offset
        )
        .as_bytes(),
    );
    Ok(out)
}

fn patch_xmp(xmp: &str, file_name: &str, conformance: &str) -> Result<String, String> {
    let description = format!(
        "<rdf:Description rdf:about=\"\" xmlns:fx=\"{ns}\">\
<fx:DocumentType>INVOICE</fx:DocumentType>\
<fx:DocumentFileName>{file}</fx:DocumentFileName>\
<fx:Version>1.0</fx:Version>\
<fx:ConformanceLevel>{level}</fx:ConformanceLevel>\
</rdf:Description>",
        ns = FX_NAMESPACE,
        file = file_name,
        level = conformance
    );
    let property = |name: &str, text: &str| {
        format!(
            "<rdf:li rdf:parseType=\"Resource\">\
<pdfaProperty:name>{name}</pdfaProperty:name>\
<pdfaProperty:valueType>Text</pdfaProperty:valueType>\
<pdfaProperty:category>external</pdfaProperty:category>\
<pdfaProperty:description>{text}</pdfaProperty:description>\
</rdf:li>"
        )
    };
    let schema = format!(
        "<rdf:li rdf:parseType=\"Resource\">\
<pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>\
<pdfaSchema:namespaceURI>{ns}</pdfaSchema:namespaceURI>\
<pdfaSchema:prefix>fx</pdfaSchema:prefix>\
<pdfaSchema:property><rdf:Seq>{a}{b}{c}{d}</rdf:Seq></pdfaSchema:property>\
</rdf:li>",
        ns = FX_NAMESPACE,
        a = property("DocumentFileName", "The name of the embedded XML document"),
        b = property("DocumentType", "The type of the hybrid document in capital letters, e.g. INVOICE or ORDER"),
        c = property("Version", "The actual version of the standard applying to the embedded XML document"),
        d = property("ConformanceLevel", "The conformance level of the embedded XML document"),
    );

    let mut xmp = xmp.to_string();
    // Schéma d'extension : dans la liste existante (Typst en écrit une pour PDF/A), sinon on la crée
    if let Some(pos) = xmp.find("<pdfaExtension:schemas><rdf:Bag>") {
        xmp.insert_str(pos + "<pdfaExtension:schemas><rdf:Bag>".len(), &schema);
    } else {
        let block = format!(
            "<rdf:Description rdf:about=\"\" xmlns:pdfaExtension=\"http://www.aiim.org/pdfa/ns/extension/\" \
xmlns:pdfaSchema=\"http://www.aiim.org/pdfa/ns/schema#\" xmlns:pdfaProperty=\"http://www.aiim.org/pdfa/ns/property#\">\
<pdfaExtension:schemas><rdf:Bag>{schema}</rdf:Bag></pdfaExtension:schemas></rdf:Description>"
        );
        let end = xmp.find("</rdf:RDF>").ok_or("XMP sans </rdf:RDF>")?;
        xmp.insert_str(end, &block);
    }
    let end = xmp.find("</rdf:RDF>").ok_or("XMP sans </rdf:RDF>")?;
    xmp.insert_str(end, &description);
    Ok(xmp)
}

// --- Lecture minimale de la structure PDF produite par Typst (xref classique) ---

fn find(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).position(|w| w == needle)
}

fn rfind(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).rposition(|w| w == needle)
}

fn skip_ws(data: &[u8], mut i: usize) -> usize {
    while i < data.len() && data[i].is_ascii_whitespace() {
        i += 1;
    }
    i
}

fn read_number(data: &[u8], i: usize) -> Option<(u64, usize)> {
    let start = skip_ws(data, i);
    let mut end = start;
    while end < data.len() && data[end].is_ascii_digit() {
        end += 1;
    }
    std::str::from_utf8(&data[start..end]).ok()?.parse().ok().map(|n| (n, end))
}

fn number_after(data: &[u8], key: &[u8]) -> Option<u64> {
    let pos = rfind(data, key)? + key.len();
    read_number(data, pos).map(|(n, _)| n)
}

/// "/Key 12 0 R" -> 12
fn reference_after(data: &[u8], key: &[u8]) -> Option<u64> {
    let pos = find(data, key)? + key.len();
    let (number, next) = read_number(data, pos)?;
    let (_, next) = read_number(data, next)?;
    (data.get(skip_ws(data, next))? == &b'R').then_some(number)
}

/// "/ID [(...) (...)]" -> "[(...) (...)]"
fn raw_array_after(data: &[u8], key: &[u8]) -> Option<String> {
    let start = find(data, key)? + key.len();
    let open = start + find(&data[start..], b"[")?;
    let close = open + find(&data[open..], b"]")?;
    String::from_utf8(data[open..=close].to_vec()).ok()
}

/// Contenu entre "N 0 obj" et "endobj" (dernière version de l'objet dans le fichier).
fn object_body(pdf: &[u8], number: u64) -> Option<&[u8]> {
    let header = format!("\n{} 0 obj", number);
    let start = rfind(pdf, header.as_bytes())? + header.len();
    let end = start + find(&pdf[start..], b"endobj")?;
    Some(&pdf[start..end])
}

fn stream_content(body: &[u8]) -> Option<&[u8]> {
    let length = number_after(&body[..find(body, b"stream")?], b"/Length")? as usize;
    let mut start = find(body, b"stream")? + b"stream".len();
    if body.get(start) == Some(&b'\r') {
        start += 1;
    }
    if body.get(start) == Some(&b'\n') {
        start += 1;
    }
    body.get(start..start + length)
}
