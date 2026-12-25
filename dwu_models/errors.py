"""Typed exception hierarchy for the dwu_models pipeline."""

from __future__ import annotations

from pathlib import Path
from typing import Optional


class DwuModelsError(Exception):
    """Base exception for all dwu_models pipeline errors."""

    def __init__(self, message: str, *, context: Optional[str] = None) -> None:
        self.context = context
        full = f"[{context}] {message}" if context else message
        super().__init__(full)


class SchemaError(DwuModelsError):
    """Raised when a configuration JSON or CSV violates the structural contract."""

    def __init__(
        self,
        message: str,
        *,
        path: Optional[Path] = None,
        field: Optional[str] = None,
    ) -> None:
        parts = []
        if path is not None:
            parts.append(str(path))
        if field is not None:
            parts.append(field)
        super().__init__(message, context=":".join(parts) if parts else None)
        self.path = path
        self.field = field


class ConfigValidationError(DwuModelsError):
    """Raised when one or more domain validation rules fail."""

    def __init__(self, errors: list[str]) -> None:
        self.errors = list(errors)
        summary = f"Validation failed with {len(errors)} error(s):\n" + "\n".join(
            f"  - {err}" for err in errors
        )
        super().__init__(summary)


class GeometryBuildError(DwuModelsError):
    """Raised when parametric geometry construction fails."""


class OpenVSPUnavailableError(GeometryBuildError):
    """Raised when an OpenVSP runtime backend is invoked without OpenVSP installed."""


class ArtifactParseError(DwuModelsError):
    """Raised when an OpenVSP CompGeom, ParasiteBuildUp, or polar file is malformed."""

    def __init__(
        self,
        message: str,
        *,
        path: Optional[Path] = None,
        line_number: Optional[int] = None,
    ) -> None:
        ctx = str(path) if path is not None else None
        if ctx and line_number is not None:
            ctx = f"{ctx}:{line_number}"
        super().__init__(message, context=ctx)
        self.path = path
        self.line_number = line_number
