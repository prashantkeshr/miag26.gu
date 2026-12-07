import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Fonts are self-hosted: no request leaves movi.guru before the reader acts (corporate networks, privacy)
import '@fontsource/big-shoulders-display/latin-500'
import '@fontsource/big-shoulders-display/latin-700'
import '@fontsource/big-shoulders-display/latin-800'
import '@fontsource/big-shoulders-display/latin-900'
import '@fontsource/instrument-sans/latin-400'
import '@fontsource/instrument-sans/latin-500'
import '@fontsource/instrument-sans/latin-600'
import '@fontsource/instrument-sans/latin-700'
import './styles/globals.css'
import App from './App'
import { startApp } from './app/staticHandoff'

startApp((el) => {
  createRoot(el).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
})
