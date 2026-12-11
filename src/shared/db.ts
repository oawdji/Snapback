import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Snapshot } from './types'

interface SnapbackDB extends DBSchema {
  snapshots: {
    key: string
    value: Snapshot
    indexes: { 'by-createdAt': number }
  }
}

const DB_NAME = 'snapback'
const DB_VERSION = 1
const STORE_NAME = 'snapshots'

let dbPromise: Promise<IDBPDatabase<SnapbackDB>> | null = null

/** Opens (once) and returns the IndexedDB handle. */
export function getDB(): Promise<IDBPDatabase<SnapbackDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SnapbackDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
          store.createIndex('by-createdAt', 'createdAt')
        }
      },
    })
  }
  return dbPromise
}

export async function saveSnapshot(snapshot: Snapshot): Promise<void> {
  const db = await getDB()
  await db.put(STORE_NAME, snapshot)
}

export async function getSnapshot(id: string): Promise<Snapshot | undefined> {
  const db = await getDB()
  return db.get(STORE_NAME, id)
}

/** All snapshots, newest first. */
export async function listSnapshots(): Promise<Snapshot[]> {
  const db = await getDB()
  const all = await db.getAllFromIndex(STORE_NAME, 'by-createdAt')
  return all.reverse()
}

export async function deleteSnapshot(id: string): Promise<void> {
  const db = await getDB()
  await db.delete(STORE_NAME, id)
}

/** All snapshots of one URL, newest first (used by the compare view). */
export async function getSnapshotsByUrl(url: string): Promise<Snapshot[]> {
  const db = await getDB()
  const all = await db.getAll(STORE_NAME)
  return all
    .filter((s) => s.url === url)
    .sort((a, b) => b.createdAt - a.createdAt)
}

export async function getStorageStats(): Promise<{ count: number; bytes: number }> {
  const snapshots = await listSnapshots()
  return {
    count: snapshots.length,
    bytes: snapshots.reduce((sum, s) => sum + s.size, 0),
  }
}
