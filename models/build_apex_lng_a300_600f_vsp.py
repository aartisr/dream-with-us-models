#!/usr/bin/env python3
"""
APEX-LNG on Airbus A300-600F — OpenVSP 3.x Python API Builder & VSPAERO Runner
Alternative B: Dorsal conformal spine LNG + blended winglets on A300-600F.

Usage:
    python3 models/build_apex_lng_a300_600f_vsp.py
    python3 models/build_apex_lng_a300_600f_vsp.py --run-vspaero
"""

import argparse
import os
import sys

try:
    import openvsp as vsp
except ImportError:
    print("ERROR: OpenVSP Python bindings ('openvsp') are not installed.")
    print("Run via OpenVSP AngelScript CLI: vspscript -script models/build_apex_lng_a300_600f.vspscript")
    sys.exit(1)


def set_fuse_station(surf_id, idx, x_pct, z_pct, width, height, shape_type, super_n=2.1):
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
    fuse_len = 54.08
    fuse_dia = 5.64
    crown_z = fuse_dia / 2.0 - 0.14

    fuse_id = vsp.AddGeom("FUSELAGE")
    vsp.SetGeomName(fuse_id, "Fuselage_A300_600F")
    vsp.SetParmVal(fuse_id, "Length", "Design", fuse_len)
    f_surf = vsp.GetXSecSurf(fuse_id, 0)
    while vsp.GetNumXSec(f_surf) < 10:
        vsp.InsertXSec(fuse_id, 2, vsp.XS_SUPER_ELLIPSE)
    for i, (x, z, w, h, st, sn) in enumerate([
        (0.00, -0.40, 0.06, 0.06, vsp.XS_POINT, 2.0),
        (2.50, -0.25, 3.20, 3.00, vsp.XS_ELLIPSE, 2.0),
        (6.10, -0.05, 5.15, 5.10, vsp.XS_SUPER_ELLIPSE, 2.1),
        (10.20, 0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (17.50, 0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (24.00, 0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (32.00, 0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (40.40, 0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (47.40, 0.60, 3.45, 3.80, vsp.XS_ELLIPSE, 2.0),
        (54.08, 1.15, 0.58, 0.64, vsp.XS_ELLIPSE, 2.0),
    ]):
        set_fuse_station(f_surf, i, x / fuse_len, z / fuse_len, w, h, st, sn)

    dorsal_id = vsp.AddGeom("FUSELAGE", fuse_id)
    vsp.SetGeomName(dorsal_id, "Dorsal_Conformal_Spine_Fairing")
    dorsal_len = 28.6
    vsp.SetParmVal(dorsal_id, "X_Rel_Location", "XForm", 11.2)
    vsp.SetParmVal(dorsal_id, "Z_Rel_Location", "XForm", crown_z)
    vsp.SetParmVal(dorsal_id, "Length", "Design", dorsal_len)
    d_surf = vsp.GetXSecSurf(dorsal_id, 0)
    while vsp.GetNumXSec(d_surf) < 7:
        vsp.InsertXSec(dorsal_id, 2, vsp.XS_SUPER_ELLIPSE)
    for i, (x, z, w, h, st, sn) in enumerate([
        (0.0, 0.000, 0.70, 0.20, vsp.XS_ELLIPSE, 2.0),
        (3.4, 0.005, 3.10, 2.30, vsp.XS_SUPER_ELLIPSE, 2.4),
        (8.2, 0.005, 3.30, 2.56, vsp.XS_SUPER_ELLIPSE, 2.6),
        (14.0, 0.005, 3.30, 2.64, vsp.XS_SUPER_ELLIPSE, 2.6),
        (19.8, 0.005, 3.30, 2.56, vsp.XS_SUPER_ELLIPSE, 2.6),
        (24.8, 0.005, 3.05, 2.24, vsp.XS_SUPER_ELLIPSE, 2.4),
        (28.6, 0.000, 0.65, 0.16, vsp.XS_ELLIPSE, 2.0),
    ]):
        set_fuse_station(d_surf, i, x / dorsal_len, z, w, h, st, sn)

    tank_id = vsp.AddGeom("POD", dorsal_id)
    vsp.SetGeomName(tank_id, "LNG_Vessel_AlLi2195_92mm_MLI")
    vsp.SetParmVal(tank_id, "X_Rel_Location", "XForm", 14.0)
    vsp.SetParmVal(tank_id, "Z_Rel_Location", "XForm", 2.82)
    vsp.SetParmVal(tank_id, "Length", "Design", 23.0)
    vsp.SetParmVal(tank_id, "FineRatio", "Design", 20.0)

    wing_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(wing_id, "Main_Wing_A300_APEX_LNG")
    vsp.SetParmVal(wing_id, "X_Rel_Location", "XForm", 18.8)
    vsp.SetParmVal(wing_id, "Z_Rel_Location", "XForm", -1.15)
    vsp.SetParmVal(vsp.FindParm(wing_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)
    vsp.InsertXSec(wing_id, 1, vsp.XS_FOUR_SERIES)
    vsp.InsertXSec(wing_id, 2, vsp.XS_FOUR_SERIES)
    for sec in (1, 2, 3):
        vsp.SetDriverGroup(wing_id, sec, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()
    for sec, sp, rc, tc, sw, dih, tw in [
        (1, 7.431, 9.80, 6.95, 28.0, 5.2, 2.0),
        (2, 15.082, 6.95, 2.10, 28.0, 5.2, -2.5),
        (3, 2.20, 2.10, 0.95, 36.0, 78.0, 0.0),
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
    vsp.SetGeomName(hstab_id, "Horizontal_Stabilizer_A300")
    vsp.SetParmVal(hstab_id, "X_Rel_Location", "XForm", 45.2)
    vsp.SetParmVal(hstab_id, "Z_Rel_Location", "XForm", 1.15)
    vsp.SetParmVal(vsp.FindParm(hstab_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)
    vsp.SetDriverGroup(hstab_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()
    vsp.SetParmVal(hstab_id, "Span", "XSec_1", 8.175)
    vsp.SetParmVal(hstab_id, "Root_Chord", "XSec_1", 4.65)
    vsp.SetParmVal(hstab_id, "Tip_Chord", "XSec_1", 1.75)
    vsp.SetParmVal(hstab_id, "Sweep", "XSec_1", 30.0)
    vsp.SetParmVal(hstab_id, "Sweep_Location", "XSec_1", 0.25)
    vsp.SetParmVal(hstab_id, "Dihedral", "XSec_1", 6.0)
    vsp.Update()

    vstab_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(vstab_id, "Vertical_Stabilizer_A300")
    vsp.SetParmVal(vstab_id, "X_Rel_Location", "XForm", 42.4)
    vsp.SetParmVal(vstab_id, "Z_Rel_Location", "XForm", 2.05)
    vsp.SetParmVal(vstab_id, "X_Rel_Rotation", "XForm", 90.0)
    vsp.SetParmVal(vsp.FindParm(vstab_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_NONE)
    vsp.SetDriverGroup(vstab_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()
    vsp.SetParmVal(vstab_id, "Span", "XSec_1", 11.67)
    vsp.SetParmVal(vstab_id, "Root_Chord", "XSec_1", 8.80)
    vsp.SetParmVal(vstab_id, "Tip_Chord", "XSec_1", 2.95)
    vsp.SetParmVal(vstab_id, "Sweep", "XSec_1", 34.0)
    vsp.SetParmVal(vstab_id, "Sweep_Location", "XSec_1", 0.25)
    vsp.Update()

    nac_id = vsp.AddGeom("POD", wing_id)
    vsp.SetGeomName(nac_id, "Nacelles_CF6_80C2_Twin")
    vsp.SetParmVal(nac_id, "X_Rel_Location", "XForm", 20.1)
    vsp.SetParmVal(nac_id, "Y_Rel_Location", "XForm", 7.8)
    vsp.SetParmVal(nac_id, "Z_Rel_Location", "XForm", -2.15)
    vsp.SetParmVal(nac_id, "Length", "Design", 4.90)
    vsp.SetParmVal(nac_id, "FineRatio", "Design", 3.603)
    vsp.SetParmVal(vsp.FindParm(nac_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)

    vsp.Update()
    vsp.WriteVSPFile(out_path, vsp.SET_ALL)
    print(f"Saved OpenVSP model: {out_path}")
    comp_res = vsp.ComputeCompGeom(vsp.SET_ALL, False, 0)
    tw = vsp.GetDoubleResults(comp_res, "Total_Wet_Area")
    if tw:
        print(f"CompGeom total wetted area: {tw[0]:.2f} m^2")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="models/APEX-LNG_A300-600F.vsp3")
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
        vsp.SetDoubleAnalysisInput(sw, "Sref", [267.0])
        vsp.SetDoubleAnalysisInput(sw, "bref", [45.75])
        vsp.SetDoubleAnalysisInput(sw, "cref", [6.60])
        vsp.SetDoubleAnalysisInput(sw, "Xcg", [24.20])
        res = vsp.ExecAnalysis(sw)
        vsp.WriteResultsCSVFile(res, os.path.join("models", "APEX-LNG_A300-600F_VSPAERO_Polar.csv"))
