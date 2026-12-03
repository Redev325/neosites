/* NeoSites shared database client.
   Only the Supabase publishable key is used in this public frontend.
   Database permissions are enforced by Postgres Row Level Security. */
(function () {
  'use strict';

  const SUPABASE_URL = 'https://swejcozkzalxuanokrby.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_w-c9TJ8rroY8jWLU-PRQqQ_g8F8Rjcy';

  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    window.NeoSitesDB = {
      configured: false,
      error: new Error('The database client could not be loaded. Please refresh the page.')
    };
    return;
  }

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  });

  function mapCard(row) {
    return {
      id: row.id,
      title: row.title,
      description: row.description || '',
      contentHtml: row.content_html || '',
      ownerId: row.owner_user_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      _shared: true
    };
  }

  async function listCards() {
    const { data, error } = await client
      .from('neosites_cards')
      .select('id,title,description,content_html,owner_user_id,created_at,updated_at')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data || []).map(mapCard);
  }

  async function getCard(cardId) {
    const { data, error } = await client
      .from('neosites_cards')
      .select('id,title,description,content_html,owner_user_id,created_at,updated_at')
      .eq('id', cardId)
      .maybeSingle();
    if (error) throw error;
    return data ? mapCard(data) : null;
  }

  async function currentUser() {
    const { data, error } = await client.auth.getUser();
    if (error && error.name !== 'AuthSessionMissingError') throw error;
    return data && data.user ? data.user : null;
  }

  async function isOwner() {
    const user = await currentUser();
    if (!user || user.is_anonymous) return false;
    const { data, error } = await client
      .from('neosites_site_settings')
      .select('owner_user_id')
      .eq('singleton', true)
      .maybeSingle();
    if (error) throw error;
    return !!(data && data.owner_user_id === user.id);
  }

  async function signInOwner(email, password) {
    const { data, error } = await client.auth.signInWithPassword({
      email: String(email || '').trim(),
      password: String(password || '')
    });
    if (error) throw error;
    return {
      user: data.user,
      isOwner: await isOwner()
    };
  }

  async function signOut() {
    const { error } = await client.auth.signOut();
    if (error) throw error;
  }

  async function createCard(card) {
    const user = await currentUser();
    if (!user || user.is_anonymous || !(await isOwner())) {
      throw new Error('Owner database access is required to publish a shared card.');
    }
    const { data, error } = await client
      .from('neosites_cards')
      .insert({
        title: card.title,
        description: card.description || '',
        content_html: card.contentHtml || '',
        owner_user_id: user.id
      })
      .select('id,title,description,content_html,owner_user_id,created_at,updated_at')
      .single();
    if (error) throw error;
    return mapCard(data);
  }

  async function deleteCard(cardId) {
    if (!(await isOwner())) throw new Error('Only the configured NeoSites owner can delete shared cards.');
    const { error } = await client.from('neosites_cards').delete().eq('id', cardId);
    if (error) throw error;
  }

  async function listComments(cardId) {
    const { data, error } = await client
      .from('neosites_comments')
      .select('id,card_id,author_user_id,author_name,body,created_at')
      .eq('card_id', cardId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  }

  async function ensureCommentIdentity() {
    const user = await currentUser();
    if (user && user.is_anonymous) return user;
    if (user && await isOwner()) return user;
    if (user) {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) throw signOutError;
    }
    const { data, error } = await client.auth.signInAnonymously();
    if (error) throw error;
    return data.user;
  }

  async function addComment(cardId, authorName, body) {
    const user = await ensureCommentIdentity();
    if (!user || (!user.is_anonymous && !(await isOwner()))) {
      throw new Error('This account is not allowed to post comments.');
    }
    const { data, error } = await client
      .from('neosites_comments')
      .insert({
        card_id: cardId,
        author_user_id: user.id,
        author_name: String(authorName || '').trim(),
        body: String(body || '').trim()
      })
      .select('id,card_id,author_user_id,author_name,body,created_at')
      .single();
    if (error) throw error;
    return data;
  }

  async function deleteComment(commentId) {
    const { error } = await client.from('neosites_comments').delete().eq('id', commentId);
    if (error) throw error;
  }

  window.NeoSitesDB = {
    configured: true,
    listCards,
    getCard,
    isOwner,
    signInOwner,
    signOut,
    createCard,
    deleteCard,
    listComments,
    addComment,
    deleteComment
  };
})();