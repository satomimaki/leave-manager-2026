import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'

// ログインしている人だけがアプリを使えるようにするための入口。
// アカウントは Supabase の管理画面で作成したものだけが使える（新規登録はオフ）。

const box = {
  minHeight: '100vh',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '24px',
  background: '#f5f5f4',
  fontFamily: '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Yu Gothic", sans-serif',
}
const card = {
  width: '100%',
  maxWidth: '360px',
  background: '#fff',
  borderRadius: '14px',
  padding: '24px',
  boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
}
const input = {
  width: '100%',
  padding: '12px',
  fontSize: '16px',
  border: '1px solid #d6d3d1',
  borderRadius: '8px',
  marginBottom: '12px',
  boxSizing: 'border-box',
}
const button = {
  width: '100%',
  padding: '12px',
  fontSize: '16px',
  border: 'none',
  borderRadius: '8px',
  background: '#44403c',
  color: '#fff',
  cursor: 'pointer',
}

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) {
      setError(
        error.message === 'Invalid login credentials'
          ? 'メールアドレスかパスワードが違います'
          : 'ログインできませんでした：' + error.message
      )
    }
  }

  return (
    <div style={box}>
      <form style={card} onSubmit={submit}>
        <div style={{ fontSize: '18px', fontWeight: 600, marginBottom: '16px' }}>ログイン</div>
        <input
          style={input}
          type="email"
          autoComplete="username"
          placeholder="メールアドレス"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <input
          style={input}
          type="password"
          autoComplete="current-password"
          placeholder="パスワード"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <div style={{ color: '#dc2626', fontSize: '14px', marginBottom: '12px' }}>{error}</div>}
        <button style={button} type="submit" disabled={busy}>
          {busy ? 'ログイン中…' : 'ログイン'}
        </button>
      </form>
    </div>
  )
}

export default function AuthGate({ children }) {
  // undefined = 確認中, null = 未ログイン
  const [session, setSession] = useState(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => subscription.unsubscribe()
  }, [])

  if (session === undefined) {
    return <div style={{ ...box, color: '#78716c' }}>読み込み中…</div>
  }
  if (!session) return <LoginForm />

  return (
    <>
      {children}
      <div style={{ textAlign: 'center', padding: '16px 0 32px' }}>
        <button
          onClick={() => supabase.auth.signOut()}
          style={{ background: 'none', border: 'none', color: '#a8a29e', fontSize: '12px', textDecoration: 'underline', cursor: 'pointer' }}
        >
          ログアウト（{session.user.email}）
        </button>
      </div>
    </>
  )
}
