// Sauvegarde et restauration des données (voir src-tauri/src/backup.rs).
import { invoke } from '@tauri-apps/api/core'
import { join } from '@tauri-apps/api/path'
import { relaunch } from '@tauri-apps/plugin-process'
import { DEFAULT_BACKUP } from '~/types/settings'

export interface BackupFile {
  name: string
  path: string
  size: number
  /** Secondes depuis 1970 */
  modified: number
}

const AUTO_PREFIX = 'auto-'
const pad = (n: number) => String(n).padStart(2, '0')
const stamp = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}`

export function useBackup() {
  const { appSettings } = useSettings()

  const backupsDir = () => invoke<string>('backups_dir')

  /** Copie cohérente de la base, même pendant son utilisation (VACUUM INTO). */
  const snapshotDatabase = async (): Promise<string> => {
    const path = await join(await backupsDir(), `.copie-${Date.now()}.db`)
    await useDatabase().execute(`VACUUM INTO '${path.replace(/'/g, "''")}'`)
    return path
  }

  /** Crée une sauvegarde complète (base, paramètres, logo) à l'emplacement donné. */
  const createBackup = async (destPath: string) => {
    const snapshotPath = await snapshotDatabase()
    await invoke('create_backup', { snapshotPath, destPath })
  }

  const listBackups = () => invoke<BackupFile[]>('list_backups')

  /** Sauvegarde automatique : au plus une par jour, en gardant les N plus récentes. */
  const autoBackupIfDue = async () => {
    const settings = { ...DEFAULT_BACKUP, ...appSettings.value?.backup }
    if (!settings.auto) return false
    const latest = (await listBackups()).find(file => file.name.startsWith(AUTO_PREFIX))
    if (latest && Date.now() / 1000 - latest.modified < 20 * 3600) return false
    await createBackup(await join(await backupsDir(), `${AUTO_PREFIX}${stamp()}.zip`))
    await invoke('prune_backups', { prefix: AUTO_PREFIX, keep: settings.keep })
    return true
  }

  /** Prépare la restauration d'une sauvegarde puis redémarre l'app pour l'appliquer. */
  const restoreBackup = async (sourcePath: string) => {
    await invoke('prepare_restore', { sourcePath })
    await relaunch()
  }

  return { backupsDir, createBackup, listBackups, autoBackupIfDue, restoreBackup, stamp }
}
