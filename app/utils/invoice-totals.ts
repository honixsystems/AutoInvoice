// Calcul des totaux d'une facture : source unique des montants affichés dans le PDF
// et repris dans les factures électroniques (Peppol UBL, Factur-X).
// Ce fichier n'a aucune dépendance pour pouvoir être testé seul.

/** Les prix saisis sont hors TVA (« ht ») ou TVA comprise (« ttc »). */
export type PriceMode = 'ht' | 'ttc'

export interface TotalsLine {
  /** Montant de la ligne, tel que saisi (HT ou TTC selon le mode) */
  amount: number
  /** Taux de TVA en pourcentage (21 pour 21 %) */
  vatRate: number
}

export interface VatLine {
  rate: number
  /** Base imposable (HT) */
  base: number
  /** Montant de TVA */
  amount: number
}

export interface InvoiceTotals {
  displayVat: boolean
  priceMode: PriceMode
  /** Détail de la TVA par taux (vide si la TVA n'est pas affichée) */
  vatLines: VatLine[]
  totalExclVat: number
  totalVat: number
  totalInclVat: number
  /** Acompte déjà versé, ou null */
  deposit: number | null
  /** Reste à payer = total TTC - acompte */
  due: number
}

export const roundAmount = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100

export function computeTotals(input: {
  lines: TotalsLine[]
  displayVat: boolean
  priceMode: PriceMode
  deposit?: number | null
}): InvoiceTotals {
  const { lines, displayVat, priceMode } = input
  const deposit = input.deposit && input.deposit > 0 ? roundAmount(input.deposit) : null
  const entered = roundAmount(lines.reduce((sum, line) => sum + line.amount, 0))

  if (!displayVat) {
    return {
      displayVat: false,
      priceMode,
      vatLines: [],
      totalExclVat: entered,
      totalVat: 0,
      totalInclVat: entered,
      deposit,
      due: roundAmount(entered - (deposit ?? 0))
    }
  }

  // Regroupement par taux, du plus élevé au plus bas
  const sums = new Map<number, number>()
  for (const line of lines) {
    sums.set(line.vatRate, (sums.get(line.vatRate) ?? 0) + line.amount)
  }
  const vatLines = [...sums.entries()]
    .sort(([a], [b]) => b - a)
    .map(([rate, sum]): VatLine => {
      const amount = roundAmount(sum)
      if (priceMode === 'ht') {
        return { rate, base: amount, amount: roundAmount(amount * rate / 100) }
      }
      // Prix TTC : on retrouve la base HT, la TVA est la différence (les deux additionnés
      // redonnent exactement le montant saisi)
      const base = roundAmount(amount / (1 + rate / 100))
      return { rate, base, amount: roundAmount(amount - base) }
    })

  const totalExclVat = roundAmount(vatLines.reduce((sum, line) => sum + line.base, 0))
  const totalVat = roundAmount(vatLines.reduce((sum, line) => sum + line.amount, 0))
  const totalInclVat = roundAmount(totalExclVat + totalVat)

  return {
    displayVat: true,
    priceMode,
    vatLines,
    totalExclVat,
    totalVat,
    totalInclVat,
    deposit,
    due: roundAmount(totalInclVat - (deposit ?? 0))
  }
}
