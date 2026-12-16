import { useState } from 'react'
import { AppProvider, useApp } from './state/app.jsx'
import BottomNav from './components/BottomNav.jsx'
import Dashboard from './components/Dashboard.jsx'
import ExpenseList from './components/ExpenseList.jsx'
import ExpenseForm from './components/ExpenseForm.jsx'
import Stats from './components/Stats.jsx'
import Settings from './components/Settings.jsx'
import Toast from './components/Toast.jsx'
import ConfirmDialog from './components/ConfirmDialog.jsx'
import UpdateBanner from './components/UpdateBanner.jsx'

function Shell() {
  const [tab, setTab] = useState('dashboard')
  const { expenseForm, toast, confirmRequest, settleConfirm } = useApp()

  return (
    <div className="min-h-full flex flex-col max-w-md mx-auto">
      <UpdateBanner />
      <main className="flex-1 pb-24">
        {tab === 'dashboard' && <Dashboard onNavigate={setTab} />}
        {tab === 'expenses' && <ExpenseList />}
        {tab === 'stats' && <Stats />}
        {tab === 'settings' && <Settings />}
      </main>

      <BottomNav activeTab={tab} onChange={setTab} />
      {expenseForm && <ExpenseForm key={expenseForm.id} prefill={expenseForm.prefill} />}
      {confirmRequest && <ConfirmDialog {...confirmRequest} onSettle={settleConfirm} />}
      {toast && <Toast message={toast.message} />}
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  )
}
