#!/usr/bin/env python3
"""
APEX-LNG on McDonnell Douglas MD-11F — OpenVSP 3.x Python API Builder & VSPAERO Runner
Alternative C: Internal twin aft-bay Al-Li 2195 cryo LNG tanks (clean OML, trijet CF6-80C2).

Usage:
    python3 models/build_apex_lng_md11f_vsp.py
    python3 models/build_apex_lng_md11f_vsp.py --run-vspaero
"""

import argparse
import os
import sys

try:
    import openvsp as vsp
except ImportError:
    print("ERROR: OpenVSP Python bindings ('openvsp') are not installed.")
    print("Run via OpenVSP AngelScript CLI: vspscript -script models/build_apex_lng_md11f.vspscript")
    sys.exit(1)


def set_fuse_station(surf_id, idx, x_pct, z_pct, width, height, shape_type, super_n=2.08):
    xsec = vsp.GetXSec(surf_id, idx)
    vsp.SetParmVal(vsp.GetXSecParm(xsec, "XLocPercent"), x_pct)
    vsp.SetParmVal(vsp.GetXSecParm(xsec, "ZLocPercent"), z_pct)
    if shape_type == vsp.XS_POINT:
        vsp.ChangeXSecShape(surf_id, idx, vsp.XS_POINT)
    elif shape_type == vsp.XS_SUPER_ELLIPSE:
        vsp.ChangeXSecShape(surf_id, idx, vsp.XS_SUPER_ELLIPSE)
        xsec = vsp.GetXSec(surf_id, idx)
        vsp.SetParmVal(vsp.GetXSecParm(xsec, "Super_Width"), width)
        vsp.SetParmVal(vsp.GetXSecParm(xsec, "Super_Height"), height)
        vsp.SetParmVal(vsp.GetXSecParm(xsec, "Super_M"), super_n)
        vsp.SetParmVal(vsp.GetXSecParm(xsec, "Super_N"), super_n)
    else:
        vsp.ChangeXSecShape(surf_id, idx, vsp.XS_ELLIPSE)
        xsec = vsp.GetXSec(surf_id, idx)
        vsp.SetParmVal(vsp.GetXSecParm(xsec, "Ellipse_Width"), width)
        vsp.SetParmVal(vsp.GetXSecParm(xsec, "Ellipse_Height"), height)


