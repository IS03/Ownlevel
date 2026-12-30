import type { MobileApiReadResult,MobileApiRequestResult } from '@/api/results';
import { filterCatalog } from './catalog-filter';
import type { FoodDetail,FoodsResponse,FoodFilter,PersonalFood,FoodIntent,FoodReceipt,FoodOperation } from '@/api/nutrition-food';
import { foodDraft,validateFoodDraft,type FoodDraft } from './food-model';
import { FoodIntentRepository,type StoredFoodIntent } from './food-storage';
export type FoodApi={list:(filter:FoodFilter,q:string)=>Promise<MobileApiReadResult<FoodsResponse>>;detail:(id:string)=>Promise<MobileApiReadResult<FoodDetail>>;write:(intent:FoodIntent)=>Promise<MobileApiRequestResult<FoodReceipt>>};
export type FoodState={phase:'loading'|'idle'|'pending'|'uncertain'|'confirmed'|'conflict'|'blocked';open:boolean;mode:'browse'|'create'|'edit'|'register';date:string|null;
  /** N6: open inside another sheet (Plato), only to create a food: its owner draws the form and the day does not. */
  inside:boolean;
  search:string;filter:FoodFilter;foods:PersonalFood[]|null;
  /** The whole catalog as last read (filter «all», no search): searched locally, here and in «Agregar». */
  catalog:PersonalFood[]|null;listLoading:boolean;listError:boolean;draft:FoodDraft|null;editing:PersonalFood|null;truth:PersonalFood|null;
  intent:StoredFoodIntent|null;message:string|null;errors:Partial<Record<keyof FoodDraft,string>>};
