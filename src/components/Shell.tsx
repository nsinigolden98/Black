import {NavLink,useNavigate} from 'react-router-dom';
import {Home,Compass,Users,Lightbulb,Mail,Bell,UserRound,Settings,Plus,LogOut,Search,Bookmark} from 'lucide-react';
import {useAuth} from '@/app/AuthProvider';
import {requireSupabase} from '@/lib/supabase';
import {signedMedia} from '@/lib/data';
import {useEffect,useState,type ReactNode} from 'react';
import {CreatePost} from '@/features/feed/CreatePost';

const links=[['/',Home,'Home'],['/explore',Compass,'Explore'],['/communities',Users,'Communities'],['/opportunities',Lightbulb,'Opportunities'],['/messages',Mail,'Messages'],['/notifications',Bell,'Notifications'],['/bookmarks',Bookmark,'Saved'],['/profile',UserRound,'Profile'],['/settings',Settings,'Settings']] as const;

export function Shell({children}:{children:ReactNode}){
  const{profile}=useAuth();const[composer,setComposer]=useState(false);const[avatar,setAvatar]=useState('');const nav=useNavigate();
  useEffect(()=>{let active=true;if(profile?.avatar_path){void signedMedia(profile.avatar_path).then(url=>{if(active)setAvatar(url);}).catch(()=>setAvatar(''));}else setAvatar(profile?.avatar_url||'');return()=>{active=false;};},[profile?.avatar_path,profile?.avatar_url]);
  async function logout(){await requireSupabase().auth.signOut();nav('/');}
  const avatarContent=avatar?<img src={avatar} alt=""/>:profile?.display_name?.[0]||'B';
  return <div className="app-shell">
    <aside className="sidebar"><NavLink to="/" className="wordmark"><span className="brand-mark small">B</span><span>BLACK</span></NavLink>
      <nav>{links.map(([to,Icon,label])=><NavLink key={to} to={to} end={to==='/'} className={({isActive})=>`nav-item ${isActive?'active':''}`}><Icon size={20}/><span>{label}</span></NavLink>)}</nav>
      <button className="primary-button compose-wide" onClick={()=>setComposer(true)}><Plus size={18}/> Create a post</button>
      <div className="sidebar-user"><div className="avatar">{avatarContent}</div><div className="user-meta"><b>{profile?.display_name||'Your profile'}</b><span>@{profile?.username||'member'}</span></div><button className="icon-button" title="Sign out" onClick={logout}><LogOut size={17}/></button></div>
    </aside>
    <main className="main-column">{children}</main>
    <aside className="right-rail"><div className="search-box"><Search size={17}/><input placeholder="Search BLACK" onKeyDown={event=>{if(event.key==='Enter')nav(`/explore?q=${encodeURIComponent(event.currentTarget.value)}`)}}/></div><section className="rail-card"><p className="eyebrow">THE BLACK IDEA</p><h3>Beyond the post.</h3><p>Turn what you share into feedback, collaborators, mentorship and real opportunities.</p><NavLink to="/opportunities" className="text-link">Explore possibilities →</NavLink></section><section className="rail-card muted-card"><h3>Build in public.</h3><p>Share the process, not just the polished result. Your next connection can start with one honest post.</p></section><p className="footer-note">BLACK · Ideas. People. Possibilities.</p></aside>
    <nav className="mobile-nav">{links.map(([to,Icon,label])=><NavLink key={to} to={to} end={to==='/'} aria-label={label}><Icon size={21}/></NavLink>)}</nav>
    {composer&&<CreatePost onClose={()=>setComposer(false)}/>}
  </div>;
}