def build_model(out_path: str):
    vsp.ClearVSPModel()
    fuse_len = 61.62
    fuse_dia = 6.02

    fuse_id = vsp.AddGeom("FUSELAGE")
    vsp.SetGeomName(fuse_id, "Fuselage_MD11F_APEX_LNG")
    vsp.SetParmVal(fuse_id, "Length", "Design", fuse_len)
    f_surf = vsp.GetXSecSurf(fuse_id, 0)
    while vsp.GetNumXSec(f_surf) < 10:
        vsp.InsertXSec(fuse_id, 2, vsp.XS_SUPER_ELLIPSE)
    for i, (x, z, w, h, st, sn) in enumerate([
        (0.00, -0.35, 0.06, 0.06, vsp.XS_POINT, 2.0),
        (2.80, -0.22, 3.40, 3.20, vsp.XS_ELLIPSE, 2.0),
        (6.80, -0.04, 5.45, 5.40, vsp.XS_SUPER_ELLIPSE, 2.08),
        (11.40, 0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (19.80, 0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (28.50, 0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (37.50, 0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (46.80, 0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (54.40, 0.65, 3.85, 4.25, vsp.XS_ELLIPSE, 2.0),
        (61.62, 1.20, 0.72, 0.82, vsp.XS_ELLIPSE, 2.0),
    ]):
        set_fuse_station(f_surf, i, x / fuse_len, z / fuse_len, w, h, st, sn)

    tank_id = vsp.AddGeom("POD", fuse_id)
    vsp.SetGeomName(tank_id, "LNG_Vessels_Twin_Internal_AlLi2195")
    vsp.SetParmVal(tank_id, "X_Rel_Location", "XForm", 35.0)
    vsp.SetParmVal(tank_id, "Y_Rel_Location", "XForm", 1.18)
    vsp.SetParmVal(tank_id, "Z_Rel_Location", "XForm", 0.75)
    vsp.SetParmVal(tank_id, "Length", "Design", 11.8)
    vsp.SetParmVal(tank_id, "FineRatio", "Design", 10.977)
    vsp.SetParmVal(vsp.FindParm(tank_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)

    wing_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(wing_id, "Main_Wing_MD11F_APEX_LNG")
    vsp.SetParmVal(wing_id, "X_Rel_Location", "XForm", 21.8)
    vsp.SetParmVal(wing_id, "Z_Rel_Location", "XForm", -1.15)
    vsp.SetParmVal(vsp.FindParm(wing_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)
    vsp.InsertXSec(wing_id, 1, vsp.XS_FOUR_SERIES)
    vsp.InsertXSec(wing_id, 2, vsp.XS_FOUR_SERIES)
    for sec in (1, 2, 3):
        vsp.SetDriverGroup(wing_id, sec, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()
    for sec, sp, rc, tc, sw, dih, tw in [
        (1, 8.446, 10.65, 7.45, 35.0, 6.0, 2.0),
        (2, 17.144, 7.45, 2.65, 35.0, 6.0, -2.5),
        (3, 2.60, 2.65, 1.10, 38.0, 78.0, 0.0),
    ]:
        grp = f"XSec_{sec}"
        vsp.SetParmVal(wing_id, "Span", grp, sp)
        vsp.SetParmVal(wing_id, "Root_Chord", grp, rc)
        vsp.SetParmVal(wing_id, "Tip_Chord", grp, tc)
        vsp.SetParmVal(wing_id, "Sweep", grp, sw)
        vsp.SetParmVal(wing_id, "Sweep_Location", grp, 0.25)
        vsp.SetParmVal(wing_id, "Dihedral", grp, dih)
        vsp.SetParmVal(wing_id, "Twist", grp, tw)
        vsp.Update()

    hstab_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(hstab_id, "Horizontal_Stabilizer_MD11")
    vsp.SetParmVal(hstab_id, "X_Rel_Location", "XForm", 52.8)
    vsp.SetParmVal(hstab_id, "Z_Rel_Location", "XForm", 1.05)
    vsp.SetParmVal(vsp.FindParm(hstab_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)
    vsp.SetDriverGroup(hstab_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()
    vsp.SetParmVal(hstab_id, "Span", "XSec_1", 10.760)
    vsp.SetParmVal(hstab_id, "Root_Chord", "XSec_1", 5.20)
    vsp.SetParmVal(hstab_id, "Tip_Chord", "XSec_1", 1.95)
    vsp.SetParmVal(hstab_id, "Sweep", "XSec_1", 33.0)
    vsp.SetParmVal(hstab_id, "Sweep_Location", "XSec_1", 0.25)
    vsp.SetParmVal(hstab_id, "Dihedral", "XSec_1", 8.0)
    vsp.Update()

    vstab_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(vstab_id, "Vertical_Stabilizer_MD11")
    vsp.SetParmVal(vstab_id, "X_Rel_Location", "XForm", 49.0)
    vsp.SetParmVal(vstab_id, "Z_Rel_Location", "XForm", 2.25)
    vsp.SetParmVal(vstab_id, "X_Rel_Rotation", "XForm", 90.0)
    vsp.SetParmVal(vsp.FindParm(vstab_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_NONE)
    vsp.SetDriverGroup(vstab_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()
    vsp.SetParmVal(vstab_id, "Span", "XSec_1", 12.34)
    vsp.SetParmVal(vstab_id, "Root_Chord", "XSec_1", 9.60)
    vsp.SetParmVal(vstab_id, "Tip_Chord", "XSec_1", 3.35)
    vsp.SetParmVal(vstab_id, "Sweep", "XSec_1", 36.0)
    vsp.SetParmVal(vstab_id, "Sweep_Location", "XSec_1", 0.25)
    vsp.Update()

    nac_wing_id = vsp.AddGeom("POD", wing_id)
    vsp.SetGeomName(nac_wing_id, "Nacelles_CF6_80C2_Wing_Pair")
    vsp.SetParmVal(nac_wing_id, "X_Rel_Location", "XForm", 24.4)
    vsp.SetParmVal(nac_wing_id, "Y_Rel_Location", "XForm", 9.3)
    vsp.SetParmVal(nac_wing_id, "Z_Rel_Location", "XForm", -2.15)
    vsp.SetParmVal(nac_wing_id, "Length", "Design", 4.90)
    vsp.SetParmVal(nac_wing_id, "FineRatio", "Design", 3.603)
    vsp.SetParmVal(vsp.FindParm(nac_wing_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)

    nac_tail_id = vsp.AddGeom("POD", vstab_id)
    vsp.SetGeomName(nac_tail_id, "Nacelle_CF6_80C2_Tail_No2")
    vsp.SetParmVal(nac_tail_id, "X_Rel_Location", "XForm", 49.6)
    vsp.SetParmVal(nac_tail_id, "Y_Rel_Location", "XForm", 0.0)
    vsp.SetParmVal(nac_tail_id, "Z_Rel_Location", "XForm", 5.45)
    vsp.SetParmVal(nac_tail_id, "Length", "Design", 8.65)
    vsp.SetParmVal(nac_tail_id, "FineRatio", "Design", 6.360)
    vsp.SetParmVal(vsp.FindParm(nac_tail_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_NONE)

    vsp.Update()
    vsp.WriteVSPFile(out_path, vsp.SET_ALL)
    print(f"Saved OpenVSP model: {out_path}")
    comp_res = vsp.ComputeCompGeom(vsp.SET_ALL, False, 0)
    tw = vsp.GetDoubleResults(comp_res, "Total_Wet_Area")
    if tw:
        print(f"CompGeom total wetted area: {tw[0]:.2f} m^2")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="models/APEX-LNG_MD-11F.vsp3")
    parser.add_argument("--run-vspaero", action="store_true")
    args = parser.parse_args()
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    build_model(args.out)
    if args.run_vspaero:
        cg = "VSPAEROComputeGeometry"
        vsp.SetAnalysisInputDefaults(cg)
        vsp.SetIntAnalysisInput(cg, "AnalysisMethod", [vsp.VORTEX_LATTICE])
        vsp.ExecAnalysis(cg)
        sw = "VSPAEROSweep"
        vsp.SetAnalysisInputDefaults(sw)
        vsp.SetDoubleAnalysisInput(sw, "AlphaStart", [-4.0])
        vsp.SetDoubleAnalysisInput(sw, "AlphaEnd", [14.0])
        vsp.SetIntAnalysisInput(sw, "AlphaNpts", [10])
        vsp.SetDoubleAnalysisInput(sw, "MachStart", [0.80])
        vsp.SetIntAnalysisInput(sw, "MachNpts", [1])
        vsp.SetDoubleAnalysisInput(sw, "Sref", [335.8])
        vsp.SetDoubleAnalysisInput(sw, "bref", [51.98])
        vsp.SetDoubleAnalysisInput(sw, "cref", [7.10])
        vsp.SetDoubleAnalysisInput(sw, "Xcg", [27.90])
        res = vsp.ExecAnalysis(sw)
        vsp.WriteResultsCSVFile(res, os.path.join("models", "APEX-LNG_MD-11F_VSPAERO_Polar.csv"))
