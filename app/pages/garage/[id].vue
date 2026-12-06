<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const factureId = computed(() => route.params.id as string)
</script>

<template>
  <div class="container mx-auto px-4 py-8">
    <div class="flex justify-between items-center mb-8">
      <h1 class="text-3xl font-bold text-gray-900">Éditer la facture garage</h1>
      <UButton color="primary" icon="i-heroicons-arrow-left" @click="router.back()">
        Retour
      </UButton>
    </div>
    <UCard>
      <GarageForm :facture-id="factureId" />
    </UCard>
  </div>
</template>
