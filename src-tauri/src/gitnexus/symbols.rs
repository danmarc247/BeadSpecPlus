//! Symbols: one page with everything around a symbol, and lookup of many names.
use super::error::{GitnexusError, GitnexusErrorKind};
use super::session::{checked_argument, cypher_string, Gitnexus};
use std::collections::{BTreeMap, HashMap, HashSet};

/// The CLI cuts each of its queries at this many references and does not say
/// when it left some out. One query covers all kinds of relation of a direction.
const CONTEXT_LIMIT: usize = 30;
/// Characters of names in one lookup. `gitnexus.cmd` runs in cmd.exe, which
/// rejects command lines longer than 8191 characters.
const LOOKUP_NAME_CHARS: usize = 6000;

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type, PartialEq, Eq)]
pub struct SymbolRef {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub file: String,
}

impl SymbolRef {
    /// Lists from the CLI leave the kind out, but every id starts with it:
    /// `Function:src/a.rs:main`.
    pub(super) fn new(id: String, name: String, file: String) -> Self {
        let kind = id.split(':').next().unwrap_or_default().to_string();
        Self {
            id,
            name,
            kind,
            file,
        }
    }
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type, PartialEq, Eq)]
pub struct SymbolFlow {
    pub id: String,
    pub name: String,
    pub step: u32,
    pub step_count: u32,
}

/// How one symbol refers to another, in the order the symbol page shows them.
#[derive(
    Debug,
    Clone,
    Copy,
    serde::Serialize,
    serde::Deserialize,
    specta::Type,
    PartialEq,
    Eq,
    PartialOrd,
    Ord,
    Hash,
)]
#[serde(rename_all = "snake_case")]
pub enum RelationKind {
    Calls,
    /// An interface, or one method of it.
    Implements,
    Extends,
    Overrides,
    Uses,
    /// A property is declared with this type. GitNexus compares the name only.
    HasType,
    Accesses,
    /// Between files. For a class or interface, GitNexus lists the files that
    /// import the file it is in.
    Imports,
    /// Aspect-oriented code that runs around a method.
    AdvisedBy,
    Declares,
    /// A method or property of a class.
    Has,
    MemberOf,
    /// A relation that this version of BeadSpec+ has no name for.
    Other,
}

impl RelationKind {
    fn from_cli(name: &str) -> Self {
        match name {
            "calls" => Self::Calls,
            "implements" | "method_implements" => Self::Implements,
            "extends" => Self::Extends,
            "overrides" | "method_overrides" => Self::Overrides,
            "uses" => Self::Uses,
            "accesses" => Self::Accesses,
            "imports" => Self::Imports,
            "advised_by" => Self::AdvisedBy,
            "declares" => Self::Declares,
            "has_method" | "has_property" => Self::Has,
            "member_of" => Self::MemberOf,
            _ => Self::Other,
        }
    }
}

/// The symbols on the other end of one kind of relation. Never empty.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type, PartialEq, Eq)]
pub struct SymbolRelation {
    pub kind: RelationKind,
    pub symbols: Vec<SymbolRef>,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type, PartialEq, Eq)]
pub struct SymbolDetail {
    pub symbol: SymbolRef,
    pub start_line: Option<u32>,
    pub end_line: Option<u32>,
    /// What refers to this symbol, one entry per kind, calls first.
    pub incoming: Vec<SymbolRelation>,
    /// GitNexus may have left some out, of any kind.
    pub incoming_incomplete: bool,
    /// What this symbol refers to.
    pub outgoing: Vec<SymbolRelation>,
    pub outgoing_incomplete: bool,
    pub flows: Vec<SymbolFlow>,
    /// Why callers are missing, in the words of GitNexus.
    pub missed: Vec<String>,
}

/// A name found in issue text.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize, specta::Type, PartialEq, Eq)]
pub struct SymbolHit {
    /// The symbol with the most callers when several share the name.
    pub symbol: SymbolRef,
    pub callers: u32,
    pub same_name_count: u32,
}

/// References by the CLI's name of the relation.
type ContextRefs = BTreeMap<String, Vec<ContextRef>>;

