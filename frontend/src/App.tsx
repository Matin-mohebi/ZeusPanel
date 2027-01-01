import React, { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, Link } from 'react-router-dom'
import { useAuth } from './contexts/AppContext'
import AppLayout from './layouts/AppLayout'
const LoginPage = lazy(() => import('./pages/AuthPages').then(m => ({ default: m.LoginPage })))
const RegisterPage = lazy(() => import('./pages/AuthPages').then(m => ({ default: m.RegisterPage })))
const ForgotPasswordPage = lazy(() => import('./pages/AuthPages').then(m => ({ default: m.ForgotPasswordPage })))
const ResetPasswordPage = lazy(() => import('./pages/AuthPages').then(m => ({ default: m.ResetPasswordPage })))
const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const UsersPage = lazy(() => import('./pages/UsersPage'))
const ProductsPage = lazy(() => import('./pages/ProductsPage'))
const OrdersPage = lazy(() => import('./pages/OrdersPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const ActivityPage = lazy(() => import('./pages/ActivityPage'))
function Protected({ children }: { children: React.ReactNode }) { const { user, loading } = useAuth(); const loc = useLocation(); if (loading) return <div className="min-h-dvh flex items-center justify-center"><div className="skeleton w-48 h-10"/></div>; return user ? <>{children}</> : <Navigate to="/login" state={{ from: loc.pathname }} replace /> }
function Perm({ p, children }: { p: string; children: React.ReactNode }) { const { can } = useAuth(); return can(p) ? <>{children}</> : <div className="card p-12 text-center"><h2 className="text-xl font-bold">403 — Access restricted</h2><Link to="/dashboard" className="btn btn-primary mt-5">Dashboard</Link></div> }
export default function App() { return <BrowserRouter><Suspense fallback={<div className="min-h-dvh flex items-center justify-center"><div className="skeleton w-56 h-12"/></div>}><Routes>
<Route path="/login" element={<LoginPage/>}/><Route path="/register" element={<RegisterPage/>}/><Route path="/forgot-password" element={<ForgotPasswordPage/>}/><Route path="/reset-password" element={<ResetPasswordPage/>}/>
<Route element={<Protected><AppLayout/></Protected>}><Route path="/" element={<Navigate to="/dashboard" replace/>}/><Route path="/dashboard" element={<DashboardPage/>}/><Route path="/users" element={<Perm p="users:read"><UsersPage/></Perm>}/><Route path="/products" element={<ProductsPage/>}/><Route path="/orders" element={<OrdersPage/>}/><Route path="/reports" element={<ReportsPage/>}/><Route path="/notifications" element={<NotificationsPage/>}/><Route path="/settings" element={<SettingsPage/>}/><Route path="/activity" element={<ActivityPage/>}/></Route>
<Route path="*" element={<div className="min-h-dvh flex flex-col items-center justify-center gap-4"><h1 className="text-6xl font-extrabold text-[var(--accent)]">404</h1><Link className="btn btn-primary" to="/dashboard">ZeusPanel</Link></div>}/>
</Routes></Suspense></BrowserRouter> }
