'use client';
import {useEffect,useState} from 'react';
import QRCode from 'qrcode';
import type {Item} from './orta-ui';
export async function growthAPI(view:string,data?:Item){const r=await fetch('/api/growth'+(data?'':'?'+view),data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:view,...data})}:undefined);const j=await r.json() as Item;if(!r.ok)throw new Error(j.error);return j as Item}
export function useGrowth(view:string){
 const [result,setResult]=useState<{view:string;data:Item|null;error:string}|null>(null),[busy,setBusy]=useState(false);
 const current=result?.view===view?result:null,data=current?.data??null,error=current?.error??'';
 function setError(value:string){setResult(old=>({view,data:old?.view===view?old.data:null,error:value}))}
 async function load(){try{setResult({view,data:await growthAPI(view),error:''})}catch(e){setError((e as Error).message)}}
 useEffect(()=>{const c=new AbortController();fetch('/api/growth?'+view,{signal:c.signal}).then(async r=>{const d=await r.json() as Item;if(!r.ok)throw new Error(d.error);if(!c.signal.aborted)setResult({view,data:d,error:''})}).catch(e=>{if(!c.signal.aborted)setResult({view,data:null,error:e.message})});return()=>c.abort()},[view]);
 async function run(action:string,b:Item){setBusy(true);setError('');try{const d=await growthAPI(action,b);await load();return d}catch(e){setError((e as Error).message);return null}finally{setBusy(false)}}
 return {data,error,busy,run,load}
}
export function QR({value}:{value:string}){const [src,setSrc]=useState('');useEffect(()=>{let alive=true;QRCode.toDataURL(value,{width:220,margin:2,color:{dark:'#35224b',light:'#ffffff'}}).then(x=>{if(alive)setSrc(x)});return()=>{alive=false}},[value]);return src?<img className="qr-code" src={src} width={220} height={220} alt="QR"/>:null}
