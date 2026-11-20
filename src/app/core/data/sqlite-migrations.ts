import type { capSQLiteVersionUpgrade } from '@capacitor-community/sqlite';

export const SQLITE_DATABASE_NAME = 'ethnovigil';
export const SQLITE_SCHEMA_VERSION = 6;

export const SQLITE_MIGRATIONS: capSQLiteVersionUpgrade[] = [{
  toVersion: 1,
  statements: [
    `CREATE TABLE IF NOT EXISTS surveys (
      id TEXT PRIMARY KEY NOT NULL, code TEXT NOT NULL UNIQUE, title TEXT NOT NULL,
      investigator_name TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      region TEXT NOT NULL, department TEXT NOT NULL, subdivision TEXT NOT NULL, locality TEXT NOT NULL,
      objective TEXT NOT NULL, general_notes TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('draft','completed','archived')),
      observation_count INTEGER NOT NULL DEFAULT 0 CHECK(observation_count >= 0), revision INTEGER NOT NULL DEFAULT 1,
      sync_status TEXT NOT NULL DEFAULT 'local-only', legacy_id TEXT UNIQUE
    );`,
    'CREATE INDEX IF NOT EXISTS idx_surveys_updated_at ON surveys(updated_at);',
    'CREATE INDEX IF NOT EXISTS idx_surveys_status ON surveys(status);',
    `CREATE TABLE IF NOT EXISTS observations (
      id TEXT PRIMARY KEY NOT NULL, survey_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
      local_name TEXT NOT NULL, local_name_language TEXT NOT NULL, presumed_scientific_name TEXT NOT NULL,
      botanical_family TEXT NOT NULL, other_local_names TEXT NOT NULL, identification_certainty TEXT NOT NULL,
      identification_status TEXT NOT NULL, identification_notes TEXT NOT NULL, life_form TEXT NOT NULL,
      general_description TEXT NOT NULL, leaves_description TEXT NOT NULL, flowers_description TEXT NOT NULL,
      fruits_description TEXT NOT NULL, bark_or_stem_description TEXT NOT NULL, roots_description TEXT NOT NULL,
      observed_habitat TEXT NOT NULL, plant_condition TEXT NOT NULL, additional_notes TEXT NOT NULL,
      revision INTEGER NOT NULL DEFAULT 1, sync_status TEXT NOT NULL DEFAULT 'local-only', legacy_id TEXT,
      FOREIGN KEY (survey_id) REFERENCES surveys(id) ON DELETE RESTRICT
    );`,
    'CREATE INDEX IF NOT EXISTS idx_observations_survey ON observations(survey_id);',
    `CREATE TABLE IF NOT EXISTS ethnobotanical_uses (
      id TEXT PRIMARY KEY NOT NULL, observation_id TEXT NOT NULL, category TEXT NOT NULL,
      reported_indication TEXT NOT NULL, plant_part TEXT NOT NULL, reported_preparation TEXT NOT NULL,
      reported_administration TEXT NOT NULL, reported_frequency TEXT NOT NULL, reported_precautions TEXT NOT NULL,
      notes TEXT NOT NULL, FOREIGN KEY (observation_id) REFERENCES observations(id) ON DELETE CASCADE
    );`,
    'CREATE INDEX IF NOT EXISTS idx_uses_observation ON ethnobotanical_uses(observation_id);',
    `CREATE TABLE IF NOT EXISTS information_sources (
      id TEXT PRIMARY KEY NOT NULL, observation_id TEXT NOT NULL, type TEXT NOT NULL,
      respondent_alias TEXT NOT NULL, collected_at TEXT NOT NULL, consent TEXT NOT NULL,
      provenance_notes TEXT NOT NULL, FOREIGN KEY (observation_id) REFERENCES observations(id) ON DELETE CASCADE
    );`,
    'CREATE INDEX IF NOT EXISTS idx_sources_observation ON information_sources(observation_id);',
    `CREATE TABLE IF NOT EXISTS observation_locations (
      observation_id TEXT PRIMARY KEY NOT NULL, latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
      longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180), accuracy REAL, altitude REAL,
      captured_at TEXT NOT NULL, acquisition_mode TEXT NOT NULL, notes TEXT NOT NULL,
      FOREIGN KEY (observation_id) REFERENCES observations(id) ON DELETE CASCADE
    );`,
    `CREATE TABLE IF NOT EXISTS botanical_photos (
      id TEXT PRIMARY KEY NOT NULL, observation_id TEXT NOT NULL, type TEXT NOT NULL, local_path TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL, size INTEGER NOT NULL CHECK(size >= 0), sha256 TEXT NOT NULL, created_at TEXT NOT NULL,
      caption TEXT NOT NULL, deletion_state TEXT NOT NULL DEFAULT 'active',
      FOREIGN KEY (observation_id) REFERENCES observations(id) ON DELETE RESTRICT
    );`,
    'CREATE INDEX IF NOT EXISTS idx_photos_observation ON botanical_photos(observation_id);',
    `CREATE TABLE IF NOT EXISTS migration_receipts (
      id TEXT PRIMARY KEY NOT NULL, survey_id TEXT NOT NULL, observation_id TEXT NOT NULL, migrated_at TEXT NOT NULL
    );`,
  ],
}, {
  toVersion: 2,
  statements: [
    'ALTER TABLE surveys ADD COLUMN server_revision INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE surveys ADD COLUMN sync_owner_id TEXT;',
    'ALTER TABLE surveys ADD COLUMN deleted_at TEXT;',
    'ALTER TABLE observations ADD COLUMN server_revision INTEGER NOT NULL DEFAULT 0;',
    'ALTER TABLE observations ADD COLUMN sync_owner_id TEXT;',
    'ALTER TABLE observations ADD COLUMN deleted_at TEXT;',
    `CREATE TABLE IF NOT EXISTS sync_outbox (
      id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL, entity_type TEXT NOT NULL CHECK(entity_type IN ('survey','observation')),
      entity_id TEXT NOT NULL, entity_key TEXT NOT NULL, action TEXT NOT NULL CHECK(action IN ('upsert','delete')),
      base_revision INTEGER NOT NULL CHECK(base_revision >= 0), payload TEXT NOT NULL,
      state TEXT NOT NULL CHECK(state IN ('pending','syncing','synced','failed','conflict')),
      attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at TEXT NOT NULL, last_error_code TEXT,
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );`,
    'CREATE INDEX IF NOT EXISTS idx_sync_outbox_ready ON sync_outbox(owner_id, state, next_attempt_at);',
    'CREATE INDEX IF NOT EXISTS idx_sync_outbox_entity ON sync_outbox(entity_key, state);',
    `CREATE TABLE IF NOT EXISTS sync_state (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`,
    `CREATE TABLE IF NOT EXISTS sync_conflicts (
      id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL, operation_id TEXT, entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL, local_snapshot TEXT NOT NULL, server_snapshot TEXT NOT NULL, created_at TEXT NOT NULL
    );`,
  ],
}, {
  toVersion: 3,
  statements: [
    `ALTER TABLE botanical_photos ADD COLUMN transfer_status TEXT NOT NULL DEFAULT 'pending';`,
    'ALTER TABLE botanical_photos ADD COLUMN transfer_attempts INTEGER NOT NULL DEFAULT 0;',
    `ALTER TABLE botanical_photos ADD COLUMN next_transfer_at TEXT NOT NULL DEFAULT '1970-01-01T00:00:00.000Z';`,
    'ALTER TABLE botanical_photos ADD COLUMN last_transfer_error TEXT;',
    'CREATE INDEX IF NOT EXISTS idx_photos_transfer ON botanical_photos(transfer_status, next_transfer_at);',
  ],
}, {
  toVersion: 4,
  statements: [
    `CREATE TABLE IF NOT EXISTS catalog_packages (id TEXT PRIMARY KEY NOT NULL, version INTEGER NOT NULL, downloaded_at TEXT NOT NULL);`,
    `CREATE TABLE IF NOT EXISTS catalog_species (id TEXT PRIMARY KEY NOT NULL, scientific_name TEXT NOT NULL,
      genus TEXT NOT NULL, family TEXT NOT NULL, taxonomic_author TEXT NOT NULL, validation_status TEXT NOT NULL, version INTEGER NOT NULL,
      payload TEXT NOT NULL);`,
    `CREATE TABLE IF NOT EXISTS catalog_package_species (package_id TEXT NOT NULL, species_id TEXT NOT NULL,
      PRIMARY KEY(package_id,species_id), FOREIGN KEY(package_id) REFERENCES catalog_packages(id) ON DELETE CASCADE,
      FOREIGN KEY(species_id) REFERENCES catalog_species(id) ON DELETE CASCADE);`,
    'CREATE INDEX IF NOT EXISTS idx_catalog_species_package ON catalog_package_species(package_id);',
    'CREATE INDEX IF NOT EXISTS idx_catalog_species_name ON catalog_species(scientific_name);',
  ],
}, {
  // J5/J5.1 (ADR-0019) : migration additive, aucune donnée existante n'est réécrite.
  toVersion: 5,
  statements: [
    `ALTER TABLE observations ADD COLUMN plant_origins TEXT NOT NULL DEFAULT '[]';`,
    `ALTER TABLE ethnobotanical_uses ADD COLUMN plant_parts TEXT NOT NULL DEFAULT '[]';`,
    `ALTER TABLE ethnobotanical_uses ADD COLUMN preparation_methods TEXT NOT NULL DEFAULT '[]';`,
    `ALTER TABLE ethnobotanical_uses ADD COLUMN administration_routes TEXT NOT NULL DEFAULT '[]';`,
    `ALTER TABLE ethnobotanical_uses ADD COLUMN plant_quantity TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE ethnobotanical_uses ADD COLUMN prepared_quantity TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE ethnobotanical_uses ADD COLUMN administered_quantity TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE ethnobotanical_uses ADD COLUMN use_duration TEXT NOT NULL DEFAULT '';`,
    `ALTER TABLE ethnobotanical_uses ADD COLUMN dose_status TEXT NOT NULL DEFAULT 'not-asked';`,
    `CREATE TABLE IF NOT EXISTS adverse_events (
      id TEXT PRIMARY KEY NOT NULL, observation_id TEXT NOT NULL, related_use_id TEXT, reported_term TEXT NOT NULL CHECK(TRIM(reported_term) <> ''),
      body_system TEXT NOT NULL, onset_period TEXT NOT NULL, onset_delay TEXT NOT NULL, duration TEXT NOT NULL, perceived_intensity TEXT NOT NULL,
      evolution TEXT NOT NULL, plant_continuation TEXT NOT NULL, rechallenge TEXT NOT NULL, severity TEXT NOT NULL CHECK(severity IN ('mild','moderate','severe','unknown')),
      consequences TEXT NOT NULL, consequence_notes TEXT NOT NULL, concomitant_status TEXT NOT NULL CHECK(concomitant_status IN ('none','reported','unknown')),
      concomitant_products TEXT NOT NULL, other_factors TEXT NOT NULL, notes TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (observation_id) REFERENCES observations(id) ON DELETE CASCADE
    );`,
    'CREATE INDEX IF NOT EXISTS idx_adverse_events_observation ON adverse_events(observation_id, position);',
  ],
}, {
  // J5.3 (ADR-0021) : champs de la fiche terrain, regroupés en JSON par ligne. Migration additive, sans réécriture.
  toVersion: 6,
  statements: [
    `ALTER TABLE observations ADD COLUMN fiche_details TEXT NOT NULL DEFAULT '{}';`,
    `ALTER TABLE ethnobotanical_uses ADD COLUMN fiche_details TEXT NOT NULL DEFAULT '{}';`,
    `ALTER TABLE information_sources ADD COLUMN fiche_details TEXT NOT NULL DEFAULT '{}';`,
    `ALTER TABLE adverse_events ADD COLUMN fiche_details TEXT NOT NULL DEFAULT '{}';`,
  ],
}];
