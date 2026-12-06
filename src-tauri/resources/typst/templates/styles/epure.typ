// Style « Épuré » : noir et blanc, beaucoup d'espace, filets fins.
// La couleur de l'entreprise n'apparaît qu'en accent (trait sous le titre, total).
#import "@local/codetastic:0.2.2": qrcode
#import "/common/utils.typ": filled, format-quantity, format-rate
#import "/common/cgv.typ": cgv-page

#let ink = rgb("#1a1a1a")
#let muted = rgb("#7a7a7a")
#let rule = 0.5pt + rgb("#d4d4d4")

#let label(body) = text(size: 7pt, fill: muted, tracking: 0.12em, upper(body))

#let section(s) = [
  #label(s.title)
  #v(5pt)
  #grid(
    columns: (auto, 1fr),
    column-gutter: 10pt,
    row-gutter: 6pt,
    ..s.rows.map(((l, v)) => (text(fill: muted)[#l], [#v])).flatten()
  )
]

#let items-table(doc) = {
  let t = doc.t
  let show-vat = doc.totals.displayVat
  let header = (t.items.description, t.items.quantity, t.items.unitPrice) + (if show-vat { (t.items.vat,) } else { () }) + (t.items.amount,)
  v(2em)
  table(
    columns: (1fr, auto, auto) + (if show-vat { (auto,) } else { () }) + (auto,),
    align: (left, right, right) + (if show-vat { (right,) } else { () }) + (right,),
    inset: (x: 0pt, y: 7pt),
    column-gutter: 14pt,
    stroke: (_, y) => (bottom: if y == 0 { 0.8pt + ink } else { rule }),
    table.header(..header.map(h => label(h))),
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
    margin: (top: 24mm, right: 24mm, bottom: 24mm, left: 24mm),
    footer: context [
      #set text(7pt, fill: muted)
      #grid(
        columns: (1fr, auto),
        if filled(doc.footer) { doc.footer },
        counter(page).display("1/1", both: true),
      )
    ],
  )
  set text(lang: t.id, font: "Geist", size: 8.5pt, fill: ink)
  set par(justify: false, leading: 0.65em)

  // Émetteur à gauche, logo à droite
  grid(
    columns: (1fr, auto),
    align: (left + top, right + top),
    [
      #text(size: 11pt, weight: "semibold", biller.name) \
      #text(fill: muted)[#biller.address \ #biller.phone \ #t.vatId #biller.vat]
    ],
    if biller.logo != none and biller.logo.len() > 0 { image(biller.logo, height: 16mm) },
  )

  v(16mm)

  // Titre et références
  grid(
    columns: (1fr, auto),
    align: (left + bottom, right + bottom),
    [
      #text(size: 22pt, doc.title)
      #v(-6pt)
      #line(length: 14mm, stroke: 2pt + doc.primary)
    ],
    grid(
      columns: (auto, auto),
      column-gutter: 10pt,
      row-gutter: 5pt,
      align: (right, right),
      label(t.invoiceId), doc.number,
      label(t.issuingDate), doc.date-label,
    ),
  )

  v(12mm)

  let sections = (doc.recipient,) + doc.boxes
  grid(
    columns: if sections.len() > 1 { (1fr, 1fr) } else { (1fr,) },
    column-gutter: 16mm,
    row-gutter: 10mm,
    ..sections.map(section),
  )

  if doc.bullets != none and doc.bullets.items.len() > 0 {
    v(1.4em)
    label(doc.bullets.title)
    v(3pt)
    doc.bullets.items.join(text(fill: muted)[ · ])
  }

  if doc.items != none and doc.items.len() > 0 { items-table(doc) }

  if filled(doc.notes) {
    v(1.6em)
    label(t.notes)
    v(3pt)
    doc.notes
  }

  if doc.cancellation {
    v(1.6em)
    (t.cancellationNotice)(doc.number, doc.date-label)
  }

  // Totaux
  v(2em)
  align(right, block(width: 55%, breakable: false)[
    #grid(
      columns: (1fr, auto),
      row-gutter: 7pt,
      align: (left, right),
      ..(if doc.cancellation { () } else {
        totals.lines.map(((l, v)) => if l == none { (grid.cell(colspan: 2, align: right, text(size: 7.5pt, fill: muted, v)),) } else { (text(fill: muted, l), v) }).flatten()
      }),
      grid.cell(colspan: 2, line(length: 100%, stroke: 0.8pt + ink)),
      text(weight: "semibold", totals.grand.at(0)), text(size: 13pt, weight: "semibold", fill: doc.primary, totals.grand.at(1)),
    )
  ])

  if doc.payment != none {
    v(2.4em)
    block(breakable: false, width: 100%)[
      #line(length: 100%, stroke: rule)
      #v(6pt)
      #grid(
        columns: (1fr, auto),
        column-gutter: 14pt,
        align: (left + top, right + top),
        [
          #label(t.payment)
          #v(5pt)
          #grid(
            columns: (auto, 1fr),
            column-gutter: 10pt,
            row-gutter: 5pt,
            text(fill: muted, t.owner), doc.payment.owner,
            text(fill: muted, t.iban), doc.payment.iban,
            text(fill: muted, t.bic), doc.payment.bic,
          )
          #v(5pt)
          #text(size: 7pt, fill: muted, t.qrCodeHint)
        ],
        qrcode(doc.payment.qr, width: 20mm),
      )
    ]
  }

  cgv-page(doc.cgv, title: t.cgv, size: doc.cgv-size, fill: muted)
}
