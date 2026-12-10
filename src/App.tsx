import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'

// Minimal safe version to avoid blank screen
export default function App() {
  const [ready, setReady] = useState(false)

  useEffect(() => { setReady(true) }, [])

  if (!ready) return <div className="p-8">Yükleniyor...</div>

  if (!supabase) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center p-8">
          <h1 className="text-2xl font-bold mb-4">Stok Takip</h1>
          <p className="text-red-600">Supabase bağlantısı kurulamadı.</p>
          <p className="text-sm text-gray-500 mt-2">Vercel ortam değişkenlerini kontrol edin.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center p-8">
        <h1 className="text-2xl font-bold">Stok Takip</h1>
        <p className="mt-4 text-gray-600">Bağlantı başarılı. Giriş ekranı yükleniyor...</p>
      </div>
    </div>
  )
}
