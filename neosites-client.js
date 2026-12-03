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

  async function getOwnerUserId() {
    const { data, error } = await client
      .from('neosites_site_settings')
      .select('owner_user_id')
      .eq('singleton', true)
      .maybeSingle();
    if (error) throw error;
    return data ? data.owner_user_id : null;
  }

  async function isOwner() {
    const user = await currentUser();
    if (!user || user.is_anonymous) return false;
    const ownerUserId = await getOwnerUserId();
    return !!ownerUserId && ownerUserId === user.id;
  }

  async function ensureNeoIdentity(displayName, preserveOwner = false, forceNew = false) {
    let user = await currentUser();

    if (user && user.is_anonymous && forceNew) {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) throw signOutError;
      user = null;
    }

    if (user && !user.is_anonymous) {
      const owner = await isOwner();
      if (!(owner && preserveOwner)) {
        const { error: signOutError } = await client.auth.signOut();
        if (signOutError) throw signOutError;
        user = null;
      }
    }

    if (!user) {
      const { data, error } = await client.auth.signInAnonymously({
        options: {
          data: {
            display_name: String(displayName || 'Member').trim().slice(0, 32) || 'Member'
          }
        }
      });
      if (error) throw error;
      user = data.user;
    }

    const { data: identity, error: identityError } = await client
      .from('neosites_user_ids')
      .select('neo_id,display_name')
      .eq('user_id', user.id)
      .maybeSingle();
    if (identityError) throw identityError;
    if (!identity) {
      throw new Error('NeoSites could not find a server-issued ID for this account. Please refresh and sign in again.');
    }

    return { user, neoId: identity.neo_id, displayName: identity.display_name };
  }

  async function currentUserId() {
    const user = await currentUser();
    return user ? user.id : null;
  }

  async function isAdmin(userId) {
    const targetId = userId || await currentUserId();
    if (!targetId) return false;
    const { data, error } = await client
      .from('neosites_admins')
      .select('user_id')
      .eq('user_id', targetId)
      .maybeSingle();
    if (error) throw error;
    return !!data;
  }

  async function listAdmins() {
    const { data, error } = await client
      .from('neosites_admins')
      .select('user_id,display_name,created_at')
      .order('created_at', { ascending: true });
    if (error) throw error;
    const rows = data || [];

    if (rows.length && await isOwner()) {
      const ids = rows.map(row => row.user_id);
      const { data: identities, error: identityError } = await client
        .from('neosites_user_ids')
        .select('user_id,neo_id')
        .in('user_id', ids);
      if (identityError) throw identityError;
      const idByUser = new Map((identities || []).map(item => [item.user_id, item.neo_id]));
      return rows.map(row => ({ ...row, neo_id: idByUser.get(row.user_id) || '' }));
    }

    return rows;
  }

  async function isWalmartRole(userId) {
    const targetId = userId || await currentUserId();
    if (!targetId) return false;
    const { data, error } = await client
      .from('neosites_walmart_roles')
      .select('user_id')
      .eq('user_id', targetId)
      .maybeSingle();
    if (error) throw error;
    return !!data;
  }

  async function listWalmartRoles() {
    const { data, error } = await client
      .from('neosites_walmart_roles')
      .select('user_id,granted_by,created_at')
      .order('created_at', { ascending: true });
    if (error) throw error;

    const rows = data || [];
    if (rows.length && await isOwner()) {
      const ids = rows.map(row => row.user_id);
      const { data: identities, error: identityError } = await client
        .from('neosites_user_ids')
        .select('user_id,neo_id,display_name')
        .in('user_id', ids);
      if (identityError) throw identityError;
      const identityByUser = new Map((identities || []).map(item => [item.user_id, item]));
      return rows.map(row => ({
        ...row,
        neo_id: identityByUser.get(row.user_id)?.neo_id || '',
        display_name: identityByUser.get(row.user_id)?.display_name || 'Walmart member'
      }));
    }

    return rows;
  }

  async function grantWalmartRoleByNeoId(neoId) {
    if (!(await isOwner())) {
      throw new Error('Only the NeoSites owner can assign the Walmart role.');
    }
    const normalized = String(neoId || '').trim().toUpperCase();
    if (!/^NS-[0-9A-F]{16}$/.test(normalized)) {
      throw new Error('Enter a valid NeoSites ID, such as NS-1234567890ABCDEF.');
    }

    const { data: identity, error: lookupError } = await client
      .from('neosites_user_ids')
      .select('user_id,neo_id,display_name')
      .eq('neo_id', normalized)
      .maybeSingle();
    if (lookupError) throw lookupError;
    if (!identity) {
      throw new Error('No registered account was found for that ID. The user must log in to NeoSites once so their server-issued ID is registered.');
    }

    const ownerId = await currentUserId();

    const { error } = await client
      .from('neosites_walmart_roles')
      .insert({ user_id: identity.user_id, granted_by: ownerId });
    if (error) {
      if (error.code === '23505') throw new Error('This user already has the Walmart role.');
      throw error;
    }
    return identity;
  }

  async function revokeWalmartRole(userId) {
    if (!(await isOwner())) {
      throw new Error('Only the NeoSites owner can revoke the Walmart role.');
    }
    const targetId = String(userId || '').trim();
    const { error } = await client
      .from('neosites_walmart_roles')
      .delete()
      .eq('user_id', targetId);
    if (error) throw error;
  }

  async function grantAdminByNeoId(neoId) {
    if (!(await isOwner())) {
      throw new Error('Only the NeoSites owner can grant admin status.');
    }
    const normalized = String(neoId || '').trim().toUpperCase();
    if (!/^NS-[0-9A-F]{16}$/.test(normalized)) {
      throw new Error('Enter a valid NeoSites ID, such as NS-1234567890ABCDEF.');
    }

    const { data: identity, error } = await client
      .from('neosites_user_ids')
      .select('user_id,neo_id,display_name')
      .eq('neo_id', normalized)
      .maybeSingle();
    if (error) throw error;
    if (!identity) {
      throw new Error('No registered account was found for that ID. The user needs to log in to NeoSites after this update so their ID can be registered.');
    }

    const ownerId = await currentUserId();
    if (identity.user_id === ownerId) {
      throw new Error('The site owner already has full permissions.');
    }

    await grantAdmin(identity.user_id, identity.display_name || 'Admin');
    return identity;
  }

  async function grantAdmin(userId, displayName) {
    if (!(await isOwner())) {
      throw new Error('Only the NeoSites owner can grant admin status.');
    }
    const targetId = String(userId || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId)) {
      throw new Error('That commenter does not have a valid account ID.');
    }
    const ownerId = await currentUserId();
    if (targetId === ownerId) return;
    const name = String(displayName || 'Admin').trim().slice(0, 32) || 'Admin';
    const { error } = await client
      .from('neosites_admins')
      .insert({ user_id: targetId, granted_by: ownerId, display_name: name });
    if (error) {
      if (error.code === '23505') throw new Error('This user is already an admin.');
      throw error;
    }
  }

  async function revokeAdmin(userId) {
    if (!(await isOwner())) {
      throw new Error('Only the NeoSites owner can revoke admin status.');
    }
    const targetId = String(userId || '').trim();
    const { error } = await client
      .from('neosites_admins')
      .delete()
      .eq('user_id', targetId);
    if (error) throw error;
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

  async function updateCard(cardId, card) {
    const user = await currentUser();
    if (!user || user.is_anonymous || !(await isOwner())) {
      throw new Error('Owner database access is required to edit a shared card.');
    }
    const { data, error } = await client
      .from('neosites_cards')
      .update({
        title: String(card.title || '').trim(),
        description: String(card.description || ''),
        content_html: String(card.contentHtml || ''),
        updated_at: new Date().toISOString()
      })
      .eq('id', cardId)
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
      .select('id,card_id,parent_comment_id,author_user_id,author_name,body,created_at')
      .eq('card_id', cardId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return data || [];
  }

  async function ensureCommentIdentity(displayName) {
    const owner = await isOwner();
    const identity = await ensureNeoIdentity(displayName, owner);
    const user = identity.user;
    if (!user || (!user.is_anonymous && !owner && !(await isAdmin(user.id)))) {
      throw new Error('This account is not allowed to post comments.');
    }
    return user;
  }

  async function addComment(cardId, authorName, body, parentCommentId = null) {
    const user = await ensureCommentIdentity(authorName);
    const { data, error } = await client
      .from('neosites_comments')
      .insert({
        card_id: cardId,
        parent_comment_id: parentCommentId || null,
        author_user_id: user.id,
        author_name: String(authorName || '').trim(),
        body: String(body || '').trim()
      })
      .select('id,card_id,parent_comment_id,author_user_id,author_name,body,created_at')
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
    getOwnerUserId,
    currentUserId,
    ensureNeoIdentity,
    isAdmin,
    listAdmins,
    grantAdmin,
    grantAdminByNeoId,
    revokeAdmin,
    isWalmartRole,
    listWalmartRoles,
    grantWalmartRoleByNeoId,
    revokeWalmartRole,
    signInOwner,
    signOut,
    createCard,
    updateCard,
    deleteCard,
    listComments,
    addComment,
    deleteComment
  };
})();