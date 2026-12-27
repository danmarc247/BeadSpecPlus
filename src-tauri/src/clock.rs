//! Times as Beads, Gas City and the interface exchange them.
//!
//! Every time this app writes has the same form, UTC with milliseconds, so that texts sort like
//! the times they name. What it reads can have any offset and any precision.
use jiff::tz::TimeZone;
use jiff::{Timestamp, ZonedDateTime};

/// `2026-12-27T09:30:00.000Z`.
pub(crate) fn text(time: Timestamp) -> String {
    format!("{time:.3}")
}

pub(crate) fn now_text() -> String {
    text(Timestamp::now())
}

/// Milliseconds since 1970, as JavaScript counts them.
pub(crate) fn now_ms() -> f64 {
    Timestamp::now().as_millisecond() as f64
}

/// A time with `Z` or an offset. A day alone names no moment and gives `None`.
pub(crate) fn parse(text: &str) -> Option<Timestamp> {
    text.parse().ok()
}

pub(crate) fn parse_ms(text: &str) -> Option<f64> {
    Some(parse(text)?.as_millisecond() as f64)
}

/// The moment on the calendar and the clock of this computer.
pub(crate) fn local(ms: f64) -> Option<ZonedDateTime> {
    let time = Timestamp::from_millisecond(ms as i64).ok()?;
    Some(time.to_zoned_datetime(TimeZone::system()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_every_form_the_tools_write() {
        let ms = Some(1_798_363_800_000.0);
        for text in [
            "2026-12-27T09:30:00Z",
            "2026-12-27T09:30:00.000Z",
            "2026-12-27T10:30:00+01:00",
            "2026-12-27 10:30:00+01:00",
            // Jira
            "2026-12-27T10:30:00.000+0100",
            // Go, with nanoseconds
            "2026-12-27T09:30:00.000123456Z",
        ] {
            assert_eq!(parse_ms(text), ms, "{text}");
        }
        assert!(parse("0001-01-01T00:00:00Z").is_some());
        for text in [
            "",
            "tomorrow",
            "2026-12-27",
            "2026-12-27T09:30:00",
            "2026-02-30T09:30:00Z",
        ] {
            assert_eq!(parse_ms(text), None, "{text}");
        }
    }

    #[test]
    fn written_times_sort_like_the_moments() {
        let written = |time: &str| text(parse(time).unwrap());
        assert_eq!(
            written("2026-12-27T10:30:00+01:00"),
            "2026-12-27T09:30:00.000Z"
        );
        let whole = written("2026-12-27T09:30:00Z");
        assert!(whole < written("2026-12-27T09:30:00.5Z"));
        assert!(whole > written("2026-12-27T11:29:59.999+02:00"));
        assert!(parse(&now_text()).is_some());
    }
}
