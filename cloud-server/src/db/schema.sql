-- New empty databases only. PostgreSQL schema produced by the application migrations.
-- Snapshot includes the Drizzle journal, plans and legal-service dictionaries only.
-- For existing installations use db/migrate. Never replay this file on a populated database.
BEGIN;
SET LOCAL standard_conforming_strings = on;
CREATE SCHEMA drizzle;

CREATE TYPE public.payment_status AS ENUM (
    'pending',
    'completed',
    'failed',
    'refunded'
);

CREATE TYPE public.plan_interval AS ENUM (
    'trial',
    'month',
    'year',
    'lifetime'
);

CREATE TYPE public.subscription_status AS ENUM (
    'trial',
    'active',
    'past_due',
    'canceled',
    'expired',
    'lifetime'
);

CREATE TABLE drizzle.__drizzle_migrations (
    id integer NOT NULL,
    hash text NOT NULL,
    created_at bigint
);

CREATE SEQUENCE drizzle.__drizzle_migrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

ALTER SEQUENCE drizzle.__drizzle_migrations_id_seq OWNED BY drizzle.__drizzle_migrations.id;

CREATE TABLE public.accounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    name text NOT NULL,
    code text DEFAULT ''::text,
    parent_id uuid,
    balance numeric(12,2) DEFAULT '0'::numeric,
    type text,
    is_active boolean DEFAULT true,
    is_refundable boolean DEFAULT false,
    description text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.activity_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    action_key text,
    module_key text,
    details text,
    entity_id text,
    entity_name text,
    actor text,
    actor_user_id uuid,
    metadata_json text,
    "timestamp" timestamp with time zone DEFAULT now()
);

CREATE TABLE public.agencies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    client_id uuid,
    agency_number text NOT NULL,
    date timestamp with time zone,
    expiry_date timestamp with time zone,
    court text,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    created_by uuid,
    updated_by uuid
);

