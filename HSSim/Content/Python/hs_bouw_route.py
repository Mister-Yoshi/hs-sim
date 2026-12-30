# HS Sim - route uit HS Net in een UE5-level zetten (editor-script, Python).
#
# Gebruik in de Unreal Editor (Edit > Plugins: "Python Editor Script Plugin" aan):
#   Output Log, kies "Python" en typ:
#     import hs_bouw_route; hs_bouw_route.bouw(r"C:/pad/naar/hs-sim/data/route-rutledge-centraal-rutledge-airport.json")
#   Of: File > Execute Python Script... en kies dit bestand (vul dan eerst ROUTE hieronder in).
#   Dit bestand staat in HSSim/Content/Python: Unreal zet die map zelf op het Python-pad.
#
# Wat het doet: leest het routebestand van tools/hsroute.mjs en zet in het open level
#   rails, dwarsliggers en ballast (InstancedStaticMesh), perrons, portalen en rijdraden, seinen, borden en Eurobalises.
# Alles is voorlopig gebouwd uit de standaardvormen van de engine (/Engine/BasicShapes/Cube en Sphere),
# zodat het meteen werkt zonder eigen modellen; je kunt ze later per soort vervangen door echte meshes.
# Alles komt in de map "HS" in de Outliner; opnieuw bouwen haalt eerst de oude HS-actoren weg.
#
# Assen: het routebestand is in meters, x langs de route, y links, z omhoog. UE: X = x*100, Y = -y*100, Z = z*100 (cm, Y naar rechts).
# Eerste versie: geschreven zonder het in UE te kunnen draaien. Loopt iets vast, kopieer dan de foutmelding uit de Output Log.

import json
import math

import unreal

ROUTE = r""          # standaardpad als je het script via File > Execute Python Script draait
MAP = "HS"           # map in de Outliner
CM = 100.0

CUBE = "/Engine/BasicShapes/Cube.Cube"          # 100 x 100 x 100 cm, midden in de oorsprong
SPHERE = "/Engine/BasicShapes/Sphere.Sphere"    # doorsnede 100 cm
BASIS = "/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"
KLEUREN = {
    "rail": (0.55, 0.57, 0.6), "dwarsligger": (0.22, 0.21, 0.2), "ballast": (0.3, 0.29, 0.27),
    "perron": (0.42, 0.41, 0.4), "perronrand": (1.0, 1.0, 1.0), "mast": (0.5, 0.53, 0.57), "draad": (0.05, 0.05, 0.06),
    "zwart": (0.02, 0.02, 0.02), "groen": (0.12, 0.83, 0.54), "geel": (1.0, 0.79, 0.09), "rood": (1.0, 0.19, 0.19), "uit": (0.06, 0.06, 0.06),
    "balise": (1.0, 0.79, 0.09), "wit": (0.95, 0.95, 0.95),
}

actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
assets = unreal.AssetToolsHelpers.get_asset_tools()


def ue(x, y, z=0.0):
    return unreal.Vector(x * CM, -y * CM, z * CM)


def yaw_deg(dx, dy):
    # richting in het routebestand (y links) naar UE-yaw (Y rechts)
    return -math.degrees(math.atan2(dy, dx))


def tf(x, y, z, yaw, sx, sy, sz):
    # sx, sy, sz in meters (de kubus is 1 m)
    return unreal.Transform(location=ue(x, y, z), rotation=unreal.Rotator(roll=0.0, pitch=0.0, yaw=yaw), scale=unreal.Vector(sx, sy, sz))


_mats = {}


