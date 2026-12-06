<script setup lang="ts">
import { DEFAULT_EINVOICE, DEFAULT_NUMBERING, INVOICE_STYLES, type EInvoiceSettings, type InvoiceStyle, type NumberingSettings } from '~/types/settings'
import { numberingSeries } from '~/utils/numbering'
import { isValidBelgianEnterpriseNumber, normalizeVat, parseAddress } from '~/utils/einvoice'
import classique from '~/assets/images/styles/classique.png'
import moderne from '~/assets/images/styles/moderne.png'
import epure from '~/assets/images/styles/epure.png'

const emit = defineEmits<{
  saving: [boolean]
}>()

const { appSettings, companySettings } = useSettings()
const { nextInvoiceNumber } = useFactures()

const thumbnails: Record<InvoiceStyle, string> = { classique, moderne, epure }

// --- Style des factures
const invoiceStyle = computed<InvoiceStyle>({
  get: () => appSettings.value?.invoiceStyle ?? 'classique',
  set: (value) => { if (appSettings.value) appSettings.value.invoiceStyle = value }
})

// Les réglages absents (installations existantes) prennent les valeurs par défaut
watchEffect(() => {
  if (!appSettings.value) return
  if (!appSettings.value.numbering) appSettings.value.numbering = { ...DEFAULT_NUMBERING }
  if (!appSettings.value.eInvoice) appSettings.value.eInvoice = { ...DEFAULT_EINVOICE }
})

// --- Numérotation
const numbering = computed<NumberingSettings>(() => appSettings.value?.numbering ?? { ...DEFAULT_NUMBERING })

const numberingFormats = [
  { value: 'daily', label: 'Date du jour + compteur', description: 'Format actuel, le compteur repart à 1 chaque jour. Ex. 06122026-001' },
  { value: 'yearly', label: 'Année + compteur', description: 'Le compteur repart à 1 chaque année. Ex. F2026-0001' },
  { value: 'continuous', label: 'Compteur continu', description: 'Le compteur ne repart jamais à zéro. Ex. F000152' }
]
const digitOptions = [3, 4, 5, 6].map(n => ({ value: n, label: `${n} chiffres` }))

const example = computed(() => {
  const series = numberingSeries(numbering.value, new Date())
  return series.format(series.firstCounter)
})
const nextNumber = ref<string | null>(null)
watch(numbering, async () => {
  try {
    nextNumber.value = await nextInvoiceNumber()
  } catch {
    nextNumber.value = null
  }
}, { deep: true, immediate: true })

// --- Facture électronique
const eInvoice = computed<EInvoiceSettings>(() => ({ ...DEFAULT_EINVOICE, ...appSettings.value?.eInvoice }))
const updateEInvoice = (patch: Partial<EInvoiceSettings>) => {
  if (appSettings.value) appSettings.value.eInvoice = { ...eInvoice.value, ...patch }
}
const eInvoiceFormats = [
  { value: 'none', label: 'Aucune', description: 'Uniquement le PDF, comme aujourd\'hui.' },
  { value: 'peppol', label: 'Peppol UBL (Belgique)', description: 'Un fichier XML Peppol est enregistré à côté de chaque PDF, avec le PDF joint. Il sera prêt à être envoyé via un point d\'accès Peppol.' },
  { value: 'facturx', label: 'Factur-X (France, Allemagne)', description: 'Le PDF devient un PDF/A-3 qui contient la facture au format XML (profil EN 16931).' }
]

// Contrôle des informations de l'entreprise utilisées dans les factures électroniques
const sellerCheck = computed(() => {
  const vat = normalizeVat(companySettings.value?.vatNumber)
  const address = parseAddress(companySettings.value?.address)
  const digits = vat?.startsWith('BE') ? vat.slice(2) : undefined
  return {
    vat,
    address,
    peppolId: digits && isValidBelgianEnterpriseNumber(digits) ? `0208:${digits}` : undefined,
    invalidBelgian: !!digits && !isValidBelgianEnterpriseNumber(digits)
  }
})

// Indicateur d'enregistrement (les réglages sont enregistrés automatiquement)
watch(() => appSettings.value && [appSettings.value.invoiceStyle, appSettings.value.numbering, appSettings.value.eInvoice], () => {
  emit('saving', true)
  setTimeout(() => emit('saving', false), 1000)
}, { deep: true })
</script>

