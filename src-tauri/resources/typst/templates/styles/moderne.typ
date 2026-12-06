// Style « Moderne » : bandeau de couleur en tête, sections aérées, carte de totaux.
#import "@local/codetastic:0.2.2": qrcode
#import "/common/utils.typ": filled, format-quantity, format-rate
#import "/common/cgv.typ": cgv-page

#let ink = rgb("#111827")
#let muted = rgb("#6b7280")
#let hairline = rgb("#e5e7eb")
#let band-height = 46mm

// Texte lisible sur la couleur principale (noir sur couleur claire, blanc sinon).
#let on-color(color) = {
  let (r, g, b, ..) = color.rgb().components()
  if 0.2126 * r / 100% + 0.7152 * g / 100% + 0.0722 * b / 100% > 0.6 { ink } else { white }
}

#let label(body) = text(size: 7pt, fill: muted, tracking: 0.08em, weight: "semibold", upper(body))

#let section(doc, s) = block(width: 100%, inset: (left: 9pt), stroke: (left: 2pt + doc.primary))[
  #label(s.title)
  #v(4pt)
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
  v(1.6em)
  table(
    columns: (1fr, auto, auto) + (if show-vat { (auto,) } else { () }) + (auto,),
    align: (left, right, right) + (if show-vat { (right,) } else { () }) + (right,),
    inset: (x: 8pt, y: 7pt),
    stroke: none,
    fill: (_, y) => if y == 0 { doc.primary } else if calc.even(y) { doc.primary.lighten(94%) },
    table.header(..header.map(h => text(fill: on-color(doc.primary), weight: "semibold", size: 8pt, h))),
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
  let fg = on-color(doc.primary)

  set document(title: doc.title, date: datetime(
    year: int(doc.date.slice(0, 4)), month: int(doc.date.slice(5, 7)), day: int(doc.date.slice(8, 10)),
  ))
  set page(
    margin: (top: 14mm, right: 18mm, bottom: 22mm, left: 18mm),
    background: context if here().page() == 1 {
      place(top + left, rect(width: 100%, height: band-height, fill: doc.primary))
    },
    footer: context [
      #line(length: 100%, stroke: 0.5pt + hairline)
      #v(-4pt)
      #set text(7.5pt, fill: muted)
      #grid(
        columns: (1fr, auto),
        if filled(doc.footer) { doc.footer },
        counter(page).display("1 / 1", both: true),
      )
    ],
  )
  set text(lang: t.id, font: "Geist", size: 9pt, fill: ink)
  set par(justify: false, leading: 0.6em)

  // Bandeau : logo et émetteur à gauche, titre et numéro à droite
  block(height: band-height - 14mm, width: 100%)[
    #grid(
      columns: (auto, 1fr, auto),
      column-gutter: 12pt,
      align: (left + horizon, left + horizon, right + horizon),
      if biller.logo != none and biller.logo.len() > 0 {
        box(fill: white, radius: 6pt, inset: 5pt, image(biller.logo, height: 15mm))
      },
      text(fill: fg)[
        #text(size: 13pt, weight: "semibold", biller.name) \
        #text(size: 8pt)[#biller.address.replace("\n", ", ") \ #biller.phone · #t.vatId #biller.vat]
      ],
      text(fill: fg)[
        #text(size: 18pt, weight: "semibold", doc.title) \
        #text(size: 8.5pt)[#t.invoiceId #doc.number · #doc.date-label]
      ],
    )
  ]

  v(10mm)

  // Client et encadrés spécifiques (véhicule, transport…)
  let sections = (doc.recipient,) + doc.boxes
  grid(
    columns: if sections.len() > 1 { (1fr, 1fr) } else { (1fr,) },
    column-gutter: 14mm,
    row-gutter: 8mm,
    ..sections.map(s => section(doc, s)),
  )

  if doc.bullets != none and doc.bullets.items.len() > 0 {
    v(1.2em)
    label(doc.bullets.title)
    v(2pt)
    doc.bullets.items.map(i => box(inset: (x: 6pt, y: 3pt), radius: 3pt, fill: doc.primary.lighten(90%), text(size: 8pt, i))).join(h(4pt))
  }

  if doc.items != none and doc.items.len() > 0 { items-table(doc) }

  if filled(doc.notes) {
    v(1.4em)
    label(t.notes)
    v(2pt)
    doc.notes
  }

  if doc.cancellation {
    v(1.6em)
    (t.cancellationNotice)(doc.number, doc.date-label)
  }

  // Totaux dans une carte alignée à droite
  v(1.6em)
  align(right, block(width: 62%, breakable: false)[
    #if not doc.cancellation and totals.lines.len() > 0 {
      grid(
        columns: (1fr, auto),
        row-gutter: 7pt,
        align: (left, right),
        ..totals.lines.map(((l, v)) => if l == none { (grid.cell(colspan: 2, align: right, text(size: 8pt, fill: muted, v)),) } else { (text(fill: muted, l), v) }).flatten()
      )
      v(4pt)
    }
    #block(width: 100%, fill: doc.primary, radius: 6pt, inset: (x: 10pt, y: 9pt))[
      #set text(fill: fg)
      #grid(
        columns: (1fr, auto),
        align: (left + horizon, right + horizon),
        text(weight: "semibold", totals.grand.at(0)), text(size: 14pt, weight: "semibold", totals.grand.at(1)),
      )
    ]
  ])

  if doc.payment != none {
    v(1.6em)
    block(width: 100%, breakable: false, fill: doc.primary.lighten(93%), radius: 6pt, inset: 10pt)[
      #grid(
        columns: (1fr, auto),
        column-gutter: 12pt,
        align: (left + horizon, right + horizon),
        [
          #label(t.payment)
          #v(4pt)
          #grid(
            columns: (auto, 1fr),
            column-gutter: 10pt,
            row-gutter: 5pt,
            text(fill: muted, t.owner), text(weight: "semibold", doc.payment.owner),
            text(fill: muted, t.iban), text(weight: "semibold", doc.payment.iban),
            text(fill: muted, t.bic), text(weight: "semibold", doc.payment.bic),
          )
          #v(4pt)
          #text(size: 7.5pt, fill: muted, t.qrCodeHint)
        ],
        box(fill: white, radius: 4pt, inset: 4pt, qrcode(doc.payment.qr, width: 22mm)),
      )
    ]
  }

  cgv-page(doc.cgv, title: t.cgv, size: doc.cgv-size, fill: muted)
}
