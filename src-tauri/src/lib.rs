// ponytail: 数据层已移到前端（src/services/tickflow.ts），
// Rust 只保留桌面壳与需要系统能力的部分（HTTP 代理、本地缓存）。
use rusqlite::{params, Connection, OptionalExtension};
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn open_cache_db(app: &tauri::AppHandle) -> Result<Connection, String> {
    let dir: PathBuf = app.path().app_data_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let conn = Connection::open(dir.join("cache.db")).map_err(|e| e.to_string())?;
    conn.execute_batch(
        "CREATE TABLE IF NOT EXISTS cache_entries (
            namespace TEXT NOT NULL,
            id TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            payload TEXT NOT NULL,
            PRIMARY KEY (namespace, id)
        );
        CREATE INDEX IF NOT EXISTS idx_cache_namespace_updated
            ON cache_entries (namespace, updated_at);",
    )
    .map_err(|e| e.to_string())?;
    Ok(conn)
}

#[tauri::command]
fn cache_get(
    app: tauri::AppHandle,
    namespace: String,
    id: String,
    ttl_ms: i64,
) -> Result<Option<String>, String> {
    let conn = open_cache_db(&app)?;
    let row: Option<(i64, String)> = conn
        .query_row(
            "SELECT updated_at, payload FROM cache_entries WHERE namespace = ?1 AND id = ?2",
            params![namespace, id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    let Some((updated_at, payload)) = row else {
        return Ok(None);
    };
    if ttl_ms > 0 && now_ms() - updated_at >= ttl_ms {
        let _ = conn.execute(
            "DELETE FROM cache_entries WHERE namespace = ?1 AND id = ?2",
            params![namespace, id],
        );
        return Ok(None);
    }
    Ok(Some(payload))
}

#[tauri::command]
fn cache_set(
    app: tauri::AppHandle,
    namespace: String,
    id: String,
    payload: String,
    ttl_ms: i64,
    limit: i64,
) -> Result<(), String> {
    let mut conn = open_cache_db(&app)?;
    let now = now_ms();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO cache_entries (namespace, id, updated_at, payload)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(namespace, id) DO UPDATE SET
            updated_at = excluded.updated_at,
            payload = excluded.payload",
        params![namespace, id, now, payload],
    )
    .map_err(|e| e.to_string())?;
    if ttl_ms > 0 {
        tx.execute(
            "DELETE FROM cache_entries WHERE namespace = ?1 AND updated_at <= ?2",
            params![namespace, now - ttl_ms],
        )
        .map_err(|e| e.to_string())?;
    }
    if limit > 0 {
        tx.execute(
            "DELETE FROM cache_entries
             WHERE namespace = ?1 AND id NOT IN (
                SELECT id FROM cache_entries
                WHERE namespace = ?1
                ORDER BY updated_at DESC
                LIMIT ?2
             )",
            params![namespace, limit],
        )
        .map_err(|e| e.to_string())?;
    }
    tx.commit().map_err(|e| e.to_string())?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .invoke_handler(tauri::generate_handler![cache_get, cache_set])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
