//! The browser demo repeats the rules of `filter_tasks`. Both sides run the same cases,
//! see src/demo/filterTasks.test.ts.
use super::*;

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct Case {
    name: String,
    filters: Option<TaskFilters>,
    status_filter: Option<Vec<String>>,
    label_filter: Option<Vec<String>>,
    sort_col: Option<String>,
    sort_dir: Option<String>,
    expected: Vec<String>,
}

#[derive(serde::Deserialize)]
struct Cases {
    issues: Vec<Value>,
    cases: Vec<Case>,
}

#[test]
fn list_tasks_follows_the_cases_shared_with_the_demo() {
    let Cases { issues, cases } =
        serde_json::from_str(include_str!("../../../test-data/list-tasks-cases.json")).unwrap();
    assert!(!cases.is_empty());
    let snapshot = IssueSnapshot::from_values(&issues);
    for case in cases {
        let response = filter_tasks(
            &snapshot,
            case.filters,
            case.status_filter,
            case.label_filter,
            case.sort_col,
            case.sort_dir,
        );
        let ids: Vec<_> = response.tasks.iter().map(|task| task.id.clone()).collect();
        assert_eq!(ids, case.expected, "{}", case.name);
        assert_eq!(response.total_count as usize, ids.len(), "{}", case.name);
    }
}

#[test]
fn priority_order_preserves_ties_and_filtered_results_in_both_directions() {
    // Deliberately shuffled, with instants a nanosecond apart and one offset tie.
    let rows = serde_json::json!([
        {"id":"p-z","priority":0,"created_at":"2026-03-01T04:00:00+04:00","status":"open"},
        {"id":"p-d","priority":4,"created_at":"2026-03-02T00:00:00Z","status":"open"},
        {"id":"p-b","priority":0,"created_at":"2026-03-01T00:00:00.000000001Z","status":"open"},
        {"id":"p-a","priority":0,"created_at":"2026-03-01T00:00:00Z","status":"open"},
        {"id":"p-c","priority":2,"created_at":"2026-03-02T00:00:00Z","status":"closed"},
        {"id":"p-e","priority":4,"created_at":"2026-03-03T00:00:00Z","status":"open"},
        {"id":"p-x","priority":3,"created_at":"2026-03-04T00:00:00Z","status":"deleted"}
    ]);
    let snapshot = IssueSnapshot::from_values(rows.as_array().unwrap());
    assert!(snapshot.has_priority_order());
    for (direction, expected) in [
        (None, ["p-e", "p-d", "p-b", "p-a", "p-z"]),
        (Some("ASC"), ["p-b", "p-a", "p-z", "p-e", "p-d"]),
    ] {
        let response = filter_tasks(
            &snapshot,
            None,
            Some(vec!["open".into()]),
            None,
            None,
            direction.map(String::from),
        );
        assert_eq!(response.revision, snapshot.revision);
        assert_eq!(response.total_count, 5);
        assert_eq!(
            response
                .tasks
                .iter()
                .map(|t| t.id.as_str())
                .collect::<Vec<_>>(),
            expected
        );
    }
}

#[test]
fn malformed_times_keep_the_legacy_text_comparison() {
    let rows = serde_json::json!([
        {"id":"p-a","created_at":"2026-03-01T00:00:00Z"},
        {"id":"p-z","created_at":"unknown"},
        {"id":"p-missing"}
    ]);
    let snapshot = IssueSnapshot::from_values(rows.as_array().unwrap());
    assert!(!snapshot.has_priority_order());
    let tasks = select_tasks(&snapshot, None, None, None, None, None);
    assert_eq!(
        tasks.iter().map(|t| t.id.as_str()).collect::<Vec<_>>(),
        ["p-z", "p-a", "p-missing"]
    );
}
