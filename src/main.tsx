import '@fontsource-variable/vazirmatn'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { workOffline } from './offline'
import { leaveInApp } from './outside'
import { listenToTouch } from './touchSound'
import './styles.css'

leaveInApp()
workOffline()
listenToTouch()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
