// Facture garage (entretien, réparation). La mise en page dépend du style choisi (dossier styles/).
#import sys: inputs
#import "/common/document.typ": base-document, rows, render
#import "/common/utils.typ": filled, format-quantity

#let doc = base-document("garage", inputs)
#let t = doc.t
#let vehicle = inputs.at("vehicle", default: (:))
#let mileage = vehicle.at("mileage", default: none)

#render(doc + (
  boxes: ((
    title: t.vehicle.title,
    rows: rows(
      (t.vehicle.brandModel, vehicle.at("brandModel", default: "")),
      (t.vehicle.plate, vehicle.at("plate", default: "")),
      (t.vehicle.vin, vehicle.at("vin", default: "")),
      (t.vehicle.mileage, if filled(mileage) { format-quantity(mileage, doc.lang) + " km" } else { "" }),
    ),
  ),),
  box-columns: 2,
  items: inputs.at("items", default: ()),
))
