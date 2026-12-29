import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { initSaves } from './game/save'

// On the web (the iPhone Home Screen app), a service worker keeps the game playable offline.
// The desktop app doesn't need one.
if ('serviceWorker' in navigator && location.protocol === 'https:' && !('__TAURI_INTERNALS__' in window)) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
// Phones: ask the browser to keep saves even when storage runs low (Safari can clear unused site data otherwise).
void navigator.storage?.persist?.().catch(() => false)

// Saves load from disk before the menu shows, so Continue and Load Game see them.
void initSaves().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
