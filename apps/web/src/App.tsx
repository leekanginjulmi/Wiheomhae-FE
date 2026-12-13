import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, createApi, loginResponder } from './api/client'
import type { Auth } from './api/client'
import logo from './assets/wiheomhae-logo.png'

const AdminScreen = lazy(() => import('./features/admin/AdminScreen'))
const FieldScreen = lazy(() => import('./features/field/FieldScreen'))

type Role = 'admin' | 'responder'
type Session = { auth: Auth; expiresAt?: string }

function App() {
  const role: Role = location.pathname.replace(/\/$/, '') === '/field' ? 'responder' : 'admin'
  const [session, setSession] = useState<Session | null>(null)
  const [legacy, setLegacy] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const attempt = useRef<AbortController | null>(null)

  useEffect(() => () => attempt.current?.abort(), [])
  useEffect(() => {
    if (!session?.expiresAt) return
    const expiry = Date.parse(session.expiresAt)
    if (!Number.isFinite(expiry)) return
    const timer = window.setTimeout(() => {
      setSession(null)
      setError('로그인 시간이 만료됐어요. 다시 로그인해 주세요.')
    }, Math.max(0, expiry - Date.now()))
    return () => window.clearTimeout(timer)
  }, [session])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (attempt.current) return
    const form = event.currentTarget
    const credentials = new FormData(form)
    const responderId = String(credentials.get('responderId') ?? '').trim()
    const secret = String(credentials.get('secret') ?? '')
    const request = new AbortController()
    attempt.current = request
    setPending(true)
    setError('')
    try {
      if (role === 'responder' && !legacy) {
        const login = await loginResponder(responderId, secret, request.signal)
        if (!request.signal.aborted) setSession({ auth: { token: login.accessToken }, expiresAt: login.expiresAt })
      } else {
        const auth = role === 'admin' ? { token: secret.trim() } : { token: secret.trim(), responderId }
        const api = createApi(auth)
        if (role === 'admin') await api.zones(request.signal)
        else await api.inbox(request.signal)
        if (!request.signal.aborted) setSession({ auth })
      }
      form.reset()
    } catch (cause) {
      if (request.signal.aborted) return
      if (cause instanceof ApiError && cause.status === 401) setError('입력한 인증 정보를 확인해 주세요.')
      else if (cause instanceof ApiError && cause.status === 404 && role === 'responder' && !legacy) {
        setError('이 서버는 PIN 로그인을 지원하지 않아요. 운영팀에서 기존 인증을 안내받았다면 해당 방식을 선택해 주세요.')
      } else if (cause instanceof ApiError && cause.status === 429) {
        setError('로그인 시도가 너무 많아요. 잠시 후 다시 시도해 주세요.')
      } else setError('서버에 연결하지 못했어요. 접속 상태와 인증 정보를 확인한 뒤 다시 시도해 주세요.')
    } finally {
      if (attempt.current === request) attempt.current = null
      if (!request.signal.aborted) setPending(false)
    }
  }

  if (session) {
    return (
      <Suspense fallback={<p className="app-loading" role="status">화면을 불러오는 중…</p>}>
        <div className="app-session">
          <button type="button" className="app-signout" onClick={() => setSession(null)}>로그아웃</button>
          {role === 'admin' ? <AdminScreen auth={session.auth} /> : <FieldScreen auth={session.auth} />}
        </div>
      </Suspense>
    )
  }

  return (
    <main className="app-entry">
      <section className="app-login">
        <img src={logo} alt="" width="54" height="54" />
        <h1 id="login-title">{role === 'admin' ? '위험해 관제' : '위험해 안전요원'}</h1>
        <form aria-labelledby="login-title" onSubmit={signIn}>
          {role === 'responder' && (
            <>
              <label htmlFor="auth-mode">인증 방식</label>
              <select id="auth-mode" value={legacy ? 'legacy' : 'pin'} disabled={pending}
                onChange={(event) => { setLegacy(event.target.value === 'legacy'); setError('') }}>
                <option value="pin">담당자 PIN</option>
                <option value="legacy">기존 담당자 토큰</option>
              </select>
              <label htmlFor="responder-id">담당자 ID</label>
              <input id="responder-id" name="responderId" autoComplete="username" required />
            </>
          )}
          <label htmlFor="auth-secret">{role === 'admin' ? '관제 토큰' : legacy ? '담당자 토큰' : 'PIN'}</label>
          <input key={String(legacy)} id="auth-secret" name="secret" type="password"
            autoComplete="current-password" required />
          <button className="app-submit" type="submit" disabled={pending}>{pending ? '연결 중…' : '로그인'}</button>
          <p className="app-auth-error" role="alert">{error}</p>
        </form>
        <a href={role === 'admin' ? '/field/' : '/'}>{role === 'admin' ? '안전요원 화면으로' : '관제 화면으로'}</a>
      </section>
    </main>
  )
}

export default App
