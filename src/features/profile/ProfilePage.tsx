import {useCallback, useEffect, useState, type ChangeEvent} from 'react';
import {useParams, Link} from 'react-router-dom';
import {useAuth} from '@/app/AuthProvider';
import {requireSupabase} from '@/lib/supabase';
import {signedMedia, signedMediaMany, uploadImage, updateProfile, deleteStoredImage} from '@/lib/data';
import {UserPlus, UserCheck, Share2, Camera, LoaderCircle} from 'lucide-react';

export function ProfilePage() {
  const {username} = useParams();
  const {user, profile, refreshProfile} = useAuth();
  const [person,setPerson]=useState<any>(null); const [posts,setPosts]=useState<any[]>([]);
  const [following,setFollowing]=useState(false); const [pending,setPending]=useState(false);
  const [followers,setFollowers]=useState(0); const [followingCount,setFollowingCount]=useState(0);
  const [avatarUrl,setAvatarUrl]=useState(''); const [coverUrl,setCoverUrl]=useState('');
  const [uploading,setUploading]=useState<'avatar'|'cover'|null>(null); const [error,setError]=useState(''); const [notice,setNotice]=useState('');
  const own=!username||username===profile?.username;

  const load = useCallback(async () => {
    if (!user) return;
    setError('');
    try {
      const s=requireSupabase();
      let current=profile;
      if(!own){const{data,error}=await s.from('profiles').select('*').eq('username',username).single();if(error)throw error;current=data;}
      setPerson(current); if(!current)return;
      const [{data:rows,error:postError},{count:f},{count:fl}] = await Promise.all([
        s.from('posts').select('*,likes(user_id),comments(id),post_media(id,storage_path)').eq('user_id',current.id).order('created_at',{ascending:false}).limit(20),
        s.from('follows').select('*',{count:'exact',head:true}).eq('following_id',current.id),
        s.from('follows').select('*',{count:'exact',head:true}).eq('follower_id',current.id)
      ]);
      if(postError)throw postError;
      const mediaRows=(rows||[]).flatMap(post=>post.post_media||[]);const mediaUrls=await signedMediaMany(mediaRows.map((media:any)=>media.storage_path));let mediaIndex=0;const hydrated=(rows||[]).map(post=>({...post,post_media:(post.post_media||[]).map((media:any)=>({...media,url:mediaUrls[mediaIndex++]}))}));
      setPosts(hydrated);setFollowers(f||0);setFollowingCount(fl||0);
      setAvatarUrl(current.avatar_path?await signedMedia(current.avatar_path):current.avatar_url||'');
      setCoverUrl(current.cover_path?await signedMedia(current.cover_path):'');
      if(!own){const[{data:follow},{data:request}]=await Promise.all([
        s.from('follows').select('follower_id').eq('follower_id',user.id).eq('following_id',current.id).maybeSingle(),
        s.from('follow_requests').select('id').eq('requester_id',user.id).eq('target_id',current.id).eq('status','pending').maybeSingle()
      ]);setFollowing(!!follow);setPending(!!request);}
    }catch(err){setError(err instanceof Error?err.message:'Could not load profile.');}
  },[username,user?.id,profile?.id,profile?.username,own]);
  useEffect(()=>{void load();},[load]);

  async function upload(kind:'avatar'|'cover',event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0];event.target.value='';if(!file||!user||!person)return;
    setUploading(kind);setError('');setNotice('');
    try{
      const field=kind==='avatar'?'avatar_path':'cover_path';
      const result=await uploadImage(file,user.id,kind==='avatar'?'avatars':'covers');
      const oldPath=person[field] as string|null;
      const updated=await updateProfile(user.id,{[field]:result.path,...(kind==='avatar'?{avatar_url:null}:{})});
      if(oldPath)await deleteStoredImage(oldPath).catch(()=>undefined);
      setPerson(updated);if(kind==='avatar')setAvatarUrl(await signedMedia(result.path));else setCoverUrl(await signedMedia(result.path));
      await refreshProfile();setNotice(kind==='avatar'?'Profile picture updated.':'Cover image updated.');
    }catch(err){setError(err instanceof Error?err.message:'Image upload failed.');}
    finally{setUploading(null);}
  }

  async function toggleFollow(){
    if(!person||own||!user)return;
    try{
      const s=requireSupabase();
      if(following){const{error}=await s.from('follows').delete().eq('follower_id',user.id).eq('following_id',person.id);if(error)throw error;setFollowing(false);setFollowers(value=>Math.max(0,value-1));}
      else if(person.is_private){const{data:existing,error:checkError}=await s.from('follow_requests').select('id').eq('requester_id',user.id).eq('target_id',person.id).eq('status','pending').maybeSingle();if(checkError)throw checkError;if(!existing){const{error}=await s.from('follow_requests').insert({requester_id:user.id,target_id:person.id,status:'pending'});if(error)throw error;}setPending(true);}
      else{const{error}=await s.from('follows').insert({follower_id:user.id,following_id:person.id});if(error)throw error;setFollowing(true);setFollowers(value=>value+1);}
    }catch(err){setError(err instanceof Error?err.message:'Could not update follow status.');}
  }

  async function shareProfile(){if(!person)return;const url=`${window.location.origin}/profile/${person.username}`;try{if(navigator.share)await navigator.share({title:`${person.display_name} on BLACK`,url});else{await navigator.clipboard.writeText(url);setNotice('Profile link copied.');}}catch(err){if(err instanceof Error&&err.name!=='AbortError')setError('Could not share this profile.');}}

  if(!person&&!error)return <div className="loading-state"><LoaderCircle className="spin"/> Loading profile…</div>;
  return <><header className="page-header"><div><p className="eyebrow">{own?'YOUR SPACE':'BLACK MEMBER'}</p><h1>Profile</h1></div>{person&&<button className="secondary-button" onClick={()=>void shareProfile()}><Share2 size={15}/> Share profile</button>}</header>
    {error&&<p className="inline-error">{error}</p>}{notice&&<p className="form-success">{notice}</p>}
    {person&&<><section className="profile-hero">
      <div className="profile-cover" style={coverUrl?{backgroundImage:`linear-gradient(#07101a30,#07101a70),url("${coverUrl}")`}:undefined}>
        {own&&<label className="cover-upload secondary-button"><Camera size={15}/>{uploading==='cover'?'Uploading…':'Edit cover'}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={event=>void upload('cover',event)}/></label>}
      </div>
      <div className="profile-details">
        <div className="avatar profile-avatar">{avatarUrl?<img src={avatarUrl} alt={`${person.display_name} profile`} loading="lazy"/>:person.display_name?.[0]||'B'}</div>
        {own?<label className="avatar-upload secondary-button"><Camera size={15}/>{uploading==='avatar'?'Uploading…':'Edit picture'}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={event=>void upload('avatar',event)}/></label>:<button className="secondary-button follow-button" onClick={()=>void toggleFollow()}>{following?<><UserCheck size={16}/> Following</>:pending?'Requested':<><UserPlus size={16}/> {person.is_private?'Request to follow':'Follow'}</>}</button>}
        <h2>{person.display_name}</h2><p className="muted">@{person.username}</p><p>{person.bio||'Still writing this story.'}</p>
        <div className="profile-stats"><span><b>{posts.length}</b> posts</span><span><b>{followers}</b> followers</span><span><b>{followingCount}</b> following</span></div>
        {own&&<p className="profile-edit-hint"><Link to="/settings">Edit your profile details in Settings</Link></p>}
      </div>
    </section>
    <div className="profile-posts">{posts.length?posts.map(post=><article className="post-card" key={post.id}><p className="post-content">{post.content}</p>{post.post_media?.length>0&&<div className="post-media">{post.post_media.map((media:any)=><img key={media.id} src={media.url} alt="Post attachment" loading="lazy" decoding="async"/>)}</div>}<small className="muted">{new Date(post.created_at).toLocaleDateString()} · {post.likes?.length||0} likes</small></article>):<div className="empty-state"><h2>No posts yet.</h2><p>When this person shares something, it will appear here.</p></div>}</div></>}
  </>;
}
