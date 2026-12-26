-- Additive migration: add secret_reference column to vpn_credentials
-- Allows referencing protected server-side credentials without storing raw secrets in SQLite.

ALTER TABLE vpn_credentials ADD COLUMN secret_reference TEXT;
CREATE INDEX IF NOT EXISTS idx_vpn_credentials_secret_ref
    ON vpn_credentials(secret_reference)
    WHERE secret_reference IS NOT NULL;
