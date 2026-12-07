import {Navigate,Route,Routes,useParams} from 'react-router-dom';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {RefreshCw} from 'lucide-react';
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
 const{user,loading,profile}=useAuth();const[minimumSplashDone,setMinimumSplashDone]=useState(false);const[pullDistance,setPullDistance]=useState(0);const[pullRefreshing,setPullRefreshing]=useState(false);const[refreshVersion,setRefreshVersion]=useState(0);const pullRefreshLock=useRef(false);const scrollRestore=useRef<{main:number;window:number}|null>(null);
 useEffect(()=>{const timer=window.setTimeout(()=>setMinimumSplashDone(true),900);return()=>window.clearTimeout(timer);},[]);
 useEffect(()=>{const handleRefresh=()=>{if(pullRefreshLock.current)return;const main=document.querySelector('.main-column') as HTMLElement|null;scrollRestore.current={main:main?.scrollTop??0,window:window.scrollY};setPullDistance(0);pullRefreshLock.current=true;setPullRefreshing(true);setRefreshVersion(value=>value+1);window.setTimeout(()=>{setPullRefreshing(false);pullRefreshLock.current=false;},650);};window.addEventListener('black:refresh',handleRefresh);return()=>window.removeEventListener('black:refresh',handleRefresh);},[]);
 useLayoutEffect(()=>{const saved=scrollRestore.current;if(!saved)return;const frame=window.requestAnimationFrame(()=>{const main=document.querySelector('.main-column') as HTMLElement|null;if(main)main.scrollTop=saved.main;else window.scrollTo({top:saved.window,behavior:'auto'});scrollRestore.current=null;});return()=>window.cancelAnimationFrame(frame);},[refreshVersion]);
 useEffect(()=>{let startY=0;let activePull=false;let distance=0;const onStart=(event:TouchEvent)=>{if(event.touches.length!==1||pullRefreshLock.current)return;const target=event.target as Element|null;const appScroller=target?.closest?.('.main-column') as HTMLElement|null;const atTop=appScroller?appScroller.scrollTop<=0:window.scrollY<=0&&document.documentElement.scrollTop<=0;if(!atTop)return;startY=event.touches[0].clientY;activePull=true;distance=0;};const onMove=(event:TouchEvent)=>{if(!activePull||event.touches.length!==1)return;const delta=event.touches[0].clientY-startY;if(delta<=0){activePull=false;setPullDistance(0);return;}distance=Math.min(delta,120);setPullDistance(distance);};const onEnd=()=>{if(!activePull)return;activePull=false;if(distance>=90&&!pullRefreshLock.current){window.dispatchEvent(new Event('black:refresh'));}else setPullDistance(0);distance=0;};document.addEventListener('touchstart',onStart,{passive:true});document.addEventListener('touchmove',onMove,{passive:true});document.addEventListener('touchend',onEnd,{passive:true});document.addEventListener('touchcancel',onEnd,{passive:true});return()=>{document.removeEventListener('touchstart',onStart);document.removeEventListener('touchmove',onMove);document.removeEventListener('touchend',onEnd);document.removeEventListener('touchcancel',onEnd);};},[]);
 if(!isSupabaseConfigured)return <SetupNotice/>;
 if(loading||!minimumSplashDone)return <div className="boot-screen"><img src="/brand/black-splash-animated.png" alt="BLACK — Innovation Platform loading"/></div>;
 if(user&&profile&&profile.account_status&&profile.account_status!=='active')return <AccountRestricted/>;
 return <>
  <Routes key={refreshVersion}>
  <Route path="/" element={user?(profile?.username?<Shell><FeedPage/></Shell>:<OnboardingPage/>):<LandingPage/>}/>
  <Route path="/login" element={user?<Navigate to="/" replace/>:<AuthPage initialMode="login"/>}/>
  <Route path="/signup" element={user?<Navigate to="/" replace/>:<AuthPage initialMode="signup"/>}/>
  <Route path="/download" element={<DownloadPage/>}/>
  <Route path="/privacy" element={<LegalPage/>}/>
  <Route path="/terms" element={<LegalPage/>}/>
  <Route path="/admin" element={user?(profile?.username?(profile?.is_verified?<Shell><AdminPage/></Shell>:<Navigate to="/" replace/>):<OnboardingPage/>):<Navigate to="/login?next=%2Fadmin" replace/>}/>
  <Route path="*" element={!user?<Navigate to="/" replace/>:!profile?.username?<OnboardingPage/>:<Shell><AuthenticatedRoutes/></Shell>}/>
  </Routes>
  {(pullDistance>12||pullRefreshing)&&<div className="pull-refresh-indicator" role="status"><RefreshCw/>{pullRefreshing?'Refreshing BLACK…':pullDistance>=90?'Release to refresh':'Pull to refresh'}</div>}
 </>;
}
function AuthenticatedRoutes(){return <Routes><Route path="/home" element={<FeedPage/>}/><Route path="/create" element={<CreatePost/>}/><Route path="/post/:postId" element={<PostRoute/>}/><Route path="/bookmarks" element={<Navigate to="/profile?tab=saved" replace/>}/><Route path="/explore" element={<ExplorePage/>}/><Route path="/communities" element={<CommunitiesPage/>}/><Route path="/opportunities" element={<OpportunitiesPage/>}/><Route path="/messages" element={<MessagesPage/>}/><Route path="/notifications" element={<NotificationsPage/>}/><Route path="/profile" element={<ProfilePage/>}/><Route path="/profile/:username" element={<ProfilePage/>}/><Route path="/settings" element={<SettingsPage/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>}
function PostRoute(){const{postId}=useParams();return <FeedPage postId={postId}/>;}
