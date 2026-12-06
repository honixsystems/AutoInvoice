use tauri_plugin_sql::{Migration, MigrationKind};

pub fn get_migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create_initial_tables",
            sql: "
                -- Table pour les factures de base (commune aux ventes et transports)
                CREATE TABLE IF NOT EXISTS factures (
                    id TEXT PRIMARY KEY,
                    type TEXT NOT NULL CHECK (type IN ('vente', 'transport')),
                    client_name TEXT NOT NULL,
                    client_phone TEXT,
                    client_email TEXT,
                    client_address TEXT,
                    client_vat TEXT,
                    date_creation TEXT NOT NULL,
                    date_modification TEXT NOT NULL,
                    additional_notes TEXT
                );

                -- Table pour les factures de vente
                CREATE TABLE IF NOT EXISTS factures_vente (
                    facture_id TEXT PRIMARY KEY,
                    vehicle_brand TEXT NOT NULL,
                    vehicle_model TEXT NOT NULL,
                    vehicle_chassis TEXT NOT NULL,
                    vehicle_mileage INTEGER NOT NULL,
                    vehicle_color TEXT,
                    vehicle_type TEXT NOT NULL,
                    vehicle_first_registration TEXT,
                    vehicle_price REAL NOT NULL,
                    deposit REAL,
                    FOREIGN KEY (facture_id) REFERENCES factures(id) ON DELETE CASCADE
                );

                -- Table pour les factures de transport
                CREATE TABLE IF NOT EXISTS factures_transport (
                    facture_id TEXT PRIMARY KEY,
                    transport_date TEXT NOT NULL,
                    departure_location TEXT NOT NULL,
                    arrival_location TEXT NOT NULL,
                    distance REAL NOT NULL,
                    price_per_km REAL NOT NULL,
                    pickup_price REAL NOT NULL,
                    FOREIGN KEY (facture_id) REFERENCES factures(id) ON DELETE CASCADE
                );
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "create_indexes",
            sql: "
                -- Index pour améliorer les performances des recherches
                CREATE INDEX IF NOT EXISTS idx_factures_type ON factures(type);
                CREATE INDEX IF NOT EXISTS idx_factures_client_name ON factures(client_name);
                CREATE INDEX IF NOT EXISTS idx_factures_date_creation ON factures(date_creation);
                CREATE INDEX IF NOT EXISTS idx_factures_vente_vehicle_brand ON factures_vente(vehicle_brand);
                CREATE INDEX IF NOT EXISTS idx_factures_vente_vehicle_model ON factures_vente(vehicle_model);
                CREATE INDEX IF NOT EXISTS idx_factures_transport_date ON factures_transport(transport_date);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "create_clients_table",
            sql: "
                -- Table pour les clients
                CREATE TABLE IF NOT EXISTS clients (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    phone TEXT,
                    email TEXT,
                    address TEXT,
                    vat TEXT,
                    date_creation TEXT NOT NULL,
                    date_modification TEXT NOT NULL
                );

                -- Ajout de la colonne client_id dans la table factures
                ALTER TABLE factures ADD COLUMN client_id TEXT REFERENCES clients(id);

                -- Index pour la recherche de clients
                CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "remove_redundant_client_fields",
            sql: "
                -- Suppression des index redondants
                DROP INDEX IF EXISTS idx_factures_client_name;
                -- Suppression des colonnes redondantes de la table factures
                ALTER TABLE factures DROP COLUMN client_name;
                ALTER TABLE factures DROP COLUMN client_phone;
                ALTER TABLE factures DROP COLUMN client_email;
                ALTER TABLE factures DROP COLUMN client_address;
                ALTER TABLE factures DROP COLUMN client_vat;
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "add_cascade_delete_for_clients",
            sql: "
                -- Suppression de l'ancienne contrainte de clé étrangère
                CREATE TABLE factures_temp AS SELECT * FROM factures;
                DROP TABLE factures;
                
                -- Recréation de la table avec la nouvelle contrainte ON DELETE CASCADE
                CREATE TABLE factures (
                    id TEXT PRIMARY KEY,
                    type TEXT NOT NULL CHECK (type IN ('vente', 'transport')),
                    client_id TEXT REFERENCES clients(id) ON DELETE CASCADE,
                    date_creation TEXT NOT NULL,
                    date_modification TEXT NOT NULL,
                    additional_notes TEXT
                );
                
                -- Restauration des données
                INSERT INTO factures SELECT * FROM factures_temp;
                DROP TABLE factures_temp;
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "add_delivered_with_to_factures_vente",
            sql: "
                -- Ajout du champ delivered_with à la table factures_vente
                ALTER TABLE factures_vente ADD COLUMN delivered_with TEXT DEFAULT '[]';
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "add_id_comptable_to_factures",
            sql: "
                -- Ajout du champ id_comptable à la table factures
                ALTER TABLE factures ADD COLUMN id_comptable TEXT;
                
                -- Création d'un index pour optimiser les recherches par id_comptable
                CREATE INDEX IF NOT EXISTS idx_factures_id_comptable ON factures(id_comptable);
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 8,
            description: "add_cancelled_to_factures",
            sql: "
                -- Ajout du champ cancelled à la table factures
                ALTER TABLE factures ADD COLUMN cancelled BOOLEAN DEFAULT FALSE;
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 9,
            description: "add_garage_services_table",
            sql: "
                -- Création de la table garage_services
                CREATE TABLE IF NOT EXISTS garage_services (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    description TEXT,
                    price REAL NOT NULL,
                    duration REAL,
                    date_creation TEXT NOT NULL,
                    date_modification TEXT NOT NULL
                );
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 10,
            description: "update_garage_services_pricing",
            sql: "
                -- Ajout de la colonne pricing_type
                ALTER TABLE garage_services ADD COLUMN pricing_type TEXT NOT NULL DEFAULT 'fixed';
                
                -- Suppression de la colonne duration
                ALTER TABLE garage_services DROP COLUMN duration;
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 11,
            description: "add_garage_services_date_deletion",
            sql: "
                -- Ajout de la colonne date_deletion
                ALTER TABLE garage_services ADD COLUMN date_deletion TEXT;
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 12,
            description: "add_vat_to_garage_services",
            sql: "
                -- Ajout de la colonne vat pour les paramètres TVA par service
                ALTER TABLE garage_services ADD COLUMN vat TEXT DEFAULT '{\"vatRate\":20,\"vatNumber\":\"\",\"displayVAT\":true}';
            ",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 13,
            description: "add_garage_invoices_and_client_language",
            sql: "
                -- La contrainte CHECK sur factures.type n'acceptait que 'vente' et 'transport' :
                -- SQLite ne permet pas de la modifier, il faut reconstruire la table.
                -- factures_vente et factures_transport sont liées à factures avec ON DELETE CASCADE :
                -- supprimer factures effacerait leurs lignes. On les sauvegarde donc avant,
                -- puis on les restaure (fonctionne que les clés étrangères soient actives ou non).
                CREATE TABLE factures_backup AS SELECT * FROM factures;
                CREATE TABLE factures_vente_backup AS SELECT * FROM factures_vente;
                CREATE TABLE factures_transport_backup AS SELECT * FROM factures_transport;

                DROP TABLE factures;
                CREATE TABLE factures (
                    id TEXT PRIMARY KEY,
                    type TEXT NOT NULL,
                    client_id TEXT REFERENCES clients(id) ON DELETE CASCADE,
                    date_creation TEXT NOT NULL,
                    date_modification TEXT NOT NULL,
                    additional_notes TEXT,
                    id_comptable TEXT,
                    cancelled BOOLEAN DEFAULT FALSE
                );
                INSERT INTO factures (id, type, client_id, date_creation, date_modification, additional_notes, id_comptable, cancelled)
                    SELECT id, type, client_id, date_creation, date_modification, additional_notes, id_comptable, cancelled
                    FROM factures_backup;

                DELETE FROM factures_vente;
                INSERT INTO factures_vente SELECT * FROM factures_vente_backup;
                DELETE FROM factures_transport;
                INSERT INTO factures_transport SELECT * FROM factures_transport_backup;

                DROP TABLE factures_backup;
                DROP TABLE factures_vente_backup;
                DROP TABLE factures_transport_backup;

                CREATE INDEX IF NOT EXISTS idx_factures_type ON factures(type);
                CREATE INDEX IF NOT EXISTS idx_factures_date_creation ON factures(date_creation);
                CREATE INDEX IF NOT EXISTS idx_factures_id_comptable ON factures(id_comptable);
                CREATE INDEX IF NOT EXISTS idx_factures_client_id ON factures(client_id);

                -- Factures garage : véhicule + lignes de prestations (JSON)
                CREATE TABLE IF NOT EXISTS factures_garage (
                    facture_id TEXT PRIMARY KEY,
                    vehicle_brand TEXT,
                    vehicle_model TEXT,
                    vehicle_plate TEXT,
                    vehicle_chassis TEXT,
                    vehicle_mileage INTEGER,
                    items TEXT NOT NULL DEFAULT '[]',
                    FOREIGN KEY (facture_id) REFERENCES factures(id) ON DELETE CASCADE
                );

                -- Langue des factures et pays de chaque client
                ALTER TABLE clients ADD COLUMN language TEXT DEFAULT 'fr';
                ALTER TABLE clients ADD COLUMN country TEXT;
            ",
            kind: MigrationKind::Up,
        }
    ]
}