#[derive(serde::Deserialize)]
struct Context {
    symbol: ContextSymbol,
    #[serde(default)]
    incoming: ContextRefs,
    #[serde(default)]
    outgoing: ContextRefs,
    /// Properties declared with this class or interface.
    #[serde(default)]
    typed_properties: Vec<ContextRef>,
    #[serde(default)]
    processes: Vec<ContextFlow>,
    #[serde(default)]
    boundaries: Vec<String>,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct ContextSymbol {
    uid: String,
    name: String,
    kind: Option<String>,
    file_path: Option<String>,
    start_line: Option<u32>,
    end_line: Option<u32>,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct ContextRef {
    uid: String,
    name: String,
    file_path: Option<String>,
}

#[derive(serde::Deserialize)]
struct ContextFlow {
    id: String,
    name: String,
    step_index: u32,
    step_count: u32,
}

/// Group references by relation. Two names of the CLI can mean the same one, so
/// a symbol is kept once per relation.
fn relations(refs: ContextRefs, typed: Vec<ContextRef>) -> Vec<SymbolRelation> {
    let mut groups: BTreeMap<RelationKind, Vec<SymbolRef>> = BTreeMap::new();
    let mut seen = HashSet::new();
    let named = refs
        .into_iter()
        .map(|(name, refs)| (RelationKind::from_cli(&name), refs));
    for (kind, refs) in named.chain([(RelationKind::HasType, typed)]) {
        for r in refs {
            if seen.insert((kind, r.uid.clone())) {
                let symbol = SymbolRef::new(r.uid, r.name, r.file_path.unwrap_or_default());
                groups.entry(kind).or_default().push(symbol);
            }
        }
    }
    groups
        .into_iter()
        .map(|(kind, symbols)| SymbolRelation { kind, symbols })
        .collect()
}

/// Whether a query of the CLI may have reached its limit. Advice has a query of
/// its own; the other relations share one. A class adds the answers of further
/// queries, which cannot be told apart here, so this can be true when nothing is
/// missing, but never false when something is.
fn incomplete(refs: &ContextRefs) -> bool {
    let advice = refs.get("advised_by").map_or(0, Vec::len);
    let all: usize = refs.values().map(Vec::len).sum();
    advice >= CONTEXT_LIMIT || all - advice >= CONTEXT_LIMIT
}

impl From<Context> for SymbolDetail {
    fn from(context: Context) -> Self {
        let Context {
            symbol,
            incoming,
            outgoing,
            typed_properties,
            processes,
            boundaries,
        } = context;
        let mut reference = SymbolRef::new(
            symbol.uid,
            symbol.name,
            symbol.file_path.unwrap_or_default(),
        );
        if let Some(kind) = symbol.kind {
            reference.kind = kind;
        }
        Self {
            missed: boundaries,
            symbol: reference,
            start_line: symbol.start_line,
            end_line: symbol.end_line,
            incoming_incomplete: incomplete(&incoming) || typed_properties.len() >= CONTEXT_LIMIT,
            incoming: relations(incoming, typed_properties),
            outgoing_incomplete: incomplete(&outgoing),
            outgoing: relations(outgoing, Vec::new()),
            flows: processes
                .into_iter()
                .map(|flow| SymbolFlow {
                    id: flow.id,
                    name: flow.name,
                    step: flow.step_index,
                    step_count: flow.step_count,
                })
                .collect(),
        }
    }
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct LookupRow {
    name: String,
    kind: String,
    id: String,
    file_path: Option<String>,
    callers: u32,
}

fn lookup_query(names: &[&str]) -> String {
    let names: Vec<String> = names.iter().map(|name| cypher_string(name)).collect();
    format!(
        "MATCH (n) WHERE n.name IN [{}] AND NOT label(n) IN ['File','Folder','Section'] \
         OPTIONAL MATCH (n)<-[r:CodeRelation {{type:'CALLS'}}]-(c) \
         WITH n, count(DISTINCT c) AS callers \
         RETURN {{name: n.name, kind: label(n), id: n.id, filePath: n.filePath, \
         callers: callers}} AS row",
        names.join(",")
    )
}

/// Split names so that each group fits on one command line.
fn lookup_batches<'a>(names: &[&'a str]) -> Vec<Vec<&'a str>> {
    let mut batches: Vec<Vec<&str>> = Vec::new();
    let mut current: Vec<&str> = Vec::new();
    let mut room = LOOKUP_NAME_CHARS;
    for &name in names {
        // The name, its quotes and a comma. `is_identifier` allows nothing that
        // needs an escape.
        let needed = name.len() + 3;
        if needed > room && !current.is_empty() {
            batches.push(std::mem::take(&mut current));
            room = LOOKUP_NAME_CHARS;
        }
        room = room.saturating_sub(needed);
        current.push(name);
    }
    if !current.is_empty() {
        batches.push(current);
    }
    batches
}

fn is_identifier(name: &str) -> bool {
    name.len() >= 3
        && name.len() <= 200
        && !name.starts_with(|c: char| c.is_ascii_digit())
        && name
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'$'))
}

