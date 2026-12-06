<script setup lang="ts">
import type { FactureGarage } from '~/types/facture/garage'
import { garageItemAmount } from '~/types/facture/garage'
import { invoiceTotals } from '~/utils/invoice-document'

const props = defineProps<{
  facture: FactureGarage
}>()

const { appSettings } = useSettings()
const totals = computed(() => invoiceTotals(props.facture, appSettings.value))
const money = (value: number) => value.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
</script>

<template>
  <UCard class="p-0">
    <div class="space-y-6 p-4">
      <div class="grid grid-cols-2 gap-4">
        <div>
          <p class="text-sm text-gray-500">Date de création</p>
          <p class="text-sm font-medium">{{ formatDate(facture.date_creation) }}</p>
        </div>
        <div>
          <p class="text-sm text-gray-500">Date de modification</p>
          <p class="text-sm font-medium">{{ formatDate(facture.date_modification) }}</p>
        </div>
      </div>

      <div class="border-t border-gray-200 pt-4">
        <h4 class="text-sm font-semibold mb-3">Véhicule</h4>
        <div class="grid grid-cols-2 gap-4">
          <div>
            <p class="text-sm text-gray-500">Marque / modèle</p>
            <p class="text-sm font-medium truncate">{{ [facture.vehicle_brand, facture.vehicle_model].filter(Boolean).join(' ') || '-' }}</p>
          </div>
          <div>
            <p class="text-sm text-gray-500">Immatriculation</p>
            <p class="text-sm font-medium truncate">{{ facture.vehicle_plate || '-' }}</p>
          </div>
          <div>
            <p class="text-sm text-gray-500">Numéro de châssis</p>
            <p class="text-sm font-medium truncate">{{ facture.vehicle_chassis || '-' }}</p>
          </div>
          <div>
            <p class="text-sm text-gray-500">Kilométrage</p>
            <p class="text-sm font-medium">{{ facture.vehicle_mileage != null ? `${facture.vehicle_mileage.toLocaleString('fr-FR')} km` : '-' }}</p>
          </div>
        </div>
      </div>

      <div class="border-t border-gray-200 pt-4">
        <h4 class="text-sm font-semibold mb-3">Prestations</h4>
        <ul class="divide-y divide-gray-100">
          <li v-for="(item, index) in facture.items" :key="index" class="flex items-start justify-between gap-4 py-2 text-sm">
            <div class="min-w-0">
              <p class="font-medium text-gray-900 break-words">{{ item.description }}</p>
              <p class="text-gray-500">
                {{ item.quantity.toLocaleString('fr-FR') }}{{ item.unit === 'h' ? ' h' : '' }} × {{ money(item.unit_price) }}
                <span v-if="totals.displayVat"> · TVA {{ item.vat_rate }} %</span>
              </p>
            </div>
            <span class="font-medium whitespace-nowrap">{{ money(garageItemAmount(item)) }}</span>
          </li>
        </ul>
      </div>

      <div v-if="facture.additional_notes" class="border-t border-gray-200 pt-4">
        <h4 class="text-sm font-semibold mb-2">Notes additionnelles</h4>
        <p class="text-sm text-gray-700 break-words" v-html="formatNote(facture.additional_notes)"></p>
      </div>

      <div class="border-t border-gray-200 pt-4">
        <div class="bg-gray-50 rounded-lg p-4 space-y-2 text-sm">
          <template v-if="totals.displayVat">
            <div class="flex justify-between"><span class="text-gray-600">Total HT</span><span>{{ money(totals.totalExclVat) }}</span></div>
            <div v-for="vat in totals.vatLines" :key="vat.rate" class="flex justify-between">
              <span class="text-gray-600">TVA {{ vat.rate }} %</span><span>{{ money(vat.amount) }}</span>
            </div>
          </template>
          <div class="flex justify-between items-center border-t border-gray-200 pt-2">
            <span class="font-semibold">{{ totals.displayVat ? 'Total TTC' : 'Total' }}</span>
            <span class="text-lg font-bold text-primary-600">{{ money(totals.totalInclVat) }}</span>
          </div>
        </div>
      </div>
    </div>
  </UCard>
</template>
