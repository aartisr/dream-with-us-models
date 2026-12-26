"""Tests for dwu_models.parsers and dwu_models.exporter."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from dwu_models.errors import ArtifactParseError
from dwu_models.exporter import AeroBundleExporter
from dwu_models.parsers import parse_compgeom, parse_parasite, parse_polar

ROOT = Path(__file__).resolve().parent.parent


class TestParsersAndExporter(unittest.TestCase):
    def test_parse_real_767_artifacts(self) -> None:
        models = ROOT / "models"
        cg = parse_compgeom(models / "PCSSII-LNG_ADG_IV_CompGeom.csv")
        pd = parse_parasite(models / "PCSSII-LNG_ADG_IV_ParasiteBuildUp.csv")
        pol = parse_polar(models / "PCSSII-LNG_ADG_IV.polar")

        self.assertAlmostEqual(cg.totals.wet_area_m2, 1601.15, places=2)
        self.assertAlmostEqual(pd.totals["f_m2"], 4.2488, places=4)
        lod2 = next(p.lod_w for p in pol if abs(p.aoa_deg - 2.0) < 1e-3)
        self.assertAlmostEqual(lod2, 20.73, places=2)

    def test_malformed_compgeom_raises_artifact_parse_error(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bad = Path(tmp) / "bad_CompGeom.csv"
            bad.write_text("Name,TheoArea,WetArea\nWing,10.0\n", encoding="utf-8")
            with self.assertRaises(ArtifactParseError):
                parse_compgeom(bad)

    def test_malformed_polar_raises_artifact_parse_error(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            bad = Path(tmp) / "bad.polar"
            bad.write_text("Beta Mach AoA\n0.0 0.8 2.0\n", encoding="utf-8")
            with self.assertRaises(ArtifactParseError):
                parse_polar(bad)

    def test_exporter_writes_valid_atomic_bundle(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "aero_bundle.json"
            written_path, bundle = AeroBundleExporter(ROOT).export(out)
            self.assertEqual(written_path, out)
            loaded = json.loads(out.read_text(encoding="utf-8"))
            self.assertEqual(loaded["schema_version"], 1)
            self.assertEqual(set(loaded["airframes"].keys()), {"767-300f", "a300-600f", "md-11f"})
            self.assertEqual(loaded["airframes"]["md-11f"]["lng"]["prefix"], "PCSSII-LNG_MD-11F")
            self.assertEqual(bundle["openvsp_version"], "3.57.1")


if __name__ == "__main__":
    unittest.main()
