<script setup lang="ts">
import type { CommandPaletteItem } from '#ui/types'
import type { FactureVente } from '~/types/facture/vente'
import type { FactureTransport } from '~/types/facture/transport'
import type { FactureGarage } from '~/types/facture/garage'

const open = ref(false)

// ⌘K sur Mac, Ctrl+K sous Windows et Linux (la touche « meta » y correspond à la touche Windows)
const toggle = () => { open.value = !open.value }
defineShortcuts({
  meta_k: toggle,
  ctrl_k: toggle
})

const factures = useFactures()

const loadedFacturesVente = await factures.loadFacturesVente(1, 5)
const loadedFacturesTransport = await factures.loadFacturesTransport(1, 5)
const loadedFacturesGarage = await factures.loadFacturesGarage(1, 5)

const groups = computed(() => [{
  id: 'menus',
  items: [
    {
      label: 'Accueil',
      icon: 'i-lucide-home',
      to: '/'
    },
    {
      label: 'Mes clients',
      icon: 'i-lucide-user',
      to: '/clients'
    },
    {
      label: 'Mes factures',
      icon: 'i-lucide-credit-card',
      to: '/historique'
    },
    {
      label: 'Mes paramètres',
      icon: 'i-lucide-settings',
      to: '/settings'
    }
  ]
}, {
  id: 'recent-invoices',
  label: 'Factures récentes',
  slot: 'factures' as const,
  items: [
    ...loadedFacturesVente.factures.map((facture: FactureVente) => ({
      icon: 'i-lucide-credit-card',
      label: `${facture.vehicle_brand} ${facture.vehicle_model}`,
      suffix: `${facture.client?.name} (${formatDate(facture.date_modification)})`,
      to: `/facture/${facture.id}`
    })),
    ...loadedFacturesTransport.factures.map((facture: FactureTransport) => ({
      icon: 'i-lucide-truck',
      label: `${facture.departure_location} - ${facture.arrival_location}`,
      suffix: `${facture.client?.name} (${formatDate(facture.date_modification)})`,
      to: `/facture/${facture.id}`
    })),
    ...loadedFacturesGarage.factures.map((facture: FactureGarage) => ({
      icon: 'i-lucide-wrench',
      label: [facture.vehicle_plate, facture.vehicle_brand, facture.vehicle_model].filter(Boolean).join(' '),
      suffix: `${facture.client?.name} (${formatDate(facture.date_modification)})`,
      to: `/facture/${facture.id}`
    }))
  ]
}])

const handleSelect = (value: CommandPaletteItem) => {
  open.value = false
}
</script>

<template>
  <UModal v-model:open="open">
    <template #content>
      <UCommandPalette placeholder="Rechercher une facture" :groups="groups" class="flex-1 h-80" @update:model-value="handleSelect">
        <template #users-leading="{ item }">
          <UAvatar :src="`https://github.com/${item.suffix}.png`" size="2xs" />
        </template>

        <template #billing-label="{ item }">
          {{ item.label }}

          <UBadge variant="subtle" size="sm">
            50% off
          </UBadge>
        </template>
      </UCommandPalette>
    </template>
  </UModal>
</template>
