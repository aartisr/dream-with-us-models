#!/usr/bin/env python3
"""
Baseline Boeing 767-300 — OpenVSP 3.x Python API Model Builder & VSPAERO Runner
Clean tube-and-wing reference (NO dorsal LNG fairing, NO tank, NO winglets).
Shares the exact coordinate frame and units with models/build_apex_lng_vsp.py.

Usage:
    python3 models/build_boeing_767_300_vsp.py
    python3 models/build_boeing_767_300_vsp.py --run-vspaero
"""

import argparse
import os
import sys

try:
    import openvsp as vsp
except ImportError:
    print("ERROR: OpenVSP Python bindings ('openvsp') are not installed in this environment.")
    print("Run via OpenVSP AngelScript CLI instead: vspscript -script models/build_boeing_767_300.vspscript")
    sys.exit(1)


def set_fuse_station(surf_id, idx, x_pct, z_pct, width, height, shape_type, super_n=2.35):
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

    fuse_len = 54.94  # 180 ft 3 in (official Boeing 767-300 length)

    # 1. Fuselage (54.94 m LOA, 5.03 m x 5.41 m barrel)
    fuse_id = vsp.AddGeom("FUSELAGE")
    vsp.SetGeomName(fuse_id, "Fuselage_767_300")
    vsp.SetParmVal(fuse_id, "Length", "Design", fuse_len)
    f_surf = vsp.GetXSecSurf(fuse_id, 0)
    while vsp.GetNumXSec(f_surf) < 10:
        vsp.InsertXSec(fuse_id, 2, vsp.XS_SUPER_ELLIPSE)

    fuse_stations = [
        (0.00,  -0.45, 0.06, 0.06, vsp.XS_POINT, 2.0),
        (2.60,  -0.28, 2.85, 2.65, vsp.XS_ELLIPSE, 2.0),
        (6.20,  -0.06, 4.60, 4.68, vsp.XS_SUPER_ELLIPSE, 2.3),
        (10.40,  0.00, 5.03, 5.41, vsp.XS_SUPER_ELLIPSE, 2.35),
        (16.80,  0.00, 5.03, 5.41, vsp.XS_SUPER_ELLIPSE, 2.35),
        (22.80,  0.00, 5.03, 5.41, vsp.XS_SUPER_ELLIPSE, 2.35),
        (31.60,  0.00, 5.03, 5.41, vsp.XS_SUPER_ELLIPSE, 2.35),
        (41.20,  0.00, 5.03, 5.41, vsp.XS_SUPER_ELLIPSE, 2.35),
        (48.04,  0.55, 3.15, 3.65, vsp.XS_ELLIPSE, 2.0),
        (54.94,  1.05, 0.55, 0.62, vsp.XS_ELLIPSE, 2.0),
    ]
    for i, (x, z, w, h, st, sn) in enumerate(fuse_stations):
        set_fuse_station(f_surf, i, x / fuse_len, z / fuse_len, w, h, st, sn)

    # 2. Clean Main Wing (47.57 m projected span, NO winglets)
    wing_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(wing_id, "Main_Wing_767_300")
    vsp.SetParmVal(wing_id, "X_Rel_Location", "XForm", 19.2)
    vsp.SetParmVal(wing_id, "Z_Rel_Location", "XForm", -0.95)
    vsp.SetParmVal(vsp.FindParm(wing_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)
    vsp.InsertXSec(wing_id, 1, vsp.XS_FOUR_SERIES)
    vsp.SetDriverGroup(wing_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.SetDriverGroup(wing_id, 2, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()

    vsp.SetParmVal(wing_id, "Span", "XSec_1", 7.642)
    vsp.SetParmVal(wing_id, "Root_Chord", "XSec_1", 9.85)
    vsp.SetParmVal(wing_id, "Tip_Chord", "XSec_1", 7.05)
    vsp.SetParmVal(wing_id, "Sweep", "XSec_1", 31.5)
    vsp.SetParmVal(wing_id, "Sweep_Location", "XSec_1", 0.0)
    vsp.SetParmVal(wing_id, "Dihedral", "XSec_1", 6.0)
    vsp.SetParmVal(wing_id, "Twist", "XSec_1", 2.0)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_0", 0.02)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_0", 0.14)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_1", 0.02)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_1", 0.12)
    vsp.Update()

    vsp.SetParmVal(wing_id, "Span", "XSec_2", 16.274)
    vsp.SetParmVal(wing_id, "Root_Chord", "XSec_2", 7.05)
    vsp.SetParmVal(wing_id, "Tip_Chord", "XSec_2", 2.50)
    vsp.SetParmVal(wing_id, "Sweep", "XSec_2", 31.5)
    vsp.SetParmVal(wing_id, "Sweep_Location", "XSec_2", 0.0)
    vsp.SetParmVal(wing_id, "Dihedral", "XSec_2", 6.0)
    vsp.SetParmVal(wing_id, "Twist", "XSec_2", -2.5)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_2", 0.015)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_2", 0.10)
    vsp.Update()

    # 3. Horizontal Stabilizer (18.62 m span / 61 ft 1 in)
    hstab_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(hstab_id, "Horizontal_Stabilizer_767")
    vsp.SetParmVal(hstab_id, "X_Rel_Location", "XForm", 46.2)
    vsp.SetParmVal(hstab_id, "Z_Rel_Location", "XForm", 0.95)
    vsp.SetParmVal(vsp.FindParm(hstab_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)
    vsp.SetDriverGroup(hstab_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()
    vsp.SetParmVal(hstab_id, "Span", "XSec_1", 9.401)
    vsp.SetParmVal(hstab_id, "Root_Chord", "XSec_1", 4.90)
    vsp.SetParmVal(hstab_id, "Tip_Chord", "XSec_1", 1.85)
    vsp.SetParmVal(hstab_id, "Sweep", "XSec_1", 31.5)
    vsp.SetParmVal(hstab_id, "Sweep_Location", "XSec_1", 0.0)
    vsp.SetParmVal(hstab_id, "Dihedral", "XSec_1", 8.0)
    vsp.SetParmVal(hstab_id, "ThickChord", "XSecCurve_0", 0.10)
    vsp.SetParmVal(hstab_id, "ThickChord", "XSecCurve_1", 0.09)
    vsp.Update()

    # 4. Vertical Stabilizer (15.85 m / 52 ft 0 in overall height from belly)
    vstab_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(vstab_id, "Vertical_Stabilizer_767")
    vsp.SetParmVal(vstab_id, "X_Rel_Location", "XForm", 43.2)
    vsp.SetParmVal(vstab_id, "Z_Rel_Location", "XForm", 1.95)
    vsp.SetParmVal(vstab_id, "X_Rel_Rotation", "XForm", 90.0)
    vsp.SetParmVal(vsp.FindParm(vstab_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_NONE)
    vsp.SetDriverGroup(vstab_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()
    vsp.SetParmVal(vstab_id, "Span", "XSec_1", 11.195)
    vsp.SetParmVal(vstab_id, "Root_Chord", "XSec_1", 8.60)
    vsp.SetParmVal(vstab_id, "Tip_Chord", "XSec_1", 2.80)
    vsp.SetParmVal(vstab_id, "Sweep", "XSec_1", 34.0)
    vsp.SetParmVal(vstab_id, "Sweep_Location", "XSec_1", 0.0)
    vsp.SetParmVal(vstab_id, "ThickChord", "XSecCurve_0", 0.11)
    vsp.SetParmVal(vstab_id, "ThickChord", "XSecCurve_1", 0.09)
    vsp.Update()

    # 5. Twin GE CF6-80C2 Nacelles (y = ±7.8 m, Ø 2.67 m, L = 4.65 m; FineRatio = L/R = 3.483)
    nac_id = vsp.AddGeom("POD", wing_id)
    vsp.SetGeomName(nac_id, "Nacelles_CF6_80C2_Twin")
    vsp.SetParmVal(nac_id, "X_Rel_Location", "XForm", 20.5)
    vsp.SetParmVal(nac_id, "Y_Rel_Location", "XForm", 7.8)
    vsp.SetParmVal(nac_id, "Z_Rel_Location", "XForm", -1.95)
    vsp.SetParmVal(nac_id, "Length", "Design", 4.65)
    vsp.SetParmVal(nac_id, "FineRatio", "Design", 3.483)
    vsp.SetParmVal(vsp.FindParm(nac_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)

    vsp.Update()
    vsp.WriteVSPFile(out_path, vsp.SET_ALL)
    print(f"Saved OpenVSP baseline: {out_path}")

    comp_res = vsp.ComputeCompGeom(vsp.SET_ALL, False, 0)
    total_wet = vsp.GetDoubleResults(comp_res, "Total_Wet_Area")
    if total_wet:
        print(f"CompGeom total wetted area: {total_wet[0]:.2f} m^2")


def run_vspaero():
    comp_geom = "VSPAEROComputeGeometry"
    vsp.SetAnalysisInputDefaults(comp_geom)
    vsp.SetIntAnalysisInput(comp_geom, "AnalysisMethod", [vsp.VORTEX_LATTICE])
    vsp.ExecAnalysis(comp_geom)

    sweep = "VSPAEROSweep"
    vsp.SetAnalysisInputDefaults(sweep)
    vsp.SetDoubleAnalysisInput(sweep, "AlphaStart", [-4.0])
    vsp.SetDoubleAnalysisInput(sweep, "AlphaEnd", [14.0])
    vsp.SetIntAnalysisInput(sweep, "AlphaNpts", [10])
    vsp.SetDoubleAnalysisInput(sweep, "MachStart", [0.80])
    vsp.SetIntAnalysisInput(sweep, "MachNpts", [1])
    vsp.SetDoubleAnalysisInput(sweep, "Sref", [283.3])
    vsp.SetDoubleAnalysisInput(sweep, "bref", [47.57])
    vsp.SetDoubleAnalysisInput(sweep, "cref", [6.35])
    vsp.SetDoubleAnalysisInput(sweep, "Xcg", [24.61])
    res_id = vsp.ExecAnalysis(sweep)
    polar_csv = os.path.join("models", "Boeing_767-300_VSPAERO_Polar.csv")
    vsp.WriteResultsCSVFile(res_id, polar_csv)
    print(f"VSPAERO polar written: {polar_csv}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="models/Boeing_767-300_Baseline.vsp3")
    parser.add_argument("--run-vspaero", action="store_true")
    args = parser.parse_args()
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    build_model(args.out)
    if args.run_vspaero:
        run_vspaero()
