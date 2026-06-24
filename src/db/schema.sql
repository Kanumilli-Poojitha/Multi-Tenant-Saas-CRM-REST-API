-- src/db/schema.sql
-- =============================================================================
-- Multi-Tenant CRM Database Schema
-- Shared Database, Shared Schema architecture.
-- Every tenant-specific table carries an organization_id column which is the
-- primary defense against cross-tenant data leakage. All application-level
-- queries MUST filter on this column (enforced via the Repository layer).
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto"; -- provides gen_random_uuid()

-- ----------------------------------------------------------------------------
-- Organizations: the root tenant entity. Every other tenant-scoped table
-- has a foreign key back to this table.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- Users: belong to exactly one organization. Email is globally unique
-- (acts as the login identifier across the whole system).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
    status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited')),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_org_id ON users(organization_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ----------------------------------------------------------------------------
-- Contacts: core CRM entity. Tracks created_by so "member" role permissions
-- (only mutate records they own) can be enforced.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(50),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Crucial: every lookup is scoped by organization_id first.
CREATE INDEX IF NOT EXISTS idx_contacts_org_id ON contacts(organization_id);
CREATE INDEX IF NOT EXISTS idx_contacts_org_id_email ON contacts(organization_id, email);
CREATE INDEX IF NOT EXISTS idx_contacts_org_id_created_by ON contacts(organization_id, created_by);

-- ----------------------------------------------------------------------------
-- Deals: sales opportunities, linked to a contact. contact_id ownership is
-- re-verified at the service layer before insert/update (foreign-key
-- hijacking prevention).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS deals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    value NUMERIC(14, 2) NOT NULL DEFAULT 0,
    stage VARCHAR(50) NOT NULL CHECK (stage IN ('lead', 'qualified', 'won', 'lost')),
    contact_id UUID NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_deals_org_id ON deals(organization_id);
CREATE INDEX IF NOT EXISTS idx_deals_org_id_stage ON deals(organization_id, stage);
CREATE INDEX IF NOT EXISTS idx_deals_org_id_contact_id ON deals(organization_id, contact_id);
CREATE INDEX IF NOT EXISTS idx_deals_org_id_created_by ON deals(organization_id, created_by);

-- ----------------------------------------------------------------------------
-- Tasks: action items, optionally linked to a deal and/or contact. Both FKs
-- are re-verified at the service layer for tenant ownership.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
    due_date TIMESTAMP,
    contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
    deal_id UUID REFERENCES deals(id) ON DELETE SET NULL,
    assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_tasks_org_id ON tasks(organization_id);
CREATE INDEX IF NOT EXISTS idx_tasks_org_id_status ON tasks(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_org_id_contact_id ON tasks(organization_id, contact_id);
CREATE INDEX IF NOT EXISTS idx_tasks_org_id_deal_id ON tasks(organization_id, deal_id);
CREATE INDEX IF NOT EXISTS idx_tasks_org_id_created_by ON tasks(organization_id, created_by);