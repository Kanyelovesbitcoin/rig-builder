import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { Boundary } from './ui/Boundary'
import { Crash } from './ui/Crash'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary fallback={<Crash />}>
      <App />
    </Boundary>
  </StrictMode>,
)
