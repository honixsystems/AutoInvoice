// Numérotation des factures. Fonctions pures (testables seules).
import type { NumberingSettings } from '~/types/settings'

const pad = (value: number, digits: number) => String(value).padStart(digits, '0')
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Série de numérotation en vigueur à une date donnée. */
export function numberingSeries(settings: NumberingSettings, date: Date) {
  const prefix = settings.prefix.trim()
  let seriesPrefix: string
  let digits: number
  if (settings.format === 'daily') {
    const day = `${pad(date.getDate(), 2)}${pad(date.getMonth() + 1, 2)}${date.getFullYear()}`
    seriesPrefix = `${prefix}${day}-`
    digits = 3
  } else if (settings.format === 'yearly') {
    seriesPrefix = `${prefix}${date.getFullYear()}-`
    digits = settings.digits
  } else {
    seriesPrefix = prefix
    digits = settings.digits
  }
  const pattern = new RegExp(`^${escapeRegExp(seriesPrefix)}(\\d+)$`)
  return {
    /** Début commun à tous les numéros de la série */
    prefix: seriesPrefix,
    /** Numéro du compteur contenu dans un numéro de facture de la série, sinon null */
    counterOf: (invoiceNumber: string): number | null => {
      const match = pattern.exec(invoiceNumber)
      return match ? Number(match[1]) : null
    },
    format: (counter: number) => `${seriesPrefix}${pad(counter, digits)}`,
    firstCounter: settings.format === 'daily' ? 1 : Math.max(1, Math.floor(settings.startAt || 1))
  }
}

/** Prochain numéro de facture, d'après les numéros déjà utilisés dans la série. */
export function nextInvoiceNumber(settings: NumberingSettings, date: Date, existingNumbers: string[]): string {
  const series = numberingSeries(settings, date)
  const used = existingNumbers.map(series.counterOf).filter((n): n is number => n !== null)
  const next = Math.max(series.firstCounter, ...used.map(n => n + 1))
  return series.format(next)
}
