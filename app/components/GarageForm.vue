<template>
  <div class="mx-auto p-6">
    <UStepper disabled v-model="currentStep" :items="steps" class="w-full">
      <template #client>
        <div class="space-y-4 w-full">
          <ClientSelect
            v-model="selectedClientId"
            @edit-client="isEditingClient = true"
            @update:modelValue="(val) => {
              selectedClientId = val;
              showClientForm = !val;
              isEditingClient = false;
            }"
          />
          <USeparator v-if="showClientForm || isEditingClient" label="OU" />
          <ClientForm
            v-if="showClientForm || isEditingClient"
            v-model="selectedClientId"
            ref="clientFormRef"
          />
        </div>
      </template>

      <template #vehicle>
        <div class="space-y-4 w-full">
          <h2 class="text-xl font-semibold mb-4">Véhicule</h2>
          <UForm ref="vehicleFormRef" :schema="vehicleSchema" :state="state" class="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
            <UFormField label="Immatriculation" name="vehicle_plate">
              <UInput v-model="state.vehicle_plate" placeholder="1-ABC-123" class="w-full uppercase" />
            </UFormField>
            <UFormField label="Kilométrage" name="vehicle_mileage">
              <UInput v-model.number="state.vehicle_mileage" type="number" min="0" placeholder="Kilométrage" class="w-full" />
            </UFormField>
            <UFormField label="Marque" name="vehicle_brand">
              <UInput v-model="state.vehicle_brand" placeholder="Marque" class="w-full" />
            </UFormField>
            <UFormField label="Modèle" name="vehicle_model">
              <UInput v-model="state.vehicle_model" placeholder="Modèle" class="w-full" />
            </UFormField>
            <UFormField label="Numéro de châssis (VIN)" name="vehicle_chassis" class="md:col-span-2">
              <UInput v-model="state.vehicle_chassis" placeholder="Facultatif" class="w-full uppercase" />
            </UFormField>
          </UForm>
        </div>
      </template>

      <template #services>
        <div class="space-y-6 w-full">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-xl font-semibold">Prestations</h2>
            <div class="flex flex-wrap gap-2">
              <USelectMenu
                v-if="services.length"
                :items="serviceOptions"
                placeholder="Ajouter du catalogue…"
                class="w-64"
                :model-value="undefined"
                @update:model-value="addService"
              />
              <UButton color="neutral" variant="outline" icon="i-heroicons-plus" @click="addFreeLine">Ligne libre</UButton>
            </div>
          </div>

          <p v-if="!services.length" class="text-sm text-gray-500">
            Astuce : ajoutez vos prestations habituelles dans Paramètres > Mon garage pour les retrouver ici en un clic.
          </p>

          <div v-if="items.length" class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="text-left text-gray-500">
                  <th class="py-2 pr-2 font-medium">Désignation</th>
                  <th class="py-2 px-2 font-medium w-24">Quantité</th>
                  <th class="py-2 px-2 font-medium w-28">Unité</th>
                  <th class="py-2 px-2 font-medium w-32">Prix unitaire {{ priceLabel }}</th>
                  <th v-if="vatSettings.displayVAT" class="py-2 px-2 font-medium w-24">TVA %</th>
                  <th class="py-2 px-2 font-medium w-28 text-right">Montant</th>
                  <th class="w-10" />
                </tr>
              </thead>
              <tbody>
                <tr v-for="(item, index) in items" :key="index" class="border-t border-gray-100 align-top">
                  <td class="py-2 pr-2">
                    <UInput v-model="item.description" placeholder="Désignation" class="w-full" :color="itemsError && !item.description.trim() ? 'error' : undefined" />
                  </td>
                  <td class="py-2 px-2"><UInput v-model.number="item.quantity" type="number" min="0" step="0.25" class="w-full" /></td>
                  <td class="py-2 px-2"><USelect :model-value="item.unit || 'unit'" :items="unitOptions" class="w-full" @update:model-value="(value) => item.unit = value === 'h' ? 'h' : ''" /></td>
                  <td class="py-2 px-2"><UInput v-model.number="item.unit_price" type="number" min="0" step="0.01" class="w-full" /></td>
                  <td v-if="vatSettings.displayVAT" class="py-2 px-2"><UInput v-model.number="item.vat_rate" type="number" min="0" max="100" step="0.5" class="w-full" /></td>
                  <td class="py-2 px-2 text-right font-medium whitespace-nowrap leading-8">{{ money(garageItemAmount(item)) }}</td>
                  <td class="py-2 pl-1">
                    <UButton color="error" variant="ghost" icon="i-heroicons-trash" :aria-label="`Supprimer la ligne ${index + 1}`" @click="items.splice(index, 1)" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <UAlert v-else color="neutral" variant="subtle" icon="i-heroicons-wrench-screwdriver" title="Aucune prestation" description="Ajoutez une prestation du catalogue ou une ligne libre." />
          <p v-if="itemsError" class="text-sm text-red-600">{{ itemsError }}</p>

          <div class="flex justify-end">
            <dl class="w-full max-w-sm space-y-1 text-sm">
              <template v-if="totals.displayVat">
                <div class="flex justify-between"><dt class="text-gray-600">Total HT</dt><dd>{{ money(totals.totalExclVat) }}</dd></div>
                <div v-for="vat in totals.vatLines" :key="vat.rate" class="flex justify-between">
                  <dt class="text-gray-600">TVA {{ vat.rate }} %</dt><dd>{{ money(vat.amount) }}</dd>
                </div>
              </template>
              <div class="flex justify-between border-t border-gray-200 pt-2 text-base font-semibold text-primary-600">
                <dt>{{ totals.displayVat ? 'Total TTC' : 'Total' }}</dt><dd>{{ money(totals.totalInclVat) }}</dd>
              </div>
            </dl>
          </div>

          <UFormField label="Mentions supplémentaires" name="additional_notes">
            <UTextarea v-model="state.additional_notes" placeholder="Garantie, remarques…" class="w-full" />
          </UFormField>
        </div>
      </template>
    </UStepper>

    <div class="flex flex-col gap-4 justify-between mt-6">
      <UButton v-if="currentStep > 0" size="lg" class="w-full flex justify-center items-center" color="neutral" variant="ghost" @click="prevStep">
        Précédent
      </UButton>
      <UButton v-if="currentStep < 2" size="lg" class="w-full flex justify-center items-center" color="primary" @click="nextStep">
        Suivant
      </UButton>
      <UButton v-if="currentStep === 2" size="lg" class="w-full flex justify-center items-center" color="primary" :loading="isSaving" @click="generateInvoice">
        {{ factureId ? 'Enregistrer les modifications' : 'Générer la facture' }}
      </UButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import * as z from 'zod'
