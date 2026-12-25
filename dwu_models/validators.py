"""
Specification / Rule-Chain pattern for validating airframe specifications.

Each `ValidationRule` is self-contained, stateless, and returns `ValidationIssue`
instances so new domain constraints can be added without modifying existing rules.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Protocol

from dwu_models.domain import (
    AirframeSpec,
    SymmetryPlane,
    ValidationIssue,
    ValidationReport,
    ValidationSeverity,
)


class ValidationRule(Protocol):
    """Contract for composable specification validation rules."""

    rule_id: str

    def evaluate(self, spec: AirframeSpec, *, root: Path) -> list[ValidationIssue]:
        ...


class AdgIvBoundsRule:
    """Verify FAA AC 150/5300-13B ADG IV wingspan (< 52.12 m) and tail height (< 18.29 m)."""

    rule_id = "adg_iv_bounds"

    def evaluate(self, spec: AirframeSpec, *, root: Path) -> list[ValidationIssue]:
        issues: list[ValidationIssue] = []
        dims = spec.published_macro_dims
        span_lim = float(dims.get("wingspan_adg_iv_limit_m", 52.12))
        span = dims.get("wingspan_clean_m") or dims.get("wingspan_with_winglets_m")
        if span is not None and float(span) >= span_lim:
            issues.append(
                ValidationIssue(
                    rule_id=self.rule_id,
                    severity=ValidationSeverity.ERROR,
                    airframe_id=spec.airframe_id,
                    message=f"Published span {span} m >= ADG IV limit {span_lim} m",
                )
            )

        tail_lim = float(dims.get("tail_height_adg_iv_limit_m", 18.29))
        if "tail_height_m" in dims and float(dims["tail_height_m"]) >= tail_lim:
            issues.append(
                ValidationIssue(
                    rule_id=self.rule_id,
                    severity=ValidationSeverity.ERROR,
                    airframe_id=spec.airframe_id,
                    message=f"Tail height {dims['tail_height_m']} m >= ADG IV limit {tail_lim} m",
                )
            )

        # Also check projected wingspan computed directly from declared main-wing sections
        for variant_id, variant in spec.variants.items():
            for wing in variant.wings:
                if wing.role != "main_wing":
                    continue
                proj_half = sum(
                    sec.span_m * math.cos(math.radians(sec.dihedral_deg))
                    for sec in wing.sections
                )
                proj_total = proj_half * (2.0 if wing.symmetry == SymmetryPlane.XZ else 1.0)
                if proj_total >= span_lim:
                    issues.append(
                        ValidationIssue(
                            rule_id=self.rule_id,
                            severity=ValidationSeverity.ERROR,
                            airframe_id=spec.airframe_id,
                            variant_id=variant_id,
                            message=(
                                f"Computed main wing projected span {proj_total:.2f} m "
                                f">= ADG IV limit {span_lim} m"
                            ),
                        )
                    )
        return issues


class StationMonotonicityRule:
    """Ensure fuselage and fairing stations have strictly increasing x_loc_m and positive dimensions."""

    rule_id = "station_monotonicity"

    def evaluate(self, spec: AirframeSpec, *, root: Path) -> list[ValidationIssue]:
        issues: list[ValidationIssue] = []

        if spec.fuselage_csv_stations:
            xs = [s.x_loc_m for s in spec.fuselage_csv_stations]
            if xs != sorted(xs) or len(xs) != len(set(xs)):
                issues.append(
                    ValidationIssue(
                        rule_id=self.rule_id,
                        severity=ValidationSeverity.ERROR,
                        airframe_id=spec.airframe_id,
                        message="fuselage_xsec.csv x_loc_m is not strictly increasing",
                    )
                )
            for s in spec.fuselage_csv_stations:
                if s.full_width_m <= 0 or s.full_height_m <= 0:
                    issues.append(
                        ValidationIssue(
                            rule_id=self.rule_id,
                            severity=ValidationSeverity.ERROR,
                            airframe_id=spec.airframe_id,
                            message=f"fuselage_xsec.csv non-positive dims at {s.station_id}",
                        )
                    )

        for variant_id, variant in spec.variants.items():
            for fuse in variant.fuselages:
                if fuse.length_m <= 0:
                    issues.append(
                        ValidationIssue(
                            rule_id=self.rule_id,
                            severity=ValidationSeverity.ERROR,
                            airframe_id=spec.airframe_id,
                            variant_id=variant_id,
                            message=f"{fuse.name}: non-positive length_m ({fuse.length_m})",
                        )
                    )
                xs = [s.x_loc_m for s in fuse.stations]
                if xs != sorted(xs) or len(xs) != len(set(xs)):
                    issues.append(
                        ValidationIssue(
                            rule_id=self.rule_id,
                            severity=ValidationSeverity.ERROR,
                            airframe_id=spec.airframe_id,
                            variant_id=variant_id,
                            message=f"{fuse.name}: station x_loc_m values are not strictly increasing",
                        )
                    )
                for s in fuse.stations:
                    if s.full_width_m <= 0 or s.full_height_m <= 0:
                        issues.append(
                            ValidationIssue(
                                rule_id=self.rule_id,
                                severity=ValidationSeverity.ERROR,
                                airframe_id=spec.airframe_id,
                                variant_id=variant_id,
                                message=f"{fuse.name}: non-positive dimensions at {s.station_id}",
                            )
                        )
                    if s.super_m < 1.0:
                        issues.append(
                            ValidationIssue(
                                rule_id=self.rule_id,
                                severity=ValidationSeverity.ERROR,
                                airframe_id=spec.airframe_id,
                                variant_id=variant_id,
                                message=f"{fuse.name}: super_m < 1.0 at {s.station_id}",
                            )
                        )
        return issues


class FairingConsistencyRule:
    """Verify fairing_xsec.csv height convention (full_super_height_m == 2 * height_above_crown_m)."""

    rule_id = "fairing_consistency"

    def evaluate(self, spec: AirframeSpec, *, root: Path) -> list[ValidationIssue]:
        issues: list[ValidationIssue] = []
        if not spec.fairing_csv_stations:
            return issues

        xs = [s.x_loc_m for s in spec.fairing_csv_stations]
        if xs != sorted(xs) or len(xs) != len(set(xs)):
            issues.append(
                ValidationIssue(
                    rule_id=self.rule_id,
                    severity=ValidationSeverity.ERROR,
                    airframe_id=spec.airframe_id,
                    message="fairing_xsec.csv x_loc_m is not strictly increasing",
                )
            )
        for s in spec.fairing_csv_stations:
            expected = 2.0 * s.height_above_crown_m
            if abs(s.full_super_height_m - expected) >= 1e-3:
                issues.append(
                    ValidationIssue(
                        rule_id=self.rule_id,
                        severity=ValidationSeverity.ERROR,
                        airframe_id=spec.airframe_id,
                        message=(
                            f"fairing_xsec.csv {s.station_id} full_super_height_m "
                            f"({s.full_super_height_m}) != 2 * height_above_crown_m ({expected})"
                        ),
                    )
                )
        return issues


class WingContinuityRule:
    """Validate wing section dimensions and warn on root/tip chord discontinuities."""

    rule_id = "wing_continuity"

    def evaluate(self, spec: AirframeSpec, *, root: Path) -> list[ValidationIssue]:
        issues: list[ValidationIssue] = []
        for variant_id, variant in spec.variants.items():
            for wing in variant.wings:
                for idx, sec in enumerate(wing.sections):
                    if sec.span_m <= 0 or sec.root_chord_m <= 0 or sec.tip_chord_m <= 0:
                        issues.append(
                            ValidationIssue(
                                rule_id=self.rule_id,
                                severity=ValidationSeverity.ERROR,
                                airframe_id=spec.airframe_id,
                                variant_id=variant_id,
                                message=f"{wing.name} section {idx + 1}: span and chords must be > 0",
                            )
                        )
                    if idx > 0:
                        prev_tip = wing.sections[idx - 1].tip_chord_m
                        if abs(sec.root_chord_m - prev_tip) > 1e-3:
                            issues.append(
                                ValidationIssue(
                                    rule_id=self.rule_id,
                                    severity=ValidationSeverity.WARNING,
                                    airframe_id=spec.airframe_id,
                                    variant_id=variant_id,
                                    message=(
                                        f"{wing.name} section {idx + 1} root chord ({sec.root_chord_m}) "
                                        f"differs from previous tip chord ({prev_tip})"
                                    ),
                                )
                            )
        return issues


class PodGeometryRule:
    """Verify pod dimensions, fineness ratios (L/R), and internal tank envelope clearances."""

    rule_id = "pod_geometry"

    def evaluate(self, spec: AirframeSpec, *, root: Path) -> list[ValidationIssue]:
        issues: list[ValidationIssue] = []
        for variant_id, variant in spec.variants.items():
            main_fuse = next((f for f in variant.fuselages if f.role == "fuselage"), None)
            max_fuse_radius = (
                max(min(s.full_width_m, s.full_height_m) for s in main_fuse.stations) / 2.0
                if main_fuse and main_fuse.stations
                else None
            )

            for pod in variant.pods:
                if pod.length_m <= 0 or pod.diameter_m <= 0 or pod.fine_ratio <= 0:
                    issues.append(
                        ValidationIssue(
                            rule_id=self.rule_id,
                            severity=ValidationSeverity.ERROR,
                            airframe_id=spec.airframe_id,
                            variant_id=variant_id,
                            message=f"{pod.name}: length, diameter, and fine_ratio must be positive",
                        )
                    )
                    continue

                expected_fr = pod.length_m / (pod.diameter_m / 2.0)
                if abs(pod.fine_ratio - expected_fr) > 0.05:
                    issues.append(
                        ValidationIssue(
                            rule_id=self.rule_id,
                            severity=ValidationSeverity.WARNING,
                            airframe_id=spec.airframe_id,
                            variant_id=variant_id,
                            message=(
                                f"{pod.name}: fine_ratio ({pod.fine_ratio:.3f}) differs from "
                                f"Length / Radius ({expected_fr:.3f})"
                            ),
                        )
                    )

                if (
                    pod.role == "cryo_vessel"
                    and main_fuse is not None
                    and pod.parent_component == main_fuse.name
                    and max_fuse_radius is not None
                ):
                    radial_reach = math.hypot(pod.transform.y_m, pod.transform.z_m) + pod.diameter_m / 2.0
                    if radial_reach > max_fuse_radius:
                        issues.append(
                            ValidationIssue(
                                rule_id=self.rule_id,
                                severity=ValidationSeverity.ERROR,
                                airframe_id=spec.airframe_id,
                                variant_id=variant_id,
                                message=(
                                    f"{pod.name}: internal radial reach {radial_reach:.3f} m exceeds "
                                    f"fuselage radius {max_fuse_radius:.3f} m"
                                ),
                            )
                        )
        return issues


class ArtifactPathRule:
    """Verify declared .vsp3, builder scripts, and analysis CSV/polar artifacts exist."""

    rule_id = "artifact_paths"

    def __init__(self, *, require_analysis_files: bool = True) -> None:
        self.require_analysis_files = require_analysis_files

    def evaluate(self, spec: AirframeSpec, *, root: Path) -> list[ValidationIssue]:
        issues: list[ValidationIssue] = []
        models_dir = root / "models"
        for variant_id, variant in spec.variants.items():
            if not variant.vsp3_path.exists():
                issues.append(
                    ValidationIssue(
                        rule_id=self.rule_id,
                        severity=ValidationSeverity.ERROR,
                        airframe_id=spec.airframe_id,
                        variant_id=variant_id,
                        message=f"Missing vsp3 file: {variant.vsp3_path.relative_to(root)}",
                    )
                )
            if not variant.vspscript_path.exists():
                issues.append(
                    ValidationIssue(
                        rule_id=self.rule_id,
                        severity=ValidationSeverity.ERROR,
                        airframe_id=spec.airframe_id,
                        variant_id=variant_id,
                        message=f"Missing vspscript file: {variant.vspscript_path.relative_to(root)}",
                    )
                )
            if variant.python_script_path and not variant.python_script_path.exists():
                issues.append(
                    ValidationIssue(
                        rule_id=self.rule_id,
                        severity=ValidationSeverity.ERROR,
                        airframe_id=spec.airframe_id,
                        variant_id=variant_id,
                        message=(
                            f"Missing Python builder file: "
                            f"{variant.python_script_path.relative_to(root)}"
                        ),
                    )
                )
            if self.require_analysis_files:
                for suffix in ("_CompGeom.csv", "_ParasiteBuildUp.csv", ".polar"):
                    art = models_dir / f"{variant.model_prefix}{suffix}"
                    if not art.exists():
                        issues.append(
                            ValidationIssue(
                                rule_id=self.rule_id,
                                severity=ValidationSeverity.ERROR,
                                airframe_id=spec.airframe_id,
                                variant_id=variant_id,
                                message=f"Missing analysis artifact: {art.relative_to(root)}",
                            )
                        )
        return issues


class ConfigValidator:
    """Runs an ordered chain of ValidationRules over loaded AirframeSpecs."""

    DEFAULT_RULES: tuple[ValidationRule, ...] = (
        AdgIvBoundsRule(),
        StationMonotonicityRule(),
        FairingConsistencyRule(),
        WingContinuityRule(),
        PodGeometryRule(),
        ArtifactPathRule(require_analysis_files=True),
    )

    def __init__(
        self,
        root: Path | str,
        rules: tuple[ValidationRule, ...] | None = None,
    ) -> None:
        self.root = Path(root).resolve()
        self.rules = rules if rules is not None else self.DEFAULT_RULES

    def validate(self, specs: dict[str, AirframeSpec]) -> ValidationReport:
        all_issues: list[ValidationIssue] = []
        for spec in specs.values():
            for rule in self.rules:
                all_issues.extend(rule.evaluate(spec, root=self.root))
        return ValidationReport(issues=tuple(all_issues))
