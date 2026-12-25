"""Parser for OpenVSP `*_ParasiteBuildUp.csv` outputs."""

from __future__ import annotations

from pathlib import Path

from dwu_models.domain import ParasiteComponent, ParasiteDragResult
from dwu_models.errors import ArtifactParseError


def parse_parasite(path: Path) -> ParasiteDragResult:
    """Parse an OpenVSP ParasiteBuildUp CSV into a `ParasiteDragResult`."""
    if not path.exists():
        raise ArtifactParseError("ParasiteBuildUp CSV file not found", path=path)

    raw_lines = path.read_text(encoding="utf-8").splitlines()
    conditions: dict[str, float] = {}
    components: list[ParasiteComponent] = []
    totals: dict[str, float] = {}

    idx = 0
    while idx < len(raw_lines):
        ln = raw_lines[idx].strip()
        line_no = idx + 1
        if not ln:
            idx += 1
            continue

        if ln.startswith("Mach,"):
            if idx + 1 >= len(raw_lines):
                raise ArtifactParseError(
                    "Missing condition values row after Mach header",
                    path=path,
                    line_number=line_no,
                )
            try:
                vals = [float(x.strip()) for x in raw_lines[idx + 1].split(",")[:4]]
            except ValueError as exc:
                raise ArtifactParseError(
                    f"Invalid ParasiteDrag condition values: {exc}",
                    path=path,
                    line_number=line_no + 1,
                ) from exc
            if len(vals) < 4:
                raise ArtifactParseError(
                    "Expected 4 condition values (Mach, Altitude, Vinf, Sref)",
                    path=path,
                    line_number=line_no + 1,
                )
            conditions = {
                "mach": vals[0],
                "altitude_m": vals[1],
                "vinf_m_s": vals[2],
                "s_ref_m2": vals[3],
            }
            idx += 2
            continue

        if ln.startswith("Component Name,"):
            idx += 1
            while idx < len(raw_lines):
                row_ln = raw_lines[idx].strip()
                row_no = idx + 1
                idx += 1
                if not row_ln:
                    continue
                parts = [p.strip() for p in row_ln.split(",")]
                if parts[0].startswith("Excrescences") or parts[0].startswith("Geometry Sub-Total") or parts[0].startswith("Excrescence Sub-Total"):
                    continue
                if any(p.startswith("Totals:") for p in parts):
                    non_empty = [p for p in parts if p]
                    if len(non_empty) < 3:
                        raise ArtifactParseError(
                            "Malformed ParasiteDrag Totals row",
                            path=path,
                            line_number=row_no,
                        )
                    try:
                        totals = {
                            "f_m2": float(non_empty[1]),
                            "cd0_form": float(non_empty[2]),
                        }
                    except ValueError as exc:
                        raise ArtifactParseError(
                            f"Invalid ParasiteDrag Totals numbers: {exc}",
                            path=path,
                            line_number=row_no,
                        ) from exc
                    break
                if len(parts) >= 13 and parts[1]:
                    try:
                        components.append(
                            ParasiteComponent(
                                name=parts[0],
                                s_wet_m2=float(parts[1]),
                                ff=float(parts[4]),
                                re=float(parts[6]),
                                cf=float(parts[8]),
                                q=float(parts[9]),
                                f_m2=float(parts[10]),
                                cd0=float(parts[11]),
                                pct_total=float(parts[12]),
                            )
                        )
                    except ValueError as exc:
                        raise ArtifactParseError(
                            f"Invalid numeric field for component {parts[0]!r}: {exc}",
                            path=path,
                            line_number=row_no,
                        ) from exc
            continue

        idx += 1

    if not conditions or not totals:
        raise ArtifactParseError(
            "Incomplete ParasiteBuildUp CSV (missing conditions or totals)", path=path
        )

    return ParasiteDragResult(
        conditions=conditions, totals=totals, components=tuple(components)
    )
