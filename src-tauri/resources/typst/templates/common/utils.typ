// Fonctions utilitaires partagées par tous les modèles et tous les styles.
#import "@local/datify:0.1.3": custom-date-format

/// Vrai si la valeur est renseignée (ni none, ni chaîne vide).
#let filled(value) = value != none and value != ""

/// "2026-12-06" -> datetime
#let parse-date(date-str) = {
  let parts = date-str.split("-")
  if parts.len() != 3 {
    panic("Format de date invalide : " + date-str + " (format attendu : AAAA-MM-JJ)")
  }
  datetime(year: int(parts.at(0)), month: int(parts.at(1)), day: int(parts.at(2)))
}

/// "2026-12-06" -> "06/12/2026"
#let format-date(date-str, lang) = custom-date-format(parse-date(date-str), "DD/MM/YYYY", lang)

// Montant arrondi au centime, découpé en unités et centimes.
#let split-amount(amount) = {
  let cents = int(calc.round(calc.abs(amount) * 100))
  (negative: amount < 0 and cents > 0, units: calc.quo(cents, 100), cents: calc.rem(cents, 100))
}

#let two-digits(n) = if n < 10 { "0" + str(n) } else { str(n) }

// Insère un séparateur de milliers : 1234567 -> "1 234 567"
#let group-thousands(units, separator) = {
  let digits = str(units).clusters()
  let out = ""
  for (i, digit) in digits.enumerate() {
    if i > 0 and calc.rem(digits.len() - i, 3) == 0 { out += separator }
    out += digit
  }
  out
}

/// 1234.5 -> "1 234,50" (fr), "1,234.50" (en), "1.234,50" (de)
#let format-number(amount, lang) = {
  let p = split-amount(amount)
  let (thousands, decimal) = if lang == "en" { (",", ".") } else if lang == "de" { (".", ",") } else { ("\u{00A0}", ",") }
  (if p.negative { "-" } else { "" }) + group-thousands(p.units, thousands) + decimal + two-digits(p.cents)
}

/// Quantité sans zéros inutiles : 85000 -> "85 000", 1.5 -> "1,5", 2 -> "2"
#let format-quantity(amount, lang) = format-number(amount, lang).trim("0", at: end).trim(",", at: end).trim(".", at: end)

/// 1234.5 -> "1 234,50 €" (fr/de) ou "€1,234.50" (en)
#let format-money(amount, lang, currency) = {
  if lang == "en" { currency + format-number(amount, lang) } else { format-number(amount, lang) + "\u{00A0}" + currency }
}

/// 21 -> "21 %", 5.5 -> "5,5 %" (fr/de) ou "5.5%" (en)
#let format-rate(rate, lang) = {
  let value = if calc.fract(rate) == 0 { str(int(rate)) } else {
    let s = str(calc.round(rate, digits: 2))
    if lang == "en" { s } else { s.replace(".", ",") }
  }
  if lang == "en" { value + "%" } else { value + "\u{00A0}%" }
}

/// Contenu du QR code de virement SEPA, selon la norme EPC069-12.
/// La référence (numéro de facture) va sur la ligne « communication libre » (ligne 11).
#let epc-qr-payload(bic: "", name: "", iban: "", amount: 0, reference: "") = {
  let p = split-amount(amount)
  let value = if amount > 0 { "EUR" + str(p.units) + "." + two-digits(p.cents) } else { "" }
  ("BCD", "001", "1", "SCT", bic.replace(" ", ""), name, iban.replace(" ", ""), value, "", "", reference).join("\n")
}
