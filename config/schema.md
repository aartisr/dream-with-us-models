# Configuration Schema (`config/`)

All geometric inputs are in **SI meters** (`+X` aft from nose, `+Y` starboard, `+Z` up).

## `fuselage_xsec.csv`
| Column | Unit / Values | Notes |
| --- | --- | --- |
| `station_id` | string | Ordered front-to-back (`XSec_0` .. `XSec_N`) |
| `x_loc_m` | m | Strictly increasing longitudinal distance from nose tip (`0.000`) |
| `full_width_m` | m | Total left-to-right width (`Super_Width` in OpenVSP) |
| `full_height_m` | m | Total bottom-to-top height (`Super_Height` in OpenVSP) |
| `z_center_offset_m` | m | Vertical centerline shift relative to constant barrel axis (`Z = 0`) |
| `top_tan_deg` / `bot_tan_deg` | deg | Crown and belly longitudinal tangent angles |
| `shape_type` | enum | `Point`, `Ellipse`, `SuperEllipse` |
| `super_m` | float | OpenVSP super-ellipse exponent (`2.0` = ellipse, `2.3–2.35` = rounded freighter barrel) |
| `source_type` | enum | `published_macro_dim_conceptual_station` or `conceptual_parametric` |
| `notes` | text | Engineering landmark description |

## `fairing_xsec.csv`
Eliminates the legacy `Height_m` half-height ambiguity by storing **both**:
- `height_above_crown_m`: vertical protrusion **above** the barrel crown line (`crown_z_m = 2.705 m`).
- `full_super_height_m`: exact OpenVSP `Super_Height` (`2 × height_above_crown_m`) when centered on `Z = crown_z_m`.
