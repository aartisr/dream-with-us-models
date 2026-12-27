"""Immutable domain models for airframe specifications, OpenVSP geometry trees, and aero outputs."""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any, Literal, Optional


class XSecShapeType(str, Enum):
    """Supported OpenVSP cross-section shape primitives."""

    POINT = "Point"
    ELLIPSE = "Ellipse"
    SUPER_ELLIPSE = "SuperEllipse"


class SymmetryPlane(str, Enum):
    """OpenVSP planar symmetry modes."""

    NONE = "NONE"
    XZ = "XZ"


class ValidationSeverity(str, Enum):
    """Severity level for validation findings."""

    ERROR = "error"
    WARNING = "warning"


@dataclass(frozen=True)
class TransformSpec:
    """Relative transform applied to an OpenVSP geometry component."""

    x_m: float = 0.0
    y_m: float = 0.0
    z_m: float = 0.0
    x_rot_deg: float = 0.0
    y_rot_deg: float = 0.0
    z_rot_deg: float = 0.0


@dataclass(frozen=True)
class FuselageStationSpec:
    """Single cross-section station along a fuselage or dorsal fairing."""

    station_id: str
    x_loc_m: float
    full_width_m: float
    full_height_m: float
    z_center_offset_m: float = 0.0
    z_offset_mode: Literal["length_normalized", "direct_fraction"] = "length_normalized"
    shape_type: XSecShapeType = XSecShapeType.SUPER_ELLIPSE
    super_m: float = 2.0
    super_n: Optional[float] = None
    top_tan_deg: Optional[float] = None
    bot_tan_deg: Optional[float] = None
    source_type: str = "conceptual_parametric"
    notes: str = ""

    @property
    def resolved_super_n(self) -> float:
        return self.super_n if self.super_n is not None else self.super_m


@dataclass(frozen=True)
class FairingStationSpec:
    """Dorsal fairing cross-section storing explicit crown-relative and full super-height."""

    station_id: str
    x_loc_m: float
    full_width_m: float
    height_above_crown_m: float
    full_super_height_m: float
    crown_z_m: float
    blend_angle_deg: float
    crown_radius_factor: float
    super_m: float
    source_type: str = "conceptual_parametric"
    notes: str = ""


@dataclass(frozen=True)
class FuselageComponentSpec:
    """Generic FUSELAGE geometry component (main fuselage or dorsal fairing)."""

    name: str
    length_m: float
    stations: tuple[FuselageStationSpec, ...]
    parent_component: Optional[str] = None
    transform: TransformSpec = field(default_factory=TransformSpec)
    tess_u: int = 32
    tess_w: int = 28
    role: Literal["fuselage", "fairing"] = "fuselage"


@dataclass(frozen=True)
class WingSectionSpec:
    """Trapezoidal panel section (XSec_1..XSec_N) of a lifting surface."""

    span_m: float
    root_chord_m: float
    tip_chord_m: float
    sweep_deg: float
    sweep_location: float = 0.0
    dihedral_deg: float = 0.0
    twist_deg: float = 0.0
    root_camber: Optional[float] = None
    root_thick_chord: Optional[float] = None
    tip_camber: Optional[float] = None
    tip_thick_chord: Optional[float] = None


@dataclass(frozen=True)
class WingComponentSpec:
    """Generic WING geometry component (main wing, horizontal tail, or vertical tail)."""

    name: str
    sections: tuple[WingSectionSpec, ...]
    parent_component: Optional[str] = None
    transform: TransformSpec = field(default_factory=TransformSpec)
    symmetry: SymmetryPlane = SymmetryPlane.XZ
    role: Literal["main_wing", "hstab", "vstab"] = "main_wing"


@dataclass(frozen=True)
class PodComponentSpec:
    """Generic POD geometry component (engine nacelles or cryogenic vessels)."""

    name: str
    length_m: float
    diameter_m: float
    fine_ratio: float
    parent_component: Optional[str] = None
    transform: TransformSpec = field(default_factory=TransformSpec)
    symmetry: SymmetryPlane = SymmetryPlane.NONE
    role: Literal["nacelle", "cryo_vessel"] = "nacelle"