impl Gitnexus {
    pub async fn symbol(&self, symbol_id: &str) -> Result<SymbolDetail, GitnexusError> {
        let id = checked_argument(symbol_id)?;
        let root = self.repo.root_arg();
        let value = self.json(&["context", "-r", &root, "-u", id]).await?;
        let context: Context = serde_json::from_value(value).map_err(|_| {
            GitnexusError::new(
                GitnexusErrorKind::Other,
                "GitNexus returned a symbol BeadSpec+ cannot read.",
            )
        })?;
        Ok(context.into())
    }

    /// Look up many names with one process. The result matches `names` by
    /// position, with None for names the index does not know.
    pub async fn lookup(&self, names: &[String]) -> Result<Vec<Option<SymbolHit>>, GitnexusError> {
        let mut wanted: Vec<&str> = names
            .iter()
            .map(String::as_str)
            .filter(|name| is_identifier(name))
            .collect();
        // A stable order lets the same set of names reuse the cached answer.
        wanted.sort_unstable();
        wanted.dedup();

        let mut hits: HashMap<String, SymbolHit> = HashMap::new();
        for batch in lookup_batches(&wanted) {
            for row in self.rows::<LookupRow>(&lookup_query(&batch)).await? {
                let found = SymbolHit {
                    symbol: SymbolRef {
                        id: row.id,
                        name: row.name.clone(),
                        kind: row.kind,
                        file: row.file_path.unwrap_or_default(),
                    },
                    callers: row.callers,
                    same_name_count: 1,
                };
                hits.entry(row.name)
                    .and_modify(|hit| {
                        let same_name_count = hit.same_name_count + 1;
                        if (found.callers, &hit.symbol.id) > (hit.callers, &found.symbol.id) {
                            *hit = found.clone();
                        }
                        hit.same_name_count = same_name_count;
                    })
                    .or_insert(found);
            }
        }
        Ok(names.iter().map(|name| hits.get(name).cloned()).collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_plain_identifiers_are_looked_up() {
        for good in ["useAppState", "parse_json", "$store"] {
            assert!(is_identifier(good), "{good}");
        }
        for bad in ["ab", "it's", "a b c", "9lives", "x'] RETURN 1 //", ""] {
            assert!(!is_identifier(bad), "{bad}");
        }
        assert!(!lookup_query(&["one", "two"]).contains('\n'));
    }

    fn context(incoming: serde_json::Value, typed: usize) -> SymbolDetail {
        let refs = |count: usize| -> Vec<serde_json::Value> {
            (0..count)
                .map(|i| serde_json::json!({"uid": format!("Class:a.ts:C{i}"), "name": format!("C{i}")}))
                .collect()
        };
        let incoming: serde_json::Map<_, _> = incoming
            .as_object()
            .unwrap()
            .iter()
            .map(|(name, count)| {
                let count = count.as_u64().unwrap() as usize;
                (name.clone(), refs(count).into())
            })
            .collect();
        let context: Context = serde_json::from_value(serde_json::json!({
            "symbol": {"uid": "Class:a.ts:A", "name": "A"},
            "incoming": incoming,
            "typed_properties": refs(typed),
        }))
        .unwrap();
        context.into()
    }

    #[test]
    fn relations_are_ordered_merged_and_never_dropped() {
        let names = serde_json::json!({
            "new_kind": 1, "imports": 2, "method_implements": 3, "implements": 1, "calls": 4,
        });
        let groups: Vec<_> = context(names, 2)
            .incoming
            .iter()
            .map(|r| (r.kind, r.symbols.len()))
            .collect();
        assert_eq!(
            groups,
            [
                (RelationKind::Calls, 4),
                (RelationKind::Implements, 3),
                (RelationKind::HasType, 2),
                (RelationKind::Imports, 2),
                (RelationKind::Other, 1),
            ]
        );
    }

    #[test]
    fn a_full_query_of_the_cli_makes_the_list_incomplete() {
        let incomplete = |incoming, typed| context(incoming, typed).incoming_incomplete;
        use serde_json::json;
        assert!(incomplete(json!({"calls": 2, "implements": 28}), 0));
        assert!(!incomplete(json!({"calls": 2, "implements": 27}), 0));
        // These come from queries with a limit of their own.
        assert!(!incomplete(json!({"calls": 29, "advised_by": 29}), 29));
        assert!(incomplete(json!({"advised_by": 30}), 0));
        assert!(incomplete(json!({}), 30));
    }

    #[test]
    fn many_long_names_stay_below_the_windows_command_line_limit() {
        let names: Vec<String> = (0..200)
            .map(|i| format!("{:0>80}", format!("n{i}")))
            .collect();
        let names: Vec<&str> = names.iter().map(String::as_str).collect();
        let batches = lookup_batches(&names);
        assert!(batches.iter().all(|batch| lookup_query(batch).len() < 7000));
        assert_eq!(batches.concat(), names);
        assert!(lookup_batches(&[]).is_empty());
    }
}
