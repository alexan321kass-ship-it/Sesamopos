import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary.tsx'

// Limpieza de cachés obsoletos de negocio en localStorage preservando sesión y preferencias del usuario
try {
  const keysToKeep = new Set([
    'sesamo_auth_user',
    'sesamo_auth_token',
    'sesamo_last_activity',
    'sesamo_sidebar_open',
    'sesamo_ticket_width',
    'sesamo_ticket_show_logo',
    'sesamo_auto_print_invoice',
    'sesamo_dismissed_recipe_products',
  ]);
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key && !keysToKeep.has(key)) {
      localStorage.removeItem(key);
    }
  }
} catch (e) {}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
)
