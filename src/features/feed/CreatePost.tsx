import type {FormEvent, ChangeEvent} from 'react';
import {useEffect, useRef, useState} from 'react';
import {X, ImagePlus, Trash2} from 'lucide-react';
import {useAuth} from '@/app/AuthProvider';
import {requireSupabase} from '@/lib/supabase';
import {uploadImage} from '@/lib/data';

const intents = ['Share an idea','Request feedback','Find collaborators','Promote a business','Showcase a project','Ask a question','Share an opportunity','Seek mentorship','Everyday life'];
type Preview = {file: File; url: string};

export function CreatePost({onClose, communityId}: {onClose: () => void; communityId?: string}) {
  const {user, profile} = useAuth();
  const [content, setContent] = useState('');
  const [intent, setIntent] = useState(intents[0]);
  const [files, setFiles] = useState<Preview[]>([]);
  const previewUrls = useRef<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => previewUrls.current.forEach(url => URL.revokeObjectURL(url)), []);

  function chooseFiles(event: ChangeEvent<HTMLInputElement>) {
    const chosen = (Array.from(event.target.files || []) as File[]).slice(0, Math.max(0, 4 - files.length));
    const additions = chosen.map(file => ({file, url: URL.createObjectURL(file)}));
    previewUrls.current.push(...additions.map(item => item.url));
    setFiles(current => [...current, ...additions].slice(0, 4));
    event.target.value = '';
  }
  function removeFile(index: number) {
    const removed = files[index];
    if (removed) { URL.revokeObjectURL(removed.url); previewUrls.current = previewUrls.current.filter(url => url !== removed.url); }
    setFiles(current => current.filter((_, itemIndex) => itemIndex !== index));
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user || !content.trim()) return;
    setBusy(true); setError('');
    let postId: string | null = null;
    const uploadedPaths: string[] = [];
    try {
      const s = requireSupabase();
      const {data: post, error: postError} = await s.from('posts').insert({user_id: user.id, content: content.trim(), intent, category: null}).select('id').single();
      if (postError) throw postError;
      postId = post.id;
      const uploads = await Promise.all(files.map(item => uploadImage(item.file, user.id, 'posts')));
      uploadedPaths.push(...uploads.map(item => item.path));
      if (uploads.length) {
        const {error: mediaError} = await s.from('post_media').insert(uploads.map(item => ({post_id: post.id, user_id: user.id, storage_path: item.path})));
        if (mediaError) throw mediaError;
      }
      if (communityId) {
        const {error: communityError} = await s.from('community_posts').insert({community_id: communityId, post_id: post.id, created_by: user.id});
        if (communityError) throw communityError;
      }
      onClose();
    } catch (err) {
      if (postId) await requireSupabase().from('posts').delete().eq('id', postId);
      if (uploadedPaths.length) await requireSupabase().storage.from('black-media').remove(uploadedPaths);
      setError(err instanceof Error ? err.message : 'Post could not be published.');
    } finally { setBusy(false); }
  }

  return <div className="modal-backdrop" onMouseDown={event => {if (event.target === event.currentTarget) onClose();}}>
    <section className="composer-modal" role="dialog" aria-modal="true" aria-label="Create a post">
      <header><b>{communityId ? 'Post to community' : 'Create a post'}</b><button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X/></button></header>
      <form onSubmit={submit}>
        <div className="composer-body"><div className="avatar">{profile?.display_name?.[0] || 'B'}</div><div className="composer-input">
          <select value={intent} onChange={event => setIntent(event.target.value)}>{intents.map(item => <option key={item}>{item}</option>)}</select>
          <textarea value={content} onChange={event => setContent(event.target.value)} required placeholder="Share an idea, a question, a lesson, or a moment…" rows={6} maxLength={12000} autoFocus/>
          <small>{content.length}/12,000</small>
          {files.length > 0 && <div className="image-preview-grid">{files.map((item, index) => <div className="image-preview" key={item.url}><img src={item.url} alt={`Selected image ${index + 1} preview`}/><button type="button" onClick={() => removeFile(index)} aria-label="Remove image"><Trash2 size={15}/></button></div>)}</div>}
          <small className="muted">Images are automatically resized and compressed before upload. Up to 4 images.</small>
        </div></div>
        {error && <p className="form-error">{error}</p>}
        <footer><label className="attach-button"><ImagePlus size={19}/> Add images<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={chooseFiles} disabled={files.length >= 4}/></label><button className="primary-button" disabled={busy || !content.trim()}>{busy ? 'Compressing & publishing…' : 'Publish post'}</button></footer>
      </form>
    </section>
  </div>;
}
