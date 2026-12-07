import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './AuthContext'

const Ctx = createContext(null)

export function KontrakanProvider({ children }) {
  const { user } = useAuth()
  const [kontrakan, setKontrakan] = useState(null)
  const [loading, setLoading] = useState(true)

  // RLS memastikan hanya kontrakan yang memang boleh diakses user ini yang dikembalikan
  const load = useCallback(async () => {
    if (!user || !supabase) { setKontrakan(null); setLoading(false); return }
    setLoading(true)
    const { data, error } = await supabase
      .from('kontrakan').select('*').order('created_at').limit(1).maybeSingle()
    setKontrakan(error ? null : data)
    setLoading(false)
  }, [user])

  useEffect(() => { load() }, [load])

  return <Ctx.Provider value={{ kontrakan, loading, reload: load }}>{children}</Ctx.Provider>
}

export const useKontrakan = () => useContext(Ctx)
