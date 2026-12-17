import { BrandMark } from '@/components/BrandMark';
import {Navigate,Route,Routes,useParams} from 'react-router-dom';
import {useEffect,useRef,useState} from 'react';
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
import { StorybookPage } from '@/features/storybook/StorybookPage';
import { BookEditor } from '@/features/storybook/books/BookEditor';
import { BookDetailPage } from '@/features/storybook/books/BookDetailPage';
import { BookReader } from '@/features/storybook/books/BookReader';
import {AccountRestricted} from '@/components/AccountRestricted';
import {isSupabaseConfigured} from '@/lib/supabase';
import {SetupNotice} from '@/components/SetupNotice';

export default function App(){
 const{user,loading,profile}=useAuth();const[minimumSplashDone,setMinimumSplashDone]=useState(false);const[refreshKey,setRefreshKey]=useState(0);const[pullDistance,setPullDistance]=useState(0);const[pullRefreshing,setPullRefreshing]=useState(false);const refreshingRef=useRef(false);
 useEffect(()=>{const timer=window.setTimeout(()=>setMinimumSplashDone(true),900);return()=>window.clearTimeout(timer);},[]);
 useEffect(()=>{
  if(!user||!window.matchMedia('(max-width: 700px)').matches)return;
  const main=document.querySelector<HTMLElement>('.main-column');
  if(!main)return;
  let startY=0;
  let distance=0;
  let pulling=false;
  let finishTimer:number|undefined;

  const onStart=(event:TouchEvent)=>{
   if(refreshingRef.current||event.touches.length!==1||main.scrollTop>1)return;
   const target=event.target instanceof Element?event.target:null;
   if(!target||target.closest('input,textarea,select,button,a,[contenteditable="true"],.profile-posts,.messages-layout,.chat-messages,.comments-list,.composer-modal,[data-no-pull-refresh]'))return;
   startY=event.touches[0].clientY;
   distance=0;
   pulling=true;
   setPullDistance(0);
  };

  const onMove=(event:TouchEvent)=>{
   if(!pulling||event.touches.length!==1)return;
   if(main.scrollTop>1){pulling=false;distance=0;setPullDistance(0);return;}
   const nextDistance=event.touches[0].clientY-startY;
   if(nextDistance<=0){pulling=false;distance=0;setPullDistance(0);return;}
   distance=Math.min(nextDistance,140);
   if(event.cancelable)event.preventDefault();
   setPullDistance(distance);
  };

  const finish=(cancelled=false)=>{
   if(!pulling)return;
   pulling=false;
   if(!cancelled&&distance>=88&&!refreshingRef.current){
    refreshingRef.current=true;
    setPullRefreshing(true);
    setPullDistance(88);
    finishTimer=window.setTimeout(()=>{
     setRefreshKey(value=>value+1);
     setPullRefreshing(false);
     setPullDistance(0);
     refreshingRef.current=false;
    },550);
   }else{
    setPullDistance(0);
   }
   distance=0;
  };

  const onEnd=()=>finish(false);
  const onCancel=()=>finish(true);
  main.addEventListener('touchstart',onStart,{passive:true});
  main.addEventListener('touchmove',onMove,{passive:false});
  main.addEventListener('touchend',onEnd,{passive:true});
  main.addEventListener('touchcancel',onCancel,{passive:true});
  return()=>{
   main.removeEventListener('touchstart',onStart);
   main.removeEventListener('touchmove',onMove);
   main.removeEventListener('touchend',onEnd);
   main.removeEventListener('touchcancel',onCancel);
   if(finishTimer)window.clearTimeout(finishTimer);
   refreshingRef.current=false;
  };
 },[user?.id]);
 if(!isSupabaseConfigured)return <SetupNotice/>;
 if(loading||!minimumSplashDone)return <div className="boot-screen" role="status" aria-label="BLACK is loading"><BrandMark className="boot-brand-mark"/><span>BLACK</span><i/></div>;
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
  {(pullDistance>12||pullRefreshing)&&<div className="pull-refresh-indicator" role="status"><BrandMark className="pull-refresh-brand"/><span>{pullRefreshing?'Refreshing BLACK…':pullDistance>=88?'Release to refresh':'Pull to refresh'}</span></div>}
 </>;
}
function AuthenticatedRoutes(){return <Routes><Route path="/home" element={<FeedPage/>}/><Route path="/create" element={<CreatePost/>}/><Route path="/storybook" element={<StorybookPage/>}/><Route path="/storybook/editor" element={<BookEditor/>}/><Route path="/storybook/books/:bookId" element={<BookDetailPage/>}/><Route path="/storybook/books/:bookId/read" element={<BookReader/>}/><Route path="/post/:postId" element={<PostRoute/>}/><Route path="/bookmarks" element={<Navigate to="/profile?tab=saved" replace/>}/><Route path="/explore" element={<ExplorePage/>}/><Route path="/communities" element={<CommunitiesPage/>}/><Route path="/opportunities" element={<OpportunitiesPage/>}/><Route path="/messages" element={<MessagesPage/>}/><Route path="/notifications" element={<NotificationsPage/>}/><Route path="/profile" element={<ProfilePage/>}/><Route path="/profile/:username" element={<ProfilePage/>}/><Route path="/settings" element={<SettingsPage/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>}
function PostRoute(){const{postId}=useParams();return <FeedPage postId={postId}/>;}
