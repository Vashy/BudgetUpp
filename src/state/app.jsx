import { createContext, useCallback, useContext, useRef, useState } from 'react'

// App-wide glue: a data-version bump to refetch after mutations, a toast, and the
// global expense add/edit modal (openable from FAB, list, detail).
const AppContext = createContext(null)

export function AppProvider({ children }) {
  const [dataVersion, setDataVersion] = useState(0)
  const reload = useCallback(() => setDataVersion((v) => v + 1), [])

  const [toast, setToast] = useState(null)
  const toastId = useRef(0)
  const toastTimer = useRef(null)
  const showToast = useCallback((message) => {
    toastId.current += 1
    setToast({ message, id: toastId.current })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 2200)
  }, [])

  const [expenseForm, setExpenseForm] = useState(null) // null | { prefill }
  const openExpenseForm = useCallback((prefill = {}) => setExpenseForm({ prefill }), [])
  const closeExpenseForm = useCallback(() => setExpenseForm(null), [])

  const value = {
    dataVersion,
    reload,
    toast,
    showToast,
    expenseForm,
    openExpenseForm,
    closeExpenseForm,
  }
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const ctx = useContext(AppContext)
  if (!ctx) throw new Error('useApp must be used within <AppProvider>')
  return ctx
}