def mat(naam):
    """Materiaal-instantie op BasicShapeMaterial met een kleur; valt terug op het standaardmateriaal."""
    if naam in _mats:
        return _mats[naam]
    pad = "/Game/HS/Materialen"
    asset = "MI_HS_" + naam
    m = None
    try:
        if unreal.EditorAssetLibrary.does_asset_exist(pad + "/" + asset):
            m = unreal.EditorAssetLibrary.load_asset(pad + "/" + asset)
        else:
            m = assets.create_asset(asset, pad, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
            unreal.MaterialEditingLibrary.set_material_instance_parent(m, unreal.EditorAssetLibrary.load_asset(BASIS))
            r, g, b = KLEUREN.get(naam, (0.8, 0.8, 0.8))
            unreal.MaterialEditingLibrary.set_material_instance_vector_parameter_value(m, "Color", unreal.LinearColor(r, g, b, 1.0))
            unreal.EditorAssetLibrary.save_loaded_asset(m)
    except Exception as e:  # noqa: BLE001
        unreal.log_warning("HS: materiaal %s niet gemaakt (%s), standaard gebruikt" % (naam, e))
        m = None
    _mats[naam] = m
    return m


def opruimen():
    weg = [a for a in actors.get_all_level_actors() if str(a.get_folder_path()).startswith(MAP)]
    for a in weg:
        actors.destroy_actor(a)
    if weg:
        unreal.log("HS: %d oude actoren weggehaald" % len(weg))


def ism(label, mesh_pad, transforms, kleur, map_sub=""):
    """Eén actor met een InstancedStaticMeshComponent voor veel gelijke stukken (rails, dwarsliggers, portalen ...)."""
    if not transforms:
        return None
    a = actors.spawn_actor_from_class(unreal.Actor, unreal.Vector(0, 0, 0))
    a.set_actor_label("HS " + label)
    a.set_folder_path(MAP + ("/" + map_sub if map_sub else ""))
    sds = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
    root = sds.k2_gather_subobject_data_for_instance(a)[0]
    params = unreal.AddNewSubobjectParams(parent_handle=root, new_class=unreal.InstancedStaticMeshComponent, blueprint_context=None)
    handle, fout = sds.add_new_subobject(params)
    if not fout.is_empty():
        unreal.log_error("HS: component voor %s mislukt: %s" % (label, fout))
        return a
    comp = unreal.SubobjectDataBlueprintFunctionLibrary.get_object(unreal.SubobjectDataBlueprintFunctionLibrary.get_data(handle))
    comp.set_static_mesh(unreal.EditorAssetLibrary.load_asset(mesh_pad))
    m = mat(kleur)
    if m:
        comp.set_material(0, m)
    comp.set_collision_enabled(unreal.CollisionEnabled.NO_COLLISION)
    comp.add_instances(transforms, False)
    unreal.log("HS: %s, %d stukken" % (label, len(transforms)))
    return a


def blok(label, x, y, z, yaw, sx, sy, sz, kleur, map_sub=""):
    a = actors.spawn_actor_from_class(unreal.StaticMeshActor, ue(x, y, z), unreal.Rotator(0.0, 0.0, yaw))
    a.set_actor_label("HS " + label)
    a.set_folder_path(MAP + ("/" + map_sub if map_sub else ""))
    c = a.static_mesh_component
    c.set_static_mesh(unreal.EditorAssetLibrary.load_asset(CUBE))
    c.set_world_scale3d(unreal.Vector(sx, sy, sz))
    m = mat(kleur)
    if m:
        c.set_material(0, m)
    return a


def stukken(pts, stap):
    """Een lijn van punten opknippen in stukken van ongeveer `stap` meter: (midden x, y, richting, lengte)."""
    for i in range(1, len(pts)):
        (x0, y0), (x1, y1) = pts[i - 1], pts[i]
        d = math.hypot(x1 - x0, y1 - y0)
        n = max(1, int(math.ceil(d / stap)))
        for k in range(n):
            ax, ay = x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n
            bx, by = x0 + (x1 - x0) * (k + 1) / n, y0 + (y1 - y0) * (k + 1) / n
            yield (ax + bx) / 2, (ay + by) / 2, math.atan2(by - ay, bx - ax), math.hypot(bx - ax, by - ay)


def bouw(pad=None):
    pad = pad or ROUTE
    if not pad:
        unreal.log_error("HS: geef het pad naar het routebestand: hs_bouw_route.bouw(r'.../route.json')")
        return
    with open(pad, encoding="utf-8") as f:
        R = json.load(f)
    unreal.log("HS: %s, %s -> %s, %.1f km" % (R["lijn"]["label"], R["van"]["naam"], R["naar"]["naam"], R["lengte"] / 1000))
    opruimen()
    with unreal.ScopedSlowTask(7, "HS-route bouwen") as taak:
        taak.make_dialog(True)

        # 1. sporen: twee rails (0,7175 m uit het midden), dwarsligger om de 0,6 m, ballastbed
        taak.enter_progress_frame(1, "Sporen")
        rails, liggers, ballast = [], [], []
        for s in R["sporen"]:
            for x, y, h, d in stukken(s["pts"], 4.0):
                c, sn = math.cos(h), math.sin(h)
                for o in (-0.7175, 0.7175):
                    rails.append(tf(x - sn * o, y + c * o, 0.08, math.degrees(-h), d + 0.02, 0.07, 0.16))
                ballast.append(tf(x, y, -0.28, math.degrees(-h), d + 0.05, 4.4, 0.3))
            for x, y, h, d in stukken(s["pts"], 0.6):
                liggers.append(tf(x, y, -0.06, math.degrees(-h), 0.26, 2.6, 0.16))
        ism("Rails", CUBE, rails, "rail", "Spoor")
        ism("Dwarsliggers", CUBE, liggers, "dwarsligger", "Spoor")
        ism("Ballast", CUBE, ballast, "ballast", "Spoor")

        # 2. perrons (eilanden) met witte randen
        taak.enter_progress_frame(1, "Perrons")
        for i, p in enumerate(R["perrons"]):
            L, w, cx, cy = p["x1"] - p["x0"], p["y1"] - p["y0"], (p["x0"] + p["x1"]) / 2, (p["y0"] + p["y1"]) / 2
            blok("Perron %s %s" % (p["station"], "|".join(str(n) for n in p["sporen"])), cx, cy, 0.1, 0.0, L, w, 1.1, "perron", "Stations")
            for ye in (p["y0"] + 0.2, p["y1"] - 0.2):
                blok("Perronrand", cx, ye, 0.66, 0.0, L, 0.4, 0.02, "perronrand", "Stations")

        # 3. bovenleiding: portalen (twee masten en een balk) en rijdraden boven elk spoor
        taak.enter_progress_frame(1, "Bovenleiding")
        masten, balken, draden = [], [], []
        for p in R["portalen"]:
            masten += [tf(p["x"], p["ylinks"], 4.1, 0.0, 0.4, 0.4, 8.3), tf(p["x"], p["yrechts"], 4.1, 0.0, 0.4, 0.4, 8.3)]
            zwaar = p["e"] == "3"
            balken.append(tf(p["x"], (p["ylinks"] + p["yrechts"]) / 2, 8.0, 0.0, 0.45 if zwaar else 0.35, p["ylinks"] - p["yrechts"], 0.7 if zwaar else 0.5))
        H = R.get("rijdraadHoogte", 5.65)
        for s in R["sporen"]:
            for x, y, h, d in stukken(s["pts"], 20.0):
                for dz in (0.0, 1.25):
                    draden.append(tf(x, y, H + dz, math.degrees(-h), d, 0.03, 0.03))
        ism("Masten", CUBE, masten, "mast", "Bovenleiding")
        ism("Portaalbalken", CUBE, balken, "mast", "Bovenleiding")
        ism("Rijdraden", CUBE, draden, "draad", "Bovenleiding")

        # 4. seinen: mast, zwart paneel, drie lampen (groen boven, geel, rood), bovenpaneel; het beeld bij een vrije baan
        taak.enter_progress_frame(1, "Seinen")
        for s in R["seinen"]:
            blok("Sein %s mast" % s["naam"], s["x"], s["y"], 2.8, 0.0, 0.2, 0.2, 5.6, "mast", "Seinen")
            blok("Sein %s paneel" % s["naam"], s["x"], s["y"], 5.2, 0.0, 0.22, 0.86, 1.75, "zwart", "Seinen")
            blok("Sein %s bovenpaneel" % s["naam"], s["x"], s["y"], 6.45, 0.0, 0.2, 0.78, 0.58, "zwart", "Seinen")
            for i, k in enumerate(("g", "y", "r")):
                aan = s["beeld"] == k
                lamp = actors.spawn_actor_from_class(unreal.StaticMeshActor, ue(s["x"] - 0.14, s["y"], 5.75 - i * 0.55))
                lamp.set_actor_label("HS Sein %s lamp %s" % (s["naam"], k))
                lamp.set_folder_path(MAP + "/Seinen")
                lamp.static_mesh_component.set_static_mesh(unreal.EditorAssetLibrary.load_asset(SPHERE))
                lamp.static_mesh_component.set_world_scale3d(unreal.Vector(0.32, 0.32, 0.32))
                m = mat({"g": "groen", "y": "geel", "r": "rood"}[k] if aan else "uit")
                if m:
                    lamp.static_mesh_component.set_material(0, m)
                # tag met naam, soort en cijfer, zodat een Blueprint de seinen later kan schakelen
                lamp.tags = [unreal.Name("HS_Sein"), unreal.Name(s["naam"]), unreal.Name("lamp_" + k)]

        # 5. borden en Eurobalises
        taak.enter_progress_frame(1, "Borden en balises")
        for b in R["borden"]:
            if b["soort"] == "stopbord":
                blok("Stopbord", b["x"], b["y"], 2.6, 0.0, 0.05, 0.8, 0.8, "wit", "Borden")
            elif b["soort"] == "km":
                blok("Km %s" % b["tekst"], b["x"], b["y"], 1.2, 0.0, 0.05, 0.5, 0.7, "wit", "Borden")
            elif b["soort"] == "systeemgrens":
                blok("Bord %s" % b["boven"], b["x"], b["y"], 4.0, 0.0, 0.05, 1.2, 1.2, "zwart", "Borden")
                blok("Bord %s doorgestreept" % b["onder"], b["x"], b["y"], 2.7, 0.0, 0.05, 1.2, 1.2, "zwart", "Borden")
        for b in R["balises"]:
            blok("Eurobalise %s" % b["groep"], b["x"], b["y"], 0.1, 0.0, 0.5, 0.36, 0.12, "balise", "Borden")

        # 6. een markering waar de neus van de trein bij vertrek staat (de Nimbus importeer je apart, zie README)
        taak.enter_progress_frame(1, "Startplek")
        y0 = R["wisselstraten"]["vertrek"]["y"]
        start = actors.spawn_actor_from_class(unreal.TargetPoint, ue(0.0, y0, 0.2))
        start.set_actor_label("HS Start neus Nimbus (spoor %s)" % R["van"]["sp"])
        start.set_folder_path(MAP)
        taak.enter_progress_frame(1, "Klaar")
    unreal.log("HS: klaar. Zoek in de Outliner naar de map %s." % MAP)


if __name__ == "__main__" and ROUTE:
    bouw(ROUTE)
