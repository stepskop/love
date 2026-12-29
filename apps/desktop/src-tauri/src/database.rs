//! SQLite for the page. It has the three functions of `data/sql.ts`, and one connection for all of
//! them, because a transaction of the page goes over several calls.

use std::{path::Path, sync::Mutex, time::Duration};

use rusqlite::{Connection, params_from_iter, types::ValueRef};
use serde_json::{Map, Number, Value};

pub struct Database(Mutex<Connection>);

type Answer<T> = Result<T, String>;

impl Database {
    pub fn open(path: &Path) -> rusqlite::Result<Self> {
        let connection = Connection::open(path)?;
        connection.busy_timeout(Duration::from_secs(5))?;
        Ok(Self(Mutex::new(connection)))
    }

    /// Runs statements that take no values.
    pub fn exec(&self, source: &str) -> Answer<()> {
        self.with(|connection| connection.execute_batch(source))
    }

    pub fn run(&self, source: &str, values: Vec<Value>) -> Answer<()> {
        let values = to_sql(values)?;
        self.with(|connection| connection.prepare_cached(source)?.execute(params_from_iter(values)).map(drop))
    }

    pub fn all(&self, source: &str, values: Vec<Value>) -> Answer<Vec<Map<String, Value>>> {
        let values = to_sql(values)?;
        self.with(|connection| {
            let mut statement = connection.prepare_cached(source)?;
            let names: Vec<String> = statement.column_names().into_iter().map(String::from).collect();
            let rows =
                statement.query_map(params_from_iter(values), |row| names.iter().enumerate().map(|(place, name)| Ok((name.clone(), to_json(row.get_ref(place)?)))).collect())?;
            rows.collect()
        })
    }

    /// Takes back what a page began and didn't finish. The next page would continue it otherwise.
    pub fn roll_back(&self) -> Answer<()> {
        self.with(|connection| if connection.is_autocommit() { Ok(()) } else { connection.execute_batch("ROLLBACK") })
    }

    fn with<T>(&self, work: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> Answer<T> {
        // Only a panic poisons it, and SQLite is fine after one.
        let connection = self.0.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
        work(&connection).map_err(|error| error.to_string())
    }
}

fn to_sql(values: Vec<Value>) -> Answer<Vec<rusqlite::types::Value>> {
    use rusqlite::types::Value as Sql;
    values
        .into_iter()
        .map(|value| match value {
            Value::Null => Ok(Sql::Null),
            Value::String(text) => Ok(Sql::Text(text)),
            Value::Number(number) => match number.as_i64() {
                Some(whole) => Ok(Sql::Integer(whole)),
                None => number.as_f64().map(Sql::Real).ok_or_else(|| format!("{number} is too large")),
            },
            other => Err(format!("SQLite can't keep {other}")),
        })
        .collect()
}

fn to_json(value: ValueRef<'_>) -> Value {
    match value {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(whole) => whole.into(),
        ValueRef::Real(number) => Number::from_f64(number).map_or(Value::Null, Value::Number),
        // The app saves no blobs.
        ValueRef::Text(bytes) | ValueRef::Blob(bytes) => String::from_utf8_lossy(bytes).into(),
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn database() -> Database {
        let database = Database::open(Path::new(":memory:")).unwrap();
        database.exec("CREATE TABLE t (a, b); CREATE TABLE u (a)").unwrap();
        database
    }

    #[test]
    fn gives_back_what_was_saved() {
        let database = database();
        // Milliseconds since 1970 don't fit in 32 bits.
        database.run("INSERT INTO t VALUES (?, ?), (?, ?)", vec![json!(1_798_502_400_000_i64), json!("Kč €"), json!(0.5), json!(null)]).unwrap();
        let rows = database.all("SELECT a, b AS other FROM t WHERE a > ? ORDER BY a DESC", vec![json!(0)]).unwrap();
        assert_eq!(json!(rows), json!([{ "a": 1_798_502_400_000_i64, "other": "Kč €" }, { "a": 0.5, "other": null }]));
    }

    #[test]
    fn reads_json_as_the_app_does() {
        let rows = database().all("SELECT row.value ->> 'id' AS id, row.value -> 'value' AS value FROM json_each(?) AS row", vec![json!(r#"[{"id":"x","value":{"n":1}}]"#)]);
        assert_eq!(json!(rows.unwrap()), json!([{ "id": "x", "value": "{\"n\":1}" }]));
    }

    #[test]
    fn a_transaction_goes_over_several_calls() {
        let database = database();
        database.exec("BEGIN IMMEDIATE").unwrap();
        database.run("INSERT INTO t VALUES (?, ?)", vec![json!(1), json!(2)]).unwrap();
        database.exec("ROLLBACK").unwrap();
        assert!(database.all("SELECT * FROM t", vec![]).unwrap().is_empty());
    }

    #[test]
    fn a_new_page_doesnt_continue_the_transaction_of_the_last_one() {
        let database = database();
        database.exec("BEGIN IMMEDIATE").unwrap();
        database.run("INSERT INTO t VALUES (?, ?)", vec![json!(1), json!(2)]).unwrap();
        database.roll_back().unwrap();
        database.exec("BEGIN IMMEDIATE").unwrap();
        assert!(database.all("SELECT * FROM t", vec![]).unwrap().is_empty());
    }

    #[test]
    fn says_what_is_wrong() {
        assert!(database().exec("SELECT nothing").unwrap_err().contains("nothing"));
        assert!(database().run("INSERT INTO t VALUES (?, ?)", vec![json!([1]), json!(2)]).is_err());
    }
}
