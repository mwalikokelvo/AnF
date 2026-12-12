export type RepeatMode='off'|'track'|'all';
/** Ids `refresh()` must rehydrate from the stream cache before reconciling: the live queue, the saved queue (the only copy at startup, when the live queue is still empty), the pre-shuffle queue, every playlist order, and the current track. */
export function streamRehydrateWanted(liveQueue:string[],savedQueue:string[],originalQueue:string[],playlistOrders:string[][],current?:string):string[]{
 const wanted=new Set<string>([...liveQueue,...savedQueue,...originalQueue,...playlistOrders.flatMap(o=>o)]);
 if(current)wanted.add(current);
 return [...wanted];
}
export function reconcileQueue(saved:string[],available:string[],includeNew=true):string[]{
 const valid=new Set(available),seen=new Set<string>();return (includeNew?[...saved,...available]:saved).filter(id=>valid.has(id)&&!seen.has(id)&&!!seen.add(id));
}
export function moveTrack(ids:string[],id:string,target:number):string[]{const next=ids.filter(x=>x!==id);if(!ids.includes(id))return [...ids];next.splice(Math.max(0,Math.min(next.length,target)),0,id);return next;}
export function shuffled(ids:string[],random:()=>number=Math.random):string[]{const next=[...ids];for(let i=next.length-1;i>0;i--){const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));[next[i],next[j]]=[next[j],next[i]];}return next;}
export function nextTrack(ids:string[],current:string|undefined,repeat:RepeatMode,automatic:boolean):string|undefined{
 if(!ids.length)return;if(automatic&&repeat==='track'&&current&&ids.includes(current))return current;
 const i=current?ids.indexOf(current):-1;return ids[i+1]||(repeat==='all'?ids[0]:undefined);
}
export function previousTrack(ids:string[],current:string|undefined,repeat:RepeatMode):string|undefined{
 if(!ids.length)return;
 const i=current?ids.indexOf(current):-1;
 if(i>0)return ids[i-1];
 if(i===0){
  if(repeat==='track')return current;
  if(repeat==='all')return ids[ids.length-1];
  return undefined;
 }
 return ids[0];
}
export function enqueueTrack(ids:string[],id:string):string[]{
 if(ids.includes(id))return [...ids];
 return [...ids,id];
}
export function playNextTrack(ids:string[],current:string|undefined,id:string):string[]{
 const filtered=ids.filter(x=>x!==id);
 const index=current?filtered.indexOf(current):-1;
 if(index<0)return [id,...filtered];
 const next=[...filtered];
 next.splice(index+1,0,id);
 return next;
}
export function playPreviousTrack(ids:string[],current:string|undefined,id:string):string[]{
 const filtered=ids.filter(x=>x!==id);
 if(!current)return [id,...filtered];
 const idx=filtered.indexOf(current);
 if(idx===-1)return [id,...filtered];
 filtered.splice(idx,0,id);
 return filtered;
}
export function removeTrack(ids:string[],id:string):string[]{
 return ids.filter(x=>x!==id);
}
/** Advance from `start` past every id `isSkipped` rejects (for example clip-only tracks, which are never played) and return the first playable id, or undefined when every remaining id is skipped. Bounded by the queue length, so a queue of only skipped tracks terminates instead of wrapping forever on repeat-all. */
export function skipTrackIds(ids:string[],start:string|undefined,repeat:RepeatMode,automatic:boolean,isSkipped:(id:string)=>boolean,direction:1|-1=1):string|undefined{
 let probe=start;
 for(let guard=ids.length+1;guard>0;guard--){
  if(probe===undefined)return undefined;
  if(!isSkipped(probe))return probe;
  const next=direction>0?nextTrack(ids,probe,repeat,automatic):previousTrack(ids,probe,repeat);
  if(!next||next===probe)return undefined;
  probe=next;
 }
 return undefined;
}

/** Prefetch the next track once the current one is this close to ending. Resolving a stream track (worst case several Piped/Invidious instance tries) takes seconds, so the window is generous; a prefetched URL is only trusted while fresh (see PREFETCHED_URL_MAX_AGE_MS). */
export const PREFETCH_WINDOW_SECONDS=30;
/** A prefetched stream URL older than this is dropped and the track is resolved again at play time, so a long pause after a prefetch can never play a stale (expired) URL. */
export const PREFETCHED_URL_MAX_AGE_MS=120_000;
/** True when the next track should be prefetched now: the current track ends inside the prefetch window, or it is short enough (at most twice the window) that waiting for the window would leave no time to resolve the next stream. */
export function shouldPrefetchNext(remainingSeconds:number,durationSeconds:number):boolean{
 if(!Number.isFinite(remainingSeconds)||remainingSeconds<=0)return false;
 if(remainingSeconds<=PREFETCH_WINDOW_SECONDS)return true;
 return Number.isFinite(durationSeconds)&&durationSeconds>0&&durationSeconds<=PREFETCH_WINDOW_SECONDS*2;
}
/** True when the next track should start playing on the standby element now, overlapping the current track's fade-out, instead of waiting for the fade-out to finish: the user asked for a fade, the current track ends inside it, and the next track is already warmed in the standby element and still fresh. When any of those is false the player keeps the old behaviour — fade out to silence, then start the next track. */
export function shouldCrossfadeNext(remainingSeconds:number,fadeSeconds:number,prefetchedFresh:boolean):boolean{
 if(!prefetchedFresh)return false;
 if(!Number.isFinite(fadeSeconds)||fadeSeconds<=0)return false;
 if(!Number.isFinite(remainingSeconds)||remainingSeconds<=0)return false;
 return remainingSeconds<=fadeSeconds;
}
/** The in-flight guard for the next-track prefetch, extracted from the Music Hub so it can be tested without the player: one in-flight id plus the track-change epoch. `claim` is the `prefetching===id` early return, `release` is the `finally` clear, and the epoch is the token `select()` bumps on every track change so a prefetch that resolves after the change is dropped. */
export class PrefetchGuard{
 private inFlight:string|undefined;
 private epoch=0;
 /** Claim `id` for a prefetch; false when the same id is already resolving, so the ~250 ms timeupdate ticks never start a duplicate lookup. A different id is not blocked: it replaces the in-flight one, as before. */
 claim(id:string):boolean{
  if(this.inFlight===id)return false;
  this.inFlight=id;
  return true;
 }
 /** Free the claim once the in-flight prefetch settles, so a later prefetch for the same id can proceed. Only frees the claim when it still belongs to `id`: a stale `finally` from an earlier prefetch must not clear a newer claim (a different id replaces the in-flight one while it resolves). */
 release(id:string):void{if(this.inFlight===id)this.inFlight=undefined;}
 /** The epoch at this moment; a token captured before the latest track change is stale. */
 capture():number{return this.epoch;}
 /** Bump the epoch on a track change and return the new token. */
 bumpEpoch():number{return ++this.epoch;}
 /** True when `token` was captured before the latest track change. */
 isStale(token:number):boolean{return token!==this.epoch;}
}

