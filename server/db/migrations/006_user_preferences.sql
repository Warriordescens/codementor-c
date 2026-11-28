-- Migration 006: preferencias de interfaz por usuario (idioma, color principal, tono de fondo)

ALTER TABLE users ADD COLUMN IF NOT EXISTS preferences JSONB NOT NULL DEFAULT '{}'::jsonb;
