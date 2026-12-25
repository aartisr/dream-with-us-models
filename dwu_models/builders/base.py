"""
Builder + Adapter pattern for generic OpenVSP model construction.

`AircraftModelBuilder` traverses a declarative `VariantGeometrySpec` component
graph (topologically ordered so parents always precede children) and delegates
every geometry operation to an injected `VSPBackend`.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from dwu_models.domain import (
    AirframeSpec,
    FuselageComponentSpec,
    PodComponentSpec,
    SymmetryPlane,
    TransformSpec,
    VariantGeometrySpec,
    VSPAeroReferenceSpec,
    WingComponentSpec,
)
from dwu_models.errors import GeometryBuildError


class VSPBackend(Protocol):
    """Adapter interface abstracting OpenVSP execution (Python API vs AngelScript emitter)."""

    def begin_model(self, title: str) -> None:
        ...

    def add_fuselage(
        self, spec: FuselageComponentSpec, *, parent_handle: str
    ) -> str:
        ...

    def add_wing(
        self, spec: WingComponentSpec, *, parent_handle: str
    ) -> str:
        ...

    def add_pod(
        self, spec: PodComponentSpec, *, parent_handle: str
    ) -> str:
        ...

    def finalize_model(
        self,
        out_vsp3_rel: str,
        *,
        main_wing_handle: str | None = None,
        hstab_handle: str | None = None,
        vstab_handle: str | None = None,
    ) -> None:
        ...

    def run_vspaero(
        self,
        ref: VSPAeroReferenceSpec,
        *,
        out_polar_csv_rel: str,
    ) -> None:
        ...


@dataclass(frozen=True)
class BuildArtifactResult:
    """Summary returned by `AircraftModelBuilder.build()`."""

    airframe_id: str
    variant_id: str
    out_vsp3: Path
    component_handles: dict[str, str]


class AircraftModelBuilder:
    """Generic config-driven OpenVSP builder using topological component scheduling."""

    def __init__(self, backend: VSPBackend, *, root: Path | str) -> None:
        self.backend = backend
        self.root = Path(root).resolve()

    def build(
        self,
        airframe: AirframeSpec,
        variant_id: str,
        *,
        run_vspaero: bool = False,
    ) -> BuildArtifactResult:
        if variant_id not in airframe.variants:
            raise GeometryBuildError(
                f"Unknown variant {variant_id!r} for airframe {airframe.airframe_id!r}"
            )
        variant = airframe.variants[variant_id]
        return self.build_variant(airframe, variant, run_vspaero=run_vspaero)

    def build_variant(
        self,
        airframe: AirframeSpec,
        variant: VariantGeometrySpec,
        *,
        run_vspaero: bool = False,
    ) -> BuildArtifactResult:
        self.backend.begin_model(
            f"{airframe.name} [{variant.variant_id}] ({variant.model_prefix})"
        )

        handles: dict[str, str] = {}
        role_handles: dict[str, str] = {}

        # Index all components by name for topological parent-before-child ordering
        nodes: list[tuple[str, str | None, object]] = []
        for f in variant.fuselages:
            nodes.append((f.name, f.parent_component, f))
        for w in variant.wings:
            nodes.append((w.name, w.parent_component, w))
        for p in variant.pods:
            nodes.append((p.name, p.parent_component, p))

        pending = list(nodes)
        while pending:
            progressed = False
            next_pending: list[tuple[str, str | None, object]] = []
            for name, parent_name, spec in pending:
                if name in handles:
                    raise GeometryBuildError(f"Duplicate component name {name!r}")
                if parent_name and parent_name not in handles:
                    next_pending.append((name, parent_name, spec))
                    continue

                parent_handle = handles[parent_name] if parent_name else ""
                if isinstance(spec, FuselageComponentSpec):
                    handle = self.backend.add_fuselage(spec, parent_handle=parent_handle)
                elif isinstance(spec, WingComponentSpec):
                    handle = self.backend.add_wing(spec, parent_handle=parent_handle)
                    if spec.role in ("main_wing", "hstab", "vstab"):
                        role_handles[spec.role] = handle
                elif isinstance(spec, PodComponentSpec):
                    handle = self.backend.add_pod(spec, parent_handle=parent_handle)
                else:
                    raise GeometryBuildError(f"Unsupported component type: {type(spec)!r}")

                handles[name] = handle
                progressed = True

            if not progressed:
                unresolved = ", ".join(f"{n} (parent={p})" for n, p, _ in next_pending)
                raise GeometryBuildError(
                    f"Cyclic or missing parent component reference(s): {unresolved}"
                )
            pending = next_pending

        try:
            out_rel = variant.vsp3_path.relative_to(self.root).as_posix()
        except ValueError:
            out_rel = str(variant.vsp3_path)

        self.backend.finalize_model(
            out_rel,
            main_wing_handle=role_handles.get("main_wing"),
            hstab_handle=role_handles.get("hstab"),
            vstab_handle=role_handles.get("vstab"),
        )

        if run_vspaero:
            polar_rel = f"models/{variant.model_prefix}_VSPAERO_Polar.csv"
            self.backend.run_vspaero(variant.vspaero, out_polar_csv_rel=polar_rel)

        return BuildArtifactResult(
            airframe_id=airframe.airframe_id,
            variant_id=variant.variant_id,
            out_vsp3=variant.vsp3_path,
            component_handles=handles,
        )


def apply_transform_values(transform: TransformSpec) -> list[tuple[str, str, float]]:
    """Return non-zero (and explicit X/Z) XForm parameters for consistent OpenVSP emission."""
    parms: list[tuple[str, str, float]] = [
        ("X_Rel_Location", "XForm", transform.x_m),
    ]
    if abs(transform.y_m) > 1e-9:
        parms.append(("Y_Rel_Location", "XForm", transform.y_m))
    parms.append(("Z_Rel_Location", "XForm", transform.z_m))
    if abs(transform.x_rot_deg) > 1e-9:
        parms.append(("X_Rel_Rotation", "XForm", transform.x_rot_deg))
    if abs(transform.y_rot_deg) > 1e-9:
        parms.append(("Y_Rel_Rotation", "XForm", transform.y_rot_deg))
    if abs(transform.z_rot_deg) > 1e-9:
        parms.append(("Z_Rel_Rotation", "XForm", transform.z_rot_deg))
    return parms


def symmetry_flag_name(sym: SymmetryPlane) -> str:
    return "SYM_XZ" if sym == SymmetryPlane.XZ else "SYM_NONE"
