// lib/rag/db.ts
import lancedb from "@lancedb/lancedb";
import { v4 as uuid } from "uuid";

export type DocChunk = {
  id: string;
  source: string;
  tags: string[];
  text: string;
  vector: number[];
  order: number;
};

const DB_DIR = "./.lancedb";
const TABLE = "jarvis_chunks";

let _db: any;

async function getDB() {
  if (!_db) _db = await lancedb.connect(DB_DIR);
  return _db;
}

async function tableExists(db: any) {
  const names = await db.tableNames();
  return names.includes(TABLE);
}

// Create table using the first batch of rows (defines schema)
async function createTableWithRows(db: any, rows: Omit<DocChunk, "id">[]) {
  const withIds = rows.map((r) => ({ ...r, id: uuid() }));
  await db.createTable(TABLE, withIds as any);
}

export async function upsertChunks(rows: Omit<DocChunk, "id">[]) {
  const db = await getDB();
  if (!(await tableExists(db))) {
    // first write defines schema
    await createTableWithRows(db, rows);
    return;
  }
  const table = await db.openTable(TABLE);
  const withIds = rows.map((r) => ({ ...r, id: uuid() }));
  await table.add(withIds as any);
}

// lib/rag/db.ts  (only the similaritySearch export shown)
export async function similaritySearch(vec: number[], k = 18) {
  const db = await getDB();
  const exists = (await db.tableNames()).includes(TABLE);
  if (!exists) return [];

  const table = await db.openTable(TABLE);
  const q = table.search(vec).limit(k);
  const res: any = await q.execute();

  let rows: any[] = [];
  if (Array.isArray(res)) rows = res;
  else if (res?.toArray) rows = await res.toArray();
  else if (res?.data) rows = res.data;
  else rows = [];

  return rows as DocChunk[];
}


