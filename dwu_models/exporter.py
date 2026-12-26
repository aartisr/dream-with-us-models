"""
Atomic aero-bundle exporter driven dynamically by `ConfigLoader`.

Replaces hard-coded `MODEL_MAP` bindings with config-driven discovery so any
airframe or variant added under `config/` is automatically exported.
"""

from __future__ import annotations

import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dwu_models.config_loader import ConfigLoader
from dwu_models.domain import AirframeSpec, VariantGeometrySpec
from dwu_models.parsers import parse_compgeom, parse_parasite, parse_polar


class AeroBundleExporter:
    """Exports consolidated CompGeom, ParasiteBuildUp, and VSPAERO polars to JSON."""

    SCHEMA_VERSION = 1
    OPENVSP_VERSION = "3.57.1"
    METHODOLOGY_NOTES = (
        "Parsed verbatim from models/*_CompGeom.csv, *_ParasiteBuildUp.csv, and *.polar "
        "(Mach 0.80 thin-surface VLM). Potential VLM omits transonic wave drag & fairing interference Q>1."
    )

    def __init__(self, root: Path | str) -> None:
        self.root = Path(root).resolve()
        self.models_dir = self.root / "models"
        self.loader = ConfigLoader(self.root)

    def build_variant_payload(self, variant: VariantGeometrySpec) -> dict[str, Any]:
        """Parse all archived analysis artifacts for a single airframe variant."""
        prefix = variant.model_prefix
        comp_geom = parse_compgeom(self.models_dir / f"{prefix}_CompGeom.csv")
        parasite = parse_parasite(self.models_dir / f"{prefix}_ParasiteBuildUp.csv")
        polar = parse_polar(self.models_dir / f"{prefix}.polar")
        return {
            "prefix": prefix,
            "comp_geom": comp_geom.to_dict(),
            "parasite_drag": parasite.to_dict(),
            "polar_m080": [pt.to_dict() for pt in polar],
        }

    def build_bundle(self, specs: dict[str, AirframeSpec] | None = None) -> dict[str, Any]:
        """Construct the full aero bundle dictionary across all configured airframes."""
        resolved_specs = specs if specs is not None else self.loader.load_all()
        airframes_payload: dict[str, Any] = {}

        for airframe_id, spec in resolved_specs.items():
            af_entry: dict[str, Any] = {
                "name": spec.name,
                "tank_architecture": spec.tank_architecture,
                "published_macro_dims": spec.published_macro_dims,
            }
            for variant_id, variant in spec.variants.items():
                af_entry[variant_id] = self.build_variant_payload(variant)
            airframes_payload[airframe_id] = af_entry

        return {
            "schema_version": self.SCHEMA_VERSION,
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "openvsp_version": self.OPENVSP_VERSION,
            "notes": self.METHODOLOGY_NOTES,
            "airframes": airframes_payload,
        }

    @staticmethod
    def _write_atomic(target: Path, content: str) -> None:
        target.parent.mkdir(parents=True, exist_ok=True)
        fd, tmp_name = tempfile.mkstemp(
            dir=str(target.parent), prefix=f".{target.name}.", suffix=".tmp"
        )
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as handle:
                handle.write(content)
            os.chmod(tmp_name, 0o644)
            os.replace(tmp_name, target)
        except Exception:
            if os.path.exists(tmp_name):
                os.unlink(tmp_name)
            raise

    def export(self, out_path: Path | str | None = None) -> tuple[Path, dict[str, Any]]:
        """Build and atomically write `dist/aero_bundle.json` (and mirror to `src/data/`)."""
        target = Path(out_path) if out_path is not None else (self.root / "dist" / "aero_bundle.json")
        bundle = self.build_bundle()
        serialized = json.dumps(bundle, indent=2) + "\n"

        self._write_atomic(target, serialized)
        if out_path is None and (self.root / "src").is_dir():
            self._write_atomic(self.root / "src" / "data" / "aero_bundle.json", serialized)

        return target, bundle
