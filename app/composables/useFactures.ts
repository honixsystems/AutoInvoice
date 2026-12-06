import { useDatabase } from './useDatabase'
import { useSettings } from './useSettings'
import { FactureBase } from '~/types/facture/common'
import { FactureVente } from '~/types/facture/vente'
import { FactureTransport } from '~/types/facture/transport'
import { FactureGarage } from '~/types/facture/garage'
import type { Facture, FactureBaseDB, FactureType } from '~/types/facture/common'
import type { FactureVenteDB } from '~/types/facture/vente'
import type { FactureTransportDB } from '~/types/facture/transport'
import type { FactureGarageDB } from '~/types/facture/garage'
import type { FactureVenteFilters, FactureTransportFilters, FactureGarageFilters, FactureFilters } from '~/types/facture/filters'
import { DEFAULT_NUMBERING } from '~/types/settings'
import { nextInvoiceNumber, numberingSeries } from '~/utils/numbering'

type NewFacture = Omit<Facture, 'id' | 'date_creation' | 'date_modification' | 'id_comptable'>

export function useFactures() {
  const db = useDatabase()
  const clientsComposable = useClients()
  const { appSettings } = useSettings()

  // Numéro de facture suivant, selon la numérotation choisie dans les paramètres
  const generateIdComptable = async (): Promise<string> => {
    const settings = { ...DEFAULT_NUMBERING, ...appSettings.value?.numbering }
    const now = new Date()
    const series = numberingSeries(settings, now)
    const rows = await db.select<{ id_comptable: string }[]>(
      "SELECT id_comptable FROM factures WHERE substr(id_comptable, 1, ?) = ?",
      [series.prefix.length, series.prefix]
    )
    return nextInvoiceNumber(settings, now, rows.map(row => row.id_comptable))
  }

  // Charge les détails d'une facture (selon son type) et son client
  const hydrateFacture = async (row: FactureBaseDB): Promise<Facture | undefined> => {
    const base = new FactureBase(row)
    if (row.client_id) {
      const client = await clientsComposable.getClient(row.client_id)
      if (client) base.client = client
    }

    if (row.type === 'vente') {
      const [vente] = await db.select<FactureVenteDB[]>("SELECT * FROM factures_vente WHERE facture_id = ?", [row.id])
      if (!vente) return undefined
      return new FactureVente({
        ...base,
        type: 'vente',
        vehicle_brand: vente.vehicle_brand,
        vehicle_model: vente.vehicle_model,
        vehicle_chassis: vente.vehicle_chassis,
        vehicle_mileage: vente.vehicle_mileage,
        vehicle_color: vente.vehicle_color,
        vehicle_type: vente.vehicle_type,
        vehicle_first_registration: vente.vehicle_first_registration,
        vehicle_price: vente.vehicle_price,
        delivered_with: JSON.parse(vente.delivered_with || '[]'),
        deposit: vente.deposit
      })
    }

    if (row.type === 'transport') {
      const [transport] = await db.select<FactureTransportDB[]>("SELECT * FROM factures_transport WHERE facture_id = ?", [row.id])
      if (!transport) return undefined
      return new FactureTransport({
        ...base,
        type: 'transport',
        transport_date: transport.transport_date,
        departure_location: transport.departure_location,
        arrival_location: transport.arrival_location,
        distance: transport.distance,
        price_per_km: transport.price_per_km,
        pickup_price: transport.pickup_price
      })
    }

    if (row.type === 'garage') {
      const [garage] = await db.select<FactureGarageDB[]>("SELECT * FROM factures_garage WHERE facture_id = ?", [row.id])
      if (!garage) return undefined
      return new FactureGarage({
        ...base,
        type: 'garage',
        vehicle_brand: garage.vehicle_brand,
        vehicle_model: garage.vehicle_model,
        vehicle_plate: garage.vehicle_plate,
        vehicle_chassis: garage.vehicle_chassis,
        vehicle_mileage: garage.vehicle_mileage ?? undefined,
        items: JSON.parse(garage.items || '[]')
      })
    }
    return undefined
  }

  // Exécute une requête de liste paginée et charge les factures complètes
  const paginate = async <T extends Facture>(
    baseQuery: string,
    params: unknown[],
    page: number,
    limit: number
  ): Promise<{ factures: T[], total: number }> => {
    const [count] = await db.select<{ count: number }[]>(`SELECT COUNT(*) as count FROM (${baseQuery}) as filtered_factures`, params)
    const rows = await db.select<FactureBaseDB[]>(
      `${baseQuery} ORDER BY f.date_creation DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    )
    const factures: T[] = []
    for (const row of rows) {
      const facture = await hydrateFacture(row)
      if (facture) factures.push(facture as T)
    }
    return { factures, total: count?.count || 0 }
  }

  const clientNameFilter = "EXISTS (SELECT 1 FROM clients c WHERE c.id = f.client_id AND LOWER(c.name) LIKE LOWER(?))"

  const loadFactures = async (
    page: number = 1,
    limit: number = 10,
    filters: FactureFilters = {}
  ): Promise<{ factures: Facture[], total: number }> => {
    try {
      let query = "SELECT f.* FROM factures f WHERE f.type IN ('vente', 'transport', 'garage')"
      const params: unknown[] = []
      if (filters.client_id) {
        query += " AND f.client_id = ?"
        params.push(filters.client_id)
      }
      return await paginate<Facture>(query, params, page, limit)
    } catch (e) {
      console.error('Erreur lors du chargement des factures:', e)
      return { factures: [], total: 0 }
    }
  }

  // Charger les factures de vente depuis la base de données
  const loadFacturesVente = async (
    page: number = 1,
    limit: number = 10,
    filters: FactureVenteFilters = {}
  ): Promise<{ factures: FactureVente[], total: number }> => {
    try {
      let query = "SELECT f.* FROM factures f INNER JOIN factures_vente v ON f.id = v.facture_id WHERE f.type = 'vente'"
      const params: unknown[] = []
      if (filters.client_id) { query += " AND f.client_id = ?"; params.push(filters.client_id) }
      if (filters.client) { query += ` AND ${clientNameFilter}`; params.push(`%${filters.client}%`) }
      if (filters.vehicle_brand) { query += " AND LOWER(v.vehicle_brand) LIKE LOWER(?)"; params.push(`%${filters.vehicle_brand}%`) }
      if (filters.vehicle_model) { query += " AND LOWER(v.vehicle_model) LIKE LOWER(?)"; params.push(`%${filters.vehicle_model}%`) }
      return await paginate<FactureVente>(query, params, page, limit)
    } catch (e) {
      console.error('Erreur lors du chargement des factures de vente:', e)
      return { factures: [], total: 0 }
    }
  }

  // Charger les factures de transport depuis la base de données
  const loadFacturesTransport = async (
    page: number = 1,
    limit: number = 10,
    filters: FactureTransportFilters = {}
  ): Promise<{ factures: FactureTransport[], total: number }> => {
    try {
      let query = "SELECT f.* FROM factures f INNER JOIN factures_transport t ON f.id = t.facture_id WHERE f.type = 'transport'"
      const params: unknown[] = []
      if (filters.client_id) { query += " AND f.client_id = ?"; params.push(filters.client_id) }
      if (filters.client) { query += ` AND ${clientNameFilter}`; params.push(`%${filters.client}%`) }
      if (filters.departure_location) { query += " AND LOWER(t.departure_location) LIKE LOWER(?)"; params.push(`%${filters.departure_location}%`) }
      if (filters.arrival_location) { query += " AND LOWER(t.arrival_location) LIKE LOWER(?)"; params.push(`%${filters.arrival_location}%`) }
      return await paginate<FactureTransport>(query, params, page, limit)
    } catch (e) {
      console.error('Erreur lors du chargement des factures de transport:', e)
      return { factures: [], total: 0 }
    }
  }

  // Charger les factures garage depuis la base de données
  const loadFacturesGarage = async (
    page: number = 1,
    limit: number = 10,
    filters: FactureGarageFilters = {}
  ): Promise<{ factures: FactureGarage[], total: number }> => {
    try {
      let query = "SELECT f.* FROM factures f INNER JOIN factures_garage g ON f.id = g.facture_id WHERE f.type = 'garage'"
      const params: unknown[] = []
      if (filters.client_id) { query += " AND f.client_id = ?"; params.push(filters.client_id) }
      if (filters.client) { query += ` AND ${clientNameFilter}`; params.push(`%${filters.client}%`) }
      if (filters.vehicle) {
        query += " AND (LOWER(g.vehicle_plate) LIKE LOWER(?) OR LOWER(g.vehicle_brand || ' ' || g.vehicle_model) LIKE LOWER(?))"
        params.push(`%${filters.vehicle}%`, `%${filters.vehicle}%`)
      }
      return await paginate<FactureGarage>(query, params, page, limit)
    } catch (e) {
      console.error('Erreur lors du chargement des factures garage:', e)
      return { factures: [], total: 0 }
    }
  }

  // Toutes les factures d'une période (export comptable), de la plus ancienne à la plus récente
  const loadFacturesForPeriod = async (start: string, end: string, types: FactureType[]): Promise<Facture[]> => {
    if (types.length === 0) return []
    const rows = await db.select<FactureBaseDB[]>(
      `SELECT f.* FROM factures f
       WHERE f.type IN (${types.map(() => '?').join(', ')})
       AND date(f.date_creation, 'localtime') BETWEEN date(?) AND date(?)
       ORDER BY f.date_creation ASC`,
      [...types, start, end]
    )
    const factures: Facture[] = []
    for (const row of rows) {
      const facture = await hydrateFacture(row)
      if (facture) factures.push(facture)
    }
    return factures
  }

  // Enregistre les détails propres au type de facture
  const saveDetails = async (id: string, facture: NewFacture, mode: 'insert' | 'update') => {
    if (facture.type === 'vente') {
      const v = facture as FactureVente
      const values = [v.vehicle_brand, v.vehicle_model, v.vehicle_chassis, v.vehicle_mileage, v.vehicle_color, v.vehicle_type,
        v.vehicle_first_registration, v.vehicle_price, JSON.stringify(v.delivered_with || []), v.deposit]
      if (mode === 'insert') {
        await db.execute(
          `INSERT INTO factures_vente (vehicle_brand, vehicle_model, vehicle_chassis, vehicle_mileage, vehicle_color, vehicle_type,
            vehicle_first_registration, vehicle_price, delivered_with, deposit, facture_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [...values, id]
        )
      } else {
        await db.execute(
          `UPDATE factures_vente SET vehicle_brand = ?, vehicle_model = ?, vehicle_chassis = ?, vehicle_mileage = ?, vehicle_color = ?,
            vehicle_type = ?, vehicle_first_registration = ?, vehicle_price = ?, delivered_with = ?, deposit = ? WHERE facture_id = ?`,
          [...values, id]
        )
      }
    } else if (facture.type === 'transport') {
      const t = facture as FactureTransport
      const values = [t.transport_date, t.departure_location, t.arrival_location, t.distance, t.price_per_km, t.pickup_price]
      if (mode === 'insert') {
        await db.execute(
          `INSERT INTO factures_transport (transport_date, departure_location, arrival_location, distance, price_per_km, pickup_price,
            facture_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [...values, id]
        )
      } else {
        await db.execute(
          `UPDATE factures_transport SET transport_date = ?, departure_location = ?, arrival_location = ?, distance = ?,
            price_per_km = ?, pickup_price = ? WHERE facture_id = ?`,
          [...values, id]
        )
      }
    } else {
      const g = facture as FactureGarage
      const values = [g.vehicle_brand, g.vehicle_model, g.vehicle_plate, g.vehicle_chassis, g.vehicle_mileage ?? null, JSON.stringify(g.items || [])]
      if (mode === 'insert') {
        await db.execute(
          `INSERT INTO factures_garage (vehicle_brand, vehicle_model, vehicle_plate, vehicle_chassis, vehicle_mileage, items, facture_id)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [...values, id]
        )
      } else {
        await db.execute(
          `UPDATE factures_garage SET vehicle_brand = ?, vehicle_model = ?, vehicle_plate = ?, vehicle_chassis = ?,
            vehicle_mileage = ?, items = ? WHERE facture_id = ?`,
          [...values, id]
        )
      }
    }
  }

  // Ajouter une nouvelle facture
  const addFacture = async (facture: NewFacture): Promise<string> => {
    try {
      const id = crypto.randomUUID()
      const now = new Date().toISOString()
      const idComptable = await generateIdComptable()
      await db.execute(
        `INSERT INTO factures (id, type, client_id, date_creation, date_modification, additional_notes, id_comptable)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, facture.type, facture.client_id, now, now, facture.additional_notes, idComptable]
      )
      await saveDetails(id, facture, 'insert')
      return id
    } catch (e) {
      console.error('Erreur lors de l\'ajout de la facture:', e)
      throw e
    }
  }

  // Mettre à jour une facture existante
  const updateFacture = async (id: string, facture: Omit<Facture, 'id' | 'date_creation' | 'date_modification'>): Promise<string> => {
    try {
      await db.execute(
        "UPDATE factures SET type = ?, client_id = ?, date_modification = ?, additional_notes = ? WHERE id = ?",
        [facture.type, facture.client_id, new Date().toISOString(), facture.additional_notes, id]
      )
      await saveDetails(id, facture, 'update')
      return id
    } catch (e) {
      console.error('Erreur lors de la mise à jour de la facture:', e)
      throw e
    }
  }

  // Supprimer une facture (la suppression en cascade s'occupe des tables liées)
  const deleteFacture = async (id: string): Promise<void> => {
    try {
      await db.execute("DELETE FROM factures WHERE id = ?", [id])
    } catch (e) {
      console.error('Erreur lors de la suppression de la facture:', e)
      throw e
    }
  }

  // Récupérer une facture par son ID
  const getFacture = async (id: string): Promise<Facture | undefined> => {
    try {
      const [row] = await db.select<FactureBaseDB[]>("SELECT * FROM factures WHERE id = ?", [id])
      return row ? await hydrateFacture(row) : undefined
    } catch (e) {
      console.error('Erreur lors de la récupération de la facture:', e)
      return undefined
    }
  }

  const cancelFacture = async (id: string): Promise<void> => {
    try {
      await db.execute("UPDATE factures SET cancelled = TRUE WHERE id = ?", [id])
    } catch (e) {
      console.error('Erreur lors de l\'annulation de la facture:', e)
      throw e
    }
  }

  const unCancelFacture = async (id: string): Promise<void> => {
    try {
      await db.execute("UPDATE factures SET cancelled = FALSE WHERE id = ?", [id])
    } catch (e) {
      console.error('Erreur lors du rétablissement de la facture:', e)
      throw e
    }
  }

  // Statistiques : nombre de factures du mois courant et du mois précédent, par type
  const getMonthlyStats = async (): Promise<{
    currentMonth: { ventes: number; transport: number; garage: number };
    previousMonth: { ventes: number; transport: number; garage: number };
  }> => {
    const countByType = async (month: number, year: number) => {
      const rows = await db.select<{ type: string; count: number }[]>(
        `SELECT type, COUNT(*) as count FROM factures
         WHERE strftime('%m', date_creation) = ? AND strftime('%Y', date_creation) = ? AND cancelled = FALSE
         GROUP BY type`,
        [String(month).padStart(2, '0'), String(year)]
      )
      return {
        ventes: rows.find(s => s.type === 'vente')?.count || 0,
        transport: rows.find(s => s.type === 'transport')?.count || 0,
        garage: rows.find(s => s.type === 'garage')?.count || 0
      }
    }
    try {
      const now = new Date()
      const month = now.getMonth() + 1
      const year = now.getFullYear()
      return {
        currentMonth: await countByType(month, year),
        previousMonth: await countByType(month === 1 ? 12 : month - 1, month === 1 ? year - 1 : year)
      }
    } catch (e) {
      console.error('Erreur lors du calcul des statistiques:', e)
      return {
        currentMonth: { ventes: 0, transport: 0, garage: 0 },
        previousMonth: { ventes: 0, transport: 0, garage: 0 }
      }
    }
  }

  return {
    /** Numéro qu'aura la prochaine facture (aperçu dans les paramètres) */
    nextInvoiceNumber: generateIdComptable,
    loadFactures,
    loadFacturesVente,
    loadFacturesTransport,
    loadFacturesGarage,
    loadFacturesForPeriod,
    addFacture,
    updateFacture,
    deleteFacture,
    getFacture,
    cancelFacture,
    unCancelFacture,
    getMonthlyStats
  }
}
