"""
dwu_models — Generic, config-driven parametric OpenVSP pipeline.

Architecture & Design Patterns:
  - Domain Models (`dwu_models.domain`): Immutable dataclasses for specs, geometry trees,
    validation reports, and aerodynamic analysis artifacts.
  - Repository Pattern (`dwu_models.config_loader`): Discovers and parses airframe
    specifications and station CSVs under `config/`, resolving variant inheritance.
  - Specification Pattern (`dwu_models.validators`): Composable validation rules checking
    ADG IV regulatory limits, geometric monotonicity, chord continuity, and clearances.
  - Builder + Adapter/Strategy Pattern (`dwu_models.builders`): Traverses a generic
    component tree to drive either the OpenVSP Python API or standalone AngelScript (.vspscript)
    code generation without airframe-specific code.
  - Parser Registry (`dwu_models.parsers`) & Atomic Exporter (`dwu_models.exporter`):
    Resiliently parses OpenVSP analysis outputs into `dist/aero_bundle.json`.
"""

from dwu_models.config_loader import ConfigLoader
from dwu_models.errors import (
    ArtifactParseError,
    ConfigValidationError,
    DwuModelsError,
    GeometryBuildError,
    OpenVSPUnavailableError,
    SchemaError,
)
from dwu_models.exporter import AeroBundleExporter
from dwu_models.validators import ConfigValidator

__all__ = [
    "AeroBundleExporter",
    "ArtifactParseError",
    "ConfigLoader",
    "ConfigValidationError",
    "ConfigValidator",
    "DwuModelsError",
    "GeometryBuildError",
    "OpenVSPUnavailableError",
    "SchemaError",
]
