# Nep-module "unreal" om hs_bouw_route.py buiten de Unreal Editor na te lopen (tools/test/ue_nalopen.py). Doet niets, telt alleen.
import types
class _O:
    def __init__(self,*a,**k): self.__dict__.update(k); self.tags=[]; self.static_mesh_component=self
    def __getattr__(self,n): return lambda *a,**k: _O()
    def is_empty(self): return True
COUNT={'actors':0,'inst':0}
class Sub:
    def get_all_level_actors(self): return []
    def spawn_actor_from_class(self,*a,**k): COUNT['actors']+=1; return _O()
    def destroy_actor(self,a): pass
class SDS:
    def k2_gather_subobject_data_for_instance(self,a): return [_O()]
    def add_new_subobject(self,p): return _O(), _O()
class Comp(_O):
    def add_instances(self,t,r): COUNT['inst']+=len(t)
class Lib:
    @staticmethod
    def get_data(h): return h
    @staticmethod
    def get_object(d): return Comp()
def get_editor_subsystem(c): return Sub()
def get_engine_subsystem(c): return SDS()
class AssetToolsHelpers:
    @staticmethod
    def get_asset_tools(): return _O()
class EditorAssetLibrary:
    does_asset_exist=staticmethod(lambda p: False); load_asset=staticmethod(lambda p: _O()); save_loaded_asset=staticmethod(lambda a: True)
MaterialEditingLibrary=_O(); SubobjectDataBlueprintFunctionLibrary=Lib
for n in ['Vector','Rotator','Transform','LinearColor','Name','AddNewSubobjectParams','Actor','StaticMeshActor','TargetPoint','InstancedStaticMeshComponent','MaterialInstanceConstant','MaterialInstanceConstantFactoryNew','EditorActorSubsystem','SubobjectDataSubsystem']:
    globals()[n]=_O
class CollisionEnabled: NO_COLLISION=0
class ScopedSlowTask:
    def __init__(self,*a): pass
    def __enter__(self): return self
    def __exit__(self,*a): pass
    def make_dialog(self,*a): pass
    def enter_progress_frame(self,*a): pass
def log(m): print(m)
log_warning=log_error=log
