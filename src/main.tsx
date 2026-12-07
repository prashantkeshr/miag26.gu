import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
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
