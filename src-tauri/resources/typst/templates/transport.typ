// Facture de transport de véhicule. La mise en page dépend du style choisi (dossier styles/).
#import sys: inputs
#import "/common/document.typ": base-document, rows, render
#import "/common/utils.typ": format-quantity

#let doc = base-document("transport", inputs)
#let t = doc.t
#let transport = inputs.at("transport", default: (:))
#let distance = transport.at("distance", default: 0)
#let price-per-km = inputs.at("pricePerKm", default: 0)
#let pickup-price = inputs.at("pickupPrice", default: 0)
#let money = doc.money

#render(doc + (
  boxes: ((
    title: t.transport.title,
    rows: rows(
      (t.transport.from, transport.at("from", default: "")),
      (t.transport.to, transport.at("to", default: "")),
      (t.transport.distance, format-quantity(distance, doc.lang) + " km"),
    ),
  ),),
  box-columns: 1,
  details: (
    (t.transport.pricePerKm, money(price-per-km)),
    (t.transport.pickupPrice, money(pickup-price)),
  ),
  formula: "(" + format-quantity(distance, doc.lang) + " km × " + money(price-per-km) + " + " + money(pickup-price) + ")",
))
