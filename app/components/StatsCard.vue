<script setup lang="ts">
import { useFactures } from '~/composables/useFactures'

type Counts = { ventes: number; transport: number; garage: number }

const { getMonthlyStats } = useFactures()
const { appSettings } = useSettings()
const stats = ref<{ currentMonth: Counts; previousMonth: Counts }>({
  currentMonth: { ventes: 0, transport: 0, garage: 0 },
  previousMonth: { ventes: 0, transport: 0, garage: 0 }
})
const isLoading = ref(true)

const categories = computed(() => [
  { key: 'ventes' as const, label: 'Ventes', enabled: appSettings.value?.enableVente ?? true },
  { key: 'transport' as const, label: 'Transports', enabled: appSettings.value?.enableTransport ?? true },
  { key: 'garage' as const, label: 'Garage', enabled: appSettings.value?.enableGarage ?? false }
].filter(category => category.enabled))

const getDifference = (current: number, previous: number) => current - previous

const getTrendIcon = (difference: number) => {
  if (difference > 0) return 'i-heroicons-arrow-trending-up'
  if (difference < 0) return 'i-heroicons-arrow-trending-down'
  return 'i-heroicons-minus'
}

const getTrendColor = (difference: number) => {
  if (difference > 0) return 'text-green-500'
  if (difference < 0) return 'text-red-500'
  return 'text-gray-500'
}

onMounted(async () => {
  try {
    stats.value = await getMonthlyStats()
  } catch (e) {
    console.error('Erreur lors du chargement des statistiques:', e)
  } finally {
    isLoading.value = false
  }
})
</script>

<template>
  <UCard>
    <template #header>
      <div class="flex items-center justify-between">
        <h2 class="text-xl font-semibold">Statistiques du mois</h2>
      </div>
    </template>

    <div v-if="isLoading" class="flex justify-center py-4">
      <UIcon name="i-heroicons-arrow-path" class="animate-spin text-2xl" />
    </div>

    <div v-else class="grid gap-4" :class="categories.length >= 3 ? 'grid-cols-1 md:grid-cols-3' : 'grid-cols-2'">
      <div v-for="category in categories" :key="category.key" class="space-y-2">
        <h3 class="text-lg font-medium">{{ category.label }}</h3>
        <div class="flex items-center gap-2">
          <span class="text-2xl font-bold">{{ stats.currentMonth[category.key] }}</span>
          <div class="flex items-center gap-1">
            <UIcon
              :name="getTrendIcon(getDifference(stats.currentMonth[category.key], stats.previousMonth[category.key]))"
              :class="getTrendColor(getDifference(stats.currentMonth[category.key], stats.previousMonth[category.key]))"
            />
            <span :class="getTrendColor(getDifference(stats.currentMonth[category.key], stats.previousMonth[category.key]))">
              {{ Math.abs(getDifference(stats.currentMonth[category.key], stats.previousMonth[category.key])) }}
            </span>
          </div>
        </div>
        <p class="text-sm text-gray-500">vs mois précédent</p>
      </div>
    </div>
  </UCard>
</template>
