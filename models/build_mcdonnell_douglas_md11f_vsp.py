#!/usr/bin/env python3
"""
Baseline McDonnell Douglas MD-11F — OpenVSP 3.x Python API Builder & VSPAERO Runner
Alternative ADG IV widebody trijet-CF6-80C2 baseline for DwU trade study.

Usage:
    python3 models/build_mcdonnell_douglas_md11f_vsp.py
    python3 models/build_mcdonnell_douglas_md11f_vsp.py --run-vspaero
"""

import argparse
import os
import sys

try:
    import openvsp as vsp
except ImportError:
    print("ERROR: OpenVSP Python bindings ('openvsp') are not installed in this environment.")
    print("Run via OpenVSP AngelScript CLI instead: vspscript -script models/build_mcdonnell_douglas_md11f.vspscript")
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
    vsp.SetGeomName(fuse_id, "Fuselage_MD11F")
    vsp.SetParmVal(fuse_id, "Length", "Design", fuse_len)
    f_surf = vsp.GetXSecSurf(fuse_id, 0)
    while vsp.GetNumXSec(f_surf) < 10:
        vsp.InsertXSec(fuse_id, 2, vsp.XS_SUPER_ELLIPSE)

    fuse_stations = [
        (0.00,  -0.35, 0.06,     0.06,     vsp.XS_POINT, 2.0),
        (2.80,  -0.22, 3.40,     3.20,     vsp.XS_ELLIPSE, 2.0),
        (6.80,  -0.04, 5.45,     5.40,     vsp.XS_SUPER_ELLIPSE, 2.08),
        (11.40,  0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (19.80,  0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (28.50,  0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (37.50,  0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (46.80,  0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (54.40,  0.65, 3.85,     4.25,     vsp.XS_ELLIPSE, 2.0),
        (61.62,  1.20, 0.72,     0.82,     vsp.XS_ELLIPSE, 2.0),
    ]
    for i, (x, z, w, h, st, sn) in enumerate(fuse_stations):
        set_fuse_station(f_surf, i, x / fuse_len, z / fuse_len, w, h, st, sn)

    wing_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(wing_id, "Main_Wing_MD11F")
    vsp.SetParmVal(wing_id, "X_Rel_Location", "XForm", 21.8)
    vsp.SetParmVal(wing_id, "Z_Rel_Location", "XForm", -1.15)
    vsp.SetParmVal(vsp.FindParm(wing_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)
    vsp.InsertXSec(wing_id, 1, vsp.XS_FOUR_SERIES)
    vsp.InsertXSec(wing_id, 2, vsp.XS_FOUR_SERIES)
    vsp.SetDriverGroup(wing_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.SetDriverGroup(wing_id, 2, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.SetDriverGroup(wing_id, 3, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()

    vsp.SetParmVal(wing_id, "Span", "XSec_1", 8.446)
    vsp.SetParmVal(wing_id, "Root_Chord", "XSec_1", 10.65)
    vsp.SetParmVal(wing_id, "Tip_Chord", "XSec_1", 7.45)
    vsp.SetParmVal(wing_id, "Sweep", "XSec_1", 35.0)
    vsp.SetParmVal(wing_id, "Sweep_Location", "XSec_1", 0.25)
    vsp.SetParmVal(wing_id, "Dihedral", "XSec_1", 6.0)
    vsp.SetParmVal(wing_id, "Twist", "XSec_1", 2.0)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_0", 0.02)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_0", 0.14)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_1", 0.02)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_1", 0.115)
    vsp.Update()

    vsp.SetParmVal(wing_id, "Span", "XSec_2", 17.144)
    vsp.SetParmVal(wing_id, "Root_Chord", "XSec_2", 7.45)
    vsp.SetParmVal(wing_id, "Tip_Chord", "XSec_2", 2.65)
    vsp.SetParmVal(wing_id, "Sweep", "XSec_2", 35.0)
    vsp.SetParmVal(wing_id, "Sweep_Location", "XSec_2", 0.25)
    vsp.SetParmVal(wing_id, "Dihedral", "XSec_2", 6.0)
    vsp.SetParmVal(wing_id, "Twist", "XSec_2", -2.5)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_2", 0.015)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_2", 0.095)
    vsp.Update()

    vsp.SetParmVal(wing_id, "Span", "XSec_3", 2.60)
    vsp.SetParmVal(wing_id, "Root_Chord", "XSec_3", 2.65)
    vsp.SetParmVal(wing_id, "Tip_Chord", "XSec_3", 1.10)
    vsp.SetParmVal(wing_id, "Sweep", "XSec_3", 38.0)
    vsp.SetParmVal(wing_id, "Sweep_Location", "XSec_3", 0.25)
    vsp.SetParmVal(wing_id, "Dihedral", "XSec_3", 78.0)
    vsp.SetParmVal(wing_id, "Twist", "XSec_3", 0.0)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_3", 0.0)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_3", 0.08)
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
    vsp.SetParmVal(hstab_id, "ThickChord", "XSecCurve_0", 0.10)
    vsp.SetParmVal(hstab_id, "ThickChord", "XSecCurve_1", 0.09)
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
    vsp.SetParmVal(vstab_id, "ThickChord", "XSecCurve_0", 0.115)
    vsp.SetParmVal(vstab_id, "ThickChord", "XSecCurve_1", 0.09)
    vsp.Update()

    nac_wing_id = vsp.AddGeom("POD", wing_id)
    vsp.SetGeomName(nac_wing_id, "Nacelles_CF6_80C2_Wing_Pair")
    vsp.SetParmVal(nac_wing_id, "X_Rel_Location", "XForm", 24.4)
    vsp.SetParmVal(nac_wing_id, "Y_Rel_Location", "XForm", 9.3)
    vsp.SetParmVal(nac_wing_id, "Z_Rel_Location", "XForm", -2.15)
    vsp.SetParmVal(nac_wing_id, "Length", "Design", 4.65)
    vsp.SetParmVal(nac_wing_id, "FineRatio", "Design", 3.483)
    vsp.SetParmVal(vsp.FindParm(nac_wing_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)

    nac_tail_id = vsp.AddGeom("POD", vstab_id)
    vsp.SetGeomName(nac_tail_id, "Nacelle_CF6_80C2_Tail_No2")
    vsp.SetParmVal(nac_tail_id, "X_Rel_Location", "XForm", 49.6)
    vsp.SetParmVal(nac_tail_id, "Y_Rel_Location", "XForm", 0.0)
    vsp.SetParmVal(nac_tail_id, "Z_Rel_Location", "XForm", 5.45)
    vsp.SetParmVal(nac_tail_id, "Length", "Design", 8.40)
    vsp.SetParmVal(nac_tail_id, "FineRatio", "Design", 6.292)
    vsp.SetParmVal(vsp.FindParm(nac_tail_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_NONE)

    vsp.Update()
    vsp.WriteVSPFile(out_path, vsp.SET_ALL)
    print(f"Saved OpenVSP model: {out_path}")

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
    vsp.SetDoubleAnalysisInput(sweep, "Sref", [338.9])
    vsp.SetDoubleAnalysisInput(sweep, "bref", [51.97])
    vsp.SetDoubleAnalysisInput(sweep, "cref", [7.10])
    vsp.SetDoubleAnalysisInput(sweep, "Xcg", [27.90])
    res_id = vsp.ExecAnalysis(sweep)
    polar_csv = os.path.join("models", "McDonnell_Douglas_MD-11F_VSPAERO_Polar.csv")
    vsp.WriteResultsCSVFile(res_id, polar_csv)
    print(f"VSPAERO polar written: {polar_csv}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="models/McDonnell_Douglas_MD-11F_Baseline.vsp3")
    parser.add_argument("--run-vspaero", action="store_true")
    args = parser.parse_args()
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    build_model(args.out)
    if args.run_vspaero:
        run_vspaero()
