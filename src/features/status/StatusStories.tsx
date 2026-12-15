import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ImagePlus, Plus, X } from 'lucide-react';
import { useAuth } from '@/app/AuthProvider';
import { requireSupabase } from '@/lib/supabase';
import { signedMediaMany, uploadImage } from '@/lib/data';

type StatusStory = {
  id: string;
  user_id: string;
  text: string;
  media_path: string | null;
  background: string;
  created_at: string;
  expires_at: string;
  profile?: { display_name: string; username: string; avatar_url?: string | null; avatar_path?: string | null };
  media_url?: string;
  avatar_display_url?: string;
};

const backgrounds = ['#12365b', '#56325e', '#174b45', '#653d25', '#273d67'];

export function StatusStories() {
  const { user } = useAuth();
  const [items, setItems] = useState<StatusStory[]>([]);
  const [creating, setCreating] = useState(false);
  const [active, setActive] = useState<StatusStory | null>(null);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [background, setBackground] = useState(backgrounds[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    if (!user) return;
    const s = requireSupabase();
    const { data, error: queryError } = await s.from('black_status_stories')
      .select('id,user_id,text,media_path,background,created_at,expires_at')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false }).limit(40);
    if (queryError) throw queryError;
    const rows = (data || []) as StatusStory[];
    const ids = [...new Set(rows.map(row => row.user_id))];
    const { data: profiles, error: profileError } = ids.length
      ? await s.from('profiles').select('id,display_name,username,avatar_url,avatar_path').in('id', ids)
      : { data: [], error: null };
    if (profileError) throw profileError;
    const profileMap = new Map((profiles || []).map(person => [person.id, person]));
    const paths = rows.flatMap(row => [row.media_path, profileMap.get(row.user_id)?.avatar_path].filter(Boolean) as string[]);
    const urls = paths.length ? await signedMediaMany(paths) : [];
    let index = 0;
    const hydrated = rows.map(row => {
      const mediaUrl = row.media_path ? urls[index++] : undefined;
      const profile = profileMap.get(row.user_id);
      const avatarUrl = profile?.avatar_path ? urls[index++] : profile?.avatar_url || undefined;
      return { ...row, profile, media_url: mediaUrl, avatar_display_url: avatarUrl };
    });
    setItems(hydrated);
  }

  useEffect(() => {
    const openComposer = () => setCreating(true);
    window.addEventListener('black:open-status-composer', openComposer);
    return () => window.removeEventListener('black:open-status-composer', openComposer);
  }, []);

  useEffect(() => { void load().catch(reason => setError(reason instanceof Error ? reason.message : 'Could not load status stories.')); }, [user?.id]);

  async function publish(event: FormEvent) {
    event.preventDefault();
    if (!user || (!text.trim() && !file)) return;
    setBusy(true); setError('');
    try {
      let mediaPath: string | null = null;
      if (file) {
        if (file.size > 20 * 1024 * 1024) throw new Error('Choose an image smaller than 20 MB.');
        const uploaded = await uploadImage(file, user.id, 'status-stories');
        mediaPath = uploaded.path;
      }
      const { error: insertError } = await requireSupabase().from('black_status_stories').insert({
        user_id: user.id, text: text.trim(), media_path: mediaPath, background,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });
      if (insertError) throw insertError;
      setCreating(false); setText(''); setFile(null);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not publish your status.');
    } finally { setBusy(false); }
  }

  const ownStory = items.some(item => item.user_id === user?.id);
  const visible = useMemo(() => items.filter(item => item.user_id !== user?.id), [items, user?.id]);

  return <>
    <section className="black-status-rail" aria-label="Status stories">
      <div className="black-status-heading"><div><span className="black-eyebrow">YOUR NETWORK</span><h2>Stories</h2></div><button type="button" onClick={() => setCreating(true)}><Plus size={15}/> Add status</button></div>
      <div className="black-status-items">
        <button type="button" className="black-status-item" onClick={() => setCreating(true)}>
          <span className="black-status-avatar own"><i>{ownStory ? '•' : <Plus size={17}/>}</i></span><b>Your status</b>
        </button>
        {visible.map(item => <button type="button" className="black-status-item" key={item.id} onClick={() => setActive(item)}>
          <span className="black-status-avatar">{item.avatar_display_url ? <img src={item.avatar_display_url} alt=""/> : <i>{item.profile?.display_name?.[0] || 'B'}</i>}</span>
          <b>{item.profile?.display_name || item.profile?.username || 'BLACK member'}</b>
        </button>)}
      </div>
    </section>
    {creating && <div className="black-status-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setCreating(false); }}>
      <form className="black-status-composer" onSubmit={event => void publish(event)}>
        <header><div><span className="black-eyebrow">24-HOUR STATUS</span><h2>Create a status</h2></div><button type="button" onClick={() => setCreating(false)} aria-label="Close"><X/></button></header>
        <textarea value={text} onChange={event => setText(event.target.value)} maxLength={700} placeholder="What's happening?"/>
        <div className="black-status-backgrounds">{backgrounds.map(color => <button type="button" key={color} style={{ background: color }} aria-label="Choose background" onClick={() => setBackground(color)}/>)}</div>
        <label className="secondary-button black-status-file"><ImagePlus size={16}/>{file?.name || 'Add a photo'}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={event => setFile(event.target.files?.[0] || null)} hidden/></label>
        {error && <p className="inline-error">{error}</p>}
        <footer><small>Visible for 24 hours. This is separate from Storybook publications.</small><button className="primary-button" disabled={busy || (!text.trim() && !file)}>{busy ? 'Publishing…' : 'Share status'}</button></footer>
      </form>
    </div>}
    {active && <div className="black-status-viewer" role="dialog" aria-modal="true" onClick={() => setActive(null)}>
      <button type="button" aria-label="Close status"><X/></button>
      <div className="black-status-viewer-card" onClick={event => event.stopPropagation()} style={{ background: active.background }}>
        <header><span className="black-status-avatar">{active.avatar_display_url ? <img src={active.avatar_display_url} alt=""/> : active.profile?.display_name?.[0] || 'B'}</span><b>{active.profile?.display_name || 'BLACK member'}</b><small>{new Date(active.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</small></header>
        {active.media_url && <img className="black-status-media" src={active.media_url} alt="Status"/>}
        {active.text && <p>{active.text}</p>}
      </div>
    </div>}
  </>;
}
