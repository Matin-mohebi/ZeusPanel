export type Role = 'admin' | 'manager' | 'viewer'
export interface User { id: number; name: string; email: string; role: Role; is_active: boolean; language: 'en'|'fa'; created_at: string; permissions?: string[] }
export interface Category { id: number; name: string; description: string }
export interface Product { id: number; name: string; sku: string; category_id: number; price: string | number; stock: number; status: string; created_at: string; category?: Category | null }
export interface OrderItem { id?: number; product_id: number; product_name?: string; unit_price?: string | number; quantity: number }
export interface Order { id: number; order_number: string; customer_id: number; status: string; total: string | number; shipping_address: string; created_at: string; customer?: User | null; items: OrderItem[] }
export interface Page<T> { items: T[]; total: number; page: number; pages: number; unread_count?: number }
export interface Activity { id: number; action: string; entity: string; entity_id: string; detail: string; actor_name: string | null; created_at: string }
export interface DashboardSummary { users: number; active_users: number; orders: number; products: number; revenue: number; orders_by_status: {status:string;count:number}[]; series: {date:string;orders:number;revenue:number;new_users:number}[]; recent_activities: Activity[]; low_stock: {id:number;name:string;sku:string;stock:number}[] }
export interface Notification { id:number; title:string; message:string; type:string; link:string; is_read:boolean; created_at:string }
export interface SystemSettings { system_name:string; support_email:string; default_currency:string; low_stock_threshold:number; allow_registration:boolean; default_language:string }
export interface SessionInfo { id:string; user_agent:string; ip_address:string; created_at:string; expires_at:string; revoked_at:string|null }
export interface ReportSummary { revenue:number; orders:number; users:number; average_order:number; status_counts:{status:string;count:number}[]; top_products:{name:string;quantity:number}[]; series:{date:string;revenue:number;orders:number;new_users:number}[] }
