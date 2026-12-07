import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { useKontrakan } from './context/KontrakanContext'
import Layout from './components/Layout'
import { Loader } from './components/ui'
import Landing from './pages/Landing'
import Auth from './pages/Auth'
import Setup from './pages/Setup'
import Dashboard from './pages/Dashboard'
import Bills from './pages/Bills'
import Split from './pages/Split'
import History from './pages/History'
import Reminders from './pages/Reminders'
import Settings from './pages/Settings'
import { isConfigured } from './lib/supabase'

function Protected({ children }) {
  const { user, loading } = useAuth()
  const { kontrakan, loading: kLoading } = useKontrakan()
  if (loading || (user && kLoading)) return <Loader />
  if (!user) return <Navigate to="/masuk" replace />
  if (!kontrakan) return <Setup />
  return children
}

export default function App() {
  if (!isConfigured) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24">
        <h1 className="text-3xl font-extrabold tracking-tight">Supabase belum terhubung</h1>
        <p className="mt-4 leading-relaxed opacity-80">
          Salin <code>.env.example</code> menjadi <code>.env</code>, isi URL dan anon key dari proyek Supabase kamu, lalu jalankan ulang <code>npm run dev</code>. Langkahnya ada di README.
        </p>
      </div>
    )
  }
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/masuk" element={<Auth mode="login" />} />
      <Route path="/daftar" element={<Auth mode="register" />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/tagihan" element={<Bills />} />
        <Route path="/split" element={<Split />} />
        <Route path="/riwayat" element={<History />} />
        <Route path="/pengingat" element={<Reminders />} />
        <Route path="/pengaturan" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