export class FoodController {
  private state:FoodState={phase:'loading',open:false,mode:'browse',date:null,inside:false,search:'',filter:'active',foods:null,catalog:null,listLoading:false,listError:false,
    draft:null,editing:null,truth:null,intent:null,message:null,errors:{}};
  /** A draft swiped away unsaved: back the next time the same food (or a new one) is opened in this session. */
  private shelved:{mode:'create'|'edit';foodId:string|null;draft:FoodDraft}|null=null;
  /** The keys of the creations sent from inside another sheet: only those are handed back to it. */
  private insideKeys=new Set<string>();private insideListeners=new Set<(food:PersonalFood)=>void>();
  private disposed=false;private busy=false;private generation=0;private truthGeneration=0;private listeners=new Set<()=>void>();
  constructor(private api:FoodApi,private repository:FoodIntentRepository,private key:()=>string=()=>`food:${Date.now()}:${Math.random().toString(36).slice(2)}`){}
  getSnapshot=()=>this.state;
  subscribe=(f:()=>void)=>{this.listeners.add(f);return()=>{this.listeners.delete(f);};};
  private update(p:Partial<FoodState>){if(!this.disposed){this.state={...this.state,...p};this.listeners.forEach(f=>f());}}
  dispose(){this.disposed=true;this.generation++;this.truthGeneration++;this.listeners.clear();this.insideListeners.clear();}
  /** N6: the food created by a form opened with `createInside`, once the server confirmed it. */
  subscribeInside=(f:(food:PersonalFood)=>void)=>{this.insideListeners.add(f);return()=>{this.insideListeners.delete(f);};};
  /**
   * N6: «Nuevo alimento» from inside another sheet, with what was searched as its name. An unconfirmed catalog write is
   * shown instead, so it is checked (never sent twice) before another one.
   */
  createInside(name=''){
    if(this.state.intent){if(!this.busy)this.update({open:true,inside:true,mode:this.state.intent.intent.operation==='create'?'create':'edit'});return;}
    if(this.state.phase!=='idle'||this.busy)return;
    this.update({open:true,inside:true,date:null,search:'',filter:'active',message:null});this.begin(undefined,name.trim());}
  async initialize(){try{const intent=await this.repository.read();this.update(intent?{phase:intent.receipt?'confirmed':'uncertain',intent,draft:intent.draft,editing:intent.editing,
    mode:intent.intent.operation==='create'?'create':'edit',message:'Hay un intento de catálogo guardado. Comprobalo antes de otra operación.'}:{phase:'idle'});}
    catch{this.update({phase:'blocked',message:'No pudimos leer el intento del catálogo. Comprobá el almacenamiento.'});}}
  open(date:string|null){if(this.state.phase!=='idle'||this.busy||this.state.intent)return;this.truthGeneration++;this.update({open:true,inside:false,mode:'browse',date,search:'',filter:'active',draft:null,editing:null,truth:null,message:null,foods:this.state.catalog?filterCatalog(this.state.catalog,'active',''):null});void this.load();}
  close(){if(this.busy)return;this.truthGeneration++;this.update({open:false,inside:false,...(this.state.phase==='conflict'&&!this.state.intent?{phase:'idle',draft:null,editing:null,truth:null,message:null}: {})});}
  showRecovery(){if(this.state.intent&&!this.busy)this.update({open:true,inside:false,mode:this.state.intent.intent.operation==='create'?'create':'edit'});}
  query(search:string,filter=this.state.filter){if(this.busy||this.state.intent)return;const next=search.slice(0,200);this.update({search:next,filter,foods:this.state.catalog?filterCatalog(this.state.catalog,filter,next):null});if(!this.state.catalog&&!this.state.listLoading)void this.load();}
  setFilter(filter:FoodFilter){this.query(this.state.search,filter);}
  async load(){const generation=++this.generation;this.update({listLoading:true,listError:false});
    try{const result=await this.api.list('all','');if(this.disposed||generation!==this.generation)return;
      this.update(result.status==='ok'?{catalog:result.data.foods,foods:filterCatalog(result.data.foods,this.state.filter,this.state.search),listLoading:false,listError:false}:{listLoading:false,listError:true});}
    catch{if(generation===this.generation)this.update({listLoading:false,listError:true});}}
  begin(food?:PersonalFood,name=''){if(this.state.phase!=='idle'||this.busy||this.state.intent)return;this.truthGeneration++;
    const mode=food?'edit':'create',kept=this.shelved&&this.shelved.mode===mode&&this.shelved.foodId===(food?.id??null)?this.shelved.draft:null;this.shelved=null;
    this.update({mode,editing:food??null,draft:kept??{...foodDraft(food),...(!food&&name?{name}:{})},errors:{},truth:null,message:null});}
  /** Swipe down: closes without asking and keeps an unsaved draft for the next time instead of losing it. */
  shelve(){if(this.busy||this.state.intent)return;const{mode,draft,editing}=this.state;
    if((mode==='create'||mode==='edit')&&draft&&this.dirty())this.shelved={mode,foodId:editing?.id??null,draft};this.close();}
  /** Discarding on purpose (the confirmation) drops any kept draft too. */
  discard(){this.shelved=null;}
  registration(){if(this.state.phase==='idle'&&!this.state.intent)this.update({mode:'register'});}
  back(){if(this.busy||this.state.intent||this.state.phase==='blocked')return;this.truthGeneration++;this.update({phase:'idle',mode:'browse',draft:null,editing:null,truth:null,message:null,errors:{}});}
  dirty(){return !!this.state.draft&&JSON.stringify(this.state.draft)!==JSON.stringify(foodDraft(this.state.editing));}
  changeDate(date:string){if(this.state.phase==='idle'&&!this.busy&&!this.state.intent)this.update({date});}
  change(key:keyof FoodDraft,value:string){if(this.state.phase==='idle'&&!this.busy&&!this.state.intent&&this.state.draft)this.update({draft:{...this.state.draft,[key]:value},errors:{},message:null});}
  async save(operation?:FoodOperation){if(this.disposed||this.busy||this.state.phase!=='idle'||this.state.intent)return;
    const op=operation??(this.state.editing?'update':'create'), editing=this.state.editing;
    if(op!=='create'&&!editing)return;
    const parsed=op==='create'||op==='update'?this.state.draft?validateFoodDraft(this.state.draft):null:null;
    if((op==='create'||op==='update')&&!parsed?.fields){this.update({errors:parsed?.errors??{}});return;}
    const intent:FoodIntent={operation:op,id:op==='create'?null:editing!.id,expectedVersion:op==='create'?null:editing!.version,fields:parsed?.fields??null,idempotencyKey:this.key()};
    const stored:StoredFoodIntent={version:1,intent,draft:parsed?.fields?this.state.draft:null,editing};
    if(this.state.inside&&op==='create')this.insideKeys.add(intent.idempotencyKey);
    this.busy=true;this.update({phase:'pending',message:null});
    try{await this.repository.write(stored);this.update({intent:stored});await this.send(stored);}
    catch{this.update({phase:'blocked',message:'No pudimos conservar el intento local. Comprobá el almacenamiento.'});}finally{this.busy=false;}}
  async recover(){if(this.disposed||this.busy)return;if(!this.state.intent){await this.initialize();return;}this.busy=true;this.update({phase:'pending',message:null});
    try{const intent=this.state.intent;if(intent.receipt)await this.confirmed(intent);else await this.send(intent);}
    catch{this.update({phase:'uncertain',message:'El intento sigue guardado. No pudimos comprobar el resultado.'});}finally{this.busy=false;}}
  private async send(stored:StoredFoodIntent){if(this.disposed)return;let result:MobileApiRequestResult<FoodReceipt>;
    try{result=await this.api.write(stored.intent);}catch{this.update({phase:'uncertain',message:'No sabemos si se guardó. Comprobar usa el mismo intento.'});return;}
    if(result.status==='ok'){const confirmed={...stored,receipt:result.data};this.update({phase:'confirmed',intent:confirmed});await this.repository.write(confirmed);await this.confirmed(confirmed);return;}
    if(['conflict','validation','not_found'].includes(result.status)){await this.repository.clear(stored.intent.idempotencyKey);
      this.update({intent:null,phase:result.status==='validation'||result.status==='conflict'&&result.code==='FOOD_NAME_EXISTS'?'idle':'conflict',message:'message' in result?result.message:'El alimento ya no está disponible.',truth:null});
      if(stored.intent.id)await this.loadTruth(stored.intent.id);await this.load();return;}
    this.update({phase:'uncertain',message:'El resultado es incierto. Conservamos el intento; comprobalo explícitamente.'});}
  async loadTruth(id=this.state.editing?.id){if(!id)return;const generation=++this.truthGeneration;
    try{const result=await this.api.detail(id);if(!this.disposed&&generation===this.truthGeneration)this.update({truth:result.status==='ok'?result.data.food:null});}
    catch{if(generation===this.truthGeneration)this.update({truth:null});}}
  reviewTruth(){if(this.state.phase!=='conflict'||!this.state.truth||this.busy)return;
    this.update({phase:'idle',editing:this.state.truth,draft:this.state.draft??foodDraft(this.state.truth),truth:null,message:'Revisá tu borrador frente a los datos actuales antes de guardar otra vez.'});}
  private async confirmed(stored:StoredFoodIntent){const receipt=stored.receipt!;const detail=await this.api.detail(receipt.id);if(this.disposed)return;
    if(detail.status!=='ok'){this.update({phase:'confirmed',message:'Operación confirmada. Falta actualizar el catálogo; no vuelvas a enviarla.'});return;}
    await this.load();if(this.disposed)return;if(this.state.listError){this.update({phase:'confirmed',message:'Operación confirmada. Falta actualizar la lista.'});return;}
    await this.repository.clear(stored.intent.idempotencyKey);
    // Back to the sheet that asked for it, with the food already saved: nothing of the catalog is left open.
    if(this.insideKeys.delete(stored.intent.idempotencyKey)){this.update({phase:'idle',intent:null,open:false,inside:false,mode:'browse',draft:null,editing:null,truth:null,errors:{},message:null});
      const created=detail.data.food;if(created)this.insideListeners.forEach(f=>f(created));return;}this.update({phase:'idle',intent:null,mode:'browse',draft:null,editing:null,truth:null,errors:{},message:receipt.operation==='delete'?'Alimento eliminado. El histórico no cambia.':detail.data.food?null:'Operación confirmada. El alimento ya no está en el catálogo.'});}
}
