#!/usr/bin/env python3
"""
APEX-LNG — OpenVSP 3.x Python API Model Builder & VSPAERO Polar Runner
FAA ADG IV Widebody Cryogenic Freighter (767-300F / GE CF6-80C2 Class)
Synced 1:1 with repository schema v5 (src/data/seedData.ts).

Requires OpenVSP Python bindings (`pip install openvsp` or bundled OpenVSP Python).
Usage:
    python3 models/build_apex_lng_vsp.py
    python3 models/build_apex_lng_vsp.py --run-vspaero
"""

import argparse
import os
import sys

try:
    import openvsp as vsp
except ImportError:
    print("ERROR: OpenVSP Python bindings ('openvsp') are not installed in this environment.")
    print("Run via OpenVSP AngelScript CLI instead: vspscript -script models/build_apex_lng.vspscript")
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

    fuse_len = 54.9
    crown_z = 5.41 / 2.0 - 0.14  # 2.565 m fuselage upper crown blend

    # 1. Fuselage (XSec_0..XSec_9)
    fuse_id = vsp.AddGeom("FUSELAGE")
    vsp.SetGeomName(fuse_id, "Fuselage_ADG_IV")
    vsp.SetParmVal(fuse_id, "Length", "Design", fuse_len)
    f_surf = vsp.GetXSecSurf(fuse_id, 0)
    while vsp.GetNumXSec(f_surf) < 10:
        vsp.InsertXSec(fuse_id, 2, vsp.XS_SUPER_ELLIPSE)

    fuse_stations = [
        (0.0,  -0.45, 0.06, 0.06, vsp.XS_POINT, 2.0),
        (2.6,  -0.28, 2.85, 2.65, vsp.XS_ELLIPSE, 2.0),
        (6.2,  -0.06, 4.60, 4.68, vsp.XS_SUPER_ELLIPSE, 2.3),
        (10.4,  0.00, 5.03, 5.41, vsp.XS_SUPER_ELLIPSE, 2.35),
        (16.8,  0.00, 5.03, 5.41, vsp.XS_SUPER_ELLIPSE, 2.35),
        (22.8,  0.00, 5.03, 5.41, vsp.XS_SUPER_ELLIPSE, 2.35),
        (31.6,  0.00, 5.03, 5.41, vsp.XS_SUPER_ELLIPSE, 2.35),
        (41.2,  0.00, 5.03, 5.41, vsp.XS_SUPER_ELLIPSE, 2.35),
        (48.0,  0.55, 3.15, 3.65, vsp.XS_ELLIPSE, 2.0),
        (54.9,  1.05, 0.55, 0.62, vsp.XS_ELLIPSE, 2.0),
    ]
    for i, (x, z, w, h, st, sn) in enumerate(fuse_stations):
        set_fuse_station(f_surf, i, x / fuse_len, z / fuse_len, w, h, st, sn)

    # 2. Dorsal conformal spine fairing (D_0..D_6, crown +1.323 m above barrel)
    dorsal_id = vsp.AddGeom("FUSELAGE", fuse_id)
    vsp.SetGeomName(dorsal_id, "Dorsal_Conformal_Spine_Fairing")
    dorsal_len = 28.6
    vsp.SetParmVal(dorsal_id, "X_Rel_Location", "XForm", 11.4)
    vsp.SetParmVal(dorsal_id, "Z_Rel_Location", "XForm", crown_z)
    vsp.SetParmVal(dorsal_id, "Length", "Design", dorsal_len)
    d_surf = vsp.GetXSecSurf(dorsal_id, 0)
    while vsp.GetNumXSec(d_surf) < 7:
        vsp.InsertXSec(dorsal_id, 2, vsp.XS_SUPER_ELLIPSE)

    dorsal_stations = [
        (0.0,  0.000, 0.70, 0.20, vsp.XS_ELLIPSE, 2.0),
        (3.4,  0.005, 3.10, 2.30, vsp.XS_SUPER_ELLIPSE, 2.4),
        (8.2,  0.005, 3.30, 2.56, vsp.XS_SUPER_ELLIPSE, 2.6),
        (14.0, 0.005, 3.30, 2.64, vsp.XS_SUPER_ELLIPSE, 2.6),
        (19.8, 0.005, 3.30, 2.56, vsp.XS_SUPER_ELLIPSE, 2.6),
        (24.8, 0.005, 3.05, 2.24, vsp.XS_SUPER_ELLIPSE, 2.4),
        (28.6, 0.000, 0.65, 0.16, vsp.XS_ELLIPSE, 2.0),
    ]
    for i, (x, z, w, h, st, sn) in enumerate(dorsal_stations):
        set_fuse_station(d_surf, i, x / dorsal_len, z, w, h, st, sn)

    # 3. Internal Al-Li 2195 vessel (x = 14.2..37.2 m, D = 2.30 m; FineRatio = L/R = 20.0)
    tank_id = vsp.AddGeom("POD", dorsal_id)
    vsp.SetGeomName(tank_id, "LNG_Vessel_AlLi2195_92mm_MLI")
    vsp.SetParmVal(tank_id, "X_Rel_Location", "XForm", 14.2)
    vsp.SetParmVal(tank_id, "Z_Rel_Location", "XForm", 2.71)
    vsp.SetParmVal(tank_id, "Length", "Design", 23.0)
    vsp.SetParmVal(tank_id, "FineRatio", "Design", 20.0)

    # 4. Main Wing (47.6 m span, S_ref ≈ 283 m², ADG IV)
    wing_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(wing_id, "Main_Wing_ADG_IV")
    vsp.SetParmVal(wing_id, "X_Rel_Location", "XForm", 19.2)
    vsp.SetParmVal(wing_id, "Z_Rel_Location", "XForm", -0.95)
    vsp.SetParmVal(vsp.FindParm(wing_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)
    vsp.InsertXSec(wing_id, 1, vsp.XS_FOUR_SERIES)
    vsp.InsertXSec(wing_id, 2, vsp.XS_FOUR_SERIES)

    vsp.SetDriverGroup(wing_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.SetDriverGroup(wing_id, 2, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.SetDriverGroup(wing_id, 3, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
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

    vsp.SetParmVal(wing_id, "Span", "XSec_2", 16.289)
    vsp.SetParmVal(wing_id, "Root_Chord", "XSec_2", 7.05)
    vsp.SetParmVal(wing_id, "Tip_Chord", "XSec_2", 2.50)
    vsp.SetParmVal(wing_id, "Sweep", "XSec_2", 31.5)
    vsp.SetParmVal(wing_id, "Sweep_Location", "XSec_2", 0.0)
    vsp.SetParmVal(wing_id, "Dihedral", "XSec_2", 6.0)
    vsp.SetParmVal(wing_id, "Twist", "XSec_2", -2.5)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_2", 0.015)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_2", 0.10)
    vsp.Update()

    vsp.SetParmVal(wing_id, "Span", "XSec_3", 2.2)
    vsp.SetParmVal(wing_id, "Root_Chord", "XSec_3", 2.50)
    vsp.SetParmVal(wing_id, "Tip_Chord", "XSec_3", 1.05)
    vsp.SetParmVal(wing_id, "Sweep", "XSec_3", 36.0)
    vsp.SetParmVal(wing_id, "Sweep_Location", "XSec_3", 0.0)
    vsp.SetParmVal(wing_id, "Dihedral", "XSec_3", 78.0)
    vsp.SetParmVal(wing_id, "Twist", "XSec_3", 0.0)
    vsp.SetParmVal(wing_id, "Camber", "XSecCurve_3", 0.0)
    vsp.SetParmVal(wing_id, "ThickChord", "XSecCurve_3", 0.08)
    vsp.Update()

    # 5. Horizontal & Vertical Stabilizers
    hstab_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(hstab_id, "Horizontal_Stabilizer")
    vsp.SetParmVal(hstab_id, "X_Rel_Location", "XForm", 46.2)
    vsp.SetParmVal(hstab_id, "Z_Rel_Location", "XForm", 0.95)
    vsp.SetParmVal(vsp.FindParm(hstab_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_XZ)
    vsp.SetDriverGroup(hstab_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.SetParmVal(hstab_id, "Span", "XSec_1", 9.391)
    vsp.SetParmVal(hstab_id, "Root_Chord", "XSec_1", 4.90)
    vsp.SetParmVal(hstab_id, "Tip_Chord", "XSec_1", 1.85)
    vsp.SetParmVal(hstab_id, "Sweep", "XSec_1", 31.5)
    vsp.SetParmVal(hstab_id, "Sweep_Location", "XSec_1", 0.0)
    vsp.SetParmVal(hstab_id, "Dihedral", "XSec_1", 8.0)
    vsp.SetParmVal(hstab_id, "ThickChord", "XSecCurve_0", 0.10)
    vsp.SetParmVal(hstab_id, "ThickChord", "XSecCurve_1", 0.09)

    vstab_id = vsp.AddGeom("WING", fuse_id)
    vsp.SetGeomName(vstab_id, "Vertical_Stabilizer")
    vsp.SetParmVal(vstab_id, "X_Rel_Location", "XForm", 43.2)
    vsp.SetParmVal(vstab_id, "Z_Rel_Location", "XForm", 1.95)
    vsp.SetParmVal(vstab_id, "X_Rel_Rotation", "XForm", 90.0)
    vsp.SetParmVal(vsp.FindParm(vstab_id, "Sym_Planar_Flag", "Sym"), vsp.SYM_NONE)
    vsp.SetDriverGroup(vstab_id, 1, vsp.SPAN_WSECT_DRIVER, vsp.ROOTC_WSECT_DRIVER, vsp.TIPC_WSECT_DRIVER)
    vsp.SetParmVal(vstab_id, "Span", "XSec_1", 11.2)
    vsp.SetParmVal(vstab_id, "Root_Chord", "XSec_1", 8.60)
    vsp.SetParmVal(vstab_id, "Tip_Chord", "XSec_1", 2.80)
    vsp.SetParmVal(vstab_id, "Sweep", "XSec_1", 34.0)
    vsp.SetParmVal(vstab_id, "Sweep_Location", "XSec_1", 0.0)
    vsp.SetParmVal(vstab_id, "ThickChord", "XSecCurve_0", 0.11)
    vsp.SetParmVal(vstab_id, "ThickChord", "XSecCurve_1", 0.09)

    # 6. Twin GE CF6-80C2 Class Nacelles (y = ±7.8 m, Ø 2.72 m; FineRatio = L/R = 3.603)
    nac_id = vsp.AddGeom("POD", wing_id)
    vsp.SetGeomName(nac_id, "Nacelles_CF6_80C2_Twin")
    vsp.SetParmVal(nac_id, "X_Rel_Location", "XForm", 20.5)
    vsp.SetParmVal(nac_id, "Y_Rel_Location", "XForm", 7.8)
    vsp.SetParmVal(nac_id, "Z_Rel_Location", "XForm", -1.95)
    vsp.SetParmVal(nac_id, "Length", "Design", 4.9)
    vsp.SetParmVal(nac_id, "FineRatio", "Design", 3.603)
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
    vsp.SetDoubleAnalysisInput(sweep, "Sref", [283.3])
    vsp.SetDoubleAnalysisInput(sweep, "bref", [47.6])
    vsp.SetDoubleAnalysisInput(sweep, "cref", [6.35])
    vsp.SetDoubleAnalysisInput(sweep, "Xcg", [24.61])
    res_id = vsp.ExecAnalysis(sweep)
    polar_csv = os.path.join("models", "APEX-LNG_VSPAERO_Polar.csv")
    vsp.WriteResultsCSVFile(res_id, polar_csv)
    print(f"VSPAERO polar written: {polar_csv}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default="models/APEX-LNG_ADG_IV.vsp3")
    parser.add_argument("--run-vspaero", action="store_true")
    args = parser.parse_args()
    os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
    build_model(args.out)
    if args.run_vspaero:
        run_vspaero()
