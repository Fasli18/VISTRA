"""Retain Stage 3 execution metadata while keeping invitation payloads in memory."""
import argparse
from contextlib import closing
from pathlib import Path
import sqlite3

WORKFLOW_ID = 'd627932e-05f6-4cf3-a5b5-4a440e90e3e0'
DEFAULT_DB = Path.home() / '.n8n/database.sqlite'
# n8n uses flatted JSON. This represents {version: 1, resultData: {runData: {}}}.
EMPTY_DATA = '[{"version":1,"resultData":"1"},{"runData":"2"},{}]'
SCOPE = f'NEW."executionId" IN (SELECT id FROM execution_entity WHERE "workflowId" = \'{WORKFLOW_ID}\')'
TRIGGERS = {
    'vistra_invite_data_insert': f'''CREATE TRIGGER vistra_invite_data_insert
BEFORE INSERT ON execution_data
WHEN {SCOPE} AND NEW.data <> '{EMPTY_DATA}'
BEGIN
    INSERT INTO execution_data ("executionId", "workflowData", data, "workflowVersionId")
    VALUES (NEW."executionId", NEW."workflowData", '{EMPTY_DATA}', NEW."workflowVersionId")
    ON CONFLICT("executionId") DO UPDATE SET
        "workflowData" = excluded."workflowData", data = excluded.data,
        "workflowVersionId" = excluded."workflowVersionId";
    SELECT RAISE(IGNORE);
END''',
    'vistra_invite_data_update': f'''CREATE TRIGGER vistra_invite_data_update
AFTER UPDATE OF data ON execution_data
WHEN {SCOPE} AND NEW.data <> '{EMPTY_DATA}'
BEGIN
    UPDATE execution_data SET data = '{EMPTY_DATA}' WHERE "executionId" = NEW."executionId";
END''',
    'vistra_invite_storage': f'''CREATE TRIGGER vistra_invite_storage
BEFORE INSERT ON execution_entity
WHEN NEW."workflowId" = '{WORKFLOW_ID}' AND NEW."storedAt" <> 'db'
BEGIN
    SELECT RAISE(ABORT, 'Stage 3 execution privacy requires SQLite storage');
END''',
}


PREVIOUS_UPDATE = f'''CREATE TRIGGER vistra_invite_data_update
BEFORE UPDATE OF data ON execution_data
WHEN {SCOPE} AND NEW.data <> '{EMPTY_DATA}'
BEGIN
    SELECT RAISE(ABORT, 'Stage 3 execution data cannot be persisted');
END'''


def history_triggers(db):
    placeholders = ','.join('?' for _ in TRIGGERS)
    return dict(db.execute(
        f"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name IN ({placeholders})",
        tuple(TRIGGERS),
    ))


def history_is_protected(path):
    try:
        with closing(sqlite3.connect(Path(path).expanduser().resolve().as_uri() + '?mode=ro',
                                     uri=True, timeout=1)) as db:
            return history_triggers(db) == TRIGGERS
    except (OSError, sqlite3.Error):
        return False


def protect_history(path):
    with closing(sqlite3.connect(Path(path).expanduser().resolve().as_uri() + '?mode=rw',
                                 uri=True, timeout=5)) as db, db:
        db.execute('BEGIN IMMEDIATE')
        if not db.execute('SELECT 1 FROM workflow_entity WHERE id=?', (WORKFLOW_ID,)).fetchone():
            raise RuntimeError('Existing Stage 3 workflow not found')
        current = history_triggers(db)
        for name, statement in TRIGGERS.items():
            if name not in current:
                db.execute(statement)
            elif name == 'vistra_invite_data_update' and current[name] == PREVIOUS_UPDATE:
                db.execute('DROP TRIGGER vistra_invite_data_update')
                db.execute(statement)
            elif current[name] != statement:
                raise RuntimeError('An existing Stage 3 privacy trigger has an unexpected definition')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('database', type=Path, nargs='?', default=DEFAULT_DB)
    protect_history(parser.parse_args().database)
    print('Stage 3 execution history protection enabled.')