import type { StepperItem } from '@nuxt/ui'
import { useRouter } from 'vue-router'
import { garageItemAmount, type FactureGarage, type GarageItem } from '~/types/facture/garage'
import type { Service } from '~/types/service'
import { computeTotals } from '~/utils/invoice-totals'
import { invoiceVatSettings } from '~/utils/invoice-document'

const props = defineProps<{
  factureId?: string
}>()

const { addFacture, updateFacture, getFacture } = useFactures()
const { loadServices } = useServices()
const { appSettings } = useSettings()
const router = useRouter()
const toast = useToast()

const vehicleSchema = z.object({
  vehicle_plate: z.string().min(1, 'L\'immatriculation est requise'),
  vehicle_brand: z.string().optional(),
  vehicle_model: z.string().optional(),
  vehicle_chassis: z.string().optional(),
  vehicle_mileage: z.number().min(0, 'Le kilométrage doit être positif').optional().or(z.literal('').transform(() => undefined))
})

const state = reactive<{
  vehicle_plate: string
  vehicle_brand: string
  vehicle_model: string
  vehicle_chassis: string
  vehicle_mileage?: number
  additional_notes: string
}>({
  vehicle_plate: '',
  vehicle_brand: '',
  vehicle_model: '',
  vehicle_chassis: '',
  vehicle_mileage: undefined,
  additional_notes: ''
})

const items = ref<GarageItem[]>([])
const itemsError = ref<string | null>(null)
const services = ref<Service[]>([])
const currentStep = ref(0)
const clientFormRef = ref()
const vehicleFormRef = ref()
const selectedClientId = ref<string>()
const showClientForm = ref(true)
const isEditingClient = ref(false)
const isSaving = ref(false)

const steps: StepperItem[] = [
  { slot: 'client', title: 'Client', description: 'Informations du client', icon: 'i-heroicons-user' },
  { slot: 'vehicle', title: 'Véhicule', description: 'Véhicule entretenu', icon: 'i-heroicons-truck' },
  { slot: 'services', title: 'Prestations', description: 'Pièces et main d\'œuvre', icon: 'i-heroicons-wrench-screwdriver' }
]

// Une option de liste ne peut pas avoir une valeur vide (Reka UI) : « unit » = sans unité
const unitOptions = [
  { value: 'unit', label: 'Unité' },
  { value: 'h', label: 'Heures' }
]

