<template>
  <UCard class="p-0 invoice-preview max-h-[70vh] overflow-auto flex justify-center items-start" :ui="{ body: 'p-0 sm:p-0 w-full' }">
    <div v-if="isLoading" class="w-full h-[70vh] flex items-center justify-center">
      <UProgress
        animation="carousel"
        :value="100"
        indeterminate
        class="w-32"
      />
    </div>
    <div v-else-if="pdfUrl" class="w-full h-full">
      <iframe :src="pdfUrl" class="w-full h-[70vh]" frameborder="0"></iframe>
    </div>
    <div v-else class="w-full h-full flex items-center justify-center">
      <UAlert v-if="errorMessage" color="error" :title="errorMessage" />
    </div>
  </UCard>
</template>

<script setup lang="ts">
import type { Facture } from '~/types/facture/common'
import { ref, onMounted, watch } from 'vue'

const props = defineProps<{
  facture: Facture
}>()

const pdfUrl = ref<string | null>(null)
const isLoading = ref(true)
const errorMessage = ref<string | null>(null)
const { previewPdf } = useInvoiceExport()
const { appSettings, companySettings } = useSettings()

const generatePreview = async () => {
  try {
    isLoading.value = true
    errorMessage.value = null
    const pdf = await previewPdf(props.facture)
    if (pdfUrl.value) URL.revokeObjectURL(pdfUrl.value)
    pdfUrl.value = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }))
  } catch (error) {
    console.error('Erreur lors de la génération du PDF:', error)
    errorMessage.value = 'Erreur lors de la génération du PDF'
  } finally {
    isLoading.value = false
  }
}

onMounted(generatePreview)

// Regénérer l'aperçu si la facture ou les réglages (style, TVA…) changent
watch(() => [props.facture, appSettings.value, companySettings.value], generatePreview, { deep: true })
</script>
