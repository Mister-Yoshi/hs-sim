# Loopt hs_bouw_route.py na buiten Unreal, met een nep-module 'unreal' (tools/test/unreal.py).
# python3 tools/test/ue_nalopen.py [data/route-....json]
import os, sys
HIER = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HIER, "..", ".."))
sys.path[:0] = [HIER, os.path.join(ROOT, "HSSim", "Content", "Python")]
import unreal, hs_bouw_route  # noqa: E401
pad = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "data", "route-rutledge-centraal-rutledge-airport.json")
hs_bouw_route.bouw(pad)
print("actoren:", unreal.COUNT["actors"], "stukken in InstancedStaticMesh:", unreal.COUNT["inst"])
assert unreal.COUNT["inst"] > 1000, "te weinig stukken"
print("✓ nagelopen zonder fouten")
