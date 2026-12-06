<template>
  <div class="space-y-6">
    <div class="flex flex-col">
      <h3 class="text-lg font-semibold text-gray-900">Paramètres TVA</h3>
      <p class="text-sm text-gray-500">Configurez l'affichage et le calcul de la TVA pour ce service</p>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <UFormField label="Activer la TVA" name="displayVAT" class="md:col-span-2">
        <USwitch v-model="localVat.displayVAT" />
      </UFormField>

      <UFormField 
        v-if="localVat.displayVAT"
        label="Taux de TVA (%)" 
        name="vatRate"
        class="md:col-span-2"
      >
        <UInput 
          v-model="localVat.vatRate" 
          type="number" 
          min="0" 
          max="100" 
          step="0.1" 
          class="w-full" 
        />
      </UFormField>

      <UFormField
        v-if="localVat.displayVAT"
        label="Les prix que vous saisissez sont"
        name="priceMode"
        class="md:col-span-2"
      >
        <URadioGroup v-model="priceMode" :items="priceModes" />
        <p class="mt-2 text-sm text-gray-500">{{ priceModeExample }}</p>
      </UFormField>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed } from 'vue'
import type { PriceMode, VATSettings } from '~/types/settings'

interface Props {
  modelValue: VATSettings
}

interface Emits {
  (e: 'update:modelValue', value: VATSettings): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const localVat = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

const priceModes = [
  { value: 'ttc', label: 'TVA comprise (TTC)', description: 'Le montant saisi est le prix payé par le client, TVA incluse.' },
  { value: 'ht', label: 'Hors TVA (HT)', description: 'La TVA est ajoutée au montant saisi.' }
]

// TTC par défaut : c'est le comportement historique des montants à payer
const priceMode = computed<PriceMode>({
  get: () => props.modelValue.priceMode ?? 'ttc',
  set: (value) => { props.modelValue.priceMode = value }
})

const priceModeExample = computed(() => {
  const rate = Number(props.modelValue.vatRate) || 0
  const format = (value: number) => value.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
  if (priceMode.value === 'ttc') {
    const vat = 1000 - 1000 / (1 + rate / 100)
    return `Exemple : vous saisissez 1 000 €, le client paie ${format(1000)}, dont ${format(vat)} de TVA.`
  }
  return `Exemple : vous saisissez 1 000 €, la TVA de ${format(1000 * rate / 100)} s'ajoute, le client paie ${format(1000 * (1 + rate / 100))}.`
})
</script>