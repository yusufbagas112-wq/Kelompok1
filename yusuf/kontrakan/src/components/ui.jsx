import { useEffect } from 'react'
import { X } from 'lucide-react'

export function Loader() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-forest/20 border-t-forest dark:border-cream/20 dark:border-t-orange" />
    </div>
  )
}

export function Empty({ title, children, action }) {
  return (
    <div className="rounded-slip border border-dashed border-forest/25 px-6 py-12 text-center dark:border-cream/20">
      <p className="text-lg font-semibold">{title}</p>
      {children && <p className="mx-auto mt-2 max-w-sm text-sm opacity-70">{children}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function Button({ variant = 'primary', className = '', ...props }) {
  const styles = {
    primary: 'bg-forest text-cream hover:bg-forest-900 dark:bg-orange dark:text-forest-950 dark:hover:bg-orange/90',
    ghost: 'text-forest-900 hover:bg-forest/10 dark:text-cream dark:hover:bg-cream/10',
    danger: 'text-red-700 hover:bg-red-600/10 dark:text-orange',
  }
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 ${styles[variant]} ${className}`}
    />
  )
}

export function Field({ label, error, children }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {error && <span className="text-xs text-red-700 dark:text-orange">{error}</span>}
    </label>
  )
}

export const inputCls =
  'w-full rounded-xl border border-forest/20 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-lilac focus:ring-2 focus:ring-lilac/30 dark:border-cream/15 dark:bg-forest-900'

export function Modal({ open, onClose, title, children }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-forest-950/40 backdrop-blur-sm md:items-center md:p-6" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className="slip max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-cream p-6 shadow-2xl md:rounded-3xl dark:bg-forest-900"
        style={{ '--r': '0deg' }}
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
          <button onClick={onClose} aria-label="Tutup" className="rounded-full p-1.5 hover:bg-forest/10 dark:hover:bg-cream/10">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Confirm({ open, title, message, onConfirm, onClose }) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="text-sm opacity-80">{message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Batal</Button>
        <Button variant="danger" onClick={() => { onConfirm(); onClose() }}>Ya, hapus</Button>
      </div>
    </Modal>
  )
}
