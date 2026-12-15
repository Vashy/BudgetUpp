import { useRef } from 'react'
import { useT } from '../i18n/index.jsx'
import { useApp } from '../state/app.jsx'
import { downloadBackup, importAll, validateBackup } from '../db/backup.js'
import { resetData } from '../db/db.js'
import Section from './settings/Section.jsx'

export default function BackupRestore() {
  const t = useT()
  const { reload, showToast, askConfirm } = useApp()
  const fileRef = useRef(null)

  async function onExport() {
    const ok = await downloadBackup()
    if (!ok) return // user cancelled the share/save dialog
    reload() // lastExportDate changed → refresh the reminder
    showToast(t('backup.exportDone'))
  }

  async function onFile(e) {
    const file = e.target.files?.[0]
    e.target.value = '' // let the same file be picked again later
    if (!file) return

    let data
    try {
      data = JSON.parse(await file.text())
    } catch {
      showToast(t('backup.importInvalid'))
      return
    }
    // Validate before prompting / touching the DB.
    if (!validateBackup(data)) {
      showToast(t('backup.importInvalid'))
      return
    }
    if (!(await askConfirm(t('backup.overwriteConfirm'), { confirmLabel: t('backup.overwriteCta'), danger: true }))) return

    await importAll(data)
    reload()
    showToast(t('backup.importDone'))
  }

  async function onReset() {
    if (!(await askConfirm(t('backup.resetConfirm'), { confirmLabel: t('backup.resetCta'), danger: true }))) return
    await resetData()
    reload()
    showToast(t('backup.resetDone'))
  }

  return (
    <Section title={t('backup.title')}>
      <div className="flex flex-col gap-2">
        <button onClick={onExport} className="rounded-xl py-3 bg-emerald-600 font-semibold">
          {t('backup.export')}
        </button>
        <button onClick={() => fileRef.current?.click()} className="rounded-xl py-3 bg-slate-700 font-medium">
          {t('backup.import')}
        </button>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={onFile} />
        <p className="text-xs text-slate-500 pt-1 leading-relaxed">{t('backup.localOnly')}</p>
        <button onClick={onReset} className="mt-3 rounded-xl py-3 bg-rose-600/80 font-medium text-sm">
          {t('backup.reset')}
        </button>
      </div>
    </Section>
  )
}
