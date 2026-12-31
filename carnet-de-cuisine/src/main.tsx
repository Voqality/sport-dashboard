import '@fontsource/young-serif/index.css'
import '@fontsource-variable/instrument-sans/index.css'
import './index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { setupSync } from './data/realtime'

setupSync()
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
