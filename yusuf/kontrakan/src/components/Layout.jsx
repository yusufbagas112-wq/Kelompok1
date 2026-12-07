import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { LayoutDashboard, Receipt, Users, History, Bell, Settings, LogOut, Moon, Sun } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useKontrakan } from '../context/KontrakanContext'

const nav = [
  { to: '/dashboard', label: 'Beranda', icon: LayoutDashboard },
  { to: '/tagihan', label: 'Tagihan', icon: Receipt },
  { to: '/split', label: 'Split bill', icon: Users },
  { to: '/riwayat', label: 'Riwayat', icon: History },
  { to: '/pengingat', label: 'Pengingat', icon: Bell },
  { to: '/pengaturan', label: 'Pengaturan', icon: Settings },
]

export default function Layout() {
  const { signOut } = useAuth()
  const { kontrakan } = useKontrakan()
  const navigate = useNavigate()
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  const toggleTheme = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle('dark', next)
    localStorage.setItem('kontrakan-theme', next ? 'dark' : 'light')
  }

  const logout = async () => { await signOut(); navigate('/') }

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-forest/10 px-5 py-8 md:flex dark:border-cream/10">
        <NavLink to="/dashboard" className="text-2xl font-extrabold tracking-tight">KONTRAKAN</NavLink>
        <p className="mt-1 truncate text-sm opacity-60">{kontrakan?.nama}</p>
        <nav className="mt-10 flex flex-col gap-1">
          {nav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-forest text-cream dark:bg-orange dark:text-forest-950' : 'hover:bg-forest/10 dark:hover:bg-cream/10'
                }`
              }
            >
              <Icon size={18} /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2">
          <button onClick={toggleTheme} aria-label="Ganti tema" className="rounded-full p-2.5 hover:bg-forest/10 dark:hover:bg-cream/10">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button onClick={logout} className="flex items-center gap-2 rounded-full px-3 py-2 text-sm hover:bg-forest/10 dark:hover:bg-cream/10">
            <LogOut size={16} /> Keluar
          </button>
        </div>
      </aside>

      <main className="flex-1 px-5 pb-28 pt-8 md:px-10 md:pb-12 md:pt-10">
        <div className="mx-auto max-w-4xl">
          <Outlet />
        </div>
      </main>

      <nav className="fixed inset-x-3 bottom-3 z-40 flex justify-around rounded-full border border-forest/10 bg-cream/95 p-2 shadow-lg backdrop-blur md:hidden dark:border-cream/10 dark:bg-forest-900/95">
        {nav.slice(0, 5).map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            aria-label={label}
            className={({ isActive }) =>
              `rounded-full p-2.5 transition ${isActive ? 'bg-forest text-cream dark:bg-orange dark:text-forest-950' : 'opacity-60'}`
            }
          >
            <Icon size={20} />
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
