import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import type {Session,User} from '@supabase/supabase-js';
import { App as CapacitorApp } from '@capacitor/app';
import {supabase} from '@/lib/supabase';

type AuthState={session:Session|null;user:User|null;loading:boolean;profile:any;refreshProfile:()=>Promise<void>};
const Ctx=createContext<AuthState>({session:null,user:null,loading:true,profile:null,refreshProfile:async()=>{}});

export function AuthProvider({children}:{children:ReactNode}){
 const[session,setSession]=useState<Session|null>(null);
 const[authReady,setAuthReady]=useState(false);
 const[profileReady,setProfileReady]=useState(false);
 const[profile,setProfile]=useState<any>(null);

 const refreshProfile=async()=>{
  const client=supabase;
  const currentUser=session?.user;
  if(!client||!currentUser){setProfile(null);setProfileReady(true);return;}
  try{
   const{data,error}=await client.from('profiles').select('*').eq('id',currentUser.id).maybeSingle();
   if(error)throw error;
   setProfile(data);
  }finally{
   setProfileReady(true);
  }
 };

 useEffect(()=>{
  const client=supabase;
  if(!client){setAuthReady(true);setProfileReady(true);return;}

  let active=true;
  const fallback=window.setTimeout(()=>{
   if(active){setAuthReady(true);setProfileReady(true);}
  },12000);

  client.auth.getSession().then(({data,error})=>{
   if(!active)return;
   window.clearTimeout(fallback);
   if(error){setSession(null);setProfile(null);}
   else setSession(data.session);
   setAuthReady(true);
  }).catch(()=>{
   if(active){
    window.clearTimeout(fallback);
    setSession(null);
    setAuthReady(true);
    setProfileReady(true);
   }
  });

  const{data:{subscription}}=client.auth.onAuthStateChange((_event,next)=>{
   setSession(next);
   setAuthReady(true);
   setProfile(null);
   setProfileReady(!next?.user);
  });

  return()=>{
   active=false;
   window.clearTimeout(fallback);
   subscription.unsubscribe();
  };
 },[]);

 useEffect(()=>{
  const client=supabase;
  if(!client)return;

  let active=true;
  let appListener:{remove:()=>Promise<void>}|undefined;

  const syncSession=async()=>{
   try{
    const{data,error}=await client.auth.getSession();
    if(!active||error)return;
    setSession(data.session);
    setAuthReady(true);
    setProfileReady(true);

    if(data.session?.user){
     const{data:nextProfile,error:profileError}=await client.from('profiles').select('*').eq('id',data.session.user.id).maybeSingle();
     if(active){setProfile(profileError?null:nextProfile);setProfileReady(true);}
    }else if(active){
     setProfile(null);
     setProfileReady(true);
    }
   }catch{
    if(active)setAuthReady(true);
   }
  };

  void CapacitorApp.addListener('appStateChange',state=>{
   if(state.isActive)void syncSession();
  }).then(listener=>{
   if(active)appListener=listener;
   else void listener.remove();
  }).catch(()=>undefined);

  const onVisibilityChange=()=>{
   if(document.visibilityState==='visible')void syncSession();
  };
  document.addEventListener('visibilitychange',onVisibilityChange);
  window.addEventListener('pageshow',syncSession);

  return()=>{
   active=false;
   document.removeEventListener('visibilitychange',onVisibilityChange);
   window.removeEventListener('pageshow',syncSession);
   if(appListener)void appListener.remove();
  };
 },[]);

 useEffect(()=>{
  const client=supabase;
  let active=true;

  async function load(){
   if(!session?.user||!client){setProfile(null);setProfileReady(true);return;}
   setProfileReady(false);
   try{
    const{data,error}=await client.from('profiles').select('*').eq('id',session.user.id).maybeSingle();
    if(error)throw error;
    if(active)setProfile(data);
   }catch{
    if(active)setProfile(null);
   }finally{
    if(active)setProfileReady(true);
   }
  }

  void load();
  return()=>{active=false;};
 },[session?.user?.id]);

 const loading=!authReady||!!session?.user&&!profileReady;
 return <Ctx.Provider value={{session,user:session?.user??null,loading,profile,refreshProfile}}>{children}</Ctx.Provider>;
}

export const useAuth=()=>useContext(Ctx);
