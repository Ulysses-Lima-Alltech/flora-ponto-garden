import { loadEnrichmentCatalog } from './services/enrichmentApi'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import { AppRoutes } from './routes/AppRoutes'

// Remove the legacy device-local customer registry from shared kiosks.
try { window.localStorage.removeItem('flora-customer-registry') } catch { /* storage unavailable */ }

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter><AppRoutes /></BrowserRouter>
  </StrictMode>,
)


// Pre-carregar conhecimento botanico sem bloquear a interface.
void loadEnrichmentCatalog()
