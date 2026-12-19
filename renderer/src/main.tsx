import { createRoot } from 'react-dom/client'
import App from './App'
import { PlayerProvider } from './state/PlayerContext'
import { ToastProvider } from './state/ToastContext'
import './styles.css'

const container = document.getElementById('root')
if (!container) throw new Error('缺少 #root 挂载点')

createRoot(container).render(
  <ToastProvider>
    <PlayerProvider>
      <App />
    </PlayerProvider>
  </ToastProvider>
)
