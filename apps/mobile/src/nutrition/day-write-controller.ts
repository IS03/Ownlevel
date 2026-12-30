import type { MobileApiRequestResult, MobileApiReadResult } from '@/api/results';
import type { MobileNutritionDayResponse } from '@/api/nutrition-day';
import type { DayWriteIntent, DayWriteResponse } from '@/api/nutrition-day-write';
import { buildDayWriteIntent, canWriteDay, dayWriteDraft, draftDirty, rebaseDayDraft, type DayWriteDraft, type MetricInput } from './day-write-model';
import { DayWriteRepository, type StoredDayWrite } from './day-write-storage';
export type DayWriteState = { phase:'loading'|'idle'|'pending'|'uncertain'|'confirmed'|'conflict'|'blocked';
  /** #1038: sent with its sheet already gone. Stays on through a failure, so the capsule can say it, until it is settled or reviewed. */
  background:boolean;
  /** `draft` is not what `intent` sent: a second record, typed while another one was unresolved. Kept in memory, never sent on its own. */
  waiting:boolean;
  draft:DayWriteDraft|null; intent:StoredDayWrite|null; truth:MobileNutritionDayResponse|null; message:string|null; errors:Record<string,string> };
export type DayWriteApi = { mutate:(intent:DayWriteIntent)=>Promise<MobileApiRequestResult<DayWriteResponse>>; read:(date:string)=>Promise<MobileApiReadResult<MobileNutritionDayResponse>> };
export type DayWriteConfirmation = { intent: DayWriteIntent; baseline: MobileNutritionDayResponse; current: MobileNutritionDayResponse };
/**
 * Inicio, Nutrición and Métricas share one stored intent per account, each with its own controller. Whoever writes holds the
 * account's turn (`repository.exclusive`) from before reading that intent until it is settled and cleaned up. What one of them is
 * still sending is not «uncertain» for the others: they read what was left on this device in their own turn.
 */
