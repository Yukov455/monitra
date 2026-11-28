"""Timescale module smoke tests (no DB required)."""

import inspect

from app import timescale


def test_timescale_exports():
    assert inspect.isfunction(timescale.fetch_check_results)
    assert inspect.iscoroutinefunction(timescale.search_logs)
    assert inspect.iscoroutinefunction(timescale.insert_log)