@dataclass(frozen=True)
class VSPAeroReferenceSpec:
    """Reference parameters for VSPAERO sweep execution."""

    mach: float = 0.80
    altitude_m: float = 11278.0
    vinf_m_s: float = 236.1
    alpha_start_deg: float = -2.0
    alpha_end_deg: float = 10.0
    alpha_npts: int = 7
    sref_m2: float = 0.0
    bref_m: float = 0.0
    cref_m: float = 0.0
    xcg_m: float = 0.0
    re_cref: float = 0.0
    wake_iters: int = 3


@dataclass(frozen=True)
class VariantGeometrySpec:
    """Complete, resolved geometry tree and outputs for a single airframe variant."""

    variant_id: str
    model_prefix: str
    vsp3_path: Path
    vspscript_path: Path
    python_script_path: Optional[Path]
    fuselages: tuple[FuselageComponentSpec, ...]
    wings: tuple[WingComponentSpec, ...]
    pods: tuple[PodComponentSpec, ...]
    vspaero: VSPAeroReferenceSpec = field(default_factory=VSPAeroReferenceSpec)


@dataclass(frozen=True)
class AirframeSpec:
    """Top-level specification for one airframe family and all of its variants."""

    airframe_id: str
    name: str
    tank_architecture: str
    config_dir: Path
    published_macro_dims: dict[str, Any]
    vspaero_conditions: dict[str, Any]
    variants: dict[str, VariantGeometrySpec]
    fuselage_csv_stations: tuple[FuselageStationSpec, ...] = ()
    fairing_csv_stations: tuple[FairingStationSpec, ...] = ()
    extra_metadata: dict[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class ValidationIssue:
    """Single validation error or warning produced by a ValidationRule."""

    rule_id: str
    severity: ValidationSeverity
    airframe_id: str
    message: str
    variant_id: Optional[str] = None


@dataclass(frozen=True)
class ValidationReport:
    """Aggregated validation outcome across all loaded airframes."""

    issues: tuple[ValidationIssue, ...]

    @property
    def errors(self) -> tuple[ValidationIssue, ...]:
        return tuple(i for i in self.issues if i.severity == ValidationSeverity.ERROR)

    @property
    def warnings(self) -> tuple[ValidationIssue, ...]:
        return tuple(i for i in self.issues if i.severity == ValidationSeverity.WARNING)

    @property
    def passed(self) -> bool:
        return len(self.errors) == 0


@dataclass(frozen=True)
class CompGeomEntry:
    name: str
    theo_area_m2: float
    wet_area_m2: float
    theo_vol_m3: float
    wet_vol_m3: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "theo_area_m2": self.theo_area_m2,
            "wet_area_m2": self.wet_area_m2,
            "theo_vol_m3": self.theo_vol_m3,
            "wet_vol_m3": self.wet_vol_m3,
        }


@dataclass(frozen=True)
class CompGeomResult:
    totals: CompGeomEntry
    components: tuple[CompGeomEntry, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "totals": self.totals.to_dict(),
            "components": [c.to_dict() for c in self.components],
        }


@dataclass(frozen=True)
class ParasiteComponent:
    name: str
    s_wet_m2: float
    ff: float
    re: float
    cf: float
    q: float
    f_m2: float
    cd0: float
    pct_total: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "s_wet_m2": self.s_wet_m2,
            "ff": self.ff,
            "re": self.re,
            "cf": self.cf,
            "q": self.q,
            "f_m2": self.f_m2,
            "cd0": self.cd0,
            "pct_total": self.pct_total,
        }


@dataclass(frozen=True)
class ParasiteDragResult:
    conditions: dict[str, float]
    totals: dict[str, float]
    components: tuple[ParasiteComponent, ...]

    def to_dict(self) -> dict[str, Any]:
        return {
            "conditions": dict(self.conditions),
            "totals": dict(self.totals),
            "components": [c.to_dict() for c in self.components],
        }


@dataclass(frozen=True)
class PolarPoint:
    aoa_deg: float
    mach: float
    cl_tot: float
    cd_o: float
    cd_i: float
    cd_tot: float
    l_over_d: float
    cl_w: float
    cd_w: float
    lod_w: float
    e: float
    cm_y: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "aoa_deg": self.aoa_deg,
            "mach": self.mach,
            "cl_tot": self.cl_tot,
            "cd_o": self.cd_o,
            "cd_i": self.cd_i,
            "cd_tot": self.cd_tot,
            "l_over_d": self.l_over_d,
            "cl_w": self.cl_w,
            "cd_w": self.cd_w,
            "lod_w": self.lod_w,
            "e": self.e,
            "cm_y": self.cm_y,
        }
