-- SafeBank AI Isolated MySQL Schema (Phase 3)
-- Dedicated database: safebank_db (never shared with Traveloop or TransitOps)
-- Separates authentication tables (users, user_sessions) from application tables.

CREATE DATABASE IF NOT EXISTS safebank_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE safebank_db;

-- ============================================================================
-- AUTHENTICATION & SESSION TABLES (Clerk-synced users & active sessions)
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL,
  clerk_id VARCHAR(191) NOT NULL,
  email VARCHAR(191) NOT NULL,
  name VARCHAR(191) NULL,
  phone VARCHAR(64) NULL,
  city VARCHAR(191) NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'user',
  last_login_at DATETIME(3) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_clerk_id (clerk_id),
  UNIQUE KEY uq_users_email (email),
  INDEX idx_users_role (role),
  INDEX idx_users_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_sessions (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  session_token VARCHAR(255) NOT NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(512) NULL,
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_sessions_token (session_token),
  INDEX idx_user_sessions_user_expires (user_id, expires_at),
  CONSTRAINT fk_user_sessions_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- APPLICATION DOMAIN TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS analysis_history (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  type VARCHAR(32) NOT NULL,
  input_content TEXT NOT NULL,
  risk_score INT NOT NULL,
  risk_level VARCHAR(32) NOT NULL,
  scam_category VARCHAR(128) NOT NULL,
  confidence DOUBLE NOT NULL DEFAULT 99.0,
  reasons JSON NOT NULL,
  safety_advice JSON NOT NULL,
  summary TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  INDEX idx_analysis_history_user_created (user_id, created_at),
  INDEX idx_analysis_history_risk_level (risk_level),
  CONSTRAINT fk_analysis_history_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS scam_reports (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  scam_type VARCHAR(128) NOT NULL,
  target_identifier VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  screenshot_url VARCHAR(512) NULL,
  status VARCHAR(64) NOT NULL DEFAULT 'Pending Review',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  INDEX idx_scam_reports_user_created (user_id, created_at),
  INDEX idx_scam_reports_status (status),
  CONSTRAINT fk_scam_reports_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS scam_blacklist (
  id CHAR(36) NOT NULL,
  target_type VARCHAR(64) NOT NULL,
  target VARCHAR(255) NOT NULL,
  risk_score INT NOT NULL DEFAULT 95,
  status VARCHAR(32) NOT NULL DEFAULT 'Blocked',
  added_by VARCHAR(191) NULL,
  notes TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_scam_blacklist_target (target),
  INDEX idx_scam_blacklist_status (status),
  INDEX idx_scam_blacklist_type (target_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_feedback (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NULL,
  name VARCHAR(191) NOT NULL,
  location VARCHAR(191) NOT NULL,
  rating INT NOT NULL,
  category VARCHAR(128) NOT NULL,
  comment TEXT NOT NULL,
  verified TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  INDEX idx_user_feedback_created (created_at),
  INDEX idx_user_feedback_rating (rating),
  CONSTRAINT fk_user_feedback_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS uploaded_files (
  id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_url VARCHAR(512) NOT NULL,
  file_type VARCHAR(64) NOT NULL,
  file_size INT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  INDEX idx_uploaded_files_user_created (user_id, created_at),
  CONSTRAINT fk_uploaded_files_user
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
