export interface UserRow {
  id: string;
  username: string;
  email: string;
  password_hash: string;
  avatar_url: string | null;
  preferred_currency: string;
  profile_visibility: 'private' | 'public';
  created_at: string;
  updated_at: string;
}

export interface UserPublic {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  preferredCurrency: string;
  profileVisibility: 'private' | 'public';
  createdAt: string;
}