/** The controllers of each account that are alive: one that kept a copy of the intent reads it again when another one settles it. */
const surfaces=new Map<string,Set<DayWriteController>>();
const RESOLVED='El registro anterior ya se resolvió. Revisá este y guardalo.';
/** What was refused, by name: with a second record on screen, the person has to know which one was not saved. */
function recordName({intent,draft}:StoredDayWrite){
  const {activity}=draft.baseline,id=intent.operation==='metrics'&&intent.changes.length===1?intent.changes[0].metricId:null;
  const metric=activity.status==='ok'?activity.data.metrics.find(m=>m.id===id):undefined;
  return metric?`el registro anterior de ${metric.label}`:'el registro anterior';
}
export class DayWriteController {
  private state:DayWriteState={phase:'loading',background:false,waiting:false,draft:null,intent:null,truth:null,message:null,errors:{}};
  private confirmations=new Set<(confirmation:DayWriteConfirmation)=>void>();
  private listeners=new Set<()=>void>(); private busy=false; private disposed=false;
  /** The last intent built here: found again on the device, its draft is this one and not a second record. */
  private sentKey:string|null=null;
  constructor(private api:DayWriteApi,private repository:DayWriteRepository,private invalidate:()=>void,
    private newKey=()=>`day:${Date.now()}:${Math.random().toString(36).slice(2)}`) {
    const same=surfaces.get(repository.key)??new Set();same.add(this);surfaces.set(repository.key,same);
  }
  getSnapshot=()=>this.state;
  subscribe=(f:()=>void)=>{this.listeners.add(f);return()=>{this.listeners.delete(f);};};
  private update(patch:Partial<DayWriteState>) { if(!this.disposed) {this.state={...this.state,...patch};this.listeners.forEach(f=>f());} }
  /** Presentation observers run only after the existing receipt, reread and storage cleanup succeed. */
  subscribeConfirmed=(listener:(confirmation:DayWriteConfirmation)=>void)=>{this.confirmations.add(listener);return()=>{this.confirmations.delete(listener);};};
  /** Gone with its account or screen. A write it has under way keeps its turn until the aborted request ends: nobody gets ahead of it. */
  dispose(){this.disposed=true;const same=surfaces.get(this.repository.key);same?.delete(this);if(!same?.size)surfaces.delete(this.repository.key);this.listeners.clear();this.confirmations.clear();}
  private async turn(run:()=>Promise<void>){
    try{await this.repository.exclusive(async()=>{if(!this.disposed)await run();});}finally{
      // The capsule is one for every tab: a copy left behind would keep saying «no sabemos si se guardó» about something settled. Only reads.
      surfaces.get(this.repository.key)?.forEach(other=>{if(other!==this&&other.state.intent)void other.resync();});
    }
  }
  /** Shows the intent found on this device. A draft of one's own stays, waiting behind it. */
  private adopt(stored:StoredDayWrite){
    const waiting=!!this.state.draft&&stored.intent.idempotencyKey!==this.sentKey&&(!this.state.intent||this.state.waiting);
    this.update({intent:stored,phase:stored.receipt?'confirmed':'uncertain',waiting,background:waiting&&this.state.background,
      draft:waiting?this.state.draft:stored.draft,truth:null,errors:{},
      message:waiting?'Hay otro registro sin confirmar. Comprobalo primero: lo que escribiste sigue acá.':'Hay un intento guardado. Comprobalo explícitamente antes de enviar otro.'});
  }
  /** Nothing pending any more. A second record comes back to be reviewed and saved by hand. */
  private release(message:string|null,waitingMessage:string){
    const {waiting,draft,background}=this.state;
    this.update({intent:null,phase:'idle',waiting:false,background:waiting&&background,draft:waiting?draft:null,truth:null,errors:{},message:waiting?waitingMessage:message});
  }
  async initialize(){
    try{await this.repository.exclusive(async()=>{
      if(this.disposed)return;
      const stored=await this.repository.read();
      if(stored)this.adopt(stored);else this.update({intent:null,phase:'idle',message:null});
    });}
    catch{this.update({phase:'blocked',message:'No pudimos leer el intento local. Comprobá el almacenamiento.'});}
  }
  /**
   * Nutrition and Daily Metrics share ONE persisted intent per user. On entering a
   * surface, re-read it so neither keeps a stale in-memory copy. An open draft
   * without an intent change is never touched.
   */
  async resync(){
    if(this.disposed||this.busy)return;
    try{await this.repository.exclusive(async()=>{
      if(this.disposed||this.busy)return;
      const stored=await this.repository.read();
      if(this.disposed||this.busy)return;
      const current=this.state.intent;
      if(stored){if(current?.intent.idempotencyKey!==stored.intent.idempotencyKey||!!current.receipt!==!!stored.receipt)this.adopt(stored);}
      // Resolved on the other surface: release the stale copy; server truth is re-read.
      else if(current){this.release(null,RESOLVED);this.invalidate();}
      else if(this.state.phase==='blocked')this.update({phase:'idle',message:null});
    });}catch{if(!this.busy)this.update({phase:'blocked',message:'No pudimos leer el intento local. Comprobá el almacenamiento.'});}
  }
  open(kind:DayWriteDraft['kind'],data:MobileNutritionDayResponse){
    if(this.state.phase!=='idle'||this.state.intent||this.state.background||!canWriteDay(kind,data))return;
    this.update({draft:dayWriteDraft(kind,data),message:null,errors:{},truth:null});
  }
  changeMetric(id:string,field:keyof MetricInput,value:string){
    const d=this.state.draft;if(!d||!d.metrics[id]||this.state.intent||this.busy||!['idle','conflict'].includes(this.state.phase))return;
    const metric=d.baseline.activity.status==='ok'?d.baseline.activity.data.metrics.find(m=>m.id===id):undefined;
    if(metric&&!metric.isActive&&d.baseline.date>=d.baseline.today)return;
    this.update({draft:{...d,metrics:{...d.metrics,[id]:{...d.metrics[id],[field]:value}}},errors:{}});
  }
  changeContext(field:'target'|'expenditure',value:string){
    const d=this.state.draft;if(!d||this.state.intent||this.busy||!['idle','conflict'].includes(this.state.phase))return;
    this.update({draft:{...d,[field]:value},errors:{}});
  }
  dirty(){return !!this.state.draft&&draftDirty(this.state.draft);}
  close(){if(!this.busy)this.update({background:false,waiting:false,draft:null,...(this.state.intent||this.state.phase==='blocked'?{}:{phase:'idle',truth:null,errors:{},message:null})});}
  showRecovery(){if(this.state.intent&&!this.busy&&!this.state.waiting)this.update({background:false,draft:this.state.intent.draft});}
  /** Back to the sheet with what was sent, as it was left: a refusal or a conflict to review. */
  review(){if(this.state.background&&!this.busy&&this.state.draft)this.update({background:false});}
  /** `background`: the sheet closes once the intent is stored on this device (never before), and the write goes on without it. */
  async save(background=false){
    const d=this.state.draft;if(this.disposed||!d||this.busy||this.state.intent||this.state.phase!=='idle')return;
    const built=buildDayWriteIntent(d,this.newKey());
    if(!built.intent){this.update({errors:built.errors,message:built.empty?'No hay cambios para guardar.':null});return;}
    const stored:StoredDayWrite={version:1,intent:built.intent,draft:d};
    this.busy=true;this.sentKey=built.intent.idempotencyKey;this.update({phase:'pending',errors:{},message:null});
    try{await this.turn(async()=>{
      // Mutual exclusion across surfaces: another surface's pending intent goes first, and this draft waits for it.
      const pending=await this.repository.read();if(this.disposed)return;
      if(pending){this.adopt(pending);return;}
      await this.repository.write(stored);this.update({intent:stored,...(background?{background:true}:{})});await this.send(stored);
    });}
    catch{this.update({phase:'blocked',message:'No pudimos completar el almacenamiento del intento. Comprobalo antes de enviar otro.'});}
    finally{this.busy=false;}
  }
  async recover(){
    if(this.disposed||this.busy)return;
    if(!this.state.intent){await this.initialize();return;}
    const known=this.state.intent.intent.idempotencyKey;this.busy=true;this.update({phase:'pending',message:null});
    try{await this.turn(async()=>{
      // What was read before waiting may be settled, or be another one by now: only what is still on this device counts.
      const stored=await this.repository.read();if(this.disposed)return;
      if(!stored){this.release(null,RESOLVED);this.invalidate();return;}
      if(stored.intent.idempotencyKey!==known){this.adopt(stored);return;}
      this.update({intent:stored});
      await(stored.receipt?this.confirmed(stored):this.send(stored));
    });}
    catch{this.update({phase:'uncertain',message:'El intento sigue guardado. No pudimos confirmar su resultado.'});}
    finally{this.busy=false;}
  }
  private async send(stored:StoredDayWrite){
    if(this.disposed)return;
    let r:MobileApiRequestResult<DayWriteResponse>;
    try{r=await this.api.mutate(stored.intent);}catch{this.update({phase:'uncertain',message:'No sabemos si se guardó. Comprobar usa el mismo intento.'});return;}
    if(r.status==='ok'&&'status' in r.data){
      const confirmed={...stored,receipt:r.data};this.update({intent:confirmed,phase:'confirmed'});await this.repository.write(confirmed);await this.confirmed(confirmed);return;
    }
    if(['unavailable','unauthorized','auth_required'].includes(r.status)){
      this.update({phase:'uncertain',message:'No hay un resultado confirmado. Conservamos el intento; comprobalo al recuperar conexión y sesión.'});return;
    }
    if(r.status==='conflict'||r.status==='validation'||r.status==='not_found'){
      await this.repository.clear(stored.intent.idempotencyKey);this.invalidate();
      if(this.state.waiting){this.release(null,`No se guardó ${recordName(stored)}. Lo que escribiste ahora sigue acá.`);return;}
      this.update({intent:null,phase:r.status==='validation'?'idle':'conflict',message:r.message,truth:null});
      if(r.status!=='validation')await this.readTruth(stored.intent.date);
      return;
    }
    this.update({phase:'uncertain',message:'La respuesta no confirma el resultado. Comprobá el intento guardado.'});
  }
  private async confirmed(stored:StoredDayWrite){
    this.invalidate();
    const r=await this.api.read(stored.intent.date);
    if(r.status!=='ok'||r.data.date!==stored.intent.date||(stored.intent.operation==='metrics'?r.data.activity.status!=='ok':r.data.nutrition.status!=='ok')){
      this.update({phase:'confirmed',message:'Guardado confirmado. Falta actualizar la fecha; no vuelvas a guardar.'});return;
    }
    await this.repository.clear(stored.intent.idempotencyKey);
    this.release('Cambios guardados.','El registro anterior ya se guardó. Revisá este y guardalo.');
    if(!this.disposed)this.confirmations.forEach(listener=>{
      // Presentation feedback must never change the outcome of a completed write.
      try{listener({intent:stored.intent,baseline:stored.draft.baseline,current:r.data});}catch{/* Non-critical observer. */}
    });
  }
  private async readTruth(date:string){
    try{const r=await this.api.read(date);if(r.status==='ok'&&r.data.date===date)this.update({truth:r.data});}catch{/* Failed reads cannot authorize a new CAS. */}
  }
  async refreshConflict(){
    if(this.busy||this.state.phase!=='conflict'||!this.state.draft)return;
    this.busy=true;this.update({phase:'pending',truth:null});await this.readTruth(this.state.draft.baseline.date);this.update({phase:'conflict'});this.busy=false;
  }
  reviewWithServerVersion(){
    if(this.state.phase!=='conflict'||!this.state.draft||!this.state.truth)return;
    const draft=rebaseDayDraft(this.state.draft,this.state.truth);
    if(!draft){this.update({message:'Un dato dejó de ser editable o cambió de significado. Conservamos el borrador; revisá el servidor o cancelá.'});return;}
    this.update({draft,phase:'idle',message:'Revisá tus cambios sobre esta versión. Guardar requiere otra acción explícita.'});
  }
}
