"""Honest integrations catalog — no fake connected Slack/PD."""

from app.integrations_catalog import AVAILABLE_IDS, CATALOG, integration_dict


def test_available_channels_are_real_only():
    assert AVAILABLE_IDS == frozenset({"email", "telegram", "webhook"})


def test_catalog_never_pretends_third_party_connected():
    for item in CATALOG:
        out = integration_dict(item)
        assert out["connected"] is False
        if out["id"] in AVAILABLE_IDS:
            assert out["available"] is True
            assert out["configure_path"] == "/alert-contacts"
        else:
            assert out["available"] is False
            assert out["configure_path"] is None


def test_slack_and_pagerduty_unavailable():
    by_id = {i["id"]: integration_dict(i) for i in CATALOG}
    assert by_id["slack"]["available"] is False
    assert by_id["pagerduty"]["available"] is False
    assert by_id["telegram"]["available"] is True
