import { useT } from '../i18n/index.jsx'

const TABS = [
  { key: 'dashboard', icon: '🏠', label: 'nav.dashboard' },
  { key: 'expenses', icon: '🧾', label: 'nav.expenses' },
  { key: 'stats', icon: '📊', label: 'nav.stats' },
  { key: 'settings', icon: '⚙️', label: 'nav.settings' },
]

export default function BottomNav({ activeTab, onChange }) {
  const t = useT()
  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 mx-auto max-w-md border-t border-slate-800 bg-slate-900/95 backdrop-blur">
      <div className="grid grid-cols-4">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => onChange(tab.key)}
            className={`flex flex-col items-center gap-0.5 py-2.5 text-xs transition ${
              activeTab === tab.key ? 'text-emerald-400' : 'text-slate-400'
            }`}
          >
            <span className="text-xl">{tab.icon}</span>
            {t(tab.label)}
          </button>
        ))}
      </div>
    </nav>
  )
}
