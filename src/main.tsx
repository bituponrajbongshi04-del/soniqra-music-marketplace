import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'
import './theme.css'
import './motion.css'
import './marketplace-v2.css'

type BoundaryState = { error: Error | null }

class StartupErrorBoundary extends React.Component<React.PropsWithChildren, BoundaryState> {
  state: BoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[SONIQRA startup error]', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      const message = this.state.error.message || 'Unknown rendering error'
      return (
        <main style={{ minHeight: '100vh', background: 'var(--bg, #f5f6fa)', color: 'var(--text, #202331)', padding: '32px 22px', fontFamily: 'system-ui, sans-serif' }}>
          <div style={{ maxWidth: 680, margin: '10vh auto', border: '1px solid #ffffff22', borderRadius: 18, padding: 26, background: 'var(--panel, #ffffff)' }}>
            <div style={{ color: 'var(--purple, #7154d8)', fontWeight: 700, letterSpacing: 2, fontSize: 12 }}>SONIQRA · STARTUP DIAGNOSTICS</div>
            <h1 style={{ fontSize: 28, margin: '16px 0 8px' }}>The app could not start</h1>
            <p style={{ color: 'var(--muted, #687080)', lineHeight: 1.6 }}>A startup error was caught instead of showing a blank page. Share this error with support so it can be fixed.</p>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: 'var(--bg, #f5f6fa)', borderRadius: 10, padding: 14, color: '#b4233b', fontSize: 13 }}>{message}</pre>
            <button onClick={() => window.location.reload()} style={{ marginTop: 12, border: 0, borderRadius: 9, padding: '12px 18px', color: '#fff', background: 'var(--purple, #7154d8)', fontWeight: 700 }}>Reload SONIQRA</button>
          </div>
        </main>
      )
    }
    return this.props.children
  }
}

const rootElement = document.getElementById('root')
if (!rootElement) {
  document.body.innerHTML = '<main style="padding:24px;font:16px system-ui;color:#fff;background:#090910;min-height:100vh">SONIQRA could not find its app root element. Please reload this page.</main>'
} else {
  rootElement.dataset.appMounted = 'true'
  ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
      <StartupErrorBoundary>
        <App />
      </StartupErrorBoundary>
    </React.StrictMode>,
  )
}
