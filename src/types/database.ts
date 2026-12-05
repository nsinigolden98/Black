export type Profile = {id:string;username:string;display_name:string;bio:string|null;avatar_url:string|null;is_private:boolean;created_at:string};
export type Post = {id:string;user_id:string;content:string;intent:string|null;category:string|null;created_at:string;updated_at:string;profiles?:Profile;likes?:{user_id:string}[];comments?:{id:string}[];post_media?:{id:string;url:string;storage_path:string}[]};
export type Opportunity = {id:string;creator_id:string;title:string;description:string;type:string;status:string;created_at:string;profiles?:Profile};
