"""
Repository pattern implementation for discovering and loading airframe specs.

Reads `config/*/spec.json` and associated cross-section CSV tables, resolves
base-to-variant inheritance (deep merge), and constructs immutable `AirframeSpec`
domain objects.
"""

from __future__ import annotations

import copy
import csv
import json
from pathlib import Path
from typing import Any, Optional

from dwu_models.domain import (
    AirframeSpec,
    FairingStationSpec,
    FuselageComponentSpec,
    FuselageStationSpec,
    PodComponentSpec,
    SymmetryPlane,
    TransformSpec,
    VariantGeometrySpec,
    VSPAeroReferenceSpec,
    WingComponentSpec,
    WingSectionSpec,
    XSecShapeType,
)
from dwu_models.errors import SchemaError


def _deep_merge(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    """Recursively merge `override` onto a deep copy of `base`."""
    merged = copy.deepcopy(base)
    for key, val in override.items():
        if isinstance(val, dict) and isinstance(merged.get(key), dict):
            merged[key] = _deep_merge(merged[key], val)
        else:
            merged[key] = copy.deepcopy(val)
    return merged


def _parse_float(raw: Any, *, path: Path, field: str) -> float:
    try:
        return float(raw)
    except (TypeError, ValueError) as exc:
        raise SchemaError(f"Expected numeric value, got {raw!r}", path=path, field=field) from exc


def _parse_shape_type(raw: Any, *, path: Path, field: str) -> XSecShapeType:
    if isinstance(raw, XSecShapeType):
        return raw
    try:
        return XSecShapeType(str(raw).strip())
    except ValueError as exc:
        allowed = ", ".join(s.value for s in XSecShapeType)
        raise SchemaError(
            f"Unsupported shape_type {raw!r} (allowed: {allowed})", path=path, field=field
        ) from exc


def _parse_symmetry(raw: Any, *, path: Path, field: str) -> SymmetryPlane:
    try:
        return SymmetryPlane(str(raw).strip().upper())
    except ValueError as exc:
        allowed = ", ".join(s.value for s in SymmetryPlane)
        raise SchemaError(
            f"Unsupported symmetry {raw!r} (allowed: {allowed})", path=path, field=field
        ) from exc


def _parse_transform(data: Optional[dict[str, Any]], *, path: Path, field: str) -> TransformSpec:
    if not data:
        return TransformSpec()
    return TransformSpec(
        x_m=_parse_float(data.get("x_m", 0.0), path=path, field=f"{field}.x_m"),
        y_m=_parse_float(data.get("y_m", 0.0), path=path, field=f"{field}.y_m"),
        z_m=_parse_float(data.get("z_m", 0.0), path=path, field=f"{field}.z_m"),
        x_rot_deg=_parse_float(data.get("x_rot_deg", 0.0), path=path, field=f"{field}.x_rot_deg"),
        y_rot_deg=_parse_float(data.get("y_rot_deg", 0.0), path=path, field=f"{field}.y_rot_deg"),
        z_rot_deg=_parse_float(data.get("z_rot_deg", 0.0), path=path, field=f"{field}.z_rot_deg"),
    )


class ConfigLoader:
    """Loads and normalizes all airframe specifications under `<root>/config`."""

    REQUIRED_FUSE_CSV_COLS = (
        "station_id",
        "x_loc_m",
        "full_width_m",
        "full_height_m",
        "z_center_offset_m",
        "shape_type",
        "super_m",
    )
    REQUIRED_FAIRING_CSV_COLS = (
        "station_id",
        "x_loc_m",
        "full_width_m",
        "height_above_crown_m",
        "full_super_height_m",
        "crown_z_m",
        "blend_angle_deg",
        "crown_radius_factor",
        "super_m",
    )

    def __init__(self, root: Path | str) -> None:
        self.root = Path(root).resolve()
        self.config_dir = self.root / "config"

    def discover_spec_paths(self) -> list[Path]:
        """Return sorted `config/*/spec.json` paths."""
        if not self.config_dir.is_dir():
            raise SchemaError("Config directory does not exist", path=self.config_dir)
        return sorted(self.config_dir.glob("*/spec.json"))

    def load_all(self) -> dict[str, AirframeSpec]:
        """Load every discovered airframe specification keyed by `airframe_id`."""
        specs: dict[str, AirframeSpec] = {}
        for spec_path in self.discover_spec_paths():
            spec = self.load_airframe(spec_path)
            if spec.airframe_id in specs:
                raise SchemaError(
                    f"Duplicate airframe id {spec.airframe_id!r}", path=spec_path, field="id"
                )
            specs[spec.airframe_id] = spec
        return specs

    def load_by_id(self, airframe_id: str) -> AirframeSpec:
        """Load a single airframe by its directory/spec id."""
        spec_path = self.config_dir / airframe_id / "spec.json"
        if not spec_path.exists():
            all_specs = self.load_all()
            if airframe_id in all_specs:
                return all_specs[airframe_id]
            raise SchemaError(
                f"Airframe {airframe_id!r} not found under {self.config_dir}", path=spec_path
            )
        return self.load_airframe(spec_path)

    def load_airframe(self, spec_path: Path) -> AirframeSpec:
        """Load and resolve a single `spec.json` and its companion CSV station files."""
        try:
            raw = json.loads(spec_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise SchemaError(f"Invalid JSON: {exc}", path=spec_path) from exc

        for req in ("id", "name", "tank_architecture", "published_macro_dims"):
            if req not in raw:
                raise SchemaError(f"Missing required field {req!r}", path=spec_path, field=req)

        airframe_dir = spec_path.parent
        fuse_csv_path = airframe_dir / "fuselage_xsec.csv"
        fairing_csv_path = airframe_dir / "fairing_xsec.csv"

        fuse_csv_stations = (
            self._load_fuselage_csv(fuse_csv_path) if fuse_csv_path.exists() else ()
        )
        fairing_csv_stations = (
            self._load_fairing_csv(fairing_csv_path) if fairing_csv_path.exists() else ()
        )

        variants = self._resolve_variants(raw, spec_path=spec_path, airframe_dir=airframe_dir)

        known_keys = {
            "id",
            "name",
            "baseline_vsp3",
            "lng_vsp3",
            "baseline_script",
            "lng_script",
            "tank_architecture",
            "published_macro_dims",
            "vspaero_conditions",
            "geometry",
            "variants",
        }
        extra = {k: v for k, v in raw.items() if k not in known_keys}

        return AirframeSpec(
            airframe_id=str(raw["id"]),
            name=str(raw["name"]),
            tank_architecture=str(raw["tank_architecture"]),
            config_dir=airframe_dir,
            published_macro_dims=dict(raw["published_macro_dims"]),
            vspaero_conditions=dict(raw.get("vspaero_conditions", {})),
            variants=variants,
            fuselage_csv_stations=fuse_csv_stations,
            fairing_csv_stations=fairing_csv_stations,
            extra_metadata=extra,
        )

    def _load_fuselage_csv(self, csv_path: Path) -> tuple[FuselageStationSpec, ...]:
        with csv_path.open(newline="", encoding="utf-8") as handle:
            reader = csv.DictReader(handle)
            if reader.fieldnames is None:
                raise SchemaError("Empty fuselage CSV", path=csv_path)
            missing = [c for c in self.REQUIRED_FUSE_CSV_COLS if c not in reader.fieldnames]
            if missing:
                raise SchemaError(
                    f"Missing CSV columns: {', '.join(missing)}", path=csv_path
                )
            stations: list[FuselageStationSpec] = []
            for idx, row in enumerate(reader, start=2):
                stations.append(
                    FuselageStationSpec(
                        station_id=row["station_id"].strip(),
                        x_loc_m=_parse_float(row["x_loc_m"], path=csv_path, field=f"row {idx}.x_loc_m"),
                        full_width_m=_parse_float(
                            row["full_width_m"], path=csv_path, field=f"row {idx}.full_width_m"
                        ),
                        full_height_m=_parse_float(
                            row["full_height_m"], path=csv_path, field=f"row {idx}.full_height_m"
                        ),
                        z_center_offset_m=_parse_float(
                            row["z_center_offset_m"],
                            path=csv_path,
                            field=f"row {idx}.z_center_offset_m",
                        ),
                        z_offset_mode="length_normalized",
                        shape_type=_parse_shape_type(
                            row["shape_type"], path=csv_path, field=f"row {idx}.shape_type"
                        ),
                        super_m=_parse_float(row["super_m"], path=csv_path, field=f"row {idx}.super_m"),
                        top_tan_deg=(
                            _parse_float(row["top_tan_deg"], path=csv_path, field=f"row {idx}.top_tan_deg")
                            if row.get("top_tan_deg", "").strip()
                            else None
                        ),
                        bot_tan_deg=(
                            _parse_float(row["bot_tan_deg"], path=csv_path, field=f"row {idx}.bot_tan_deg")
                            if row.get("bot_tan_deg", "").strip()
                            else None
                        ),
                        source_type=row.get("source_type", "conceptual_parametric").strip(),
                        notes=row.get("notes", "").strip(),
                    )
                )
        return tuple(stations)

    def _load_fairing_csv(self, csv_path: Path) -> tuple[FairingStationSpec, ...]:
        with csv_path.open(newline="", encoding="utf-8") as handle:
            reader = csv.DictReader(handle)
            if reader.fieldnames is None:
                raise SchemaError("Empty fairing CSV", path=csv_path)
            missing = [c for c in self.REQUIRED_FAIRING_CSV_COLS if c not in reader.fieldnames]
            if missing:
                raise SchemaError(
                    f"Missing CSV columns: {', '.join(missing)}", path=csv_path
                )
            stations: list[FairingStationSpec] = []
            for idx, row in enumerate(reader, start=2):
                stations.append(
                    FairingStationSpec(
                        station_id=row["station_id"].strip(),
                        x_loc_m=_parse_float(row["x_loc_m"], path=csv_path, field=f"row {idx}.x_loc_m"),
                        full_width_m=_parse_float(
                            row["full_width_m"], path=csv_path, field=f"row {idx}.full_width_m"
                        ),
                        height_above_crown_m=_parse_float(
                            row["height_above_crown_m"],
                            path=csv_path,
                            field=f"row {idx}.height_above_crown_m",
                        ),
                        full_super_height_m=_parse_float(
                            row["full_super_height_m"],
                            path=csv_path,
                            field=f"row {idx}.full_super_height_m",
                        ),
                        crown_z_m=_parse_float(
                            row["crown_z_m"], path=csv_path, field=f"row {idx}.crown_z_m"
                        ),
                        blend_angle_deg=_parse_float(
                            row["blend_angle_deg"],
                            path=csv_path,
                            field=f"row {idx}.blend_angle_deg",
                        ),
                        crown_radius_factor=_parse_float(
                            row["crown_radius_factor"],
                            path=csv_path,
                            field=f"row {idx}.crown_radius_factor",
                        ),
                        super_m=_parse_float(row["super_m"], path=csv_path, field=f"row {idx}.super_m"),
                        source_type=row.get("source_type", "conceptual_parametric").strip(),
                        notes=row.get("notes", "").strip(),
                    )
                )
        return tuple(stations)

    def _resolve_variants(
        self,
        raw: dict[str, Any],
        *,
        spec_path: Path,
        airframe_dir: Path,
    ) -> dict[str, VariantGeometrySpec]:
        base_geom = raw.get("geometry", {})
        variants_raw = raw.get("variants")
        if not isinstance(variants_raw, dict) or not variants_raw:
            raise SchemaError(
                "Missing non-empty 'variants' definition", path=spec_path, field="variants"
            )

        resolved: dict[str, VariantGeometrySpec] = {}
        for variant_id, var_cfg in variants_raw.items():
            if not isinstance(var_cfg, dict):
                raise SchemaError(
                    f"Variant {variant_id!r} must be an object",
                    path=spec_path,
                    field=f"variants.{variant_id}",
                )
            merged_geom = _deep_merge(base_geom, var_cfg.get("geometry_overrides", {}))
            if "geometry" in var_cfg:
                merged_geom = _deep_merge(merged_geom, var_cfg["geometry"])

            model_prefix = str(var_cfg.get("model_prefix", "")).strip()
            if not model_prefix:
                raise SchemaError(
                    "Missing 'model_prefix'",
                    path=spec_path,
                    field=f"variants.{variant_id}.model_prefix",
                )

            vsp3_rel = var_cfg.get("vsp3_path", f"models/{model_prefix}.vsp3")
            script_rel = var_cfg.get("vspscript_path")
            if not script_rel:
                raise SchemaError(
                    "Missing 'vspscript_path'",
                    path=spec_path,
                    field=f"variants.{variant_id}.vspscript_path",
                )
            py_rel = var_cfg.get("python_script_path")

            fuselages = self._parse_fuselages(
                merged_geom.get("fuselages", {}),
                spec_path=spec_path,
                airframe_dir=airframe_dir,
                field=f"variants.{variant_id}.fuselages",
            )
            wings = self._parse_wings(
                merged_geom.get("wings", {}),
                spec_path=spec_path,
                field=f"variants.{variant_id}.wings",
            )
            pods = self._parse_pods(
                merged_geom.get("pods", {}),
                spec_path=spec_path,
                field=f"variants.{variant_id}.pods",
            )

            vspaero_raw = _deep_merge(
                raw.get("vspaero_conditions", {}), var_cfg.get("vspaero", {})
            )
            aoa_list = vspaero_raw.get("aoa_deg")
            default_alpha_start = float(aoa_list[0]) if aoa_list else -2.0
            default_alpha_end = float(aoa_list[-1]) if aoa_list else 10.0
            default_alpha_npts = len(aoa_list) if aoa_list else 7
            vspaero = VSPAeroReferenceSpec(
                mach=float(vspaero_raw.get("mach", 0.80)),
                altitude_m=float(vspaero_raw.get("altitude_m", 11278.0)),
                vinf_m_s=float(vspaero_raw.get("vinf_m_s", 236.1)),
                alpha_start_deg=float(vspaero_raw.get("alpha_start_deg", default_alpha_start)),
                alpha_end_deg=float(vspaero_raw.get("alpha_end_deg", default_alpha_end)),
                alpha_npts=int(vspaero_raw.get("alpha_npts", default_alpha_npts)),
                sref_m2=float(vspaero_raw.get("sref_m2", 0.0)),
                bref_m=float(vspaero_raw.get("bref_m", 0.0)),
                cref_m=float(vspaero_raw.get("cref_m", 0.0)),
                xcg_m=float(vspaero_raw.get("xcg_m", 0.0)),
                re_cref=float(vspaero_raw.get("re_cref", 0.0)),
                wake_iters=int(vspaero_raw.get("wake_iters", 3)),
            )

            resolved[variant_id] = VariantGeometrySpec(
                variant_id=variant_id,
                model_prefix=model_prefix,
                vsp3_path=self.root / vsp3_rel,
                vspscript_path=self.root / script_rel,
                python_script_path=(self.root / py_rel) if py_rel else None,
                fuselages=fuselages,
                wings=wings,
                pods=pods,
                vspaero=vspaero,
            )

        return resolved

    def _parse_fuselages(
        self,
        raw_map: dict[str, Any],
        *,
        spec_path: Path,
        airframe_dir: Path,
        field: str,
    ) -> tuple[FuselageComponentSpec, ...]:
        items: list[FuselageComponentSpec] = []
        for comp_key, cfg in raw_map.items():
            if cfg is None or cfg.get("enabled", True) is False:
                continue
            comp_field = f"{field}.{comp_key}"
            length_m = _parse_float(cfg["length_m"], path=spec_path, field=f"{comp_field}.length_m")
            stations = self._resolve_stations(cfg, spec_path=spec_path, airframe_dir=airframe_dir, field=comp_field)
            items.append(
                FuselageComponentSpec(
                    name=str(cfg["name"]),
                    length_m=length_m,
                    stations=stations,
                    parent_component=cfg.get("parent"),
                    transform=_parse_transform(
                        cfg.get("transform"), path=spec_path, field=f"{comp_field}.transform"
                    ),
                    tess_u=int(cfg.get("tess_u", 32)),
                    tess_w=int(cfg.get("tess_w", 28)),
                    role=str(cfg.get("role", "fuselage")),  # type: ignore[arg-type]
                )
            )
        return tuple(items)

    def _resolve_stations(
        self,
        cfg: dict[str, Any],
        *,
        spec_path: Path,
        airframe_dir: Path,
        field: str,
    ) -> tuple[FuselageStationSpec, ...]:
        stations: list[FuselageStationSpec] = []
        if "stations_csv" in cfg and cfg["stations_csv"]:
            csv_path = airframe_dir / str(cfg["stations_csv"])
            if not csv_path.exists():
                raise SchemaError(
                    f"Referenced stations_csv not found: {csv_path}",
                    path=spec_path,
                    field=f"{field}.stations_csv",
                )
            stations = list(self._load_fuselage_csv(csv_path))
        elif "stations" in cfg:
            for idx, st in enumerate(cfg["stations"]):
                st_field = f"{field}.stations[{idx}]"
                stations.append(
                    FuselageStationSpec(
                        station_id=str(st.get("station_id", f"XSec_{idx}")),
                        x_loc_m=_parse_float(st["x_loc_m"], path=spec_path, field=f"{st_field}.x_loc_m"),
                        full_width_m=_parse_float(
                            st["full_width_m"], path=spec_path, field=f"{st_field}.full_width_m"
                        ),
                        full_height_m=_parse_float(
                            st["full_height_m"], path=spec_path, field=f"{st_field}.full_height_m"
                        ),
                        z_center_offset_m=_parse_float(
                            st.get("z_center_offset_m", 0.0),
                            path=spec_path,
                            field=f"{st_field}.z_center_offset_m",
                        ),
                        z_offset_mode=st.get("z_offset_mode", "length_normalized"),
                        shape_type=_parse_shape_type(
                            st.get("shape_type", "SuperEllipse"),
                            path=spec_path,
                            field=f"{st_field}.shape_type",
                        ),
                        super_m=_parse_float(
                            st.get("super_m", 2.0), path=spec_path, field=f"{st_field}.super_m"
                        ),
                        super_n=(
                            _parse_float(st["super_n"], path=spec_path, field=f"{st_field}.super_n")
                            if "super_n" in st and st["super_n"] is not None
                            else None
                        ),
                    )
                )
        else:
            raise SchemaError(
                "Fuselage component requires either 'stations_csv' or 'stations'",
                path=spec_path,
                field=field,
            )

        overrides = cfg.get("station_overrides", {})
        if overrides:
            by_id = {st.station_id: idx for idx, st in enumerate(stations)}
            for st_id, patch in overrides.items():
                if st_id not in by_id:
                    raise SchemaError(
                        f"station_overrides references unknown station_id {st_id!r}",
                        path=spec_path,
                        field=f"{field}.station_overrides.{st_id}",
                    )
                idx = by_id[st_id]
                orig = stations[idx]
                stations[idx] = FuselageStationSpec(
                    station_id=orig.station_id,
                    x_loc_m=float(patch.get("x_loc_m", orig.x_loc_m)),
                    full_width_m=float(patch.get("full_width_m", orig.full_width_m)),
                    full_height_m=float(patch.get("full_height_m", orig.full_height_m)),
                    z_center_offset_m=float(patch.get("z_center_offset_m", orig.z_center_offset_m)),
                    z_offset_mode=patch.get("z_offset_mode", orig.z_offset_mode),
                    shape_type=_parse_shape_type(
                        patch.get("shape_type", orig.shape_type),
                        path=spec_path,
                        field=f"{field}.station_overrides.{st_id}.shape_type",
                    ),
                    super_m=float(patch.get("super_m", orig.super_m)),
                    super_n=patch.get("super_n", orig.super_n),
                    top_tan_deg=orig.top_tan_deg,
                    bot_tan_deg=orig.bot_tan_deg,
                    source_type=orig.source_type,
                    notes=orig.notes,
                )

        return tuple(stations)

    def _parse_wings(
        self,
        raw_map: dict[str, Any],
        *,
        spec_path: Path,
        field: str,
    ) -> tuple[WingComponentSpec, ...]:
        items: list[WingComponentSpec] = []
        for comp_key, cfg in raw_map.items():
            if cfg is None or cfg.get("enabled", True) is False:
                continue
            comp_field = f"{field}.{comp_key}"
            base_sections = list(cfg.get("sections", []))
            extra_sections = list(cfg.get("extra_sections", []))
            all_raw_sections = base_sections + extra_sections
            if not all_raw_sections:
                raise SchemaError("Wing requires at least one section", path=spec_path, field=comp_field)

            sections: list[WingSectionSpec] = []
            for idx, sec in enumerate(all_raw_sections):
                sec_field = f"{comp_field}.sections[{idx}]"
                sections.append(
                    WingSectionSpec(
                        span_m=_parse_float(sec["span_m"], path=spec_path, field=f"{sec_field}.span_m"),
                        root_chord_m=_parse_float(
                            sec["root_chord_m"], path=spec_path, field=f"{sec_field}.root_chord_m"
                        ),
                        tip_chord_m=_parse_float(
                            sec["tip_chord_m"], path=spec_path, field=f"{sec_field}.tip_chord_m"
                        ),
                        sweep_deg=_parse_float(
                            sec["sweep_deg"], path=spec_path, field=f"{sec_field}.sweep_deg"
                        ),
                        sweep_location=_parse_float(
                            sec.get("sweep_location", 0.0),
                            path=spec_path,
                            field=f"{sec_field}.sweep_location",
                        ),
                        dihedral_deg=_parse_float(
                            sec.get("dihedral_deg", 0.0),
                            path=spec_path,
                            field=f"{sec_field}.dihedral_deg",
                        ),
                        twist_deg=_parse_float(
                            sec.get("twist_deg", 0.0), path=spec_path, field=f"{sec_field}.twist_deg"
                        ),
                        root_camber=(
                            _parse_float(sec["root_camber"], path=spec_path, field=f"{sec_field}.root_camber")
                            if sec.get("root_camber") is not None
                            else None
                        ),
                        root_thick_chord=(
                            _parse_float(
                                sec["root_thick_chord"],
                                path=spec_path,
                                field=f"{sec_field}.root_thick_chord",
                            )
                            if sec.get("root_thick_chord") is not None
                            else None
                        ),
                        tip_camber=(
                            _parse_float(sec["tip_camber"], path=spec_path, field=f"{sec_field}.tip_camber")
                            if sec.get("tip_camber") is not None
                            else None
                        ),
                        tip_thick_chord=(
                            _parse_float(
                                sec["tip_thick_chord"],
                                path=spec_path,
                                field=f"{sec_field}.tip_thick_chord",
                            )
                            if sec.get("tip_thick_chord") is not None
                            else None
                        ),
                    )
                )

            items.append(
                WingComponentSpec(
                    name=str(cfg["name"]),
                    sections=tuple(sections),
                    parent_component=cfg.get("parent"),
                    transform=_parse_transform(
                        cfg.get("transform"), path=spec_path, field=f"{comp_field}.transform"
                    ),
                    symmetry=_parse_symmetry(
                        cfg.get("symmetry", "XZ"), path=spec_path, field=f"{comp_field}.symmetry"
                    ),
                    role=str(cfg.get("role", "main_wing")),  # type: ignore[arg-type]
                )
            )
        return tuple(items)

    def _parse_pods(
        self,
        raw_map: dict[str, Any],
        *,
        spec_path: Path,
        field: str,
    ) -> tuple[PodComponentSpec, ...]:
        items: list[PodComponentSpec] = []
        for comp_key, cfg in raw_map.items():
            if cfg is None or cfg.get("enabled", True) is False:
                continue
            comp_field = f"{field}.{comp_key}"
            length_m = _parse_float(cfg["length_m"], path=spec_path, field=f"{comp_field}.length_m")
            diameter_m = _parse_float(
                cfg["diameter_m"], path=spec_path, field=f"{comp_field}.diameter_m"
            )
            fine_ratio = (
                _parse_float(cfg["fine_ratio"], path=spec_path, field=f"{comp_field}.fine_ratio")
                if cfg.get("fine_ratio") is not None
                else length_m / (diameter_m / 2.0)
            )
            items.append(
                PodComponentSpec(
                    name=str(cfg["name"]),
                    length_m=length_m,
                    diameter_m=diameter_m,
                    fine_ratio=fine_ratio,
                    parent_component=cfg.get("parent"),
                    transform=_parse_transform(
                        cfg.get("transform"), path=spec_path, field=f"{comp_field}.transform"
                    ),
                    symmetry=_parse_symmetry(
                        cfg.get("symmetry", "NONE"), path=spec_path, field=f"{comp_field}.symmetry"
                    ),
                    role=str(cfg.get("role", "nacelle")),  # type: ignore[arg-type]
                )
            )
        return tuple(items)
