export interface Category {
  id: number;
  name: string;
  slug: string;
  sort_order: number;
}

export interface MenuItem {
  id: number;
  category_id: number;
  category_name?: string;
  category_slug?: string;
  name: string;
  description: string;
  price: number;
  image_url: string;
  is_favorite: boolean;
  is_available: boolean;
  stock: number | null;
  options: string[];
  created_at: string;
}

export interface TableRecord {
  id: number;
  code: string;
  name: string;
  area: string;
  capacity: number;
  active: boolean;
  created_at: string;
}

export type OrderMethod = 'dine_in' | 'takeaway' | 'delivery';
export type PaymentMethod = 'cod' | 'qris' | 'gateway';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'expired';
export type DeploymentMode = 'preview' | 'production';
export type OrderStatus = 'pending' | 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export interface GalleryPhoto {
  id: number;
  title: string;
  description: string;
  image_url: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface OrderItemSnapshot {
  menu_id: number;
  name: string;
  price: number;
  quantity: number;
  image_url?: string;
  selected_option?: string;
  note?: string;
  subtotal: number;
}

export interface OrderRecord {
  id: number;
  order_number: string;
  customer_name: string;
  customer_whatsapp: string;
  order_method: OrderMethod;
  table_code: string | null;
  table_name?: string | null;
  delivery_address: string | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_provider: string;
  status: OrderStatus;
  subtotal: number;
  total: number;
  notes: string;
  items: OrderItemSnapshot[];
  created_at: string;
}

export interface CartItem {
  cartKey: string;
  menu: MenuItem;
  quantity: number;
  selectedOption?: string;
  note: string;
}

export interface RestaurantSettings {
  restaurant_name: string;
  tagline: string;
  address: string;
  whatsapp_display: string;
  whatsapp_number: string;
  weekday_hours: string;
  weekend_hours: string;
  production_url: string;
  deployment_mode: DeploymentMode;
  logo_url: string;
  hero_image_url: string;
}

export interface DailySalesPoint {
  date: string;
  label: string;
  revenue: number;
  orders: number;
}

export interface TopMenuStat {
  menu_id: number;
  name: string;
  image_url: string;
  quantity_sold: number;
  revenue: number;
}

export interface AdminStats {
  total_revenue: number;
  today_revenue: number;
  total_orders: number;
  today_orders: number;
  pending_orders: number;
  active_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  active_menu_count: number;
  total_menu_count: number;
  active_table_count: number;
  total_table_count: number;
  daily_sales: DailySalesPoint[];
  top_menus: TopMenuStat[];
}