const vatSettings = computed(() => invoiceVatSettings('garage', appSettings.value))
const priceLabel = computed(() => vatSettings.value.displayVAT ? (vatSettings.value.priceMode === 'ht' ? 'HT' : 'TTC') : '')
const totals = computed(() => computeTotals({
  lines: items.value.map(item => ({ amount: garageItemAmount(item), vatRate: Number(item.vat_rate) || 0 })),
  displayVat: vatSettings.value.displayVAT,
  priceMode: vatSettings.value.priceMode ?? 'ttc'
}))
const money = (value: number) => value.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })

const serviceOptions = computed(() => services.value.map(service => ({
  label: `${service.name} · ${money(service.price)}${service.pricing_type === 'hourly' ? ' / h' : ''}`,
  value: service.id
})))

const defaultVatRate = () => Number(vatSettings.value.vatRate) || 0

const addService = (option: { value: string } | undefined) => {
  const service = services.value.find(s => s.id === option?.value)
  if (!service) return
  items.value.push({
    service_id: service.id,
    description: service.name,
    quantity: 1,
    unit: service.pricing_type === 'hourly' ? 'h' : '',
    unit_price: service.price,
    vat_rate: service.vat?.vatRate ?? defaultVatRate()
  })
  itemsError.value = null
}

const addFreeLine = () => {
  items.value.push({ description: '', quantity: 1, unit: '', unit_price: 0, vat_rate: defaultVatRate() })
  itemsError.value = null
}

const validateItems = () => {
  if (items.value.length === 0) return 'Ajoutez au moins une prestation.'
  if (items.value.some(item => !item.description.trim())) return 'Chaque ligne doit avoir une désignation.'
  if (items.value.some(item => !(Number(item.quantity) > 0))) return 'Chaque ligne doit avoir une quantité supérieure à 0.'
  return null
}

onMounted(async () => {
  services.value = await loadServices()
  state.additional_notes = appSettings.value?.garageSettings?.defaultMention || ''

  if (props.factureId) {
    const facture = await getFacture(props.factureId)
    if (facture && facture.type === 'garage') {
      const garage = facture as FactureGarage
      Object.assign(state, {
        vehicle_plate: garage.vehicle_plate,
        vehicle_brand: garage.vehicle_brand,
        vehicle_model: garage.vehicle_model,
        vehicle_chassis: garage.vehicle_chassis,
        vehicle_mileage: garage.vehicle_mileage,
        additional_notes: garage.additional_notes || ''
      })
      items.value = garage.items.map(item => ({ ...item }))
      selectedClientId.value = garage.client?.id
      showClientForm.value = !selectedClientId.value
    }
  }
})

const generateInvoice = async () => {
  itemsError.value = validateItems()
  if (itemsError.value) return
  try {
    isSaving.value = true
    const factureData = {
      type: 'garage' as const,
      client_id: selectedClientId.value,
      vehicle_plate: state.vehicle_plate.trim().toUpperCase(),
      vehicle_brand: state.vehicle_brand.trim(),
      vehicle_model: state.vehicle_model.trim(),
      vehicle_chassis: state.vehicle_chassis.trim().toUpperCase(),
      vehicle_mileage: typeof state.vehicle_mileage === 'number' ? state.vehicle_mileage : undefined,
      additional_notes: state.additional_notes,
      items: items.value.map(item => ({
        ...item,
        description: item.description.trim(),
        quantity: Number(item.quantity) || 0,
        unit_price: Number(item.unit_price) || 0,
        vat_rate: Number(item.vat_rate) || 0
      }))
    } as unknown as FactureGarage

    const id = props.factureId
      ? await updateFacture(props.factureId, factureData)
      : await addFacture(factureData)
    toast.add({
      title: 'Succès',
      description: props.factureId ? 'La facture a été mise à jour.' : 'La facture a été créée.',
      color: 'success'
    })
    router.push(`/facture/${id}`)
  } catch (error) {
    console.error('Erreur lors de l\'enregistrement de la facture garage:', error)
    toast.add({ title: 'Erreur', description: 'Une erreur est survenue lors de l\'enregistrement de la facture.', color: 'error' })
  } finally {
    isSaving.value = false
  }
}

const nextStep = async () => {
  if (currentStep.value === 0) {
    if (isEditingClient.value || showClientForm.value) {
      const valid = await clientFormRef.value?.validate()
      if (!valid) return
      await clientFormRef.value?.submitForm()
    }
  } else if (currentStep.value === 1) {
    const valid = await vehicleFormRef.value?.validate().catch(() => false)
    if (!valid) return
  }
  currentStep.value++
}

const prevStep = () => {
  currentStep.value--
}
</script>
