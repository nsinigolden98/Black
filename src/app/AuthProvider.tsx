import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import type {Session,User} from '@supabase/supabase-js';
import {supabase} from '@/lib/supabase';
type AuthState={session:Session|null;user:User|null;loading:boolean;profile:any;refreshProfile:()=>Promise<void>};
const Ctx=createContext<AuthState>({session:null,user:null,loading:true,profile:null,refreshProfile:async()=>{}});
export function AuthProvider({children}:{children:ReactNode}){const [session,setSession]=useState<Session|null>(null);const [loading,setLoading]=useState(true);const [profile,setProfile]=useState<any>(null);
 const refreshProfile=async()=>{if(!supabase||!session?.user){setProfile(null);return;}const {data}=await supabase.from('profiles').select('*').eq('id',session.user.id).maybeSingle();setProfile(data);};
 useEffect(()=>{if(!supabase){setLoading(false);return;}supabase.auth.getSession().then(({data})=>{setSession(data.session);setLoading(false);});const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>{setSession(s);setLoading(false);});return()=>subscription.unsubscribe();},[]);
 useEffect(()=>{if(session?.user){const t=setTimeout(()=>{void refreshProfile();},0);return()=>clearTimeout(t);}setProfile(null);},[session?.user?.id]);
 return <Ctx.Provider value={{session,user:session?.user??null,loading,profile,refreshProfile}}>{children}</Ctx.Provider>;
}
export const useAuth=()=>useContext(Ctx);
