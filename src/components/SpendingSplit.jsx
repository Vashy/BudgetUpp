import { useT } from '../i18n/index.jsx'
import { formatEuro } from '../utils/formatters.js'

// Recurring and variable shares of a spending total, side by side, in the order the
// category detail lists them.
export default function SpendingSplit({ total, fixedTotal }) {
  const t = useT()
  return (
    <div className="grid grid-cols-2 gap-2 text-sm text-center">
      <div>
        <p className="text-slate-400">{t('stats.recurring')}</p>
        <p className="font-semibold">{formatEuro(fixedTotal)}</p>
      </div>
      <div>
        <p className="text-slate-400">{t('stats.variable')}</p>
        <p className="font-semibold">{formatEuro(total - fixedTotal)}</p>
      </div>
    </div>
  )
}
