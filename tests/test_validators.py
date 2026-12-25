"""Tests for dwu_models.validators (Specification / Rule-Chain pattern)."""

from __future__ import annotations

import dataclasses
import unittest
from pathlib import Path

from dwu_models.config_loader import ConfigLoader
from dwu_models.domain import ValidationSeverity
from dwu_models.validators import (
    AdgIvBoundsRule,
    ConfigValidator,
    FairingConsistencyRule,
    PodGeometryRule,
    StationMonotonicityRule,
    WingContinuityRule,
)

ROOT = Path(__file__).resolve().parent.parent


class TestValidators(unittest.TestCase):
    def setUp(self) -> None:
        self.specs = ConfigLoader(ROOT).load_all()

    def test_repo_specs_pass_with_zero_errors_and_zero_warnings(self) -> None:
        report = ConfigValidator(ROOT).validate(self.specs)
        self.assertTrue(report.passed)
        self.assertEqual(len(report.errors), 0)
        self.assertEqual(len(report.warnings), 0)

    def test_adg_iv_rule_rejects_oversized_span(self) -> None:
        spec = self.specs["767-300f"]
        bad_dims = dict(spec.published_macro_dims, wingspan_clean_m=53.0)
        bad_spec = dataclasses.replace(spec, published_macro_dims=bad_dims)
        issues = AdgIvBoundsRule().evaluate(bad_spec, root=ROOT)
        self.assertTrue(any(i.severity == ValidationSeverity.ERROR for i in issues))

    def test_station_monotonicity_rule_catches_non_increasing_x(self) -> None:
        spec = self.specs["a300-600f"]
        st0, st1, *rest = spec.fuselage_csv_stations
        swapped = (st1, st0, *rest)
        bad_spec = dataclasses.replace(spec, fuselage_csv_stations=swapped)
        issues = StationMonotonicityRule().evaluate(bad_spec, root=ROOT)
        self.assertTrue(any("not strictly increasing" in i.message for i in issues))

    def test_fairing_consistency_rule_catches_height_mismatch(self) -> None:
        spec = self.specs["767-300f"]
        first = dataclasses.replace(spec.fairing_csv_stations[0], full_super_height_m=9.99)
        bad_spec = dataclasses.replace(
            spec, fairing_csv_stations=(first, *spec.fairing_csv_stations[1:])
        )
        issues = FairingConsistencyRule().evaluate(bad_spec, root=ROOT)
        self.assertEqual(len(issues), 1)
        self.assertEqual(issues[0].severity, ValidationSeverity.ERROR)

    def test_pod_geometry_rule_catches_internal_clearance_breach(self) -> None:
        spec = self.specs["md-11f"]
        lng = spec.variants["lng"]
        bad_pods = tuple(
            dataclasses.replace(p, diameter_m=5.5) if p.role == "cryo_vessel" else p
            for p in lng.pods
        )
        bad_lng = dataclasses.replace(lng, pods=bad_pods)
        bad_spec = dataclasses.replace(spec, variants={**spec.variants, "lng": bad_lng})
        issues = PodGeometryRule().evaluate(bad_spec, root=ROOT)
        self.assertTrue(any("radial reach" in i.message for i in issues))

    def test_wing_continuity_rule_warns_on_chord_step(self) -> None:
        spec = self.specs["767-300f"]
        clean = spec.variants["clean"]
        wing = clean.wings[0]
        sec0 = wing.sections[0]
        sec1 = dataclasses.replace(wing.sections[1], root_chord_m=sec0.tip_chord_m + 1.5)
        bad_wing = dataclasses.replace(wing, sections=(sec0, sec1))
        bad_clean = dataclasses.replace(clean, wings=(bad_wing, *clean.wings[1:]))
        bad_spec = dataclasses.replace(spec, variants={**spec.variants, "clean": bad_clean})
        issues = WingContinuityRule().evaluate(bad_spec, root=ROOT)
        self.assertTrue(any(i.severity == ValidationSeverity.WARNING for i in issues))


if __name__ == "__main__":
    unittest.main()
