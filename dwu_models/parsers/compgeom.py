"""Parser for OpenVSP `*_CompGeom.csv` outputs."""

from __future__ import annotations

import csv
from pathlib import Path

from dwu_models.domain import CompGeomEntry, CompGeomResult
from dwu_models.errors import ArtifactParseError


def parse_compgeom(path: Path) -> CompGeomResult:
    """Parse an OpenVSP CompGeom CSV file into a structured `CompGeomResult`."""
    if not path.exists():
        raise ArtifactParseError("CompGeom CSV file not found", path=path)

    totals: CompGeomEntry | None = None
    components: list[CompGeomEntry] = []

    with path.open(newline="", encoding="utf-8") as handle:
        reader = csv.reader(handle)
        for line_no, row in enumerate(reader, start=1):
            if not row:
                continue
            head = row[0].strip()
            if head == "Name":
                continue
            if head == "Tag_Name":
                break
            if len(row) < 5:
                raise ArtifactParseError(
                    f"Expected at least 5 columns in CompGeom row, got {len(row)}",
                    path=path,
                    line_number=line_no,
                )
            try:
                vals = [float(x.strip()) for x in row[1:5]]
            except ValueError as exc:
                raise ArtifactParseError(
                    f"Invalid numeric field in CompGeom row for {head!r}: {exc}",
                    path=path,
                    line_number=line_no,
                ) from exc

            entry = CompGeomEntry(
                name=head,
                theo_area_m2=vals[0],
                wet_area_m2=vals[1],
                theo_vol_m3=vals[2],
                wet_vol_m3=vals[3],
            )
            if head == "Totals":
                totals = entry
            else:
                components.append(entry)

    if totals is None:
        raise ArtifactParseError("Missing 'Totals' summary row", path=path)

    return CompGeomResult(totals=totals, components=tuple(components))
