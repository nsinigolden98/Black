import {Navigate,Route,Routes,useParams} from 'react-router-dom';
import {useEffect,useRef,useState} from 'react';
import {Capacitor} from '@capacitor/core';
import {useAuth} from './AuthProvider';
import {Shell} from '@/components/Shell';
import {AuthPage} from '@/features/auth/AuthPage';
import {LandingPage} from '@/features/public/LandingPage';
import {FeedPage} from '@/features/feed/FeedPage';
import {CreatePost} from '@/features/feed/CreatePost';
import {ExplorePage} from '@/features/explore/ExplorePage';
import {CommunitiesPage} from '@/features/communities/CommunitiesPage';
import {OpportunitiesPage} from '@/features/opportunities/OpportunitiesPage';
import {MessagesPage} from '@/features/messages/MessagesPage';
import {NotificationsPage} from '@/features/notifications/NotificationsPage';
import {ProfilePage} from '@/features/profile/ProfilePage';
import {SettingsPage} from '@/features/settings/SettingsPage';
import {OnboardingPage} from '@/features/auth/OnboardingPage';
import {DownloadPage} from '@/features/download/DownloadPage';
import {LegalPage} from '@/features/download/LegalPage';
import {AdminPage} from '@/features/admin/AdminPage';
import {AccountRestricted} from '@/components/AccountRestricted';
import {isSupabaseConfigured} from '@/lib/supabase';
import {SetupNotice} from '@/components/SetupNotice';

export default function App(){
 const{user,loading,profile}=useAuth();const[minimumSplashDone,setMinimumSplashDone]=useState(false);const[refreshKey,setRefreshKey]=useState(0);const[pullDistance,setPullDistance]=useState(0);const[pullRefreshing,setPullRefreshing]=useState(false);const refreshingRef=useRef(false);
 useEffect(()=>{const timer=window.setTimeout(()=>setMinimumSplashDone(true),900);return()=>window.clearTimeout(timer);},[]);
 useEffect(()=>{
  if(!user||!Capacitor.isNativePlatform())return;
  let startY=0;let activePull=false;let distance=0;let activeScroller:HTMLElement|null=null;let finishTimer:number|undefined;
  const onStart=(event:TouchEvent)=>{
   if(refreshingRef.current||event.touches.length!==1)return;
   const target=event.target as HTMLElement|null;
   const main=target?.closest?.('.main-column') as HTMLElement|null;
   if(!main||target?.closest?.('.global-topbar,input,textarea,select,button,a,[contenteditable="true"]'))return;
   let node:HTMLElement|null=target;let scrollable:HTMLElement|null=null;
   while(node&&node!==main){
    const style=window.getComputedStyle(node);
    if((style.overflowY==='auto'||style.overflowY==='scroll')&&node.scrollHeight>node.clientHeight+1){scrollable=node;break;}
    node=node.parentElement;
   }
   activeScroller=scrollable||main;
   if(activeScroller.scrollTop>1){activeScroller=null;return;}
   startY=event.touches[0].clientY;activePull=true;distance=0;setPullDistance(0);
  };
  const onMove=(event:TouchEvent)=>{
   if(!activePull||event.touches.length!==1)return;
   if(!activeScroller||activeScroller.scrollTop>1){activePull=false;activeScroller=null;setPullDistance(0);return;}
   const delta=event.touches[0].clientY-startY;
   if(delta<=0){activePull=false;activeScroller=null;setPullDistance(0);return;}
   distance=Math.min(delta,110);setPullDistance(distance);
   // Intentionally do not call preventDefault: normal native scrolling must remain untouched.
  };
  const finish=(cancelled=false)=>{
   if(!activePull)return;
   activePull=false;activeScroller=null;
   if(!cancelled&&distance>=88&&!refreshingRef.current){
    refreshingRef.current=true;setPullRefreshing(true);
    finishTimer=window.setTimeout(()=>{setRefreshKey(value=>value+1);setPullRefreshing(false);setPullDistance(0);refreshingRef.current=false;},350);
   }else setPullDistance(0);
   distance=0;
  };
  const onEnd=()=>finish(false);const onCancel=()=>finish(true);
  document.addEventListener('touchstart',onStart,{passive:true});
  document.addEventListener('touchmove',onMove,{passive:true});
  document.addEventListener('touchend',onEnd,{passive:true});
  document.addEventListener('touchcancel',onCancel,{passive:true});
  return()=>{document.removeEventListener('touchstart',onStart);document.removeEventListener('touchmove',onMove);document.removeEventListener('touchend',onEnd);document.removeEventListener('touchcancel',onCancel);if(finishTimer)window.clearTimeout(finishTimer);};
 },[user?.id]);
 if(!isSupabaseConfigured)return <SetupNotice/>;
 if(loading||!minimumSplashDone)return <div className="boot-screen"><img src="/brand/black-splash-animated.png" alt="BLACK — Innovation Platform loading"/></div>;
 if(user&&profile&&profile.account_status&&profile.account_status!=='active')return <AccountRestricted/>;
 return <>
  <Routes>
  <Route path="/" element={user?(profile?.username?<Shell refreshKey={refreshKey}><FeedPage/></Shell>:<OnboardingPage/>):<LandingPage/>}/>
  <Route path="/login" element={user?<Navigate to="/" replace/>:<AuthPage initialMode="login"/>}/>
  <Route path="/signup" element={user?<Navigate to="/" replace/>:<AuthPage initialMode="signup"/>}/>
  <Route path="/download" element={<DownloadPage/>}/>
  <Route path="/privacy" element={<LegalPage/>}/>
  <Route path="/terms" element={<LegalPage/>}/>
  <Route path="/admin" element={user?(profile?.username?(profile?.is_verified?<Shell refreshKey={refreshKey}><AdminPage/></Shell>:<Navigate to="/" replace/>):<OnboardingPage/>):<Navigate to="/login?next=%2Fadmin" replace/>}/>
  <Route path="*" element={!user?<Navigate to="/" replace/>:!profile?.username?<OnboardingPage/>:<Shell refreshKey={refreshKey}><AuthenticatedRoutes/></Shell>}/>
  </Routes>
  {Capacitor.isNativePlatform()&&(pullDistance>12||pullRefreshing)&&<div className="pull-refresh-indicator" role="status">{pullRefreshing?'Refreshing BLACK…':pullDistance>=88?'Release to refresh':'Pull to refresh'}</div>}
 </>;
}
function AuthenticatedRoutes(){return <Routes><Route path="/home" element={<FeedPage/>}/><Route path="/create" element={<CreatePost/>}/><Route path="/post/:postId" element={<PostRoute/>}/><Route path="/bookmarks" element={<Navigate to="/profile?tab=saved" replace/>}/><Route path="/explore" element={<ExplorePage/>}/><Route path="/communities" element={<CommunitiesPage/>}/><Route path="/opportunities" element={<OpportunitiesPage/>}/><Route path="/messages" element={<MessagesPage/>}/><Route path="/notifications" element={<NotificationsPage/>}/><Route path="/profile" element={<ProfilePage/>}/><Route path="/profile/:username" element={<ProfilePage/>}/><Route path="/settings" element={<SettingsPage/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>}
function PostRoute(){const{postId}=useParams();return <FeedPage postId={postId}/>;}
