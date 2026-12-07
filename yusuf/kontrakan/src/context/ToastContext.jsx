import { createContext, useCallback, useContext, useState } from 'react'
import { CheckCircle2, AlertCircle } from 'lucide-react'

const Ctx = createContext(() => {})

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])

  const toast = useCallback((message, type = 'success') => {
    const id = crypto.randomUUID()
    setItems((prev) => [...prev, { id, message, type }])
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 3200)
  }, [])

  return (
    <Ctx.Provider value={toast}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className="slip pointer-events-auto flex max-w-sm items-center gap-2 rounded-full bg-forest-900 px-4 py-2.5 text-sm font-medium text-cream shadow-lg"
            style={{ '--r': '0deg' }}
          >
            {t.type === 'error'
              ? <AlertCircle size={16} className="text-orange" />
              : <CheckCircle2 size={16} className="text-lilac" />}
            {t.message}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

export const useToast = () => useContext(Ctx)
