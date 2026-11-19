import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import AuthProvider from './auth/AuthProvider'
import './styles/application.css'
import './styles/groups.css'
import './styles/organizer.css'
import './styles/classic.css'

const root = document.getElementById('root')

if (!root) {
  throw new Error('The application root element is missing.')
}

createRoot(root).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)