CREATE TABLE public.assignment_logs (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    entity_type text NOT NULL,
    entity_id text NOT NULL,
    old_user_id uuid,
    new_user_id uuid,
    changed_by uuid,
    reason text,
    changed_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.backup_catalog (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    export_id uuid NOT NULL,
    content_hash text NOT NULL,
    byte_size bigint NOT NULL,
    destination text NOT NULL,
    status text NOT NULL,
    last_verified_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.case_actions (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid NOT NULL,
    session_id uuid,
    type_key text NOT NULL,
    status text,
    title text,
    metadata jsonb,
    opened_at timestamp with time zone,
    closed_at timestamp with time zone,
    closed_reason text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.case_assignments (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid NOT NULL,
    employee_id uuid NOT NULL,
    role text,
    assigned_at timestamp with time zone DEFAULT now(),
    notes text
);

CREATE TABLE public.case_parties (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid NOT NULL,
    party_type text NOT NULL,
    client_id uuid,
    defendant_id uuid,
    name text,
    id_number text,
    phone text,
    nationality text,
    city text,
    address text,
    email text,
    role text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.cases (
    legacy_responsible_user_id text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    case_number text NOT NULL,
    client_id uuid,
    responsible_user_id uuid,
    case_type text,
    main_classification text,
    sub_classification text,
    subject text,
    court text,
    circuit text,
    opponent_name text,
    opponent_id text,
    opponent_nationality text,
    opponent_city text,
    opponent_phone text,
    opponent_address text,
    opponent_email text,
    registration_date date,
    registration_date_hijri text,
    contract_date date,
    contract_amount numeric(12,2),
    client_role text,
    assessment text,
    client_requirement text,
    plaintiff_requests text,
    phase text,
    status text DEFAULT 'قيد النظر'::text,
    priority text DEFAULT 'متوسطة'::text,
    folder_link text,
    notes text,
    najiz_url text,
    is_archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by uuid,
    archive_reason text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    final_outcome text DEFAULT 'pending'::text,
    claimed_amount numeric(14,2) DEFAULT 0,
    awarded_amount numeric(14,2) DEFAULT 0,
    failure_reason text
);

CREATE TABLE public.client_accounts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    client_id uuid NOT NULL,
    total_due numeric(12,2) DEFAULT 0,
    total_paid numeric(12,2) DEFAULT 0,
    balance numeric(12,2) DEFAULT 0,
    overdue_amount numeric(12,2) DEFAULT 0,
    last_payment_date date,
    status text DEFAULT 'active'::text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT client_accounts_status_check CHECK ((status = ANY (ARRAY['active'::text, 'settled'::text, 'overdue'::text])))
);

CREATE TABLE public.clients (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    name text NOT NULL,
    type text,
    id_number text,
    phone text,
    email text,
    address text,
    nationality text DEFAULT 'سعودي'::text,
    city text,
    birth_date date,
    notes text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    direct_notes text
);

CREATE TABLE public.collections_claims (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    linked_entity_type text,
    linked_entity_id uuid,
    title text,
    amount numeric(12,2),
    paid_amount numeric(12,2) DEFAULT '0'::numeric,
    status text,
    due_date date,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.collections_payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    claim_id uuid,
    amount numeric(12,2),
    paid_at date,
    method text,
    reference_no text,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.communications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    client_id uuid,
    case_id uuid,
    expert_id uuid,
    type text,
    subject text,
    date date,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.companies (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    email text,
    phone text,
    is_verified boolean DEFAULT false,
    verification_code text,
    trial_expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    is_deleted boolean DEFAULT false,
    deleted_at timestamp with time zone,
    deleted_by uuid
);

CREATE TABLE public.consultation_service_details (
    engagement_id uuid NOT NULL,
    consultation_medium text,
    legal_opinion_summary text
);

CREATE TABLE public.contract_amendments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    reason text NOT NULL,
    content text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.contract_links (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    entity_type text NOT NULL,
    entity_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.contract_participants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    party_id uuid NOT NULL,
    role_key text NOT NULL,
    role_label text,
    side_key text,
    sort_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.contract_parties (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    party_type_key text NOT NULL,
    user_id uuid,
    client_id uuid,
    defendant_id uuid,
    display_name text NOT NULL,
    metadata_json text,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.contract_party_audits (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    action_key text NOT NULL,
    actor_user_id uuid,
    participant_id uuid,
    before_json jsonb,
    after_json jsonb,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.contract_party_types (
    party_type_key text NOT NULL,
    party_type_name text NOT NULL,
    sort_order integer DEFAULT 0
);

CREATE TABLE public.contract_schedules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    schedule_type text NOT NULL,
    title text NOT NULL,
    amount numeric(12,2) NOT NULL,
    due_date date,
    milestone_key text,
    status text DEFAULT 'open'::text,
    linked_receivable_id uuid,
    linked_invoice_id uuid,
    linked_claim_id uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.contract_service_details (
    engagement_id uuid NOT NULL,
    contract_parties text,
    contract_value numeric(12,2),
    contract_scope text,
    drafting_language text
);

CREATE TABLE public.contract_signatures (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    contract_id uuid NOT NULL,
    participant_id uuid NOT NULL,
    party_id uuid NOT NULL,
    signature_status text DEFAULT 'pending'::text,
    signature_payload_json text,
    signed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.contract_templates (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    contract_type text NOT NULL,
    name text NOT NULL,
    body text NOT NULL,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.contracts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    contract_no text,
    contract_type text NOT NULL,
    status text DEFAULT 'draft'::text,
    title text,
    template_id uuid,
    case_id uuid,
    client_id uuid,
    employee_user_id uuid,
    representative_user_id uuid,
    contract_date date,
    start_date date,
    end_date date,
    is_fixed_term boolean DEFAULT false,
    term_years integer,
    total_amount numeric(12,2) DEFAULT '0'::numeric,
    salary_amount numeric(12,2) DEFAULT '0'::numeric,
    salary_due_day integer,
    text_content text,
    created_by uuid,
    approved_by uuid,
    approved_at timestamp with time zone,
    is_archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by uuid,
    archive_reason text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.credit_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    client_id uuid NOT NULL,
    invoice_id uuid,
    amount numeric(12,2) NOT NULL,
    reason text NOT NULL,
    date date NOT NULL,
    status text DEFAULT 'pending'::text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.defendants (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    name text NOT NULL,
    type text,
    id_number text,
    phone text,
    email text,
    address text,
    nationality text DEFAULT 'سعودي'::text,
    city text,
    birth_date date,
    notes text,
    is_deleted boolean DEFAULT false,
    deleted_at timestamp with time zone,
    deleted_by uuid,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.documents (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid NOT NULL,
    linked_title text,
    name text NOT NULL,
    file_path text NOT NULL,
    file_type text,
    file_size bigint,
    status text,
    is_archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.documents_v2 (
    updated_at timestamp with time zone,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid,
    task_id uuid,
    session_id uuid,
    link_type text,
    linked_title text,
    name text NOT NULL,
    file_path text NOT NULL,
    file_type text,
    file_size bigint DEFAULT 0,
    status text DEFAULT 'active'::text,
    is_archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.employees (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    name text NOT NULL,
    national_id text,
    nationality text DEFAULT 'سعودي'::text,
    phone text,
    email text,
    job_title text,
    role_type text,
    qualification text,
    license_number text,
    contract_number text,
    salary numeric(12,2),
    hourly_rate numeric(8,2),
    status text DEFAULT 'active'::text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.enf_attachments (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    request_id uuid NOT NULL,
    asset_id uuid NOT NULL,
    label text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.enf_decisions (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    request_id uuid NOT NULL,
    decision_type text,
    decision_date date,
    notes text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.enf_direct_details (
    request_id uuid NOT NULL,
    company_id uuid NOT NULL,
    execution_location text,
    action_type text,
    work_description text
);

CREATE TABLE public.enf_financial_details (
    request_id uuid NOT NULL,
    company_id uuid NOT NULL,
    amount_instrument numeric(14,2),
    amount_collected_for_client numeric(14,2),
    currency text
);

CREATE TABLE public.enf_personal_details (
    request_id uuid NOT NULL,
    company_id uuid NOT NULL,
    alimony_amount numeric(14,2),
    execution_frequency text,
    beneficiary_name text,
    visit_custody_details text
);

CREATE TABLE public.enf_request_parties (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    request_id uuid NOT NULL,
    party_name text NOT NULL,
    party_role text,
    is_client boolean,
    linked_entity_id uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.enforcement_actions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    enforcement_id uuid,
    action_type text,
    action_date date,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.enforcement_files (
    legacy_owner_user_id text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    execution_file_no text,
    instrument_no text,
    instrument_type text,
    instrument_source text,
    linked_judgment_id uuid,
    court_name text,
    court_circuit text,
    claim_amount numeric(12,2),
    collected_amount numeric(12,2),
    status text,
    opened_at date,
    last_action_at date,
    owner_user_id uuid,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.enforcement_parties (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    enforcement_id uuid,
    linked_entity_type text,
    linked_entity_id uuid,
    display_name text,
    role text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.enforcement_requests (
    updated_at timestamp with time zone,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    request_no text NOT NULL,
    case_id uuid,
    is_office_case boolean DEFAULT false,
    client_id uuid,
    request_type text,
    instrument_no text,
    najiz_request_no text,
    instrument_type_main text,
    instrument_type_sub text,
    instrument_date date,
    court_name text,
    case_number text,
    request_classification text,
    other_explanation text,
    status text DEFAULT 'draft'::text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.evidence (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid,
    title text NOT NULL,
    description text,
    evidence_date date,
    status text,
    is_archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by uuid,
    archive_reason text,
    memo_type text,
    memo_label text,
    najiz_number text,
    najiz_date date,
    memo_status text,
    opponent_name text,
    memo_text text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.expense_categories (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    key text,
    name text NOT NULL,
    description text,
    is_active integer DEFAULT 1
);

CREATE TABLE public.experts (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid,
    name text NOT NULL,
    specialty text,
    phone text,
    email text,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.file_assets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    original_name text,
    stored_path text,
    size_bytes bigint,
    mime_type text,
    checksum_sha256 text,
    doc_type text,
    linked_entity_type text,
    linked_entity_id text,
    tags_json text,
    uploaded_by uuid,
    is_deleted boolean DEFAULT false,
    deleted_at timestamp with time zone,
    deleted_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.finances (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid,
    client_id uuid,
    type text NOT NULL,
    amount numeric(12,2) NOT NULL,
    category text,
    description text,
    date date NOT NULL,
    vat_rate numeric(4,2) DEFAULT 0.15,
    vat_amount numeric(12,2) DEFAULT '0'::numeric,
    total numeric(12,2),
    is_refundable boolean DEFAULT false,
    expense_owner_type text DEFAULT 'office'::text,
    account_id uuid,
    reference_id text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    legal_engagement_id uuid,
    paid_amount numeric(12,2) DEFAULT '0'::numeric,
    remaining_amount numeric(12,2) DEFAULT '0'::numeric,
    payment_method text,
    status text DEFAULT 'pending'::text,
    finance_status text,
    payment_schedules_count integer DEFAULT 0,
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.finances_new (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    data jsonb NOT NULL
);

CREATE TABLE public.firm_data (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    key text NOT NULL,
    value text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.invoice_items (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    invoice_id uuid NOT NULL,
    description text,
    amount numeric(12,2),
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.invoices (
    updated_at timestamp with time zone,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    client_id uuid,
    case_id uuid,
    invoice_number text NOT NULL,
    date date,
    subtotal numeric(12,2),
    tax_amount numeric(12,2),
    vat_rate numeric(4,2),
    total numeric(12,2),
    status text,
    notes text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.judgment_amendments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    judgment_id uuid NOT NULL,
    reason text NOT NULL,
    content text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.judgments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid NOT NULL,
    type text,
    judgment_date date,
    judgment_date_hijri text,
    favor text,
    objection_deadline date,
    notes text,
    judgment_number text,
    judgment_type text,
    is_executable boolean DEFAULT false,
    objection_period_days integer,
    is_objection_handled boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.legal_engagements (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    engagement_number text NOT NULL,
    engagement_type_id text NOT NULL,
    category_id text NOT NULL,
    client_id uuid,
    beneficiary text,
    linked_parties text,
    responsible_lawyer_id uuid,
    assistant_team text,
    description text,
    purpose text,
    start_date date,
    expected_end_date date,
    completion_date date,
    status_id text NOT NULL,
    priority_id text NOT NULL,
    financial_compensation numeric(12,2) DEFAULT 0,
    tax numeric(12,2) DEFAULT 0,
    paid_amount numeric(12,2) DEFAULT 0,
    remaining_amount numeric(12,2) DEFAULT 0,
    payment_method text,
    contract_id uuid,
    case_id uuid,
    invoice_id uuid,
    created_at timestamp with time zone DEFAULT now(),
    created_by uuid,
    updated_at timestamp with time zone DEFAULT now(),
    updated_by uuid,
    deleted_at timestamp with time zone,
    deleted_by uuid,
    installment_count integer DEFAULT 1,
    installment_frequency text DEFAULT 'none'::text,
    finance_status text DEFAULT 'pending'::text,
    discount_amount numeric(12,2) DEFAULT 0,
    discount_reason text,
    original_compensation numeric(12,2),
    late_fee_rate numeric(5,2) DEFAULT 0,
    late_fee_amount numeric(12,2) DEFAULT 0
);

CREATE TABLE public.legal_service_attachments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    engagement_id uuid NOT NULL,
    file_name text NOT NULL,
    file_path text NOT NULL,
    uploaded_by uuid,
    uploaded_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.legal_service_categories (
    id text DEFAULT gen_random_uuid() NOT NULL,
    key text NOT NULL,
    name_ar text NOT NULL,
    name_en text
);

CREATE TABLE public.legal_service_notes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    engagement_id uuid NOT NULL,
    note_text text NOT NULL,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.legal_service_priorities (
    id text NOT NULL,
    priority_key text NOT NULL,
    priority_name_ar text NOT NULL,
    priority_name_en text,
    color text
);

CREATE TABLE public.legal_service_statuses (
    id text NOT NULL,
    status_key text NOT NULL,
    status_name_ar text NOT NULL,
    status_name_en text,
    color text
);

CREATE TABLE public.legal_service_timeline (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    engagement_id uuid NOT NULL,
    event_type text,
    event_title text NOT NULL,
    event_description text,
    actor text,
    event_date timestamp with time zone DEFAULT now(),
    created_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.legal_service_types (
    id text DEFAULT gen_random_uuid() NOT NULL,
    category_id text NOT NULL,
    key text NOT NULL,
    name_ar text NOT NULL,
    name_en text
);

CREATE TABLE public.litigation_service_details (
    engagement_id uuid NOT NULL,
    court_name text,
    case_number text,
    judgment_summary text,
    court_level text,
    opponent_details text
);

CREATE TABLE public.memoranda (
    memo_text text,
    opponent_name text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid,
    memo_title text NOT NULL,
    memo_summary text,
    memo_date date,
    memo_type text,
    memo_label text,
    najiz_number text,
    najiz_date date,
    memo_status text DEFAULT 'مسودة'::text,
    is_archived boolean DEFAULT false,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    user_id uuid NOT NULL,
    title text NOT NULL,
    message text NOT NULL,
    type text NOT NULL,
    is_read boolean DEFAULT false,
    action_url text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.office_budgets (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    month integer NOT NULL,
    year integer NOT NULL,
    category text NOT NULL,
    budgeted_amount numeric(15,2) DEFAULT 0 NOT NULL,
    actual_amount numeric(15,2) DEFAULT 0 NOT NULL,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.office_expenses (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    category text NOT NULL,
    description text NOT NULL,
    amount numeric(15,2) DEFAULT 0 NOT NULL,
    expense_date date DEFAULT CURRENT_DATE NOT NULL,
    paid_by text,
    receipt_number text,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.office_integrations (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    user_id uuid,
    service_name text NOT NULL,
    status text DEFAULT 'disconnected'::text NOT NULL,
    config_data jsonb DEFAULT '{}'::jsonb,
    last_sync_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.partner_contributions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    partner_id uuid NOT NULL,
    engagement_id uuid,
    case_id uuid,
    contribution_type text NOT NULL,
    description text,
    amount numeric(15,2) DEFAULT 0,
    contribution_date date DEFAULT CURRENT_DATE,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.partners (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    employee_id uuid,
    name text NOT NULL,
    share_percentage numeric(5,2) DEFAULT 0 NOT NULL,
    role text,
    is_active boolean DEFAULT true,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.payment_history (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    legal_engagement_id uuid NOT NULL,
    payment_schedule_id uuid,
    amount numeric(12,2) NOT NULL,
    payment_method text NOT NULL,
    voucher_id uuid,
    notes text,
    received_by uuid,
    received_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.payment_schedules (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    legal_engagement_id uuid NOT NULL,
    installment_number integer NOT NULL,
    title text NOT NULL,
    amount numeric(12,2) NOT NULL,
    due_date date NOT NULL,
    paid_amount numeric(12,2) DEFAULT 0,
    paid_date date,
    status text DEFAULT 'pending'::text,
    payment_method text,
    voucher_id uuid,
    notes text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    CONSTRAINT payment_schedules_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'paid'::text, 'overdue'::text, 'cancelled'::text])))
);

CREATE TABLE public.payments (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    subscription_id uuid,
    plan_id uuid,
    amount numeric(10,2) NOT NULL,
    currency text DEFAULT 'SAR'::text,
    status public.payment_status DEFAULT 'pending'::public.payment_status NOT NULL,
    payment_method text,
    payment_provider text,
    provider_payment_id text,
    invoice_url text,
    paid_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.permission_audit_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    actor_user_id uuid,
    target_user_id uuid NOT NULL,
    action_type text NOT NULL,
    details text NOT NULL,
    ip_address text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.permissions (
    permission_key text NOT NULL,
    company_id uuid NOT NULL,
    permission_name text,
    module_key text
);

CREATE TABLE public.plans (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    name text NOT NULL,
    name_ar text NOT NULL,
    description text,
    description_ar text,
    "interval" public.plan_interval DEFAULT 'month'::public.plan_interval NOT NULL,
    price numeric(10,2) NOT NULL,
    currency text DEFAULT 'SAR'::text,
    features text[],
    features_ar text[],
    is_active boolean DEFAULT true,
    sort_order integer DEFAULT 0,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.professional_liability_logs (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    actor_user_id uuid NOT NULL,
    actor_username text,
    actor_role_key text,
    module_key text NOT NULL,
    action_key text NOT NULL,
    rule_id text NOT NULL,
    decision text NOT NULL,
    severity text NOT NULL,
    message text NOT NULL,
    legal_effect text NOT NULL,
    entity_type text,
    entity_id text,
    payload_json jsonb,
    override_reason text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.profit_distributions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    partner_id uuid NOT NULL,
    month integer NOT NULL,
    year integer NOT NULL,
    total_revenue numeric(15,2) DEFAULT 0 NOT NULL,
    total_expenses numeric(15,2) DEFAULT 0 NOT NULL,
    net_profit numeric(15,2) DEFAULT 0 NOT NULL,
    partner_share numeric(15,2) DEFAULT 0 NOT NULL,
    distributed boolean DEFAULT false,
    distributed_date date,
    notes text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.receivables (
    updated_at timestamp with time zone,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    client_id uuid NOT NULL,
    case_id uuid,
    invoice_id uuid,
    amount_due numeric(12,2),
    amount_paid numeric(12,2) DEFAULT '0'::numeric,
    due_date date,
    status text,
    description text,
    linked_credit_note_id uuid,
    last_voucher_id uuid,
    version numeric DEFAULT '1'::numeric,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.role_permissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    role_key text,
    permission_key text
);

CREATE TABLE public.scheduled_reports (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    target_email text NOT NULL,
    report_type text DEFAULT 'users_report'::text,
    send_at timestamp with time zone NOT NULL,
    status text DEFAULT 'pending'::text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.session_client_reports (
    legacy_approved_by text,
    legacy_sent_by text,
    legacy_reviewed_by text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    session_id uuid NOT NULL,
    case_id uuid,
    client_id uuid,
    client_summary text,
    lawyer_notes text,
    internal_notes text,
    dispatch_status text DEFAULT 'draft'::text NOT NULL,
    reviewed_by uuid,
    reviewed_at timestamp with time zone,
    approved_by uuid,
    approved_at timestamp with time zone,
    sent_by uuid,
    sent_at timestamp with time zone,
    sent_via text,
    metadata_json jsonb,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.session_outcomes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    session_id uuid NOT NULL,
    case_id uuid,
    result text NOT NULL,
    notes text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.sessions (
    legacy_responsible_user_id text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid NOT NULL,
    responsible_user_id uuid,
    date date NOT NULL,
    date_hijri text,
    "time" text,
    court_room text,
    status text DEFAULT 'قادمة'::text,
    notes text,
    result text,
    meeting_link text,
    is_archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by uuid,
    archive_reason text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    google_event_id text
);

CREATE TABLE public.settings (
    key text NOT NULL,
    company_id uuid NOT NULL,
    value text,
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.subscriptions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    plan_id uuid,
    status public.subscription_status DEFAULT 'trial'::public.subscription_status NOT NULL,
    trial_start timestamp with time zone DEFAULT now(),
    trial_end timestamp with time zone NOT NULL,
    current_period_start timestamp with time zone,
    current_period_end timestamp with time zone,
    canceled_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    suspended_at timestamp with time zone,
    suspend_reason text
);

CREATE TABLE public.task_audit_log (
    legacy_actor_id text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    task_id uuid NOT NULL,
    action_key text NOT NULL,
    actor_user_id uuid,
    before_json text,
    after_json text,
    ip_address text,
    user_agent text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.task_notifications (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    task_id uuid NOT NULL,
    notification_type text NOT NULL,
    notified_on text NOT NULL,
    notified_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.tasks (
    id uuid NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid NOT NULL,
    responsible_user_id uuid,
    title text NOT NULL,
    description text,
    due_date date,
    status text,
    priority text,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    is_archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by uuid,
    archive_reason text
);

CREATE TABLE public.tasks_v2 (
    source_id text,
    source_type text,
    task_type text,
    legacy_responsible_user_id text,
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    case_id uuid,
    client_id uuid,
    link_type text,
    external_name text,
    owner_type text,
    responsible_user_id uuid,
    title text NOT NULL,
    description text,
    due_date date,
    status text,
    priority text,
    status_changed_at timestamp with time zone,
    scheduled_for timestamp with time zone,
    started_at timestamp with time zone,
    completed_at timestamp with time zone,
    closed_at timestamp with time zone,
    closed_by uuid,
    closure_note text,
    cancelled_at timestamp with time zone,
    cancelled_by uuid,
    cancel_reason text,
    waiting_on_type text,
    waiting_on_name text,
    blocked_reason text,
    is_archived boolean DEFAULT false,
    archived_at timestamp with time zone,
    archived_by uuid,
    archive_reason text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    legal_engagement_id uuid
);

CREATE TABLE public.time_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    user_id uuid NOT NULL,
    case_id uuid,
    task_id uuid,
    description text NOT NULL,
    start_time timestamp with time zone NOT NULL,
    end_time timestamp with time zone,
    duration_minutes numeric DEFAULT '0'::numeric,
    is_billed boolean DEFAULT false,
    invoice_id uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.user_activity_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    company_id uuid NOT NULL,
    activity_type text NOT NULL,
    activity_description text,
    entity_type text,
    entity_id uuid,
    ip_address text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.user_case_access (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    user_id uuid,
    case_id uuid,
    access_level text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.user_client_access (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    user_id uuid,
    client_id uuid,
    access_level text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.user_login_logs (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    user_id uuid NOT NULL,
    company_id uuid NOT NULL,
    login_time timestamp with time zone DEFAULT now(),
    logout_time timestamp with time zone,
    ip_address text,
    user_agent text,
    device_info text,
    browser_info text,
    is_successful boolean DEFAULT true,
    failure_reason text,
    created_at timestamp with time zone DEFAULT now()
);

CREATE TABLE public.user_permissions (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    user_id uuid NOT NULL,
    permission_key text NOT NULL,
    is_allowed boolean
);

CREATE TABLE public.users (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    username text NOT NULL,
    full_name text,
    password_hash text,
    role_key text,
    employee_id uuid,
    is_active boolean DEFAULT true,
    must_change_password boolean DEFAULT true,
    recovery_email text,
    security_question text,
    security_answer_hash text,
    created_by uuid,
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now(),
    google_user_id text,
    two_factor_secret text,
    two_factor_enabled boolean DEFAULT false,
    is_suspended boolean DEFAULT false
);

CREATE TABLE public.vouchers (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    company_id uuid NOT NULL,
    client_id uuid,
    case_id uuid,
    account_id uuid,
    voucher_number text NOT NULL,
    type text,
    amount numeric(12,2),
    date date,
    payment_method text,
    notes text,
    reference_type text,
    reference_id text,
    linked_transaction_id text,
    created_by uuid,
    updated_by uuid,
    created_at timestamp with time zone DEFAULT now()
);

ALTER TABLE ONLY drizzle.__drizzle_migrations ALTER COLUMN id SET DEFAULT nextval('drizzle.__drizzle_migrations_id_seq'::regclass);

ALTER TABLE ONLY drizzle.__drizzle_migrations
    ADD CONSTRAINT __drizzle_migrations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.accounts
    ADD CONSTRAINT accounts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.agencies
    ADD CONSTRAINT agencies_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.assignment_logs
    ADD CONSTRAINT assignment_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.backup_catalog
    ADD CONSTRAINT backup_catalog_company_id_export_id_destination_key UNIQUE (company_id, export_id, destination);

ALTER TABLE ONLY public.backup_catalog
    ADD CONSTRAINT backup_catalog_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.case_actions
    ADD CONSTRAINT case_actions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.case_assignments
    ADD CONSTRAINT case_assignments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.case_parties
    ADD CONSTRAINT case_parties_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.cases
    ADD CONSTRAINT cases_company_id_case_number_unique UNIQUE (company_id, case_number);

ALTER TABLE ONLY public.cases
    ADD CONSTRAINT cases_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.client_accounts
    ADD CONSTRAINT client_accounts_company_id_client_id_key UNIQUE (company_id, client_id);

ALTER TABLE ONLY public.client_accounts
    ADD CONSTRAINT client_accounts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.clients
    ADD CONSTRAINT clients_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.collections_claims
    ADD CONSTRAINT collections_claims_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.collections_payments
    ADD CONSTRAINT collections_payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.communications
    ADD CONSTRAINT communications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.companies
    ADD CONSTRAINT companies_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.consultation_service_details
    ADD CONSTRAINT consultation_service_details_pkey PRIMARY KEY (engagement_id);

ALTER TABLE ONLY public.contract_amendments
    ADD CONSTRAINT contract_amendments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contract_links
    ADD CONSTRAINT contract_links_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contract_participants
    ADD CONSTRAINT contract_participants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contract_parties
    ADD CONSTRAINT contract_parties_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contract_party_audits
    ADD CONSTRAINT contract_party_audits_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contract_party_types
    ADD CONSTRAINT contract_party_types_pkey PRIMARY KEY (party_type_key);

ALTER TABLE ONLY public.contract_schedules
    ADD CONSTRAINT contract_schedules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contract_service_details
    ADD CONSTRAINT contract_service_details_pkey PRIMARY KEY (engagement_id);

ALTER TABLE ONLY public.contract_signatures
    ADD CONSTRAINT contract_signatures_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contract_templates
    ADD CONSTRAINT contract_templates_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.credit_notes
    ADD CONSTRAINT credit_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.defendants
    ADD CONSTRAINT defendants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.documents_v2
    ADD CONSTRAINT documents_v2_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.employees
    ADD CONSTRAINT employees_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.enf_attachments
    ADD CONSTRAINT enf_attachments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.enf_decisions
    ADD CONSTRAINT enf_decisions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.enf_direct_details
    ADD CONSTRAINT enf_direct_details_pkey PRIMARY KEY (request_id);

ALTER TABLE ONLY public.enf_financial_details
    ADD CONSTRAINT enf_financial_details_pkey PRIMARY KEY (request_id);

ALTER TABLE ONLY public.enf_personal_details
    ADD CONSTRAINT enf_personal_details_pkey PRIMARY KEY (request_id);

ALTER TABLE ONLY public.enf_request_parties
    ADD CONSTRAINT enf_request_parties_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.enforcement_actions
    ADD CONSTRAINT enforcement_actions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.enforcement_files
    ADD CONSTRAINT enforcement_files_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.enforcement_parties
    ADD CONSTRAINT enforcement_parties_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.enforcement_requests
    ADD CONSTRAINT enforcement_requests_company_id_request_no_unique UNIQUE (company_id, request_no);

ALTER TABLE ONLY public.enforcement_requests
    ADD CONSTRAINT enforcement_requests_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.evidence
    ADD CONSTRAINT evidence_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.expense_categories
    ADD CONSTRAINT expense_categories_key_key UNIQUE (key);

ALTER TABLE ONLY public.expense_categories
    ADD CONSTRAINT expense_categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.experts
    ADD CONSTRAINT experts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.file_assets
    ADD CONSTRAINT file_assets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.finances_new
    ADD CONSTRAINT finances_new_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.finances
    ADD CONSTRAINT finances_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.firm_data
    ADD CONSTRAINT firm_data_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.invoice_items
    ADD CONSTRAINT invoice_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_company_id_invoice_number_unique UNIQUE (company_id, invoice_number);

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.judgment_amendments
    ADD CONSTRAINT judgment_amendments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.judgments
    ADD CONSTRAINT judgments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_engagement_number_key UNIQUE (engagement_number);

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.legal_service_attachments
    ADD CONSTRAINT legal_service_attachments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.legal_service_categories
    ADD CONSTRAINT legal_service_categories_key_key UNIQUE (key);

ALTER TABLE ONLY public.legal_service_categories
    ADD CONSTRAINT legal_service_categories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.legal_service_notes
    ADD CONSTRAINT legal_service_notes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.legal_service_priorities
    ADD CONSTRAINT legal_service_priorities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.legal_service_priorities
    ADD CONSTRAINT legal_service_priorities_priority_key_key UNIQUE (priority_key);

ALTER TABLE ONLY public.legal_service_statuses
    ADD CONSTRAINT legal_service_statuses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.legal_service_statuses
    ADD CONSTRAINT legal_service_statuses_status_key_key UNIQUE (status_key);

ALTER TABLE ONLY public.legal_service_timeline
    ADD CONSTRAINT legal_service_timeline_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.legal_service_types
    ADD CONSTRAINT legal_service_types_key_key UNIQUE (key);

ALTER TABLE ONLY public.legal_service_types
    ADD CONSTRAINT legal_service_types_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.litigation_service_details
    ADD CONSTRAINT litigation_service_details_pkey PRIMARY KEY (engagement_id);

ALTER TABLE ONLY public.memoranda
    ADD CONSTRAINT memoranda_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.office_budgets
    ADD CONSTRAINT office_budgets_company_id_month_year_category_key UNIQUE (company_id, month, year, category);

ALTER TABLE ONLY public.office_budgets
    ADD CONSTRAINT office_budgets_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.office_expenses
    ADD CONSTRAINT office_expenses_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.office_integrations
    ADD CONSTRAINT office_integrations_company_id_service_name_key UNIQUE (company_id, service_name);

ALTER TABLE ONLY public.office_integrations
    ADD CONSTRAINT office_integrations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.partner_contributions
    ADD CONSTRAINT partner_contributions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.partners
    ADD CONSTRAINT partners_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payment_history
    ADD CONSTRAINT payment_history_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payment_schedules
    ADD CONSTRAINT payment_schedules_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.permission_audit_logs
    ADD CONSTRAINT permission_audit_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.permissions
    ADD CONSTRAINT permissions_pkey PRIMARY KEY (company_id, permission_key);

ALTER TABLE ONLY public.plans
    ADD CONSTRAINT plans_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.professional_liability_logs
    ADD CONSTRAINT professional_liability_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.profit_distributions
    ADD CONSTRAINT profit_distributions_company_id_partner_id_month_year_key UNIQUE (company_id, partner_id, month, year);

ALTER TABLE ONLY public.profit_distributions
    ADD CONSTRAINT profit_distributions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.receivables
    ADD CONSTRAINT receivables_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.role_permissions
    ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.scheduled_reports
    ADD CONSTRAINT scheduled_reports_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.session_client_reports
    ADD CONSTRAINT session_client_reports_company_id_session_id_key UNIQUE (company_id, session_id);

ALTER TABLE ONLY public.session_client_reports
    ADD CONSTRAINT session_client_reports_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.session_outcomes
    ADD CONSTRAINT session_outcomes_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.settings
    ADD CONSTRAINT settings_pkey PRIMARY KEY (company_id, key);

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.task_audit_log
    ADD CONSTRAINT task_audit_log_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.task_notifications
    ADD CONSTRAINT task_notifications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.tasks_v2
    ADD CONSTRAINT tasks_v2_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.time_logs
    ADD CONSTRAINT time_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_activity_logs
    ADD CONSTRAINT user_activity_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_case_access
    ADD CONSTRAINT user_case_access_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_client_access
    ADD CONSTRAINT user_client_access_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_login_logs
    ADD CONSTRAINT user_login_logs_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT user_permissions_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_company_id_username_unique UNIQUE (company_id, username);

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.vouchers
    ADD CONSTRAINT vouchers_company_id_voucher_number_unique UNIQUE (company_id, voucher_number);

ALTER TABLE ONLY public.vouchers
    ADD CONSTRAINT vouchers_pkey PRIMARY KEY (id);

CREATE INDEX idx_assignment_logs_company ON public.assignment_logs USING btree (company_id);

CREATE INDEX idx_case_actions_company ON public.case_actions USING btree (company_id);

CREATE INDEX idx_case_assignments_company ON public.case_assignments USING btree (company_id);

CREATE INDEX idx_cases_company_client_role ON public.cases USING btree (company_id, client_role);

CREATE INDEX idx_cases_company_final_outcome ON public.cases USING btree (company_id, final_outcome);

CREATE INDEX idx_client_accounts_client ON public.client_accounts USING btree (client_id);

CREATE INDEX idx_client_accounts_status ON public.client_accounts USING btree (status);

CREATE INDEX idx_contract_party_audits_company ON public.contract_party_audits USING btree (company_id);

CREATE INDEX idx_documents_company ON public.documents USING btree (company_id);

CREATE INDEX idx_enf_attachments_company ON public.enf_attachments USING btree (company_id);

CREATE INDEX idx_enf_decisions_company ON public.enf_decisions USING btree (company_id);

CREATE UNIQUE INDEX idx_finances_company_engagement_unique ON public.finances USING btree (company_id, legal_engagement_id) WHERE (legal_engagement_id IS NOT NULL);

CREATE INDEX idx_finances_new_company ON public.finances_new USING btree (company_id);

CREATE UNIQUE INDEX idx_firm_data_company_key ON public.firm_data USING btree (company_id, key);

CREATE INDEX idx_login_logs_company_id ON public.user_login_logs USING btree (company_id);

CREATE INDEX idx_login_logs_created_at ON public.user_login_logs USING btree (created_at DESC);

CREATE INDEX idx_login_logs_user_id ON public.user_login_logs USING btree (user_id);

CREATE INDEX idx_office_budgets_company ON public.office_budgets USING btree (company_id);

CREATE INDEX idx_office_budgets_period ON public.office_budgets USING btree (month, year);

CREATE INDEX idx_office_expenses_category ON public.office_expenses USING btree (category);

CREATE INDEX idx_office_expenses_company ON public.office_expenses USING btree (company_id);

CREATE INDEX idx_office_expenses_date ON public.office_expenses USING btree (expense_date);

CREATE INDEX idx_office_integrations_company ON public.office_integrations USING btree (company_id);

CREATE INDEX idx_partner_contributions_company ON public.partner_contributions USING btree (company_id);

CREATE INDEX idx_partner_contributions_partner ON public.partner_contributions USING btree (partner_id);

CREATE INDEX idx_partners_company ON public.partners USING btree (company_id);

CREATE INDEX idx_payment_history_engagement ON public.payment_history USING btree (legal_engagement_id);

CREATE INDEX idx_payment_schedules_due_date ON public.payment_schedules USING btree (due_date);

CREATE INDEX idx_payment_schedules_engagement ON public.payment_schedules USING btree (legal_engagement_id);

CREATE INDEX idx_payment_schedules_status ON public.payment_schedules USING btree (status);

CREATE INDEX idx_payments_company ON public.payments USING btree (company_id);

CREATE INDEX idx_payments_subscription ON public.payments USING btree (subscription_id);

CREATE INDEX idx_professional_liability_logs_company ON public.professional_liability_logs USING btree (company_id);

CREATE INDEX idx_profit_distributions_company ON public.profit_distributions USING btree (company_id);

CREATE INDEX idx_profit_distributions_period ON public.profit_distributions USING btree (month, year);

CREATE UNIQUE INDEX idx_receivables_company_invoice_unique ON public.receivables USING btree (company_id, invoice_id) WHERE (invoice_id IS NOT NULL);

CREATE INDEX idx_session_client_reports_session ON public.session_client_reports USING btree (company_id, session_id);

CREATE INDEX idx_sessions_google_event ON public.sessions USING btree (google_event_id) WHERE (google_event_id IS NOT NULL);

CREATE INDEX idx_subscriptions_company ON public.subscriptions USING btree (company_id);

CREATE INDEX idx_subscriptions_status ON public.subscriptions USING btree (status);

CREATE INDEX idx_tasks_company ON public.tasks USING btree (company_id);

CREATE UNIQUE INDEX idx_uq_canon_accounts_id ON public.accounts USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_activity_logs_id ON public.activity_logs USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_agencies_id ON public.agencies USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_assignment_logs_id ON public.assignment_logs USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_case_actions_id ON public.case_actions USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_case_assignments_id ON public.case_assignments USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_case_parties_id ON public.case_parties USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_cases_company_id_case_number ON public.cases USING btree (company_id, case_number);

CREATE UNIQUE INDEX idx_uq_canon_cases_id ON public.cases USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_client_accounts_company_id_client_id ON public.client_accounts USING btree (company_id, client_id);

CREATE UNIQUE INDEX idx_uq_canon_client_accounts_id ON public.client_accounts USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_clients_id ON public.clients USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_collections_claims_id ON public.collections_claims USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_collections_payments_id ON public.collections_payments USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_communications_id ON public.communications USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_companies_email ON public.companies USING btree (email);

CREATE UNIQUE INDEX idx_uq_canon_companies_id ON public.companies USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_companies_phone ON public.companies USING btree (phone);

CREATE UNIQUE INDEX idx_uq_canon_consultation_service_details_engagement_id ON public.consultation_service_details USING btree (engagement_id);

CREATE UNIQUE INDEX idx_uq_canon_contract_amendments_id ON public.contract_amendments USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_contract_links_id ON public.contract_links USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_contract_participants_id ON public.contract_participants USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_contract_parties_id ON public.contract_parties USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_contract_party_audits_id ON public.contract_party_audits USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_contract_party_types_party_type_key ON public.contract_party_types USING btree (party_type_key);

CREATE UNIQUE INDEX idx_uq_canon_contract_schedules_id ON public.contract_schedules USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_contract_service_details_engagement_id ON public.contract_service_details USING btree (engagement_id);

CREATE UNIQUE INDEX idx_uq_canon_contract_signatures_id ON public.contract_signatures USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_contract_templates_id ON public.contract_templates USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_contracts_id ON public.contracts USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_credit_notes_id ON public.credit_notes USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_defendants_id ON public.defendants USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_documents_id ON public.documents USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_documents_v2_id ON public.documents_v2 USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_employees_id ON public.employees USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_enf_attachments_id ON public.enf_attachments USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_enf_decisions_id ON public.enf_decisions USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_enf_direct_details_request_id ON public.enf_direct_details USING btree (request_id);

CREATE UNIQUE INDEX idx_uq_canon_enf_financial_details_request_id ON public.enf_financial_details USING btree (request_id);

CREATE UNIQUE INDEX idx_uq_canon_enf_personal_details_request_id ON public.enf_personal_details USING btree (request_id);

CREATE UNIQUE INDEX idx_uq_canon_enf_request_parties_id ON public.enf_request_parties USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_enforcement_actions_id ON public.enforcement_actions USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_enforcement_files_id ON public.enforcement_files USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_enforcement_parties_id ON public.enforcement_parties USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_enforcement_requests_company_id_request_no ON public.enforcement_requests USING btree (company_id, request_no);

CREATE UNIQUE INDEX idx_uq_canon_enforcement_requests_id ON public.enforcement_requests USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_evidence_id ON public.evidence USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_experts_id ON public.experts USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_file_assets_id ON public.file_assets USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_finances_id ON public.finances USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_finances_new_id ON public.finances_new USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_firm_data_company_id_key ON public.firm_data USING btree (company_id, key);

CREATE UNIQUE INDEX idx_uq_canon_firm_data_id ON public.firm_data USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_invoice_items_id ON public.invoice_items USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_invoices_company_id_invoice_number ON public.invoices USING btree (company_id, invoice_number);

CREATE UNIQUE INDEX idx_uq_canon_invoices_id ON public.invoices USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_judgment_amendments_id ON public.judgment_amendments USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_judgments_id ON public.judgments USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_legal_engagements_engagement_number ON public.legal_engagements USING btree (engagement_number);

CREATE UNIQUE INDEX idx_uq_canon_legal_engagements_id ON public.legal_engagements USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_attachments_id ON public.legal_service_attachments USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_categories_id ON public.legal_service_categories USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_categories_key ON public.legal_service_categories USING btree (key);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_notes_id ON public.legal_service_notes USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_priorities_id ON public.legal_service_priorities USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_priorities_priority_key ON public.legal_service_priorities USING btree (priority_key);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_statuses_id ON public.legal_service_statuses USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_statuses_status_key ON public.legal_service_statuses USING btree (status_key);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_timeline_id ON public.legal_service_timeline USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_types_id ON public.legal_service_types USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_legal_service_types_key ON public.legal_service_types USING btree (key);

CREATE UNIQUE INDEX idx_uq_canon_litigation_service_details_engagement_id ON public.litigation_service_details USING btree (engagement_id);

CREATE UNIQUE INDEX idx_uq_canon_memoranda_id ON public.memoranda USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_notifications_id ON public.notifications USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_office_budgets_company_id_month_year_category ON public.office_budgets USING btree (company_id, month, year, category);

CREATE UNIQUE INDEX idx_uq_canon_office_budgets_id ON public.office_budgets USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_office_expenses_id ON public.office_expenses USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_partner_contributions_id ON public.partner_contributions USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_partners_id ON public.partners USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_payment_history_id ON public.payment_history USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_payment_schedules_id ON public.payment_schedules USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_payments_id ON public.payments USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_permission_audit_logs_id ON public.permission_audit_logs USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_permissions_company_id_permission_key ON public.permissions USING btree (company_id, permission_key);

CREATE UNIQUE INDEX idx_uq_canon_plans_id ON public.plans USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_professional_liability_logs_id ON public.professional_liability_logs USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_profit_distributions_company_id_partner_id_month_y ON public.profit_distributions USING btree (company_id, partner_id, month, year);

CREATE UNIQUE INDEX idx_uq_canon_profit_distributions_id ON public.profit_distributions USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_receivables_id ON public.receivables USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_role_permissions_company_id_role_key_permission_ke ON public.role_permissions USING btree (company_id, role_key, permission_key);

CREATE UNIQUE INDEX idx_uq_canon_role_permissions_id ON public.role_permissions USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_scheduled_reports_id ON public.scheduled_reports USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_session_client_reports_company_id_session_id ON public.session_client_reports USING btree (company_id, session_id);

CREATE UNIQUE INDEX idx_uq_canon_session_client_reports_id ON public.session_client_reports USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_session_outcomes_id ON public.session_outcomes USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_sessions_id ON public.sessions USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_settings_company_id_key ON public.settings USING btree (company_id, key);

CREATE UNIQUE INDEX idx_uq_canon_subscriptions_id ON public.subscriptions USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_task_audit_log_id ON public.task_audit_log USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_task_notifications_id ON public.task_notifications USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_tasks_id ON public.tasks USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_tasks_v2_id ON public.tasks_v2 USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_time_logs_id ON public.time_logs USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_user_activity_logs_id ON public.user_activity_logs USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_user_case_access_id ON public.user_case_access USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_user_client_access_id ON public.user_client_access USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_user_login_logs_id ON public.user_login_logs USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_user_permissions_company_id_user_id_permission_key ON public.user_permissions USING btree (company_id, user_id, permission_key);

CREATE UNIQUE INDEX idx_uq_canon_user_permissions_id ON public.user_permissions USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_users_company_id_username ON public.users USING btree (company_id, username);

CREATE UNIQUE INDEX idx_uq_canon_users_id ON public.users USING btree (id);

CREATE UNIQUE INDEX idx_uq_canon_vouchers_company_id_voucher_number ON public.vouchers USING btree (company_id, voucher_number);

CREATE UNIQUE INDEX idx_uq_canon_vouchers_id ON public.vouchers USING btree (id);

CREATE INDEX idx_user_activity_logs_company_id ON public.user_activity_logs USING btree (company_id);

CREATE INDEX idx_user_activity_logs_created_at ON public.user_activity_logs USING btree (created_at DESC);

CREATE INDEX idx_user_activity_logs_type ON public.user_activity_logs USING btree (activity_type);

CREATE INDEX idx_user_activity_logs_user_id ON public.user_activity_logs USING btree (user_id);

CREATE UNIQUE INDEX idx_users_company_recovery_email ON public.users USING btree (company_id, lower(recovery_email)) WHERE (recovery_email IS NOT NULL);

CREATE UNIQUE INDEX idx_users_google_user_id ON public.users USING btree (google_user_id) WHERE (google_user_id IS NOT NULL);

ALTER TABLE ONLY public.activity_logs
    ADD CONSTRAINT activity_logs_actor_user_id_users_id_fk FOREIGN KEY (actor_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.agencies
    ADD CONSTRAINT agencies_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.assignment_logs
    ADD CONSTRAINT assignment_logs_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.case_actions
    ADD CONSTRAINT case_actions_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.case_actions
    ADD CONSTRAINT case_actions_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.case_actions
    ADD CONSTRAINT case_actions_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.sessions(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.case_assignments
    ADD CONSTRAINT case_assignments_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.case_assignments
    ADD CONSTRAINT case_assignments_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.case_assignments
    ADD CONSTRAINT case_assignments_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.employees(id);

ALTER TABLE ONLY public.case_parties
    ADD CONSTRAINT case_parties_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.case_parties
    ADD CONSTRAINT case_parties_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.case_parties
    ADD CONSTRAINT case_parties_defendant_id_defendants_id_fk FOREIGN KEY (defendant_id) REFERENCES public.defendants(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.cases
    ADD CONSTRAINT cases_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.cases
    ADD CONSTRAINT cases_responsible_user_id_users_id_fk FOREIGN KEY (responsible_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.client_accounts
    ADD CONSTRAINT client_accounts_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.collections_payments
    ADD CONSTRAINT collections_payments_claim_id_collections_claims_id_fk FOREIGN KEY (claim_id) REFERENCES public.collections_claims(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.communications
    ADD CONSTRAINT communications_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.communications
    ADD CONSTRAINT communications_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.consultation_service_details
    ADD CONSTRAINT consultation_service_details_engagement_id_fkey FOREIGN KEY (engagement_id) REFERENCES public.legal_engagements(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_amendments
    ADD CONSTRAINT contract_amendments_contract_id_contracts_id_fk FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_links
    ADD CONSTRAINT contract_links_contract_id_contracts_id_fk FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_participants
    ADD CONSTRAINT contract_participants_contract_id_contracts_id_fk FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_participants
    ADD CONSTRAINT contract_participants_party_id_contract_parties_id_fk FOREIGN KEY (party_id) REFERENCES public.contract_parties(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_parties
    ADD CONSTRAINT contract_parties_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.contract_parties
    ADD CONSTRAINT contract_parties_defendant_id_defendants_id_fk FOREIGN KEY (defendant_id) REFERENCES public.defendants(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.contract_parties
    ADD CONSTRAINT contract_parties_party_type_key_contract_party_types_party_type FOREIGN KEY (party_type_key) REFERENCES public.contract_party_types(party_type_key);

ALTER TABLE ONLY public.contract_parties
    ADD CONSTRAINT contract_parties_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.contract_party_audits
    ADD CONSTRAINT contract_party_audits_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_party_audits
    ADD CONSTRAINT contract_party_audits_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_schedules
    ADD CONSTRAINT contract_schedules_contract_id_contracts_id_fk FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_service_details
    ADD CONSTRAINT contract_service_details_engagement_id_fkey FOREIGN KEY (engagement_id) REFERENCES public.legal_engagements(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_signatures
    ADD CONSTRAINT contract_signatures_contract_id_contracts_id_fk FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_signatures
    ADD CONSTRAINT contract_signatures_participant_id_contract_participants_id_fk FOREIGN KEY (participant_id) REFERENCES public.contract_participants(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contract_signatures
    ADD CONSTRAINT contract_signatures_party_id_contract_parties_id_fk FOREIGN KEY (party_id) REFERENCES public.contract_parties(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_employee_user_id_users_id_fk FOREIGN KEY (employee_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.contracts
    ADD CONSTRAINT contracts_representative_user_id_users_id_fk FOREIGN KEY (representative_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.credit_notes
    ADD CONSTRAINT credit_notes_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.documents
    ADD CONSTRAINT documents_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.documents_v2
    ADD CONSTRAINT documents_v2_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.documents_v2
    ADD CONSTRAINT documents_v2_session_id_sessions_id_fk FOREIGN KEY (session_id) REFERENCES public.sessions(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.documents_v2
    ADD CONSTRAINT documents_v2_task_id_tasks_v2_id_fk FOREIGN KEY (task_id) REFERENCES public.tasks_v2(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.enf_attachments
    ADD CONSTRAINT enf_attachments_asset_id_fkey FOREIGN KEY (asset_id) REFERENCES public.file_assets(id);

ALTER TABLE ONLY public.enf_attachments
    ADD CONSTRAINT enf_attachments_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_attachments
    ADD CONSTRAINT enf_attachments_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.enforcement_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_decisions
    ADD CONSTRAINT enf_decisions_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_decisions
    ADD CONSTRAINT enf_decisions_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.enforcement_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_direct_details
    ADD CONSTRAINT enf_direct_details_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_direct_details
    ADD CONSTRAINT enf_direct_details_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.enforcement_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_financial_details
    ADD CONSTRAINT enf_financial_details_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_financial_details
    ADD CONSTRAINT enf_financial_details_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.enforcement_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_personal_details
    ADD CONSTRAINT enf_personal_details_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_personal_details
    ADD CONSTRAINT enf_personal_details_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.enforcement_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_request_parties
    ADD CONSTRAINT enf_request_parties_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enf_request_parties
    ADD CONSTRAINT enf_request_parties_request_id_fkey FOREIGN KEY (request_id) REFERENCES public.enforcement_requests(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enforcement_actions
    ADD CONSTRAINT enforcement_actions_enforcement_id_enforcement_files_id_fk FOREIGN KEY (enforcement_id) REFERENCES public.enforcement_files(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enforcement_files
    ADD CONSTRAINT enforcement_files_owner_user_id_users_id_fk FOREIGN KEY (owner_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.enforcement_parties
    ADD CONSTRAINT enforcement_parties_enforcement_id_enforcement_files_id_fk FOREIGN KEY (enforcement_id) REFERENCES public.enforcement_files(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.enforcement_requests
    ADD CONSTRAINT enforcement_requests_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.enforcement_requests
    ADD CONSTRAINT enforcement_requests_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.evidence
    ADD CONSTRAINT evidence_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.experts
    ADD CONSTRAINT experts_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.finances
    ADD CONSTRAINT finances_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.finances
    ADD CONSTRAINT finances_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.finances
    ADD CONSTRAINT finances_legal_engagement_id_fkey FOREIGN KEY (legal_engagement_id) REFERENCES public.legal_engagements(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.finances_new
    ADD CONSTRAINT finances_new_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.invoice_items
    ADD CONSTRAINT invoice_items_invoice_id_invoices_id_fk FOREIGN KEY (invoice_id) REFERENCES public.invoices(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.judgment_amendments
    ADD CONSTRAINT judgment_amendments_judgment_id_judgments_id_fk FOREIGN KEY (judgment_id) REFERENCES public.judgments(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.judgments
    ADD CONSTRAINT judgments_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.legal_service_categories(id);

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_contract_id_fkey FOREIGN KEY (contract_id) REFERENCES public.contracts(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_engagement_type_id_fkey FOREIGN KEY (engagement_type_id) REFERENCES public.legal_service_types(id);

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.invoices(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_priority_id_fkey FOREIGN KEY (priority_id) REFERENCES public.legal_service_priorities(id);

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_responsible_lawyer_id_fkey FOREIGN KEY (responsible_lawyer_id) REFERENCES public.employees(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.legal_engagements
    ADD CONSTRAINT legal_engagements_status_id_fkey FOREIGN KEY (status_id) REFERENCES public.legal_service_statuses(id);

ALTER TABLE ONLY public.legal_service_attachments
    ADD CONSTRAINT legal_service_attachments_engagement_id_fkey FOREIGN KEY (engagement_id) REFERENCES public.legal_engagements(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.legal_service_notes
    ADD CONSTRAINT legal_service_notes_engagement_id_fkey FOREIGN KEY (engagement_id) REFERENCES public.legal_engagements(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.legal_service_timeline
    ADD CONSTRAINT legal_service_timeline_engagement_id_fkey FOREIGN KEY (engagement_id) REFERENCES public.legal_engagements(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.legal_service_types
    ADD CONSTRAINT legal_service_types_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.legal_service_categories(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.litigation_service_details
    ADD CONSTRAINT litigation_service_details_engagement_id_fkey FOREIGN KEY (engagement_id) REFERENCES public.legal_engagements(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.memoranda
    ADD CONSTRAINT memoranda_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.notifications
    ADD CONSTRAINT notifications_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.office_integrations
    ADD CONSTRAINT office_integrations_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.office_integrations
    ADD CONSTRAINT office_integrations_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.partner_contributions
    ADD CONSTRAINT partner_contributions_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.partners
    ADD CONSTRAINT partners_employee_id_fkey FOREIGN KEY (employee_id) REFERENCES public.employees(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.payment_history
    ADD CONSTRAINT payment_history_legal_engagement_id_fkey FOREIGN KEY (legal_engagement_id) REFERENCES public.legal_engagements(id);

ALTER TABLE ONLY public.payment_history
    ADD CONSTRAINT payment_history_payment_schedule_id_fkey FOREIGN KEY (payment_schedule_id) REFERENCES public.payment_schedules(id);

ALTER TABLE ONLY public.payment_history
    ADD CONSTRAINT payment_history_voucher_id_fkey FOREIGN KEY (voucher_id) REFERENCES public.vouchers(id);

ALTER TABLE ONLY public.payment_schedules
    ADD CONSTRAINT payment_schedules_legal_engagement_id_fkey FOREIGN KEY (legal_engagement_id) REFERENCES public.legal_engagements(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payment_schedules
    ADD CONSTRAINT payment_schedules_voucher_id_fkey FOREIGN KEY (voucher_id) REFERENCES public.vouchers(id);

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id);

ALTER TABLE ONLY public.payments
    ADD CONSTRAINT payments_subscription_id_fkey FOREIGN KEY (subscription_id) REFERENCES public.subscriptions(id);

ALTER TABLE ONLY public.permission_audit_logs
    ADD CONSTRAINT permission_audit_logs_actor_user_id_users_id_fk FOREIGN KEY (actor_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.permission_audit_logs
    ADD CONSTRAINT permission_audit_logs_target_user_id_users_id_fk FOREIGN KEY (target_user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.professional_liability_logs
    ADD CONSTRAINT professional_liability_logs_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.profit_distributions
    ADD CONSTRAINT profit_distributions_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES public.partners(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.receivables
    ADD CONSTRAINT receivables_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.receivables
    ADD CONSTRAINT receivables_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.session_client_reports
    ADD CONSTRAINT session_client_reports_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.session_client_reports
    ADD CONSTRAINT session_client_reports_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.session_client_reports
    ADD CONSTRAINT session_client_reports_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.sessions(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.session_outcomes
    ADD CONSTRAINT session_outcomes_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.session_outcomes
    ADD CONSTRAINT session_outcomes_session_id_sessions_id_fk FOREIGN KEY (session_id) REFERENCES public.sessions(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.sessions
    ADD CONSTRAINT sessions_responsible_user_id_users_id_fk FOREIGN KEY (responsible_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.subscriptions
    ADD CONSTRAINT subscriptions_plan_id_fkey FOREIGN KEY (plan_id) REFERENCES public.plans(id);

ALTER TABLE ONLY public.task_audit_log
    ADD CONSTRAINT task_audit_log_task_id_tasks_v2_id_fk FOREIGN KEY (task_id) REFERENCES public.tasks_v2(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.task_notifications
    ADD CONSTRAINT task_notifications_task_id_tasks_v2_id_fk FOREIGN KEY (task_id) REFERENCES public.tasks_v2(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_case_id_fkey FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tasks
    ADD CONSTRAINT tasks_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.tasks_v2
    ADD CONSTRAINT tasks_v2_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tasks_v2
    ADD CONSTRAINT tasks_v2_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tasks_v2
    ADD CONSTRAINT tasks_v2_legal_engagement_id_fkey FOREIGN KEY (legal_engagement_id) REFERENCES public.legal_engagements(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.tasks_v2
    ADD CONSTRAINT tasks_v2_responsible_user_id_users_id_fk FOREIGN KEY (responsible_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.time_logs
    ADD CONSTRAINT time_logs_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.time_logs
    ADD CONSTRAINT time_logs_task_id_tasks_v2_id_fk FOREIGN KEY (task_id) REFERENCES public.tasks_v2(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.time_logs
    ADD CONSTRAINT time_logs_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_activity_logs
    ADD CONSTRAINT user_activity_logs_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_activity_logs
    ADD CONSTRAINT user_activity_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_case_access
    ADD CONSTRAINT user_case_access_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_case_access
    ADD CONSTRAINT user_case_access_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_client_access
    ADD CONSTRAINT user_client_access_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_client_access
    ADD CONSTRAINT user_client_access_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_login_logs
    ADD CONSTRAINT user_login_logs_company_id_fkey FOREIGN KEY (company_id) REFERENCES public.companies(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_login_logs
    ADD CONSTRAINT user_login_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT user_permissions_user_id_users_id_fk FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_employee_id_employees_id_fk FOREIGN KEY (employee_id) REFERENCES public.employees(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.vouchers
    ADD CONSTRAINT vouchers_case_id_cases_id_fk FOREIGN KEY (case_id) REFERENCES public.cases(id) ON DELETE SET NULL;

ALTER TABLE ONLY public.vouchers
    ADD CONSTRAINT vouchers_client_id_clients_id_fk FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

INSERT INTO drizzle.__drizzle_migrations (id, hash, created_at) VALUES (2, '741d7b0b95cace6bb95e285a97c2c05c5b24329deccf0050947710d116922bee', 1781016214198);
INSERT INTO drizzle.__drizzle_migrations (id, hash, created_at) VALUES (3, '69dc61e86d4cbcc295d394d2ed7b8d8f9c5e55143f192a2d9e5919b9ee6855b3', 1781193600000);
INSERT INTO drizzle.__drizzle_migrations (id, hash, created_at) VALUES (4, 'db5534e2918dc9699d21ff77986121c0049dcdd6280135b8cc7bdbbb04250b0c', 1781950586660);
INSERT INTO drizzle.__drizzle_migrations (id, hash, created_at) VALUES (5, '604504ac6a3bfbca5f1b18ac1b6d0140198625b78e900d522a71c435e21d61f7', 1782307689633);
INSERT INTO drizzle.__drizzle_migrations (id, hash, created_at) VALUES (6, '115f16218dc574aaf11882997710af1eee1daa60ba975d2a27fd20f7aeff5b74', 1783464841175);

INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_yb1hs83k', 'الاستشارات', 'الاستشارات', 'الاستشارات');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_frtn2cm4', 'التقاضي', 'التقاضي', 'التقاضي');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_3u7667kd', 'العقود', 'العقود', 'العقود');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_myknqcce', 'الشركات', 'الشركات', 'الشركات');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_jk1mbddw', 'التنفيذ', 'التنفيذ', 'التنفيذ');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_824q6g4n', 'التوثيق', 'التوثيق', 'التوثيق');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_rl9xifok', 'الملكية الفكرية', 'الملكية الفكرية', 'الملكية الفكرية');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_dzgw4pdq', 'العقار', 'العقار', 'العقار');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_a4999heo', 'العمل', 'العمل', 'العمل');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_6mh0t2zq', 'التجارة', 'التجارة', 'التجارة');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_iseqcep4', 'التحكيم', 'التحكيم', 'التحكيم');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_g9f6vk6t', 'الوساطة', 'الوساطة', 'الوساطة');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_d38t7y5i', 'الامتثال', 'الامتثال', 'الامتثال');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_0ylg7e3a', 'الجهات الحكومية', 'الجهات الحكومية', 'الجهات الحكومية');
INSERT INTO public.legal_service_categories (id, key, name_ar, name_en) VALUES ('cat_jxm07zd7', 'خدمات أخرى', 'خدمات أخرى', 'خدمات أخرى');

INSERT INTO public.legal_service_priorities (id, priority_key, priority_name_ar, priority_name_en, color) VALUES ('priority_low', 'low', 'منخفضة', 'low', 'green');
INSERT INTO public.legal_service_priorities (id, priority_key, priority_name_ar, priority_name_en, color) VALUES ('priority_medium', 'medium', 'متوسطة', 'medium', 'blue');
INSERT INTO public.legal_service_priorities (id, priority_key, priority_name_ar, priority_name_en, color) VALUES ('priority_high', 'high', 'مرتفعة', 'high', 'orange');
INSERT INTO public.legal_service_priorities (id, priority_key, priority_name_ar, priority_name_en, color) VALUES ('priority_urgent', 'urgent', 'عاجلة', 'urgent', 'red');

INSERT INTO public.legal_service_statuses (id, status_key, status_name_ar, status_name_en, color) VALUES ('status_pending', 'pending', 'قيد الانتظار', 'pending', 'orange');
INSERT INTO public.legal_service_statuses (id, status_key, status_name_ar, status_name_en, color) VALUES ('status_in_progress', 'in_progress', 'قيد العمل', 'in_progress', 'blue');
INSERT INTO public.legal_service_statuses (id, status_key, status_name_ar, status_name_en, color) VALUES ('status_completed', 'completed', 'منجزة', 'completed', 'green');
INSERT INTO public.legal_service_statuses (id, status_key, status_name_ar, status_name_en, color) VALUES ('status_cancelled', 'cancelled', 'ملغاة', 'cancelled', 'red');

INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_k604pkdx', 'cat_yb1hs83k', 'الاستشارات_استشارة شفوية', 'استشارة شفوية', 'الاستشارات_استشارة شفوية');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_kwguoocz', 'cat_yb1hs83k', 'الاستشارات_استشارة مكتوبة', 'استشارة مكتوبة', 'الاستشارات_استشارة مكتوبة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_o4qdzmcg', 'cat_yb1hs83k', 'الاستشارات_رأي قانوني', 'رأي قانوني', 'الاستشارات_رأي قانوني');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_ippnuxgx', 'cat_frtn2cm4', 'التقاضي_رفع دعوى', 'رفع دعوى', 'التقاضي_رفع دعوى');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_9o5x26tw', 'cat_frtn2cm4', 'التقاضي_الدفاع في دعوى', 'الدفاع في دعوى', 'التقاضي_الدفاع في دعوى');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_2sopjgai', 'cat_frtn2cm4', 'التقاضي_الاعتراض على حكم', 'الاعتراض على حكم', 'التقاضي_الاعتراض على حكم');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_qiidti0t', 'cat_frtn2cm4', 'التقاضي_الاستئناف', 'الاستئناف', 'التقاضي_الاستئناف');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_ss42zso8', 'cat_frtn2cm4', 'التقاضي_النقض', 'النقض', 'التقاضي_النقض');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_2vn8kvni', 'cat_frtn2cm4', 'التقاضي_التماس إعادة النظر', 'التماس إعادة النظر', 'التقاضي_التماس إعادة النظر');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_venqq0ze', 'cat_frtn2cm4', 'التقاضي_التنفيذ', 'التنفيذ', 'التقاضي_التنفيذ');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_sggdvwpm', 'cat_3u7667kd', 'العقود_إعداد عقد', 'إعداد عقد', 'العقود_إعداد عقد');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_zshlghbh', 'cat_3u7667kd', 'العقود_مراجعة عقد', 'مراجعة عقد', 'العقود_مراجعة عقد');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_id8nhv2k', 'cat_3u7667kd', 'العقود_تعديل عقد', 'تعديل عقد', 'العقود_تعديل عقد');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_k2m5uv4k', 'cat_3u7667kd', 'العقود_ترجمة عقد', 'ترجمة عقد', 'العقود_ترجمة عقد');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_o2z5exkd', 'cat_3u7667kd', 'العقود_توثيق عقد', 'توثيق عقد', 'العقود_توثيق عقد');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_ta1ohyjd', 'cat_myknqcce', 'الشركات_تأسيس شركة', 'تأسيس شركة', 'الشركات_تأسيس شركة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_exp4l68u', 'cat_myknqcce', 'الشركات_تعديل عقد تأسيس', 'تعديل عقد تأسيس', 'الشركات_تعديل عقد تأسيس');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_lx1l70ao', 'cat_myknqcce', 'الشركات_تحويل كيان', 'تحويل كيان', 'الشركات_تحويل كيان');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_ytnjb0w7', 'cat_myknqcce', 'الشركات_زيادة رأس المال', 'زيادة رأس المال', 'الشركات_زيادة رأس المال');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_iqw6hrwr', 'cat_myknqcce', 'الشركات_تخفيض رأس المال', 'تخفيض رأس المال', 'الشركات_تخفيض رأس المال');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_xx6bxhup', 'cat_myknqcce', 'الشركات_تصفية شركة', 'تصفية شركة', 'الشركات_تصفية شركة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_jvla709i', 'cat_myknqcce', 'الشركات_حوكمة', 'حوكمة', 'الشركات_حوكمة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_td7txkm0', 'cat_jk1mbddw', 'التنفيذ_طلب تنفيذ', 'طلب تنفيذ', 'التنفيذ_طلب تنفيذ');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_maa6o9sm', 'cat_jk1mbddw', 'التنفيذ_منازعة تنفيذ', 'منازعة تنفيذ', 'التنفيذ_منازعة تنفيذ');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_gzl8f58m', 'cat_jk1mbddw', 'التنفيذ_إيقاف تنفيذ', 'إيقاف تنفيذ', 'التنفيذ_إيقاف تنفيذ');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_e2rl21hn', 'cat_jk1mbddw', 'التنفيذ_رفع إيقاف', 'رفع إيقاف', 'التنفيذ_رفع إيقاف');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_6udl66hg', 'cat_jk1mbddw', 'التنفيذ_متابعة التنفيذ', 'متابعة التنفيذ', 'التنفيذ_متابعة التنفيذ');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_r0qqn5sm', 'cat_824q6g4n', 'التوثيق_وكالة', 'وكالة', 'التوثيق_وكالة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_d56l6yh8', 'cat_824q6g4n', 'التوثيق_إقرار', 'إقرار', 'التوثيق_إقرار');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_bmffsi68', 'cat_824q6g4n', 'التوثيق_مصالحة', 'مصالحة', 'التوثيق_مصالحة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_dfz9pjnr', 'cat_824q6g4n', 'التوثيق_مخالصة', 'مخالصة', 'التوثيق_مخالصة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_hf3vr5g5', 'cat_824q6g4n', 'التوثيق_تعهد', 'تعهد', 'التوثيق_تعهد');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_1ioy6kts', 'cat_824q6g4n', 'التوثيق_إنذار', 'إنذار', 'التوثيق_إنذار');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_vcffe5zk', 'cat_824q6g4n', 'التوثيق_محضر اتفاق', 'محضر اتفاق', 'التوثيق_محضر اتفاق');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_pz9r1edd', 'cat_rl9xifok', 'الملكية الفكرية_تسجيل علامة', 'تسجيل علامة', 'الملكية الفكرية_تسجيل علامة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_ovub8jq2', 'cat_rl9xifok', 'الملكية الفكرية_اعتراض على علامة', 'اعتراض على علامة', 'الملكية الفكرية_اعتراض على علامة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_n97dwgq3', 'cat_rl9xifok', 'الملكية الفكرية_نقل ملكية علامة', 'نقل ملكية علامة', 'الملكية الفكرية_نقل ملكية علامة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_300saryt', 'cat_rl9xifok', 'الملكية الفكرية_ترخيص استخدام', 'ترخيص استخدام', 'الملكية الفكرية_ترخيص استخدام');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_jow7ux09', 'cat_rl9xifok', 'الملكية الفكرية_حقوق مؤلف', 'حقوق مؤلف', 'الملكية الفكرية_حقوق مؤلف');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_4r31u9vz', 'cat_dzgw4pdq', 'العقار_إفراغ', 'إفراغ', 'العقار_إفراغ');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_gdasn0fz', 'cat_dzgw4pdq', 'العقار_بيع', 'بيع', 'العقار_بيع');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_age6t70x', 'cat_dzgw4pdq', 'العقار_شراء', 'شراء', 'العقار_شراء');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_67a56w6f', 'cat_dzgw4pdq', 'العقار_تقسيم', 'تقسيم', 'العقار_تقسيم');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_ofn75rmp', 'cat_dzgw4pdq', 'العقار_فرز', 'فرز', 'العقار_فرز');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_8lmt5blt', 'cat_dzgw4pdq', 'العقار_نزاعات عقارية', 'نزاعات عقارية', 'العقار_نزاعات عقارية');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_fd8y3i0l', 'cat_dzgw4pdq', 'العقار_مراجعة صكوك', 'مراجعة صكوك', 'العقار_مراجعة صكوك');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_296eb02w', 'cat_a4999heo', 'العمل_صياغة عقد عمل', 'صياغة عقد عمل', 'العمل_صياغة عقد عمل');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_1fhwjqrp', 'cat_a4999heo', 'العمل_لائحة تنظيم العمل', 'لائحة تنظيم العمل', 'العمل_لائحة تنظيم العمل');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_0cuo7e8d', 'cat_a4999heo', 'العمل_فصل موظف', 'فصل موظف', 'العمل_فصل موظف');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_eswc88ws', 'cat_a4999heo', 'العمل_مطالبات عمالية', 'مطالبات عمالية', 'العمل_مطالبات عمالية');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_edfgr36w', 'cat_a4999heo', 'العمل_تسوية عمالية', 'تسوية عمالية', 'العمل_تسوية عمالية');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_vuouhexb', 'cat_6mh0t2zq', 'التجارة_وكالة تجارية', 'وكالة تجارية', 'التجارة_وكالة تجارية');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_buf8mv3u', 'cat_6mh0t2zq', 'التجارة_امتياز تجاري', 'امتياز تجاري', 'التجارة_امتياز تجاري');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_cr797n88', 'cat_6mh0t2zq', 'التجارة_توزيع', 'توزيع', 'التجارة_توزيع');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_o2upzpn4', 'cat_6mh0t2zq', 'التجارة_تحصيل ديون', 'تحصيل ديون', 'التجارة_تحصيل ديون');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_69ncefqm', 'cat_6mh0t2zq', 'التجارة_إفلاس', 'إفلاس', 'التجارة_إفلاس');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_qr3zg8sk', 'cat_6mh0t2zq', 'التجارة_إعادة تنظيم مالي', 'إعادة تنظيم مالي', 'التجارة_إعادة تنظيم مالي');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_xwyko59h', 'cat_iseqcep4', 'التحكيم_اتفاق تحكيم', 'اتفاق تحكيم', 'التحكيم_اتفاق تحكيم');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_9pb28a7q', 'cat_iseqcep4', 'التحكيم_تمثيل في التحكيم', 'تمثيل في التحكيم', 'التحكيم_تمثيل في التحكيم');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_jaj09bg1', 'cat_iseqcep4', 'التحكيم_تنفيذ حكم تحكيم', 'تنفيذ حكم تحكيم', 'التحكيم_تنفيذ حكم تحكيم');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_9k3vxqot', 'cat_g9f6vk6t', 'الوساطة_وساطة', 'وساطة', 'الوساطة_وساطة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_32mjxo03', 'cat_g9f6vk6t', 'الوساطة_تفاوض', 'تفاوض', 'الوساطة_تفاوض');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_6uiwmsci', 'cat_g9f6vk6t', 'الوساطة_تسوية', 'تسوية', 'الوساطة_تسوية');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_lzzb7ed8', 'cat_g9f6vk6t', 'الوساطة_صلح', 'صلح', 'الوساطة_صلح');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_9ab2ki2d', 'cat_d38t7y5i', 'الامتثال_سياسات', 'سياسات', 'الامتثال_سياسات');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_ypxuger4', 'cat_d38t7y5i', 'الامتثال_لوائح داخلية', 'لوائح داخلية', 'الامتثال_لوائح داخلية');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_9b4sv7fn', 'cat_d38t7y5i', 'الامتثال_مكافحة غسل الأموال', 'مكافحة غسل الأموال', 'الامتثال_مكافحة غسل الأموال');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_88pqtt8c', 'cat_d38t7y5i', 'الامتثال_حماية البيانات', 'حماية البيانات', 'الامتثال_حماية البيانات');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_2ic3bubb', 'cat_d38t7y5i', 'الامتثال_الحوكمة', 'الحوكمة', 'الامتثال_الحوكمة');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_enqyxb7r', 'cat_0ylg7e3a', 'الجهات الحكومية_استخراج تراخيص', 'استخراج تراخيص', 'الجهات الحكومية_استخراج تراخيص');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_jf5xrnh3', 'cat_0ylg7e3a', 'الجهات الحكومية_الاعتراضات الإدارية', 'الاعتراضات الإدارية', 'الجهات الحكومية_الاعتراضات الإدارية');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_5b8mp2xr', 'cat_0ylg7e3a', 'الجهات الحكومية_التظلمات', 'التظلمات', 'الجهات الحكومية_التظلمات');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_xsefit03', 'cat_0ylg7e3a', 'الجهات الحكومية_متابعة الطلبات', 'متابعة الطلبات', 'الجهات الحكومية_متابعة الطلبات');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_a44kaswv', 'cat_jxm07zd7', 'خدمات أخرى_إنذار عدلي', 'إنذار عدلي', 'خدمات أخرى_إنذار عدلي');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_qvn54epx', 'cat_jxm07zd7', 'خدمات أخرى_مذكرة قانونية', 'مذكرة قانونية', 'خدمات أخرى_مذكرة قانونية');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_63an46a3', 'cat_jxm07zd7', 'خدمات أخرى_خطاب رسمي', 'خطاب رسمي', 'خدمات أخرى_خطاب رسمي');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_s81ugony', 'cat_jxm07zd7', 'خدمات أخرى_دراسة نظامية', 'دراسة نظامية', 'خدمات أخرى_دراسة نظامية');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_56ll438r', 'cat_jxm07zd7', 'خدمات أخرى_بحث قانوني', 'بحث قانوني', 'خدمات أخرى_بحث قانوني');
INSERT INTO public.legal_service_types (id, category_id, key, name_ar, name_en) VALUES ('type_9cg0iz0m', 'cat_jxm07zd7', 'خدمات أخرى_خدمة أخرى', 'خدمة أخرى', 'خدمات أخرى_خدمة أخرى');

INSERT INTO public.plans (id, name, name_ar, description, description_ar, "interval", price, currency, features, features_ar, is_active, sort_order, created_at, updated_at) VALUES ('77259248-fe1e-47c7-ac1e-e9d6e5cca7b9', 'Monthly', 'شهري', 'Full access for one month', 'اشتراك شهري كامل لجميع الميزات', 'month', 99.00, 'SAR', '{"Unlimited clients","Unlimited cases","Unlimited sessions","All reports","Priority support","Data export"}', '{"موكلين غير محدود","قضايا غير محدودة","جلسات غير محدودة","جميع التقارير","دعم ذو أولوية","تصدير البيانات"}', true, 1, '2026-12-18 14:48:01.690601+03', '2026-12-18 14:48:01.690601+03');
INSERT INTO public.plans (id, name, name_ar, description, description_ar, "interval", price, currency, features, features_ar, is_active, sort_order, created_at, updated_at) VALUES ('dfeb7d58-863e-4cc2-8b9f-1512f6c77871', 'Yearly', 'سنوي', 'Full access for one year (2 months free)', 'اشتراك سنوي كامل (شهران مجاناً)', 'year', 999.00, 'SAR', '{"Unlimited clients","Unlimited cases","Unlimited sessions","All reports","Priority support","Data export","Best value"}', '{"موكلين غير محدود","قضايا غير محدودة","جلسات غير محدودة","جميع التقارير","دعم ذو أولوية","تصدير البيانات","أفضل قيمة"}', true, 2, '2026-12-18 14:48:01.690601+03', '2026-12-18 14:48:01.690601+03');
INSERT INTO public.plans (id, name, name_ar, description, description_ar, "interval", price, currency, features, features_ar, is_active, sort_order, created_at, updated_at) VALUES ('08a217b5-b659-4b41-8072-b256f130a57f', 'Lifetime', 'مدى الحياة', 'One-time payment, lifetime access', 'دفعة واحدة، وصول مدى الحياة', 'lifetime', 2499.00, 'SAR', '{"Unlimited clients","Unlimited cases","Unlimited sessions","All reports","Priority support","Data export","Lifetime updates"}', '{"موكلين غير محدود","قضايا غير محدودة","جلسات غير محدودة","جميع التقارير","دعم ذو أولوية","تصدير البيانات","تحديثات مدى الحياة"}', true, 3, '2026-12-18 14:48:01.690601+03', '2026-12-18 14:48:01.690601+03');

SELECT pg_catalog.setval('drizzle.__drizzle_migrations_id_seq', 6, true);
COMMIT;
