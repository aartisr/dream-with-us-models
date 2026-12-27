"""OpenVSP 3.x Python API concrete backend adapter."""

from __future__ import annotations

import os
from typing import Any

from dwu_models.builders.base import apply_transform_values
from dwu_models.domain import (
    FuselageComponentSpec,
    FuselageStationSpec,
    PodComponentSpec,
    SymmetryPlane,
    VSPAeroReferenceSpec,
    WingComponentSpec,
    XSecShapeType,
)
from dwu_models.errors import OpenVSPUnavailableError


def _require_vsp() -> Any:
    try:
        import openvsp as vsp  # type: ignore[import-not-found]
    except ImportError as exc:
        raise OpenVSPUnavailableError(
            "OpenVSP Python bindings ('openvsp') are not installed in this environment. "
            "Use the AngelScript backend (`vspscript`) or the project Dockerfile."
        ) from exc
    return vsp


class OpenVSPPythonBackend:
    """Executes model construction directly against the `openvsp` Python API."""

    def __init__(self) -> None:
        self.vsp = _require_vsp()

    def begin_model(self, title: str) -> None:
        print(f"=== Building {title} via OpenVSP Python API ===")
        self.vsp.ClearVSPModel()

    def add_fuselage(self, spec: FuselageComponentSpec, *, parent_handle: str) -> str:
        vsp = self.vsp
        fuse_id = vsp.AddGeom("FUSELAGE", parent_handle) if parent_handle else vsp.AddGeom("FUSELAGE")
        vsp.SetGeomName(fuse_id, spec.name)

        for parm, grp, val in apply_transform_values(spec.transform):
            if abs(val) > 1e-9 or parent_handle:
                vsp.SetParmVal(fuse_id, parm, grp, val)

        vsp.SetParmVal(fuse_id, "Length", "Design", spec.length_m)
        surf_id = vsp.GetXSecSurf(fuse_id, 0)
        while vsp.GetNumXSec(surf_id) < len(spec.stations):
            vsp.InsertXSec(fuse_id, 2, vsp.XS_SUPER_ELLIPSE)

        for idx, st in enumerate(spec.stations):
            self._set_station(surf_id, idx, st, spec.length_m)

        vsp.SetParmVal(fuse_id, "Tess_U", "Shape", spec.tess_u)
        vsp.SetParmVal(fuse_id, "Tess_W", "Shape", spec.tess_w)
        return str(fuse_id)

    def _set_station(
        self, surf_id: str, idx: int, st: FuselageStationSpec, length_m: float
    ) -> None:
        vsp = self.vsp
        xsec = vsp.GetXSec(surf_id, idx)
        x_pct = st.x_loc_m / length_m
        z_pct = (
            st.z_center_offset_m / length_m
            if st.z_offset_mode == "length_normalized"
            else st.z_center_offset_m
        )
        vsp.SetParmVal(vsp.GetXSecParm(xsec, "XLocPercent"), x_pct)
        vsp.SetParmVal(vsp.GetXSecParm(xsec, "ZLocPercent"), z_pct)

        if st.shape_type == XSecShapeType.POINT:
            vsp.ChangeXSecShape(surf_id, idx, vsp.XS_POINT)
        elif st.shape_type == XSecShapeType.SUPER_ELLIPSE:
            vsp.ChangeXSecShape(surf_id, idx, vsp.XS_SUPER_ELLIPSE)
            xsec = vsp.GetXSec(surf_id, idx)
            vsp.SetParmVal(vsp.GetXSecParm(xsec, "Super_Width"), st.full_width_m)
            vsp.SetParmVal(vsp.GetXSecParm(xsec, "Super_Height"), st.full_height_m)
            vsp.SetParmVal(vsp.GetXSecParm(xsec, "Super_M"), st.super_m)
            vsp.SetParmVal(vsp.GetXSecParm(xsec, "Super_N"), st.resolved_super_n)
        else:
            vsp.ChangeXSecShape(surf_id, idx, vsp.XS_ELLIPSE)
            xsec = vsp.GetXSec(surf_id, idx)
            vsp.SetParmVal(vsp.GetXSecParm(xsec, "Ellipse_Width"), st.full_width_m)
            vsp.SetParmVal(vsp.GetXSecParm(xsec, "Ellipse_Height"), st.full_height_m)

    def add_wing(self, spec: WingComponentSpec, *, parent_handle: str) -> str:
        vsp = self.vsp
        wing_id = vsp.AddGeom("WING", parent_handle)
        vsp.SetGeomName(wing_id, spec.name)

        for parm, grp, val in apply_transform_values(spec.transform):
            vsp.SetParmVal(wing_id, parm, grp, val)

        sym_val = vsp.SYM_XZ if spec.symmetry == SymmetryPlane.XZ else vsp.SYM_NONE
        vsp.SetParmVal(vsp.FindParm(wing_id, "Sym_Planar_Flag", "Sym"), sym_val)

        for sec_idx in range(1, len(spec.sections)):
            vsp.InsertXSec(wing_id, sec_idx, vsp.XS_FOUR_SERIES)

        for sec_idx in range(1, len(spec.sections) + 1):
            vsp.SetDriverGroup(
                wing_id,
                sec_idx,
                vsp.SPAN_WSECT_DRIVER,
                vsp.ROOTC_WSECT_DRIVER,
                vsp.TIPC_WSECT_DRIVER,
            )
        vsp.Update()

        for sec_idx, sec in enumerate(spec.sections, start=1):
            grp = f"XSec_{sec_idx}"
            vsp.SetParmVal(wing_id, "Span", grp, sec.span_m)
            vsp.SetParmVal(wing_id, "Root_Chord", grp, sec.root_chord_m)
            vsp.SetParmVal(wing_id, "Tip_Chord", grp, sec.tip_chord_m)
            vsp.SetParmVal(wing_id, "Sweep", grp, sec.sweep_deg)
            vsp.SetParmVal(wing_id, "Sweep_Location", grp, sec.sweep_location)
            vsp.SetParmVal(wing_id, "Dihedral", grp, sec.dihedral_deg)
            vsp.SetParmVal(wing_id, "Twist", grp, sec.twist_deg)

            if sec_idx == 1:
                if sec.root_camber is not None:
                    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_0", sec.root_camber)
                if sec.root_thick_chord is not None:
                    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_0", sec.root_thick_chord)
            tip_curve = f"XSecCurve_{sec_idx}"
            if sec.tip_camber is not None:
                vsp.SetParmVal(wing_id, "Camber", tip_curve, sec.tip_camber)
            if sec.tip_thick_chord is not None:
                vsp.SetParmVal(wing_id, "ThickChord", tip_curve, sec.tip_thick_chord)
            vsp.Update()

        return str(wing_id)

    def add_pod(self, spec: PodComponentSpec, *, parent_handle: str) -> str:
        vsp = self.vsp
        pod_id = vsp.AddGeom("POD", parent_handle)
        vsp.SetGeomName(pod_id, spec.name)
        for parm, grp, val in apply_transform_values(spec.transform):
            vsp.SetParmVal(pod_id, parm, grp, val)
        vsp.SetParmVal(pod_id, "Length", "Design", spec.length_m)
        vsp.SetParmVal(pod_id, "FineRatio", "Design", spec.fine_ratio)
        if spec.symmetry == SymmetryPlane.XZ or spec.role == "nacelle":
            sym_val = vsp.SYM_XZ if spec.symmetry == SymmetryPlane.XZ else vsp.SYM_NONE
            vsp.SetParmVal(vsp.FindParm(pod_id, "Sym_Planar_Flag", "Sym"), sym_val)
        return str(pod_id)

    def finalize_model(
        self,
        out_vsp3_rel: str,
        *,
        main_wing_handle: str | None = None,
        hstab_handle: str | None = None,
        vstab_handle: str | None = None,
    ) -> None:
        vsp = self.vsp
        os.makedirs(os.path.dirname(out_vsp3_rel) or ".", exist_ok=True)
        vsp.Update()
        vsp.WriteVSPFile(out_vsp3_rel, vsp.SET_ALL)
        print(f"Saved OpenVSP geometry: {out_vsp3_rel}")
        comp_res = vsp.ComputeCompGeom(vsp.SET_ALL, False, 0)
        total_wet = vsp.GetDoubleResults(comp_res, "Total_Wet_Area")
        if total_wet:
            print(f"CompGeom Total Wetted Area (m^2): {total_wet[0]:.2f}")

    def run_vspaero(self, ref: VSPAeroReferenceSpec, *, out_polar_csv_rel: str) -> None:
        vsp = self.vsp
        comp_geom = "VSPAEROComputeGeometry"
        vsp.SetAnalysisInputDefaults(comp_geom)
        vsp.SetIntAnalysisInput(comp_geom, "AnalysisMethod", [vsp.VORTEX_LATTICE])
        vsp.ExecAnalysis(comp_geom)

        sweep = "VSPAEROSweep"
        vsp.SetAnalysisInputDefaults(sweep)
        vsp.SetDoubleAnalysisInput(sweep, "AlphaStart", [ref.alpha_start_deg])
        vsp.SetDoubleAnalysisInput(sweep, "AlphaEnd", [ref.alpha_end_deg])
        vsp.SetIntAnalysisInput(sweep, "AlphaNpts", [ref.alpha_npts])
        vsp.SetDoubleAnalysisInput(sweep, "MachStart", [ref.mach])
        vsp.SetIntAnalysisInput(sweep, "MachNpts", [1])
        if ref.sref_m2 > 0:
            vsp.SetDoubleAnalysisInput(sweep, "Sref", [ref.sref_m2])
        if ref.bref_m > 0:
            vsp.SetDoubleAnalysisInput(sweep, "bref", [ref.bref_m])
        if ref.cref_m > 0:
            vsp.SetDoubleAnalysisInput(sweep, "cref", [ref.cref_m])
        if ref.xcg_m > 0:
            vsp.SetDoubleAnalysisInput(sweep, "Xcg", [ref.xcg_m])
        if ref.re_cref > 0:
            vsp.SetDoubleAnalysisInput(sweep, "ReCref", [ref.re_cref])
        if ref.wake_iters > 0:
            vsp.SetIntAnalysisInput(sweep, "WakeNumIter", [ref.wake_iters])

        res_id = vsp.ExecAnalysis(sweep)
        vsp.WriteResultsCSVFile(res_id, out_polar_csv_rel)
        print(f"VSPAERO polar written: {out_polar_csv_rel}")
