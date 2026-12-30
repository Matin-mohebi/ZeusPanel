import React from 'react'
import ReactDOM from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource-variable/vazirmatn'
import '@fontsource/jetbrains-mono'
import './index.css'
import App from './App'
import { AuthProvider, PrefsProvider, ToastProvider } from './contexts/AppContext'
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><PrefsProvider><ToastProvider><AuthProvider><App/></AuthProvider></ToastProvider></PrefsProvider></React.StrictMode>)
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js') })
