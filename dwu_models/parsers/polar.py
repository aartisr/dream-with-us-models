"""Parser for VSPAERO `*.polar` whitespace-delimited sweep files."""

from __future__ import annotations

from pathlib import Path

from dwu_models.domain import PolarPoint
from dwu_models.errors import ArtifactParseError

REQUIRED_POLAR_COLS = (
    "AoA",
    "Mach",
    "CLtot",
    "CDo",
    "CDi",
    "CDtot",
    "L/D",
    "CLwtot",
    "CDwtot",
    "LoDw",
    "E",
    "CMytot",
)


def parse_polar(path: Path) -> tuple[PolarPoint, ...]:
    """Parse a VSPAERO `.polar` file into a tuple of `PolarPoint` records."""
    if not path.exists():
        raise ArtifactParseError("VSPAERO polar file not found", path=path)

    header: list[str] | None = None
    points: list[PolarPoint] = []

    for line_no, raw_line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        tokens = raw_line.split()
        if not tokens:
            continue
        if tokens[0] == "Beta" and "Mach" in tokens and "AoA" in tokens:
            missing = [col for col in REQUIRED_POLAR_COLS if col not in tokens]
            if missing:
                raise ArtifactParseError(
                    f"Polar header missing required columns: {', '.join(missing)}",
                    path=path,
                    line_number=line_no,
                )
            header = tokens
            continue
        if header is not None and len(tokens) == len(header):
            try:
                row = dict(zip(header, (float(t) for t in tokens)))
            except ValueError as exc:
                raise ArtifactParseError(
                    f"Invalid numeric polar row: {exc}",
                    path=path,
                    line_number=line_no,
                ) from exc
            points.append(
                PolarPoint(
                    aoa_deg=row["AoA"],
                    mach=row["Mach"],
                    cl_tot=row["CLtot"],
                    cd_o=row["CDo"],
                    cd_i=row["CDi"],
                    cd_tot=row["CDtot"],
                    l_over_d=row["L/D"],
                    cl_w=row["CLwtot"],
                    cd_w=row["CDwtot"],
                    lod_w=row["LoDw"],
                    e=row["E"],
                    cm_y=row["CMytot"],
                )
            )

    if not points:
        raise ArtifactParseError("No polar data rows found", path=path)

    return tuple(points)
