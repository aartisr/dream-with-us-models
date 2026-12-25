#!/usr/bin/env python3
"""
Baseline Airbus A300-600F — OpenVSP 3.x Python API Model Builder & VSPAERO Runner
Alternative ADG IV widebody twin-CF6-80C2 baseline for DwU trade study.

Usage:
    python3 models/build_airbus_a300_600f_vsp.py
    python3 models/build_airbus_a300_600f_vsp.py --run-vspaero
"""

import argparse
import os
import sys

try:
    import openvsp as vsp
except ImportError:
    print("ERROR: OpenVSP Python bindings ('openvsp') are not installed in this environment.")
    print("Run via OpenVSP AngelScript CLI instead: vspscript -script models/build_airbus_a300_600f.vspscript")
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

    fuse_id = vsp.AddGeom("FUSELAGE")
    vsp.SetGeomName(fuse_id, "Fuselage_A300_600F")
    vsp.SetParmVal(fuse_id, "Length", "Design", fuse_len)
    f_surf = vsp.GetXSecSurf(fuse_id, 0)
    while vsp.GetNumXSec(f_surf) < 10:
        vsp.InsertXSec(fuse_id, 2, vsp.XS_SUPER_ELLIPSE)

    fuse_stations = [
        (0.00,  -0.40, 0.06,     0.06,     vsp.XS_POINT, 2.0),
        (2.50,  -0.25, 3.20,     3.00,     vsp.XS_ELLIPSE, 2.0),
        (6.10,  -0.05, 5.15,     5.10,     vsp.XS_SUPER_ELLIPSE, 2.1),
        (10.20,  0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (17.50,  0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (24.00,  0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (32.00,  0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (40.40,  0.00, fuse_dia, fuse_dia, vsp.XS_ELLIPSE, 2.0),
        (47.40,  0.60, 3.45,     3.80,     vsp.XS_ELLIPSE, 2.0),
        (54.08,  1.15, 0.58,     0.64,     vsp.XS_ELLIPSE, 2.0),
    ]
    for i, (x, z, w, h, st, sn) in enumerate(fuse_stations):
        set_fuse_station(f_surf, i, x / fuse_len, z / fuse_len, w, h, st, sn)

    wing_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(wing_id, "Main_Wing_A300_600F")
    vsp.SetParmVal(wing_id, "X_Rel_Location", "XForm", 18.8)
    vsp.SetParmVal(wing_id, "Z_Rel_Location", "XForm", -1.15)
    vsp.SetParmVal(vsp.FindParm(wing_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)
    vsp.InsertXSec(wing_id, 1, vsp.XS_FOUR_SERIES)
    vsp.SetDriverGroup(wing_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.SetDriverGroup(wing_id, 2, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.Update()

    vsp.SetParmVal(wing_id, "Span", "XSec_1", 7.431)
    vsp.SetParmVal(wing_id, "Root_Chord", "XSec_1", 9.80)
    vsp.SetParmVal(wing_id, "Tip_Chord", "XSec_1", 6.95)
    vsp.SetParmVal(wing_id, "Sweep", "XSec_1", 28.0)
    vsp.SetParmVal(wing_id, "Sweep_Location", "XSec_1", 0.25)
    vsp.SetParmVal(wing_id, "Dihedral", "XSec_1", 5.2)
    vsp.SetParmVal(wing_id, "Twist", "XSec_1", 2.0)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_0", 0.02)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_0", 0.145)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_1", 0.02)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_1", 0.12)
    vsp.Update()

    vsp.SetParmVal(wing_id, "Span", "XSec_2", 15.082)
    vsp.SetParmVal(wing_id, "Root_Chord", "XSec_2", 6.95)
    vsp.SetParmVal(wing_id, "Tip_Chord", "XSec_2", 2.10)
    vsp.SetParmVal(wing_id, "Sweep", "XSec_2", 28.0)
    vsp.SetParmVal(wing_id, "Sweep_Location", "XSec_2", 0.25)
    vsp.SetParmVal(wing_id, "Dihedral", "XSec_2", 5.2)
    vsp.SetParmVal(wing_id, "Twist", "XSec_2", -2.5)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_2", 0.015)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_2", 0.105)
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
    vsp.SetParmVal(hstab_id, "ThickChord", "XSecCurve_0", 0.10)
    vsp.SetParmVal(hstab_id, "ThickChord", "XSecCurve_1", 0.09)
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
    vsp.SetParmVal(vstab_id, "ThickChord", "XSecCurve_0", 0.11)
    vsp.SetParmVal(vstab_id, "ThickChord", "XSecCurve_1", 0.09)
    vsp.Update()

    nac_id = vsp.AddGeom("POD", wing_id)
    vsp.SetGeomName(nac_id, "Nacelles_CF6_80C2_Twin")
    vsp.SetParmVal(nac_id, "X_Rel_Location", "XForm", 20.1)
    vsp.SetParmVal(nac_id, "Y_Rel_Location", "XForm", 7.8)
    vsp.SetParmVal(nac_id, "Z_Rel_Location", "XForm", -2.15)
    vsp.SetParmVal(nac_id, "Length", "Design", 4.65)
    vsp.SetParmVal(nac_id, "FineRatio", "Design", 3.483)
    vsp.SetParmVal(vsp.FindParm(nac_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)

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
    vsp.SetDoubleAnalysisInput(sweep, "Sref", [260.0])
    vsp.SetDoubleAnalysisInput(sweep, "bref", [44.84])
    vsp.SetDoubleAnalysisInput(sweep, "cref", [6.60])
    vsp.SetDoubleAnalysisInput(sweep, "Xcg", [24.20])
    res_id = vsp.ExecAnalysis(sweep)
    polar_csv = os.path.join("models", "Airbus_A300-600F_VSPAERO_Polar.csv")
    vsp.WriteResultsCSVFile(res_id, polar_csv)
    print(f"VSPAERO polar written: {polar_csv}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="models/Airbus_A300-600F_Baseline.vsp3")
    parser.add_argument("--run-vspaero", action="store_true")
    args = parser.parse_args()
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    build_model(args.out)
    if args.run_vspaero:
        run_vspaero()
