// Description neutre d'une facture, construite à partir des données envoyées par l'app,
// puis dessinée par le style choisi dans les paramètres (dossier styles/).
//
// Les montants (totaux, TVA, acompte) sont calculés par l'app : les modèles ne font que
// les afficher, ce qui garantit les mêmes chiffres dans le PDF et dans les factures
// électroniques (Peppol, Factur-X).
#import "/common/i18n.typ": translations
#import "/common/utils.typ": filled, format-date, format-money, format-number, format-rate, epc-qr-payload
#import "/styles/classique.typ" as classique
#import "/styles/moderne.typ" as moderne
#import "/styles/epure.typ" as epure

#let styles = (classique: classique, moderne: moderne, epure: epure)

// Lignes (libellé, valeur) d'un encadré, sans les valeurs vides.
#let rows(..pairs) = pairs.pos().filter(((label, value)) => filled(value))

/// Partie commune à tous les types de facture.
#let base-document(kind, inputs) = {
  let config = inputs.at("config", default: (:))
  let lang = config.at("language", default: "fr")
  let t = translations.at(lang, default: translations.fr)
  let biller = inputs.at("biller", default: (:))
  let recipient = inputs.at("recipient", default: (:))
  let cancellation = config.at("cancellation", default: false)
  let totals = inputs.at("totals")
  let currency = config.at("currency", default: "€")

  (
    kind: kind,
    lang: lang,
    t: t,
    style: config.at("style", default: "classique"),
    currency: currency,
    money: amount => format-money(amount, lang, currency),
    primary: rgb(config.at("primaryColor", default: "#000000")),
    title: if cancellation { t.cancellationInvoice } else { t.titles.at(kind) },
    number: config.at("invoiceId", default: ""),
    date: config.date,
    date-label: format-date(config.date, lang),
    cancellation: cancellation,
    biller: biller,
    recipient: (
      title: t.recipient.title,
      rows: rows(
        (t.recipient.name, recipient.at("name", default: "")),
        (t.recipient.phone, recipient.at("phone", default: "")),
        (t.recipient.email, recipient.at("email", default: "")),
        (t.recipient.address, recipient.at("address", default: "")),
        (t.recipient.vat, recipient.at("vat", default: "")),
      ),
    ),
    // Encadrés affichés à côté (ou sous) celui du client
    boxes: (),
    box-columns: 2,
    // Liste à puces sous les encadrés (ex. éléments livrés avec le véhicule)
    bullets: none,
    // Lignes détaillées (factures garage)
    items: none,
    // Lignes d'information au-dessus des totaux, et formule de calcul
    details: (),
    formula: none,
    totals: totals,
    notes: inputs.at("notes", default: ""),
    footer: config.at("footerText", default: ""),
    cgv: config.at("cgv", default: ""),
    cgv-size: config.at("cgvFontSize", default: none),
    payment: if not cancellation and filled(biller.at("iban", default: "")) {
      (
        owner: biller.name,
        iban: biller.iban,
        bic: biller.at("bic", default: ""),
        qr: epc-qr-payload(
          bic: biller.at("bic", default: ""),
          name: biller.name,
          iban: biller.iban,
          amount: totals.due,
          reference: config.at("invoiceId", default: ""),
        ),
      )
    } else { none },
    attachment: config.at("attachment", default: none),
  )
}

/// Lignes de totaux à afficher : ((libellé, montant), ...) et la ligne principale.
#let total-lines(doc) = {
  let t = doc.t
  let tot = doc.totals
  let lines = doc.details
  if doc.formula != none { lines.push((none, doc.formula)) }
  if tot.displayVat {
    lines.push((t.totalExclTax, (doc.money)(tot.totalExclVat)))
    for vat in tot.vatLines {
      lines.push((t.vat + " " + format-rate(vat.rate, doc.lang), (doc.money)(vat.amount)))
    }
    if tot.deposit != none { lines.push((t.totalInclTax, (doc.money)(tot.totalInclVat))) }
  } else {
    lines.push((t.subtotal, (doc.money)(tot.totalInclVat)))
  }
  if tot.deposit != none { lines.push((t.deposit, (doc.money)(tot.deposit))) }

  let grand = if doc.cancellation {
    (t.cancellationTotal, (doc.money)(tot.totalInclVat))
  } else if tot.displayVat and tot.deposit == none {
    (t.totalInclTax, (doc.money)(tot.due))
  } else {
    (t.total, (doc.money)(tot.due))
  }
  (lines: lines, grand: grand)
}

/// Dessine le document avec le style choisi.
#let render(doc) = {
  let style = styles.at(doc.style, default: classique)
  style.render(doc, total-lines(doc))

  // Facture électronique jointe au PDF (Factur-X)
  let a = doc.attachment
  if a != none {
    // Chemin depuis la racine : un chemin relatif serait préfixé par "common/" dans le PDF,
    // or Factur-X exige le nom exact « factur-x.xml ».
    pdf.embed(
      "/" + a.name,
      bytes(a.data),
      relationship: a.at("relationship", default: "alternative"),
      mime-type: a.at("mime", default: "text/xml"),
      description: a.at("description", default: none),
    )
  }
}
