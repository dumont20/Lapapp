import Dexie from 'dexie'

export const db = new Dexie('lapapp')

db.version(1).stores({
  objects: '++id, type, categorie, nom',
  entries: '++id, objectId, kind, recordedAt',
})

db.version(2).stores({
  objects: '++id, type, categorie, nom',
  entries: '++id, objectId, kind, recordedAt',
  events: '++id, objectId, kind, datePrevue, statut',
})

db.version(3).stores({
  objects: '++id, type, categorie, nom',
  entries: '++id, objectId, kind, recordedAt',
  events: '++id, objectId, kind, datePrevue, statut',
  portees: '++id, mereId',
})