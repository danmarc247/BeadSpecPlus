//! Find a symbol by a part of its name.
use super::error::GitnexusError;
use super::session::{checked_argument, cypher_string, Gitnexus};
use super::symbols::SymbolRef;

const LIMIT: usize = 50;
/// One letter matches a large part of every index.
const MIN_CHARS: usize = 2;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type, PartialEq, Eq)]
pub struct SymbolMatch {
    pub symbol: SymbolRef,
    pub line: Option<u32>,
    pub callers: u32,
}

#[derive(
    Debug, Clone, Default, serde::Serialize, serde::Deserialize, specta::Type, PartialEq, Eq,
)]
pub struct SymbolMatches {
    /// The same name first, then names that start with the text, then the rest;
    /// in each group the most called ones first.
    pub matches: Vec<SymbolMatch>,
    /// The index has further matches.
    pub more: bool,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct MatchRow {
    name: String,
    kind: String,
    id: String,
    file_path: Option<String>,
    start_line: Option<u32>,
    callers: u32,
}

fn search_query(text: &str) -> String {
    let exact = cypher_string(text);
    let lower = cypher_string(&text.to_lowercase());
    // One row more than shown tells whether there are more.
    let limit = LIMIT + 1;
    format!(
        "MATCH (n) WHERE lower(n.name) CONTAINS {lower} AND NOT label(n) IN \
         ['BasicBlock','Community','File','Folder','Process','Section'] \
         OPTIONAL MATCH (n)<-[r:CodeRelation {{type:'CALLS'}}]-(c) \
         WITH n, count(DISTINCT c) AS callers \
         RETURN {{name: n.name, kind: label(n), id: n.id, filePath: n.filePath, \
         startLine: n.startLine, callers: callers}} AS row \
         ORDER BY CASE WHEN n.name = {exact} THEN 0 WHEN lower(n.name) = {lower} THEN 1 \
         WHEN lower(n.name) STARTS WITH {lower} THEN 2 ELSE 3 END, \
         callers DESC, n.name, n.id LIMIT {limit}"
    )
}

impl Gitnexus {
    /// Unlike `lookup`, this lists every symbol of the same name, and it accepts
    /// a part of the name in any case.
    pub async fn search(&self, text: &str) -> Result<SymbolMatches, GitnexusError> {
        if text.trim().chars().count() < MIN_CHARS {
            return Ok(SymbolMatches::default());
        }
        let query = search_query(checked_argument(text)?);
        let mut rows = self.rows::<MatchRow>(&query).await?;
        let more = rows.len() > LIMIT;
        rows.truncate(LIMIT);
        Ok(SymbolMatches {
            matches: rows
                .into_iter()
                .map(|row| SymbolMatch {
                    symbol: SymbolRef {
                        id: row.id,
                        name: row.name,
                        kind: row.kind,
                        file: row.file_path.unwrap_or_default(),
                    },
                    // The graph stores 0-based lines.
                    line: row.start_line.map(|line| line + 1),
                    callers: row.callers,
                })
                .collect(),
            more,
        })
    }
}
