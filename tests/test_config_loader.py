"""Tests for dwu_models.config_loader (Repository pattern & variant inheritance)."""

from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from dwu_models.config_loader import ConfigLoader
from dwu_models.errors import SchemaError

ROOT = Path(__file__).resolve().parent.parent


class TestConfigLoader(unittest.TestCase):
    def test_loads_all_repo_airframes_and_variants(self) -> None:
        specs = ConfigLoader(ROOT).load_all()
        self.assertEqual(set(specs.keys()), {"767-300f", "a300-600f", "md-11f"})
        for spec in specs.values():
            self.assertEqual(set(spec.variants.keys()), {"clean", "lng"})
            self.assertGreaterEqual(len(spec.fuselage_csv_stations), 10)

    def test_variant_override_preserves_base_and_applies_delta(self) -> None:
        spec = ConfigLoader(ROOT).load_by_id("767-300f")
        clean_fuse = spec.variants["clean"].fuselages[0]
        lng_fuse = spec.variants["lng"].fuselages[0]
        self.assertAlmostEqual(clean_fuse.length_m, 54.94)
        self.assertAlmostEqual(lng_fuse.length_m, 54.90)
        self.assertAlmostEqual(clean_fuse.stations[-1].x_loc_m, 54.94)
        self.assertAlmostEqual(lng_fuse.stations[-1].x_loc_m, 54.90)
        self.assertEqual(len(spec.variants["clean"].wings[0].sections), 2)
        self.assertEqual(len(spec.variants["lng"].wings[0].sections), 3)
        self.assertAlmostEqual(spec.variants["clean"].vspaero.sref_m2, 284.57)
        self.assertAlmostEqual(spec.variants["lng"].vspaero.sref_m2, 292.52)
        self.assertAlmostEqual(spec.variants["lng"].vspaero.bref_m, 48.51)
        self.assertAlmostEqual(spec.variants["lng"].vspaero.xcg_m, 24.4)
        self.assertEqual(spec.variants["lng"].vspaero.alpha_npts, 7)
        self.assertAlmostEqual(spec.variants["lng"].vspaero.alpha_start_deg, -2.0)
        self.assertAlmostEqual(spec.variants["lng"].vspaero.alpha_end_deg, 10.0)

    def test_missing_required_field_raises_schema_error(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = Path(tmp) / "config" / "bad-frame"
            cfg_dir.mkdir(parents=True)
            (cfg_dir / "spec.json").write_text(json.dumps({"id": "bad-frame"}), encoding="utf-8")
            with self.assertRaises(SchemaError):
                ConfigLoader(tmp).load_all()

    def test_invalid_shape_type_raises_schema_error(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_dir = Path(tmp) / "config" / "bad-csv"
            cfg_dir.mkdir(parents=True)
            (cfg_dir / "fuselage_xsec.csv").write_text(
                "station_id,x_loc_m,full_width_m,full_height_m,z_center_offset_m,shape_type,super_m\n"
                "XSec_0,0.0,1.0,1.0,0.0,Hexagon,2.0\n",
                encoding="utf-8",
            )
            (cfg_dir / "spec.json").write_text(
                json.dumps(
                    {
                        "id": "bad-csv",
                        "name": "Bad CSV",
                        "tank_architecture": "none",
                        "published_macro_dims": {},
                        "variants": {
                            "clean": {
                                "model_prefix": "Bad",
                                "vspscript_path": "models/bad.vspscript",
                            }
                        },
                    }
                ),
                encoding="utf-8",
            )
            with self.assertRaises(SchemaError):
                ConfigLoader(tmp).load_all()


if __name__ == "__main__":
    unittest.main()
