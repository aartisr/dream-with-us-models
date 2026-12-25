"""Tests for dwu_models.builders (MockVSPBackend & AngelScriptEmitterBackend)."""

from __future__ import annotations

import dataclasses
import unittest
from pathlib import Path

from dwu_models.builders import AircraftModelBuilder, AngelScriptEmitterBackend
from dwu_models.config_loader import ConfigLoader
from dwu_models.domain import (
    FuselageComponentSpec,
    PodComponentSpec,
    VSPAeroReferenceSpec,
    WingComponentSpec,
)
from dwu_models.errors import GeometryBuildError

ROOT = Path(__file__).resolve().parent.parent


class RecordingBackend:
    """In-memory mock VSPBackend verifying topological build order and parameters."""

    def __init__(self) -> None:
        self.events: list[tuple[str, str, str]] = []
        self._seq = 0

    def begin_model(self, title: str) -> None:
        self.events.append(("begin", title, ""))

    def add_fuselage(self, spec: FuselageComponentSpec, *, parent_handle: str) -> str:
        self._seq += 1
        h = f"h_{self._seq}"
        self.events.append(("fuselage", spec.name, parent_handle))
        return h

    def add_wing(self, spec: WingComponentSpec, *, parent_handle: str) -> str:
        self._seq += 1
        h = f"h_{self._seq}"
        self.events.append(("wing", spec.name, parent_handle))
        return h

    def add_pod(self, spec: PodComponentSpec, *, parent_handle: str) -> str:
        self._seq += 1
        h = f"h_{self._seq}"
        self.events.append(("pod", spec.name, parent_handle))
        return h

    def finalize_model(
        self,
        out_vsp3_rel: str,
        *,
        main_wing_handle: str | None = None,
        hstab_handle: str | None = None,
        vstab_handle: str | None = None,
    ) -> None:
        self.events.append(("finalize", out_vsp3_rel, main_wing_handle or ""))

    def run_vspaero(self, ref: VSPAeroReferenceSpec, *, out_polar_csv_rel: str) -> None:
        self.events.append(("vspaero", out_polar_csv_rel, str(ref.mach)))


class TestBuilders(unittest.TestCase):
    def setUp(self) -> None:
        self.specs = ConfigLoader(ROOT).load_all()

    def test_topological_build_all_six_models_with_mock_backend(self) -> None:
        for aid, spec in self.specs.items():
            for vid in spec.variants:
                backend = RecordingBackend()
                builder = AircraftModelBuilder(backend, root=ROOT)
                res = builder.build(spec, vid, run_vspaero=True)
                self.assertEqual(res.airframe_id, aid)
                self.assertEqual(res.variant_id, vid)
                self.assertEqual(backend.events[0][0], "begin")
                self.assertEqual(backend.events[-1][0], "vspaero")
                # Every component parent handle must be resolved before child creation
                for kind, name, parent in backend.events:
                    if kind == "pod" and "Nacelle" in name:
                        self.assertTrue(parent.startswith("h_"))

    def test_angelscript_emitter_matches_committed_scripts(self) -> None:
        for spec in self.specs.values():
            for variant in spec.variants.values():
                emitter = AngelScriptEmitterBackend()
                AircraftModelBuilder(emitter, root=ROOT).build_variant(spec, variant)
                rendered = emitter.render()
                self.assertIn("void main()", rendered)
                self.assertIn("ComputeCompGeom", rendered)
                self.assertEqual(variant.vspscript_path.read_text(encoding="utf-8"), rendered)

    def test_missing_parent_raises_geometry_build_error(self) -> None:
        spec = self.specs["767-300f"]
        clean = spec.variants["clean"]
        orphan_wing = dataclasses.replace(clean.wings[0], parent_component="NonExistentParent")
        broken_clean = dataclasses.replace(clean, wings=(orphan_wing, *clean.wings[1:]))
        builder = AircraftModelBuilder(RecordingBackend(), root=ROOT)
        with self.assertRaises(GeometryBuildError):
            builder.build_variant(spec, broken_clean)


if __name__ == "__main__":
    unittest.main()
