// Facture de vente de véhicule. La mise en page dépend du style choisi (dossier styles/).
#import sys: inputs
#import "/common/document.typ": base-document, rows, render
#import "/common/utils.typ": filled, format-date, format-quantity

#let doc = base-document("vente", inputs)
#let t = doc.t
#let vehicle = inputs.at("vehicle", default: (:))
#let mileage = vehicle.at("mileage", default: none)
#let first-registration = vehicle.at("firstRegistration", default: "")

#render(doc + (
  boxes: ((
    title: t.vehicle.title,
    rows: rows(
      (t.vehicle.brandModel, vehicle.at("brandModel", default: "")),
      (t.vehicle.vin, vehicle.at("vin", default: "")),
      (t.vehicle.mileage, if filled(mileage) { format-quantity(mileage, doc.lang) + " km" } else { "" }),
      (t.vehicle.color, vehicle.at("color", default: "")),
      (t.vehicle.type, vehicle.at("type", default: "")),
      (t.vehicle.firstRegistration, if filled(first-registration) { format-date(first-registration, doc.lang) } else { "" }),
    ),
  ),),
  box-columns: 2,
  bullets: (title: t.vehicle.deliveredWith, items: vehicle.at("deliveredWith", default: ())),
))
