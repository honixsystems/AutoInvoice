// Style « Classique » : la mise en page historique d'AutoInvoice (style par défaut).
// Logo à gauche, émetteur à droite, encadrés gris arrondis, totaux alignés à droite.
#import "@local/codetastic:0.2.2": qrcode
#import "/common/utils.typ": filled, format-quantity, format-rate
#import "/common/cgv.typ": cgv-page

#let grayish = rgb("#fafafa")
#let more-grayish = rgb("#f0f0f0")
#let text-primary = rgb("#0f0f0f")
#let text-secondary = rgb("#3c3c3c")

#let info-box(doc, section) = box(fill: grayish, stroke: more-grayish, radius: 0.5em, inset: 1em, width: 100%)[
  #h(0.4em)
  #text(fill: doc.primary, size: 1.2em, baseline: 0.5em)[*#section.title*]
  #table(
    columns: 2,
    align: (left, left),
    inset: 5pt,
    column-gutter: 1em,
    ..section.rows.map(((label, value)) => ([#text(fill: text-secondary)[*#label:*]], [#value])).flatten()
  )
]

#let items-table(doc) = {
  let t = doc.t
  let show-vat = doc.totals.displayVat
  let header = (t.items.description, t.items.quantity, t.items.unitPrice) + (if show-vat { (t.items.vat,) } else { () }) + (t.items.amount,)
  v(1em)
  text(fill: doc.primary, size: 1.2em)[*#t.items.title*]
  table(
    columns: (1fr, auto, auto) + (if show-vat { (auto,) } else { () }) + (auto,),
    align: (left, right, right) + (if show-vat { (right,) } else { () }) + (right,),
    inset: 6pt,
    fill: (_, y) => if y == 0 { grayish },
    stroke: (_, y) => if y > 0 { (top: 0.5pt + more-grayish) },
    table.header(..header.map(h => text(fill: text-secondary)[*#h*])),
    ..doc.items.map(item => (
      [#item.description],
      [#format-quantity(item.quantity, doc.lang)#if filled(item.at("unit", default: "")) [ #item.unit]],
      [#(doc.money)(item.unitPrice)],
      ..(if show-vat { ([#format-rate(item.vatRate, doc.lang)],) } else { () }),
      [#(doc.money)(item.amount)],
    )).flatten()
  )
}

#let render(doc, totals) = {
  let t = doc.t
  let biller = doc.biller

  set document(title: doc.title, date: datetime(
    year: int(doc.date.slice(0, 4)), month: int(doc.date.slice(5, 7)), day: int(doc.date.slice(8, 10)),
  ))
  set page(
    margin: (top: 25mm, right: 20mm, bottom: 25mm, left: 20mm),
    numbering: none,
    footer: context [
      #set align(right)
      #set text(8pt)
      #grid(
        columns: (1fr, 1fr, 1fr),
        align: (left, center, right),
        if filled(doc.footer) { [#text(size: 1em, fill: text-secondary)[#doc.footer]] },
        [],
        [#counter(page).display("1/1", both: true)],
      )
    ],
  )
  set par(justify: true)
  // "Arial" n'est pas embarquée : Typst se rabat sur Geist. On la garde volontairement,
  // car elle fixe les métriques de ligne du rendu historique (espacement des lignes vides).
  set text(lang: t.id, font: "Arial", size: 9pt, fill: text-primary)
  set table(stroke: none)

  // En-tête : logo à gauche, émetteur à droite
  grid(
    columns: (1fr, 1fr),
    gutter: 2em,
    align(left)[#if biller.logo != none and biller.logo.len() > 0 { image(biller.logo, width: 12em) }],
    align(right)[
      #text(size: 1.5em, fill: doc.primary)[
        *#biller.name* \
      ]
      #biller.address \
      #biller.phone \
      #t.vatId: #biller.vat
    ],
  )

  grid(
    columns: (1fr, 1fr),
    gutter: 2em,
    align: (left, right),
    align(left)[
      #text(weight: "bold", size: 2em, fill: doc.primary)[
        #doc.title
      ]
    ],
    align(right)[
      #text(size: 1em, fill: text-secondary)[#t.invoiceId: ]
      #text(size: 1em, fill: text-secondary)[#doc.number] \
      #text(size: 1em, fill: text-secondary)[#t.issuingDate: ]
      #text(size: 1em, fill: text-secondary)[#doc.date-label]
    ],
  )

  line(length: 100%, stroke: 1pt + doc.primary)

  v(1em)

  table(
    columns: doc.box-columns,
    align: (left, left),
    inset: 5pt,
    info-box(doc, doc.recipient),
    ..doc.boxes.map(section => info-box(doc, section)),
  )

  if doc.bullets != none and doc.bullets.items.len() > 0 {
    v(1em)
    text(size: 0.8em, fill: text-secondary)[*#doc.bullets.title*:]
    for item in doc.bullets.items {
      [- #item]
    }
  }

  if doc.items != none and doc.items.len() > 0 { items-table(doc) }

  if filled(doc.notes) {
    v(1em)
    text(size: 0.8em, fill: text-secondary)[*#t.notes*:]
    linebreak()
    doc.notes
  }

  if doc.cancellation {
    v(2em)
    (t.cancellationNotice)(doc.number, doc.date-label)
  }

  v(2em)
  align(right)[
    #line(length: 100%, stroke: 1pt + more-grayish)
    #if not doc.cancellation {
      totals.lines.map(((label, value)) => if label == none [#value] else [*#label*: *#value*]).join(linebreak())
    }
    #v(0.1em)
    // Deux morceaux séparés, comme le rendu historique : un seul bloc agrandi changerait
    // l'espacement du paragraphe (calculé sur sa taille de texte).
    #text(size: 1.5em, fill: doc.primary)[*#totals.grand.at(0)*: ]#text(size: 1.5em, fill: doc.primary)[*#totals.grand.at(1)*]
  ]

  v(1em)

  if doc.payment != none {
    v(1em)
    block(
      breakable: false,
      align(left)[
        #table(
          fill: grayish,
          columns: (auto, 1fr),
          inset: 4pt,
          align: (col, row) => (left, left).at(col),
          [#t.owner:], [*#doc.payment.owner*],
          [#t.iban:], [*#doc.payment.iban*],
          [#t.bic:], [*#doc.payment.bic*],
        )
        #text(size: 0.8em, fill: text-secondary)[#t.qrCodeText] \
        #qrcode(doc.payment.qr, width: 8em)
      ],
    )
  }

  cgv-page(doc.cgv, title: t.cgv, size: doc.cgv-size, fill: text-secondary)
}
