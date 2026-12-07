import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { KontrakanProvider } from './context/KontrakanContext'
import { ToastProvider } from './context/ToastContext'
import './index.css'

if (localStorage.getItem('kontrakan-theme') === 'dark') document.documentElement.classList.add('dark')

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <KontrakanProvider>
            <App />
          </KontrakanProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>
)
