<script setup lang="ts">
import type { FactureType } from '~/types/facture/common'

const { appSettings } = useSettings()
const { exportAccounting } = useInvoiceExport()
const toast = useToast()

const open = ref(false)
const isExporting = ref(false)

// Par défaut : le trimestre précédent (période habituelle des déclarations de TVA)
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const now = new Date()
const quarterStart = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3 - 3, 1)
const start = ref(iso(quarterStart))
const end = ref(iso(new Date(quarterStart.getFullYear(), quarterStart.getMonth() + 3, 0)))

const typeOptions = computed(() => [
  { value: 'vente' as FactureType, label: 'Ventes', enabled: appSettings.value?.enableVente },
  { value: 'transport' as FactureType, label: 'Transports', enabled: appSettings.value?.enableTransport },
  { value: 'garage' as FactureType, label: 'Garage', enabled: appSettings.value?.enableGarage }
].filter(option => option.enabled))
const selectedTypes = ref<FactureType[]>([])
watch(typeOptions, options => { selectedTypes.value = options.map(o => o.value) }, { immediate: true })

const toggleType = (type: FactureType, checked: boolean) => {
  selectedTypes.value = checked ? [...new Set([...selectedTypes.value, type])] : selectedTypes.value.filter(t => t !== type)
}

const setPeriod = (period: 'month' | 'quarter' | 'year') => {
  const today = new Date()
  if (period === 'month') {
    const first = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    start.value = iso(first); end.value = iso(new Date(first.getFullYear(), first.getMonth() + 1, 0))
  } else if (period === 'quarter') {
    const first = new Date(today.getFullYear(), Math.floor(today.getMonth() / 3) * 3 - 3, 1)
    start.value = iso(first); end.value = iso(new Date(first.getFullYear(), first.getMonth() + 3, 0))
  } else {
    start.value = `${today.getFullYear() - 1}-01-01`; end.value = `${today.getFullYear() - 1}-12-31`
  }
}

const runExport = async () => {
  if (!start.value || !end.value || start.value > end.value || selectedTypes.value.length === 0) {
    toast.add({ title: 'Période ou types invalides', description: 'Vérifiez les dates et choisissez au moins un type de facture.', color: 'warning' })
    return
  }
  try {
    isExporting.value = true
    const result = await exportAccounting(start.value, end.value, selectedTypes.value)
    if (!result) return
    if (result.count === 0) {
      toast.add({ title: 'Aucune facture', description: 'Aucune facture sur cette période.', color: 'warning' })
      return
    }
    open.value = false
    toast.add({ title: 'Export comptable créé', description: `${result.count} facture(s) dans ${result.path}`, color: 'success' })
    if (result.skipped.length) {
      toast.add({ title: 'Factures électroniques non générées', description: result.skipped.slice(0, 3).join('\n') + (result.skipped.length > 3 ? `\n… et ${result.skipped.length - 3} autre(s)` : ''), color: 'warning' })
    }
  } catch (error) {
    console.error('Erreur lors de l\'export comptable:', error)
    toast.add({ title: 'Erreur lors de l\'export comptable', description: String(error), color: 'error' })
  } finally {
    isExporting.value = false
  }
}
</script>

<template>
  <UButton color="neutral" variant="outline" icon="i-heroicons-archive-box-arrow-down" @click="open = true">
    Export comptable
  </UButton>
  <UModal v-model:open="open">
    <template #title>
      <h4 class="font-medium text-gray-900">Export comptable</h4>
    </template>
    <template #body>
      <div class="space-y-5">
        <p class="text-sm text-gray-600">Une archive .zip avec le PDF de chaque facture de la période (et sa facture électronique si activée), plus un récapitulatif Excel pour votre comptable.</p>
        <div class="flex flex-wrap gap-2">
          <UButton size="xs" color="neutral" variant="soft" @click="setPeriod('month')">Mois dernier</UButton>
          <UButton size="xs" color="neutral" variant="soft" @click="setPeriod('quarter')">Trimestre dernier</UButton>
          <UButton size="xs" color="neutral" variant="soft" @click="setPeriod('year')">Année dernière</UButton>
        </div>
        <div class="grid grid-cols-2 gap-4">
          <UFormField label="Du"><UInput v-model="start" type="date" class="w-full" /></UFormField>
          <UFormField label="Au"><UInput v-model="end" type="date" class="w-full" /></UFormField>
        </div>
        <UFormField label="Types de factures">
          <div class="flex flex-wrap gap-6">
            <UCheckbox
              v-for="option in typeOptions"
              :key="option.value"
              :label="option.label"
              :model-value="selectedTypes.includes(option.value)"
              @update:model-value="(checked) => toggleType(option.value, !!checked)"
            />
          </div>
        </UFormField>
      </div>
    </template>
    <template #footer>
      <div class="flex gap-2">
        <UButton color="neutral" variant="ghost" label="Annuler" @click="open = false" />
        <UButton label="Exporter…" icon="i-heroicons-arrow-down-tray" :loading="isExporting" @click="runExport" />
      </div>
    </template>
  </UModal>
</template>