<template>
  <div v-if="appSettings" class="space-y-16">
    <!-- Style -->
    <section class="space-y-6">
      <div class="flex flex-col">
        <h3 class="text-lg font-semibold text-gray-900">Style des factures</h3>
        <p class="text-sm text-gray-500">La mise en page des PDF. Votre logo, votre couleur et vos informations sont repris dans tous les styles.</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <button
          v-for="style in INVOICE_STYLES"
          :key="style.value"
          type="button"
          class="group text-left rounded-xl border-2 p-3 transition-all"
          :class="invoiceStyle === style.value ? 'border-primary-500 bg-primary-50/40' : 'border-gray-200 hover:border-gray-300'"
          @click="invoiceStyle = style.value"
        >
          <img :src="thumbnails[style.value]" :alt="`Aperçu du style ${style.label}`" class="w-full rounded-md border border-gray-100 shadow-sm">
          <div class="mt-3 flex items-center justify-between">
            <span class="font-medium text-gray-900">{{ style.label }}</span>
            <UIcon v-if="invoiceStyle === style.value" name="i-heroicons-check-circle" class="w-5 h-5 text-primary-500" />
          </div>
          <p class="mt-1 text-sm text-gray-500">{{ style.description }}</p>
        </button>
      </div>
    </section>

    <!-- Numérotation -->
    <section class="space-y-6">
      <div class="flex flex-col">
        <h3 class="text-lg font-semibold text-gray-900">Numérotation des factures</h3>
        <p class="text-sm text-gray-500">S'applique aux nouvelles factures. Les factures existantes gardent leur numéro.</p>
      </div>
      <UFormField label="Format" name="format">
        <URadioGroup v-model="numbering.format" :items="numberingFormats" />
      </UFormField>
      <div v-if="numbering.format !== 'daily'" class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <UFormField label="Préfixe" name="prefix" help="Facultatif, ex. F ou FA-">
          <UInput v-model="numbering.prefix" placeholder="F" class="w-full" />
        </UFormField>
        <UFormField label="Longueur du compteur" name="digits">
          <USelect v-model="numbering.digits" :items="digitOptions" class="w-full" />
        </UFormField>
        <UFormField label="Premier numéro" name="startAt" help="Pour continuer la numérotation d'un autre logiciel">
          <UInput v-model.number="numbering.startAt" type="number" min="1" class="w-full" />
        </UFormField>
      </div>
      <UAlert
        color="neutral"
        variant="subtle"
        icon="i-heroicons-hashtag"
        :title="nextNumber ? `Prochaine facture : ${nextNumber}` : `Exemple : ${example}`"
        description="En Belgique, la numérotation doit être continue : choisissez un format et gardez-le."
      />
    </section>

    <!-- Facture électronique -->
    <section class="space-y-6">
      <div class="flex flex-col">
        <h3 class="text-lg font-semibold text-gray-900">Facture électronique</h3>
        <p class="text-sm text-gray-500">Format structuré généré en plus du PDF, lors de l'enregistrement d'une facture et dans l'export comptable. Aucune connexion n'est nécessaire.</p>
      </div>
      <UFormField label="Format" name="eInvoiceFormat">
        <URadioGroup :model-value="eInvoice.format" :items="eInvoiceFormats" @update:model-value="(value) => updateEInvoice({ format: value as EInvoiceSettings['format'] })" />
      </UFormField>

      <template v-if="eInvoice.format !== 'none'">
        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          <UFormField label="Délai de paiement (jours)" name="paymentTermsDays">
            <UInput :model-value="eInvoice.paymentTermsDays" type="number" min="0" class="w-full" @update:model-value="(value) => updateEInvoice({ paymentTermsDays: Number(value) || 0 })" />
          </UFormField>
          <UFormField label="Pays de l'entreprise" name="sellerCountry" help="Code à 2 lettres. Vide : déduit du n° de TVA.">
            <UInput :model-value="eInvoice.sellerCountry" placeholder="BE" maxlength="2" class="w-full uppercase" @update:model-value="(value) => updateEInvoice({ sellerCountry: String(value).toUpperCase() })" />
          </UFormField>
          <UFormField label="Mention si la TVA n'est pas appliquée" name="vatExemptionReason" help="Pour les factures sans TVA">
            <UInput :model-value="eInvoice.vatExemptionReason" class="w-full" @update:model-value="(value) => updateEInvoice({ vatExemptionReason: String(value) })" />
          </UFormField>
        </div>

        <UCard>
          <h4 class="font-medium text-gray-900 mb-3">Informations de votre entreprise reprises dans la facture électronique</h4>
          <dl class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
            <dt class="text-gray-500">Numéro de TVA</dt>
            <dd :class="sellerCheck.vat ? 'text-gray-900' : 'text-red-600'">{{ sellerCheck.vat || 'Manquant (Paramètres > Mon entreprise)' }}</dd>
            <dt class="text-gray-500">Rue</dt>
            <dd class="text-gray-900">{{ sellerCheck.address.street || '-' }}</dd>
            <dt class="text-gray-500">Code postal et ville</dt>
            <dd :class="sellerCheck.address.postalCode ? 'text-gray-900' : 'text-amber-600'">
              {{ sellerCheck.address.postalCode ? `${sellerCheck.address.postalCode} ${sellerCheck.address.city}` : 'Non reconnus : écrivez « 1000 Bruxelles » sur une ligne de l\'adresse' }}
            </dd>
            <template v-if="eInvoice.format === 'peppol'">
              <dt class="text-gray-500">Identifiant Peppol</dt>
              <dd :class="sellerCheck.peppolId ? 'text-gray-900' : 'text-amber-600'">
                {{ sellerCheck.peppolId || (sellerCheck.invalidBelgian ? 'Numéro de TVA belge invalide (contrôle modulo 97)' : 'Déduit du numéro de TVA') }}
              </dd>
            </template>
          </dl>
        </UCard>

        <UAlert
          v-if="eInvoice.format === 'peppol'"
          color="info"
          variant="subtle"
          icon="i-heroicons-information-circle"
          title="Envoi Peppol"
          description="Le fichier XML est conforme Peppol BIS Billing 3.0. Pour l'envoyer à vos clients professionnels, il faut passer par un point d'accès Peppol : l'app ne s'y connecte pas. Les clients sans numéro de TVA (particuliers) reçoivent uniquement le PDF."
        />
      </template>
    </section>
  </div>
</template>
