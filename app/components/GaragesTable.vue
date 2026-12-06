<script setup lang="ts">
import { h, resolveComponent } from 'vue'
import type { TableColumn } from '@nuxt/ui'
import { getPaginationRowModel } from '@tanstack/vue-table'
import type { FactureGarage } from '~/types/facture/garage'
import type { FactureGarageFilters } from '~/types/facture/filters'
import { invoiceTotals } from '~/utils/invoice-document'

const UButton = resolveComponent('UButton')
const UBadge = resolveComponent('UBadge')

const props = defineProps<{
  factures: FactureGarage[]
  isLoading?: boolean
  total: number
  itemsPerPage?: number
}>()

const emit = defineEmits<{
  (e: 'show', facture: FactureGarage): void
  (e: 'delete', facture: FactureGarage): void
  (e: 'page-change', page: number): void
  (e: 'filter-change', filters: FactureGarageFilters): void
}>()

const { appSettings } = useSettings()
const pagination = ref({ pageIndex: 0, pageSize: props.itemsPerPage || 10 })
const filters = ref<FactureGarageFilters>({})
const showDeleteModal = ref(false)
const factureToDelete = ref<FactureGarage | null>(null)
let filterTimeout: number | null = null

const handleFilterChange = (key: 'client' | 'vehicle', value: string | number) => {
  filters.value[key] = String(value)
  if (filterTimeout !== null) clearTimeout(filterTimeout)
  filterTimeout = window.setTimeout(() => emit('filter-change', { ...filters.value }), 300)
}

const handleDeleteConfirm = () => {
  if (factureToDelete.value) emit('delete', factureToDelete.value)
  showDeleteModal.value = false
  factureToDelete.value = null
}

const columns: TableColumn<FactureGarage>[] = [
  {
    accessorKey: 'id_comptable',
    header: 'N° de facture',
    cell: ({ row }) => h('div', { class: 'flex items-center gap-2' }, [
      h('span', { class: 'font-mono text-xs' }, row.original.id_comptable),
      row.original.cancelled ? h(UBadge, { color: 'error', variant: 'soft', size: 'sm' }, () => 'Annulée') : null
    ])
  },
  {
    accessorKey: 'client',
    header: 'Client',
    cell: ({ row }) => row.original.client?.name ?? 'N/A'
  },
  {
    accessorKey: 'vehicle_plate',
    header: 'Véhicule',
    cell: ({ row }) => h('div', [
      h('p', { class: 'font-medium' }, row.original.vehicle_plate || '-'),
      h('p', { class: 'text-xs text-gray-500' }, [row.original.vehicle_brand, row.original.vehicle_model].filter(Boolean).join(' '))
    ])
  },
  {
    id: 'amount',
    header: () => h('div', { class: 'text-right' }, 'Montant'),
    cell: ({ row }) => h('div', { class: 'text-right font-medium' }, formatPrice(invoiceTotals(row.original, appSettings.value).totalInclVat))
  },
  {
    accessorKey: 'date_creation',
    header: 'Date',
    cell: ({ row }) => formatDate(row.original.date_creation)
  },
  {
    id: 'actions',
    header: 'Actions',
    cell: ({ row }) => h('div', { class: 'flex gap-2' }, [
      h(UButton, { color: 'primary', variant: 'ghost', icon: 'i-heroicons-eye', onClick: () => emit('show', row.original) }, () => 'Voir'),
      h(UButton, {
        color: 'error',
        variant: 'ghost',
        icon: 'i-heroicons-trash',
        onClick: () => { factureToDelete.value = row.original; showDeleteModal.value = true }
      }, () => 'Supprimer')
    ])
  }
]

const table = useTemplateRef('table')
</script>

<template>
  <div class="flex flex-col flex-1 w-full">
    <div class="flex px-4 py-3.5 border-b border-(--ui-border-accented) gap-4">
      <UInput :model-value="filters.client" class="max-w-sm" placeholder="Rechercher par client..." @update:model-value="(value) => handleFilterChange('client', value)" />
      <UInput :model-value="filters.vehicle" class="max-w-sm" placeholder="Immatriculation, marque ou modèle..." @update:model-value="(value) => handleFilterChange('vehicle', value)" />
    </div>

    <UTable
      ref="table"
      v-model:pagination="pagination"
      :data="factures"
      :columns="columns"
      :loading="isLoading"
      :pagination-options="{ getPaginationRowModel: getPaginationRowModel() }"
      class="flex-1"
    >
      <template #empty>
        <div class="flex flex-col gap-1 items-center justify-center h-full">
          <UIcon name="i-heroicons-document-text" class="text-gray-500 text-2xl" />
          <p class="text-gray-500">Aucune facture garage</p>
        </div>
      </template>
    </UTable>

    <div class="flex justify-end pt-4">
      <UPagination
        :default-page="(table?.tableApi?.getState().pagination.pageIndex || 0) + 1"
        :items-per-page="table?.tableApi?.getState().pagination.pageSize"
        :total="total"
        @update:page="(p) => emit('page-change', p)"
      />
    </div>

    <UModal v-model:open="showDeleteModal">
      <template #content>
        <UCard>
          <template #header>
            <h3 class="text-lg font-semibold">Confirmer la suppression</h3>
          </template>
          <p class="text-gray-500">Êtes-vous sûr de vouloir supprimer cette facture ? Cette action est irréversible.</p>
          <template #footer>
            <div class="flex justify-end gap-3">
              <UButton color="neutral" variant="ghost" @click="showDeleteModal = false">Annuler</UButton>
              <UButton color="error" variant="solid" @click="handleDeleteConfirm">Supprimer</UButton>
            </div>
          </template>
        </UCard>
      </template>
    </UModal>
  </div>
</template>
