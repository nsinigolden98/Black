import {createClient} from 'https://esm.sh/@supabase/supabase-js@2';
import {serve} from 'https://deno.land/std@0.224.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': Deno.env.get('SITE_URL') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', {headers: corsHeaders});
  if (request.method !== 'POST') return new Response(JSON.stringify({error:'Method not allowed'}), {status:405,headers:{...corsHeaders,'Content-Type':'application/json'}});
  try {
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) throw new Error('Please sign in again before deleting your account.');
    const body = await request.json();
    if (body?.confirmation !== 'DELETE') throw new Error('Deletion confirmation is required.');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceRoleKey, {auth:{persistSession:false,autoRefreshToken:false}});
    const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY')!, {global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
    const {data:{user},error:userError} = await userClient.auth.getUser();
    if (userError || !user) throw new Error('Your session could not be verified. Sign in again.');

    // Remove this account's private media from the BLACK bucket before deleting its auth row.
    const bucket = 'black-media';
    const root = user.id;
    const {data:folders,error:listError} = await admin.storage.from(bucket).list(root,{limit:1000});
    if (listError) throw listError;
    const paths:string[] = [];
    for (const folder of folders ?? []) {
      if (folder.id) paths.push(`${root}/${folder.name}`);
      else {
        const {data:children,error:childError} = await admin.storage.from(bucket).list(`${root}/${folder.name}`,{limit:1000});
        if (childError) throw childError;
        for (const child of children ?? []) paths.push(`${root}/${folder.name}/${child.name}`);
      }
    }
    if (paths.length) {
      const {error:removeError} = await admin.storage.from(bucket).remove(paths);
      if (removeError) throw removeError;
    }

    const {error:deleteError} = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) throw deleteError;
    return new Response(JSON.stringify({success:true}),{status:200,headers:{...corsHeaders,'Content-Type':'application/json'}});
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Account deletion failed.';
    return new Response(JSON.stringify({error:message}),{status:400,headers:{...corsHeaders,'Content-Type':'application/json'}});
  }
});
