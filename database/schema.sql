
-- =========================================
-- PUPIL MANAGEMENT SYSTEM DATABASE SCHEMA
-- Database: pupil_management_db
-- =========================================

-- 1. STAFF USERS
CREATE TABLE staff_users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(30) NOT NULL CHECK (
        role IN ('administrator', 'headteacher', 'teacher', 'bursar')
    ),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. ACADEMIC YEARS
CREATE TABLE academic_years (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    year_name VARCHAR(30) NOT NULL UNIQUE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    CHECK (end_date > start_date)
);

CREATE UNIQUE INDEX one_current_academic_year
ON academic_years (is_current)
WHERE is_current = TRUE;

-- 3. TERMS
CREATE TABLE terms (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    academic_year_id BIGINT NOT NULL
        REFERENCES academic_years(id),
    term_name VARCHAR(30) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    CHECK (end_date > start_date),
    UNIQUE (academic_year_id, term_name),
    UNIQUE (id, academic_year_id)
);

-- 4. CLASSES
CREATE TABLE classes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    class_name VARCHAR(80) NOT NULL UNIQUE,
    description TEXT,
    capacity INTEGER CHECK (capacity IS NULL OR capacity > 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. PUPILS
CREATE TABLE pupils (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    admission_number VARCHAR(50) NOT NULL UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    middle_name VARCHAR(100),
    last_name VARCHAR(100) NOT NULL,
    gender VARCHAR(20) CHECK (
        gender IN ('male', 'female', 'other', 'not_specified')
    ),
    date_of_birth DATE,
    admission_date DATE NOT NULL DEFAULT CURRENT_DATE,
    address TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (
            status IN ('active', 'transferred', 'graduated', 'withdrawn')
        ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 6. GUARDIANS
CREATE TABLE guardians (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    relationship VARCHAR(50),
    phone VARCHAR(30),
    email VARCHAR(255),
    address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 7. PUPIL-GUARDIAN RELATIONSHIPS
CREATE TABLE pupil_guardians (
    pupil_id BIGINT NOT NULL
        REFERENCES pupils(id) ON DELETE CASCADE,
    guardian_id BIGINT NOT NULL
        REFERENCES guardians(id) ON DELETE CASCADE,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (pupil_id, guardian_id)
);

CREATE UNIQUE INDEX one_primary_guardian_per_pupil
ON pupil_guardians (pupil_id)
WHERE is_primary = TRUE;

-- 8. ENROLLMENTS
CREATE TABLE enrollments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pupil_id BIGINT NOT NULL REFERENCES pupils(id),
    class_id BIGINT NOT NULL REFERENCES classes(id),
    academic_year_id BIGINT NOT NULL
        REFERENCES academic_years(id),
    term_id BIGINT NOT NULL,
    enrollment_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'completed', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (pupil_id, term_id),
    FOREIGN KEY (term_id, academic_year_id)
        REFERENCES terms (id, academic_year_id)
);

-- 9. FEE STRUCTURES
CREATE TABLE fee_structures (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    class_id BIGINT NOT NULL REFERENCES classes(id),
    term_id BIGINT NOT NULL REFERENCES terms(id),
    fee_name VARCHAR(120) NOT NULL,
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    currency_code CHAR(3) NOT NULL DEFAULT 'UGX',
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (class_id, term_id, fee_name)
);

-- 10. PUPIL FEE CHARGES
CREATE TABLE pupil_fee_charges (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pupil_id BIGINT NOT NULL REFERENCES pupils(id),
    fee_structure_id BIGINT NOT NULL
        REFERENCES fee_structures(id),
    amount_charged NUMERIC(12,2) NOT NULL
        CHECK (amount_charged > 0),
    due_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (pupil_id, fee_structure_id)
);

-- 11. PAYMENTS
CREATE TABLE payments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pupil_id BIGINT NOT NULL REFERENCES pupils(id),
    receipt_number VARCHAR(80) NOT NULL UNIQUE,
    amount_received NUMERIC(12,2) NOT NULL
        CHECK (amount_received > 0),
    payment_method VARCHAR(30) NOT NULL CHECK (
        payment_method IN ('cash', 'bank', 'mobile_money', 'other')
    ),
    payment_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    reference_number VARCHAR(120),
    recorded_by BIGINT NOT NULL REFERENCES staff_users(id),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 12. PAYMENT ALLOCATIONS
CREATE TABLE payment_allocations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    payment_id BIGINT NOT NULL REFERENCES payments(id),
    fee_charge_id BIGINT NOT NULL
        REFERENCES pupil_fee_charges(id),
    amount_allocated NUMERIC(12,2) NOT NULL
        CHECK (amount_allocated > 0),
    UNIQUE (payment_id, fee_charge_id)
);

-- 13. AUDIT LOGS
CREATE TABLE audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    staff_user_id BIGINT
        REFERENCES staff_users(id) ON DELETE SET NULL,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id BIGINT,
    details JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 14. GROQ AI ASSISTANT LOGS
CREATE TABLE ai_assistant_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    staff_user_id BIGINT NOT NULL REFERENCES staff_users(id),
    question TEXT NOT NULL,
    response TEXT,
    model_name VARCHAR(100),
    status VARCHAR(20) NOT NULL DEFAULT 'success'
        CHECK (status IN ('success', 'failed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =========================================
-- INDEXES FOR COMMON SEARCHES
-- =========================================

CREATE INDEX idx_pupils_name
ON pupils (last_name, first_name);

CREATE INDEX idx_guardians_phone
ON guardians (phone);

CREATE INDEX idx_enrollments_class
ON enrollments (class_id, term_id);

CREATE INDEX idx_fee_charges_pupil
ON pupil_fee_charges (pupil_id);

CREATE INDEX idx_payments_pupil
ON payments (pupil_id, payment_date);

CREATE INDEX idx_audit_logs_created
ON audit_logs (created_at);

CREATE INDEX idx_ai_logs_staff
ON ai_assistant_logs (staff_user_id, created_at);

