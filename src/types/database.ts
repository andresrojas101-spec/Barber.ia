/**
 * Tipos de la base de datos.
 *
 * Escritos a mano a partir de supabase/migrations. Cuando el proyecto de
 * Supabase esté creado, reemplázalos con los generados:
 *   npx supabase gen types typescript --project-id <id> > src/types/database.ts
 */

export type BusinessStatus = "active" | "suspended";
export type AppointmentStatus =
  "scheduled" | "confirmed" | "in_progress" | "completed" | "cancelled" | "no_show";
export type PaymentMethod = "cash" | "nequi" | "daviplata" | "card" | "transfer" | "other";
export type SaleStatus = "active" | "voided";
export type EntryType = "on_time" | "late" | "after_hours";
export type ReviewStatus = "not_required" | "pending" | "approved" | "rejected";
export type ClientSegment = "new" | "frequent" | "occasional" | "inactive";

type Timestamps = { created_at: string; updated_at: string };

export type Profile = Timestamps & {
  id: string;
  full_name: string;
  phone: string | null;
  is_super_admin: boolean;
};

export type Business = Timestamps & {
  id: string;
  name: string;
  slug: string;
  legal_id: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  neighborhood: string | null;
  city: string;
  logo_url: string | null;
  timezone: string;
  status: BusinessStatus;
  frequent_visits: number;
  frequency_window_days: number;
  receipt_prefix: string;
  receipt_footer: string | null;
};

export type BusinessHours = {
  id: string;
  business_id: string;
  weekday: number;
  opens_at: string;
  closes_at: string;
};

export type BusinessMember = Timestamps & {
  id: string;
  business_id: string;
  user_id: string | null;
  display_name: string;
  phone: string | null;
  is_manager: boolean;
  is_barber: boolean;
  commission_pct: number;
  color: string;
  active: boolean;
};

export type Service = Timestamps & {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  category: string | null;
  duration_min: number;
  price: number;
  active: boolean;
  sort_order: number;
};

export type Client = Timestamps & {
  id: string;
  business_id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  birthday: string | null;
  preferred_barber_id: string | null;
  notes: string | null;
  marketing_opt_in: boolean;
};

export type Appointment = Timestamps & {
  id: string;
  business_id: string;
  client_id: string | null;
  barber_id: string;
  service_id: string | null;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  notes: string | null;
  reschedule_count: number;
  created_by: string | null;
};

export type Sale = Timestamps & {
  id: string;
  business_id: string;
  receipt_number: string;
  appointment_id: string | null;
  client_id: string | null;
  barber_id: string;
  performed_at: string;
  subtotal: number;
  discount: number;
  tip: number;
  total: number;
  payment_method: PaymentMethod;
  status: SaleStatus;
  entry_type: EntryType;
  entry_reason: string | null;
  review_status: ReviewStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  void_reason: string | null;
  receipt_token: string;
  notes: string | null;
  created_by: string | null;
};

export type SaleItem = {
  id: number;
  sale_id: string;
  business_id: string;
  service_id: string | null;
  description: string;
  unit_price: number;
  quantity: number;
  line_total: number;
};

export type ClientStats = {
  client_id: string;
  business_id: string;
  full_name: string;
  phone: string | null;
  total_visits: number;
  recent_visits: number;
  lifetime_value: number;
  last_visit_at: string | null;
  segment: ClientSegment;
};

export type DailyRevenue = {
  business_id: string;
  barber_id: string;
  day: string;
  sales_count: number;
  revenue: number;
  tips: number;
  total: number;
};

export type Receipt = {
  receipt_number: string;
  performed_at: string;
  subtotal: number;
  discount: number;
  tip: number;
  total: number;
  payment_method: PaymentMethod;
  status: SaleStatus;
  business: {
    name: string;
    legal_id: string | null;
    address: string | null;
    neighborhood: string | null;
    city: string;
    phone: string | null;
    logo_url: string | null;
    footer: string | null;
    timezone: string;
  };
  barber: string;
  client: string | null;
  items: { description: string; quantity: number; unit_price: number; line_total: number }[];
};

// Columnas que la base de datos llena sola (defaults, triggers o generadas).
type Insertable<Row, Generated extends keyof Row, Optional extends keyof Row = never> = Omit<
  Row,
  Generated | Optional
