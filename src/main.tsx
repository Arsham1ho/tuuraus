import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/hanken-grotesk'
import '@fontsource-variable/schibsted-grotesk'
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
