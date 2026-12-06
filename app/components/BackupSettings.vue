<script setup lang="ts">
import { open, save } from '@tauri-apps/plugin-dialog'
import { openPath } from '@tauri-apps/plugin-opener'
import { DEFAULT_BACKUP, type BackupSettings } from '~/types/settings'
import type { BackupFile } from '~/composables/useBackup'

const emit = defineEmits<{
  saving: [boolean]
}>()

const { appSettings } = useSettings()
const { backupsDir, createBackup, listBackups, restoreBackup, stamp } = useBackup()
const toast = useToast()

watchEffect(() => {
  if (appSettings.value && !appSettings.value.backup) appSettings.value.backup = { ...DEFAULT_BACKUP }
})
const backup = computed<BackupSettings>(() => appSettings.value?.backup ?? { ...DEFAULT_BACKUP })

const backups = ref<BackupFile[]>([])
const isWorking = ref(false)
const restoreCandidate = ref<string | null>(null)

const refresh = async () => {
  try {
    backups.value = await listBackups()
  } catch (error) {
    console.error('Lecture des sauvegardes impossible :', error)
  }
}
onMounted(refresh)

const backupNow = async () => {
  const path = await save({
    title: 'Enregistrer une sauvegarde',
    defaultPath: `autoinvoice-sauvegarde_${stamp()}.zip`,
    filters: [{ name: 'Sauvegarde AutoInvoice', extensions: ['zip'] }]
  })
  if (!path) return
  try {
    isWorking.value = true
    await createBackup(path)
    toast.add({ title: 'Sauvegarde créée', description: path, color: 'success' })
  } catch (error) {
    toast.add({ title: 'Sauvegarde impossible', description: String(error), color: 'error' })
  } finally {
    isWorking.value = false
  }
}

const chooseBackupFile = async () => {
  const path = await open({
    title: 'Choisir une sauvegarde à restaurer',
    multiple: false,
    directory: false,
    filters: [{ name: 'Sauvegarde AutoInvoice', extensions: ['zip'] }]
  })
  if (typeof path === 'string') restoreCandidate.value = path
}

const confirmRestore = async () => {
  if (!restoreCandidate.value) return
  try {
    isWorking.value = true
    await restoreBackup(restoreCandidate.value)
  } catch (error) {
    isWorking.value = false
    toast.add({ title: 'Restauration impossible', description: String(error), color: 'error' })
  }
}

const openFolder = async () => {
  try {
    await openPath(await backupsDir())
  } catch (error) {
    toast.add({ title: 'Ouverture du dossier impossible', description: String(error), color: 'error' })
  }
}

const formatDate = (seconds: number) => new Date(seconds * 1000).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
const formatSize = (bytes: number) => bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`

watch(() => appSettings.value?.backup, () => {
  emit('saving', true)
  setTimeout(() => emit('saving', false), 1000)
}, { deep: true })
</script>

<template>
  <div v-if="appSettings" class="space-y-12">
    <section class="space-y-6">
      <div class="flex flex-col">
        <h3 class="text-lg font-semibold text-gray-900">Sauvegarde automatique</h3>
        <p class="text-sm text-gray-500">Une sauvegarde complète (clients, factures, paramètres, logo) est faite au démarrage, au plus une fois par jour, sur cet ordinateur.</p>
      </div>
      <UCard>
        <div class="flex items-center justify-between gap-6">
          <div>
            <h4 class="font-medium text-gray-900">Activer la sauvegarde automatique</h4>
            <p class="text-sm text-gray-500">Avant chaque mise à jour du logiciel, une copie de la base est aussi conservée.</p>
          </div>
          <USwitch v-model="backup.auto" />
        </div>
        <UFormField v-if="backup.auto" label="Nombre de sauvegardes automatiques conservées" class="mt-6 max-w-xs">
          <UInput v-model.number="backup.keep" type="number" min="1" max="365" class="w-full" />
        </UFormField>
      </UCard>
      <UAlert
        color="warning"
        variant="subtle"
        icon="i-heroicons-exclamation-triangle"
        title="Gardez aussi une copie ailleurs"
        description="Les sauvegardes automatiques restent sur cet ordinateur. Enregistrez régulièrement une sauvegarde sur une clé USB ou un disque externe pour vous protéger d'une panne."
      />
    </section>

    <section class="space-y-6">
      <div class="flex flex-col">
        <h3 class="text-lg font-semibold text-gray-900">Sauvegarder et restaurer</h3>
        <p class="text-sm text-gray-500">Une sauvegarde est un fichier .zip que vous pouvez copier où vous voulez, et restaurer sur ce PC ou un autre.</p>
      </div>
      <div class="flex flex-wrap gap-3">
        <UButton icon="i-heroicons-arrow-down-tray" :loading="isWorking" @click="backupNow">Sauvegarder maintenant…</UButton>
        <UButton color="neutral" variant="outline" icon="i-heroicons-arrow-path" :disabled="isWorking" @click="chooseBackupFile">Restaurer une sauvegarde…</UButton>
        <UButton color="neutral" variant="ghost" icon="i-heroicons-arrow-top-right-on-square" @click="openFolder">Ouvrir le dossier des sauvegardes</UButton>
      </div>

      <UCard v-if="backups.length">
        <h4 class="font-medium text-gray-900 mb-3">Sauvegardes automatiques récentes</h4>
        <ul class="divide-y divide-gray-100">
          <li v-for="file in backups" :key="file.path" class="flex items-center justify-between gap-4 py-2 text-sm">
            <div>
              <p class="font-medium text-gray-900">{{ formatDate(file.modified) }}</p>
              <p class="text-gray-500">{{ file.name }} · {{ formatSize(file.size) }}</p>
            </div>
            <UButton size="xs" color="neutral" variant="outline" :disabled="isWorking" @click="restoreCandidate = file.path">Restaurer</UButton>
          </li>
        </ul>
      </UCard>
    </section>

    <UModal :open="!!restoreCandidate" @update:open="(value) => { if (!value) restoreCandidate = null }">
      <template #title>
        <h4 class="font-medium text-gray-900">Restaurer cette sauvegarde ?</h4>
      </template>
      <template #body>
        <p class="text-gray-700">Vos données actuelles (clients, factures, paramètres, logo) vont être remplacées par celles de la sauvegarde, puis le logiciel va redémarrer.</p>
        <p class="text-gray-500 text-sm mt-3">Une copie des données actuelles est conservée dans le dossier des sauvegardes avant la restauration.</p>
        <p class="text-gray-400 text-xs mt-3 break-all">{{ restoreCandidate }}</p>
      </template>
      <template #footer>
        <div class="flex gap-2">
          <UButton color="neutral" label="Annuler" @click="restoreCandidate = null" />
          <UButton color="error" label="Restaurer et redémarrer" :loading="isWorking" @click="confirmRestore" />
        </div>
      </template>
    </UModal>
  </div>
</template>