> &
  Partial<Pick<Row, Generated | Optional>>;

type Rel<Table extends string, Column extends string, Ref extends string> = {
  foreignKeyName: `${Table}_${Column}_fkey`;
  columns: [Column];
  isOneToOne: false;
  referencedRelation: Ref;
  referencedColumns: ["id"];
};

type Table<Row, Insert, Relationships extends unknown[] = []> = {
  Row: Row;
  Insert: Insert;
  Update: Partial<Insert>;
  Relationships: Relationships;
};

type AutoCols = "id" | "created_at" | "updated_at";

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile, Insertable<Profile, AutoCols, "phone" | "is_super_admin" | "full_name">>;
      businesses: Table<
        Business,
        Insertable<
          Business,
          AutoCols,
          | "legal_id"
          | "phone"
          | "whatsapp"
          | "email"
          | "address"
          | "neighborhood"
          | "city"
          | "logo_url"
          | "timezone"
          | "status"
          | "frequent_visits"
          | "frequency_window_days"
          | "receipt_prefix"
          | "receipt_footer"
        >
      >;
      business_hours: Table<BusinessHours, Insertable<BusinessHours, "id">>;
      business_members: Table<
        BusinessMember,
        Insertable<
          BusinessMember,
          AutoCols,
          "user_id" | "phone" | "is_manager" | "is_barber" | "commission_pct" | "color" | "active"
        >,
        [Rel<"business_members", "business_id", "businesses">]
      >;
      services: Table<
        Service,
        Insertable<Service, AutoCols, "description" | "category" | "duration_min" | "active" | "sort_order">
      >;
      clients: Table<
        Client,
        Insertable<
          Client,
          AutoCols,
          "phone" | "email" | "birthday" | "preferred_barber_id" | "notes" | "marketing_opt_in"
        >
      >;
      appointments: Table<
        Appointment,
        Insertable<
          Appointment,
          AutoCols | "reschedule_count",
          "client_id" | "service_id" | "status" | "notes" | "created_by"
        >,
        [
          Rel<"appointments", "client_id", "clients">,
          Rel<"appointments", "barber_id", "business_members">,
          Rel<"appointments", "service_id", "services">,
        ]
      >;
      sales: Table<
        Sale,
        Insertable<
          Sale,
          AutoCols | "receipt_number" | "total" | "subtotal" | "entry_type" | "receipt_token",
          | "appointment_id"
          | "client_id"
          | "performed_at"
          | "discount"
          | "tip"
          | "payment_method"
          | "status"
          | "entry_reason"
          | "review_status"
          | "reviewed_by"
          | "reviewed_at"
          | "void_reason"
          | "notes"
          | "created_by"
        >,
        [
          Rel<"sales", "client_id", "clients">,
          Rel<"sales", "barber_id", "business_members">,
          Rel<"sales", "appointment_id", "appointments">,
        ]
      >;
      sale_items: Table<
        SaleItem,
        Insertable<SaleItem, "id" | "line_total", "service_id" | "quantity">,
        [Rel<"sale_items", "sale_id", "sales">, Rel<"sale_items", "service_id", "services">]
      >;
    };
    Views: {
      client_stats: { Row: ClientStats; Relationships: [] };
      daily_revenue: { Row: DailyRevenue; Relationships: [] };
    };
    Functions: {
      get_receipt: { Args: { p_token: string }; Returns: Receipt | null };
      is_super_admin: { Args: Record<string, never>; Returns: boolean };
      is_manager: { Args: { p_business: string }; Returns: boolean };
      create_sale: {
        Args: {
          p_business: string;
          p_barber: string;
          p_items: { service_id: string; quantity: number }[];
          p_client?: string | null;
          p_performed_at?: string;
          p_payment?: PaymentMethod;
          p_discount?: number;
          p_tip?: number;
          p_entry_reason?: string | null;
          p_notes?: string | null;
          p_appointment?: string | null;
        };
        Returns: {
          id: string;
          receipt_number: string;
          receipt_token: string;
          total: number;
          entry_type: EntryType;
          review_status: ReviewStatus;
        };
      };
    };
    Enums: {
      business_status: BusinessStatus;
      appointment_status: AppointmentStatus;
      payment_method: PaymentMethod;
      sale_status: SaleStatus;
      entry_type: EntryType;
      review_status: ReviewStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};
