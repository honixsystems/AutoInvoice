// Page des conditions générales de vente, partagée par tous les modèles de facture.
// Import depuis un modèle : #import "/common/cgv.typ": cgv-page
// (le chemin commence par "/" car il est résolu depuis le dossier templates)
//
// - body  : texte des CGV. Rien n'est imprimé s'il est vide.
// - title : titre traduit, ex. "Conditions générales de vente".
// - size  : taille du texte en points (nombre). none = 0.5em, la taille d'origine.
// - fill  : couleur du texte.
#let cgv-page(body, title: "Conditions générales de vente", size: none, fill: black) = {
  if body == none or body == "" { return }

  // Le titre fait 9 pt (taille du texte des factures) et grandit avec le texte
  // pour toujours rester plus grand que lui.
  let title-size = if size != none { calc.max(9, size * 1.3) * 1pt } else { 1em }

  pagebreak()
  v(1em)
  text(size: title-size, fill: fill)[*#title*]
  v(1em)
  text(size: if size != none { size * 1pt } else { 0.5em }, fill: fill)[*#body*]
}
