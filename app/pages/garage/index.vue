<script lang="ts" setup>
const router = useRouter()
</script>

<template>
  <div class="container mx-auto px-4 py-8">
    <div class="flex justify-between items-center mb-8">
      <h1 class="text-3xl font-bold text-gray-900">Nouvelle facture garage</h1>
      <UButton icon="i-heroicons-arrow-left" @click="router.push('/')">
        Retour à l'accueil
      </UButton>
    </div>
    <GarageForm />
  </div>
</template>
