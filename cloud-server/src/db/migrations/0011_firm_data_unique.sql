-- Keep conflicting records intact. Duplicate keys must be reconciled explicitly.
CREATE UNIQUE INDEX IF NOT EXISTS idx_firm_data_company_key ON firm_data (company_id, key);
