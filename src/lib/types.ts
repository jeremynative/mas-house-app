export type Artwork = {
  id: string; inv: string; kind: 'artwork' | 'merch'; title: string; artist: string;
  artistUrl?: string; artistPortrait?: string; year: string; medium: string; size: string;
  story: string; price: number | null; inStock: boolean; status?: string; url: string;
  image: string; thumb: string; category: string; source?: string;
};
export type Role = 'visitor' | 'alumni' | 'admin';
export type Session = { id?: string; name: string; email: string; role: Role; artistSlug?: string };
export type Channel = {
  id: string; name: string; kind: 'channel' | 'visit'; about?: string; roles?: Role[];
  artist?: string; date?: string; archived?: boolean; createdBy?: string; mine?: boolean;
};
export type Message = { id: string; channelId: string; author: string; authorId?: string; role: Role | 'system'; house?: boolean; text: string; at: number; mine?: boolean };
export type Profile = { bio?: string; statement?: string; website?: string; instagram?: string; basedIn?: string; updatedAt?: number };
export type Submission = {
  id: string; kind: 'show' | 'news'; title: string; date: string; venue: string; link: string;
  details: string; by: string; artistSlug?: string; status: 'pending' | 'approved'; at: number;
};
export type Artist = { slug: string; name: string; image: string; link: string; excerpt: string; label: string };
export type Person = { id: string; name: string; role: Role; artistSlug?: string };
