import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Button, Field, inputCls, Loader } from '../components/ui'

const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)

export default function Auth({ mode }) {
  const isRegister = mode === 'register'
  const { user, loading, signIn, signUp } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [form, setForm] = useState({ nama: '', email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  if (loading) return <Loader />
  if (user) return <Navigate to="/dashboard" replace />

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  function validate() {
    const err = {}
    if (isRegister && form.nama.trim().length < 2) err.nama = 'Nama minimal 2 karakter'
    if (!emailOk(form.email)) err.email = 'Format email belum benar'
    if (form.password.length < 8) err.password = 'Kata sandi minimal 8 karakter'
    setErrors(err)
    return Object.keys(err).length === 0
  }

  async function submit(e) {
    e.preventDefault()
    if (!validate()) return
    setBusy(true)
    const { error } = isRegister
      ? await signUp(form.email.trim(), form.password, form.nama.trim())
      : await signIn(form.email.trim(), form.password)
    setBusy(false)
    if (error) return toast(translate(error.message), 'error')
    if (isRegister) toast('Akun dibuat. Selamat datang di KONTRAKAN!')
    navigate('/dashboard')
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-sm">
        <Link to="/" className="text-xl font-extrabold tracking-tight">KONTRAKAN</Link>
        <h1 className="mt-10 text-4xl font-extrabold tracking-tight">{isRegister ? 'Buat akun baru' : 'Masuk lagi'}</h1>
        <p className="mt-2 opacity-70">{isRegister ? 'Sudah punya akun? ' : 'Belum punya akun? '}
          <Link to={isRegister ? '/masuk' : '/daftar'} className="font-semibold underline-offset-4 hover:underline">
            {isRegister ? 'Masuk' : 'Daftar'}
          </Link>
        </p>

        <form onSubmit={submit} noValidate className="mt-8 space-y-5">
          {isRegister && (
            <Field label="Nama" error={errors.nama}>
              <input className={inputCls} value={form.nama} onChange={set('nama')} autoComplete="name" />
            </Field>
          )}
          <Field label="Email" error={errors.email}>
            <input type="email" className={inputCls} value={form.email} onChange={set('email')} autoComplete="email" />
          </Field>
          <Field label="Kata sandi" error={errors.password}>
            <input type="password" className={inputCls} value={form.password} onChange={set('password')} autoComplete={isRegister ? 'new-password' : 'current-password'} />
          </Field>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? 'Memproses...' : isRegister ? 'Buat akun' : 'Masuk'}
          </Button>
        </form>
      </div>
    </div>
  )
}

function translate(msg) {
  if (msg.includes('Invalid login')) return 'Email atau kata sandi salah'
  if (msg.includes('already registered')) return 'Email ini sudah terdaftar. Coba masuk.'
  if (msg.includes('Email not confirmed')) return 'Cek email kamu dan konfirmasi dulu'
  return msg
}
