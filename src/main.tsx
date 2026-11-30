import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import '@fontsource-variable/bricolage-grotesque'
import '@fontsource/instrument-serif/400-italic.css'
import './index.css'
import App from './App.tsx'
import { CustomerPage } from './ui/CustomerPage.tsx'

// /v/<token> is the customer's confirmation page; everything else is the planner.
const link = /^\/v\/([\w-]{8,80})\/?$/.exec(location.pathname)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {link ? <CustomerPage token={link[1]} /> : <App />}
  </StrictMode>,
)
