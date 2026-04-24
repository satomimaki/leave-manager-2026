import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: '/leave-manager-2026/',
  define: {
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://xgnbjbbeypdyqmjgpztq.supabase.co'),
    'import.meta.env.VITE_SUPABASE_KEY': JSON.stringify('sb_publishable_w6JhjijMcNRZxKmfcWmb0g_VT9sQYHC'),
  }
})
