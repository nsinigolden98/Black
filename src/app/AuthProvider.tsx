import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import type {Session,User} from '@supabase/supabase-js';
import {supabase} from '@/lib/supabase';
type AuthState={session:Session|null;user:User|null;loading:boolean;profile:any;refreshProfile:()=>Promise<void>};
const Ctx=createContext<AuthState>({session:null,user:null,loading:true,profile:null,refreshProfile:async()=>{}});
export function AuthProvider({children}:{children:ReactNode}){
 const[session,setSession]=useState<Session|null>(null);const[authReady,setAuthReady]=useState(false);const[profileReady,setProfileReady]=useState(false);const[profile,setProfile]=useState<any>(null);
 const refreshProfile=async()=>{const client=supabase;const currentUser=session?.user;if(!client||!currentUser){setProfile(null);setProfileReady(true);return;}try{const{data,error}=await client.from('profiles').select('*').eq('id',currentUser.id).maybeSingle();if(error)throw error;setProfile(data);}finally{setProfileReady(true);}};
 useEffect(()=>{const client=supabase;if(!client){setAuthReady(true);setProfileReady(true);return;}let active=true;client.auth.getSession().then(({data,error})=>{if(!active)return;if(error){setSession(null);setProfile(null);}else setSession(data.session);setAuthReady(true);}).catch(()=>{if(active){setSession(null);setAuthReady(true);setProfileReady(true);}});const{data:{subscription}}=client.auth.onAuthStateChange((_event,next)=>{setSession(next);setAuthReady(true);setProfile(null);setProfileReady(!next?.user);});return()=>{active=false;subscription.unsubscribe();};},[]);
 useEffect(()=>{const client=supabase;let active=true;async function load(){if(!session?.user||!client){setProfile(null);setProfileReady(true);return;}setProfileReady(false);try{const{data,error}=await client.from('profiles').select('*').eq('id',session.user.id).maybeSingle();if(error)throw error;if(active)setProfile(data);}catch{if(active)setProfile(null);}finally{if(active)setProfileReady(true);}}void load();return()=>{active=false;};},[session?.user?.id]);
 const loading=!authReady||!!session?.user&&!profileReady;
 return <Ctx.Provider value={{session,user:session?.user??null,loading,profile,refreshProfile}}>{children}</Ctx.Provider>;
}
export const useAuth=()=>useContext(Ctx);
