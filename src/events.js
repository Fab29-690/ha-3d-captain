import {useEffect,useState} from 'react';
import {load} from './calendar.js';
/** Events of the calendars, read again every five minutes. */
export function useEvents(client,ids,from,to){
 const [data,set]=useState({loading:true,events:[],failed:[]}),[turn,again]=useState(0);
 useEffect(()=>{
  let active=true,timer;
  set(d=>({...d,loading:true}));
  async function run(){
   const next=await load(client,ids,from,to);
   if(!active)return;
   set({...next,loading:false});
   timer=setTimeout(run,300000);
  }
  run();
  return ()=>{active=false;clearTimeout(timer)};
 },[client,ids.join(),+from,+to,turn]);
 return {...data,retry:()=>again(n=>n+1)};
}
