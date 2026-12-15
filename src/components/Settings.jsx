import { useT } from '../i18n/index.jsx'
import { formatDateTime } from '../utils/formatters.js'
import IncomesSection from './settings/IncomesSection.jsx'
import BudgetSection from './settings/BudgetSection.jsx'
import CategoriesSection from './settings/CategoriesSection.jsx'
import RecurringSection from './settings/RecurringSection.jsx'
import BackupRestore from './BackupRestore.jsx'

export default function Settings() {
  const t = useT()
  return (
    <div className="flex flex-col gap-8 p-4">
      <h1 className="text-xl font-bold">{t('settings.title')}</h1>
      <IncomesSection />
      <BudgetSection />
      <CategoriesSection />
      <RecurringSection />
      <BackupRestore />
      <p className="text-center text-xs text-slate-600">{t('settings.version', { build: formatDateTime(__BUILD_ID__) })}</p>
    </div>
  )
}
