// Additive social product enhancements. Every personal route is scoped to the
// authenticated account; admin mutations require the database role.
export async function handleAdvancedRoutes({req,env,url,path,sql,auth,json,fail,readJson}) {
  const me = async () => { try { return await auth(req,env); } catch { return null; } };
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const collectionPath = path.match(/^\/api\/saved-collections(?:\/([0-9a-f-]{36}))?$/i);
  if (collectionPath) {
    const user = await me(); if (!user) return fail("Silakan masuk terlebih dahulu.",401);
    if (req.method === "GET" && !collectionPath[1]) {
      const rows = await sql`SELECT c.id,c.name,c.created_at,c.updated_at,count(s.post_id)::int AS post_count FROM saved_post_collections c LEFT JOIN saved_feed_posts s ON s.collection_id=c.id AND s.user_id=c.user_id WHERE c.user_id=${user.sub} GROUP BY c.id ORDER BY c.updated_at DESC`;
      return json({ok:true,data:rows});
    }
    if (req.method === "POST" && !collectionPath[1]) {
      let body; try { body=await readJson(req); } catch { return fail("Format koleksi tidak valid."); }
      const name=String(body.name||"").trim().slice(0,60);
      if(name.length<1) return fail("Nama koleksi wajib diisi.");
      const rows=await sql`INSERT INTO saved_post_collections(user_id,name) VALUES(${user.sub},${name}) ON CONFLICT(user_id,name) DO UPDATE SET updated_at=now() RETURNING id,name,created_at,updated_at`;
      return json({ok:true,data:rows[0]},201);
    }
    if (collectionPath[1] && !uuid.test(collectionPath[1])) return fail("ID koleksi tidak valid.");
    if (req.method === "PATCH" && collectionPath[1]) {
      let body; try { body=await readJson(req); } catch { return fail("Format koleksi tidak valid."); }
      const name=String(body.name||"").trim().slice(0,60); if(!name) return fail("Nama koleksi wajib diisi.");
      const rows=await sql`UPDATE saved_post_collections SET name=${name},updated_at=now() WHERE id=${collectionPath[1]} AND user_id=${user.sub} RETURNING id,name,updated_at`;
      return rows.length?json({ok:true,data:rows[0]}):fail("Koleksi tidak ditemukan.",404);
    }
    if (req.method === "DELETE" && collectionPath[1]) {
      const rows=await sql`DELETE FROM saved_post_collections WHERE id=${collectionPath[1]} AND user_id=${user.sub} RETURNING id`;
      return rows.length?json({ok:true,data:{deleted:true}}):fail("Koleksi tidak ditemukan.",404);
    }
  }

  if (path === "/api/saved-posts/collection" && req.method === "POST") {
    const user=await me(); if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let body;try{body=await readJson(req)}catch{return fail("Format simpanan tidak valid.");}
    const postId=String(body.post_id||""),collectionId=body.collection_id?String(body.collection_id):null;
    if(!uuid.test(postId)||(collectionId&&!uuid.test(collectionId)))return fail("Postingan atau koleksi tidak valid.");
    if(collectionId){const c=await sql`SELECT id FROM saved_post_collections WHERE id=${collectionId} AND user_id=${user.sub} LIMIT 1`;if(!c.length)return fail("Koleksi tidak ditemukan.",404);}
    const rows=await sql`UPDATE saved_feed_posts SET collection_id=${collectionId} WHERE user_id=${user.sub} AND post_id=${postId} RETURNING post_id,collection_id`;
    return rows.length?json({ok:true,data:rows[0]}):fail("Postingan belum disimpan.",404);
  }

  if (path === "/api/notification-preferences" && (req.method === "GET" || req.method === "PUT")) {
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    if(req.method==="GET"){
      const rows=await sql`SELECT likes,comments,messages,friend_requests,follows,system_updates,updated_at FROM user_notification_preferences WHERE user_id=${user.sub} LIMIT 1`;
      return json({ok:true,data:rows[0]||{likes:true,comments:true,messages:true,friend_requests:true,follows:true,system_updates:true}});
    }
    let body;try{body=await readJson(req)}catch{return fail("Pengaturan notifikasi tidak valid.");}
    const keys=["likes","comments","messages","friend_requests","follows","system_updates"];
    if(keys.some(k=>typeof body[k]!=="boolean"))return fail("Semua pilihan notifikasi harus bernilai aktif atau nonaktif.");
    const rows=await sql`INSERT INTO user_notification_preferences(user_id,likes,comments,messages,friend_requests,follows,system_updates) VALUES(${user.sub},${body.likes},${body.comments},${body.messages},${body.friend_requests},${body.follows},${body.system_updates}) ON CONFLICT(user_id) DO UPDATE SET likes=EXCLUDED.likes,comments=EXCLUDED.comments,messages=EXCLUDED.messages,friend_requests=EXCLUDED.friend_requests,follows=EXCLUDED.follows,system_updates=EXCLUDED.system_updates,updated_at=now() RETURNING likes,comments,messages,friend_requests,follows,system_updates,updated_at`;
    return json({ok:true,data:rows[0]});
  }

  if (path === "/api/account/security-events" && req.method === "GET") {
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`SELECT id,event_type,device_label,created_at FROM user_security_events WHERE user_id=${user.sub} ORDER BY created_at DESC LIMIT 50`;
    return json({ok:true,data:rows});
  }
  if (path === "/api/account/sessions" && req.method === "GET") {
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`SELECT id,device_label,user_agent,created_at,last_used_at,expires_at,revoked_at,(id=${user.sid||null}) AS current FROM user_sessions WHERE user_id=${user.sub} AND revoked_at IS NULL AND expires_at>now() ORDER BY created_at DESC LIMIT 50`;
    return json({ok:true,data:rows});
  }
  if (path === "/api/account/sessions/revoke-others" && req.method === "POST") {
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`UPDATE user_sessions SET revoked_at=now() WHERE user_id=${user.sub} AND revoked_at IS NULL AND id<>${user.sid||"00000000-0000-0000-0000-000000000000"} RETURNING id`;
    if(rows.length){const eventType="other_sessions_revoked";await sql`INSERT INTO user_security_events(user_id,event_type,device_label) VALUES(${user.sub},${eventType},${rows.length+" sesi lain"})`;}
    return json({ok:true,data:{revoked_count:rows.length}});
  }
  const sessionPath=path.match(/^\/api\/account\/sessions\/([0-9a-f-]{36})$/i);
  if(sessionPath&&req.method==="DELETE"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    if(!uuid.test(sessionPath[1]))return fail("ID perangkat tidak valid.");
    const rows=await sql`UPDATE user_sessions SET revoked_at=now() WHERE id=${sessionPath[1]} AND user_id=${user.sub} AND revoked_at IS NULL AND id<>${user.sid||"00000000-0000-0000-0000-000000000000"} RETURNING id`;
    if(rows.length){const eventType="session_revoked";await sql`INSERT INTO user_security_events(user_id,event_type,device_label) VALUES(${user.sub},${eventType},"Sesi perangkat dicabut")`;}
    return rows.length?json({ok:true,data:{revoked:true}}):fail("Perangkat tidak ditemukan atau merupakan sesi ini.",404);
  }

  const searchMessages=path.match(/^\/api\/conversations\/([0-9a-f-]{36})\/search$/i);
  if(searchMessages&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const id=searchMessages[1],q=String(url.searchParams.get("q")||"").trim().slice(0,80);
    if(!uuid.test(id)||q.length<2)return fail("Masukkan minimal dua karakter untuk mencari pesan.");
    const access=await sql`SELECT id FROM direct_conversations WHERE id=${id} AND (user_low_id=${user.sub} OR user_high_id=${user.sub}) LIMIT 1`;
    if(!access.length)return fail("Percakapan tidak ditemukan.",404);
    const rows=await sql`SELECT id,sender_id,body,message_type,created_at FROM direct_messages WHERE conversation_id=${id} AND body ILIKE ${"%"+q+"%"} ORDER BY created_at DESC LIMIT 50`;
    return json({ok:true,data:rows});
  }
  const pinPath=path.match(/^\/api\/conversations\/([0-9a-f-]{36})\/messages\/([0-9a-f-]{36})\/pin$/i);
  if(pinPath&&(req.method==="POST"||req.method==="DELETE")){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const [,conversationId,messageId]=pinPath;
    if(!uuid.test(conversationId)||!uuid.test(messageId))return fail("ID pesan tidak valid.");
    const rows=await sql`SELECT m.id FROM direct_messages m JOIN direct_conversations c ON c.id=m.conversation_id WHERE m.id=${messageId} AND c.id=${conversationId} AND (c.user_low_id=${user.sub} OR c.user_high_id=${user.sub}) LIMIT 1`;
    if(!rows.length)return fail("Pesan tidak ditemukan.",404);
    if(req.method==="POST")await sql`INSERT INTO pinned_direct_messages(message_id,user_id) VALUES(${messageId},${user.sub}) ON CONFLICT(message_id,user_id) DO NOTHING`;
    else await sql`DELETE FROM pinned_direct_messages WHERE message_id=${messageId} AND user_id=${user.sub}`;
    return json({ok:true,data:{pinned:req.method==="POST"}});
  }
  const pinnedPath=path.match(/^\/api\/conversations\/([0-9a-f-]{36})\/pinned$/i);
  if(pinnedPath&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const id=pinnedPath[1];if(!uuid.test(id))return fail("ID percakapan tidak valid.");
    const rows=await sql`SELECT m.id,m.sender_id,m.body,m.message_type,m.created_at,s.pinned_at FROM pinned_direct_messages s JOIN direct_messages m ON m.id=s.message_id JOIN direct_conversations c ON c.id=m.conversation_id WHERE s.user_id=${user.sub} AND c.id=${id} AND (c.user_low_id=${user.sub} OR c.user_high_id=${user.sub}) ORDER BY s.pinned_at DESC LIMIT 100`;
    return json({ok:true,data:rows});
  }

  const analytics=path.match(/^\/api\/posts\/([0-9a-f-]{36})\/analytics$/i);
  if(analytics&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const id=analytics[1];if(!uuid.test(id))return fail("ID postingan tidak valid.");
    const rows=await sql`SELECT p.id,p.body,p.created_at,(SELECT count(*)::int FROM feed_post_views v WHERE v.post_id=p.id) AS views,(SELECT count(*)::int FROM feed_post_likes l WHERE l.post_id=p.id) AS likes,(SELECT count(*)::int FROM feed_post_comments c WHERE c.post_id=p.id) AS comments FROM feed_posts p WHERE p.id=${id} AND p.owner_id=${user.sub} LIMIT 1`;
    return rows.length?json({ok:true,data:rows[0]}):fail("Postingan tidak ditemukan.",404);
  }
  const share=path.match(/^\/api\/feed\/posts\/([0-9a-f-]{36})\/share$/i);
  if(share&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const id=share[1];if(!uuid.test(id))return fail("ID postingan tidak valid.");
    const exists=await sql`SELECT id,owner_id FROM feed_posts WHERE id=${id} AND status='published' LIMIT 1`;
    if(!exists.length)return fail("Postingan tidak ditemukan.",404);
    if(exists[0].owner_id!==user.sub&&await isBlocked(user.sub,exists[0].owner_id))return fail("Postingan tidak tersedia.",404);
    await sql`INSERT INTO feed_post_shares(post_id,user_id) VALUES(${id},${user.sub}) ON CONFLICT(post_id,user_id) DO NOTHING`;
    const totals=await sql`SELECT COUNT(*)::int AS share_count FROM feed_post_shares WHERE post_id=${id}`;
    return json({ok:true,data:{shared:true,share_count:totals[0].share_count}});
  }
  const view=path.match(/^\/api\/posts\/([0-9a-f-]{36})\/view$/i);
  if(view&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const id=view[1];if(!uuid.test(id))return fail("ID postingan tidak valid.");
    const exists=await sql`SELECT id FROM feed_posts WHERE id=${id} AND status='published' AND owner_id<>${user.sub} LIMIT 1`;
    if(!exists.length)return json({ok:true,data:{counted:false}});
    await sql`INSERT INTO feed_post_views(post_id,viewer_id,view_date) VALUES(${id},${user.sub},CURRENT_DATE) ON CONFLICT(post_id,viewer_id,view_date) DO UPDATE SET viewed_at=now()`;
    return json({ok:true,data:{counted:true}});
  }

  if(path==="/api/recommendations"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`WITH me AS (SELECT city,skills FROM user_profiles WHERE user_id=${user.sub})
      SELECT u.id,u.username,u.full_name,u.is_verified,
        coalesce((SELECT count(*)::int FROM user_follows f1 JOIN user_follows f2 ON f1.followed_id=f2.followed_id WHERE f1.follower_id=${user.sub} AND f2.follower_id=u.id),0) AS mutual_followers,
        (SELECT p2.skill_name FROM feed_posts p2 WHERE p2.owner_id=u.id AND p2.post_type='skill' AND p2.status='published' ORDER BY p2.created_at DESC LIMIT 1) AS featured_skill,
        CASE WHEN p.public_city THEN p.city ELSE NULL END AS city,
        CASE WHEN p.public_skills THEN p.skills ELSE ARRAY[]::text[] END AS skills,
        (SELECT count(*)::int FROM unnest(COALESCE(p.skills,ARRAY[]::text[])) candidate(skill) WHERE p.public_skills AND EXISTS(SELECT 1 FROM me WHERE lower(candidate.skill)=ANY(SELECT lower(x) FROM unnest(me.skills) x))) AS skill_matches,
        (p.public_city AND lower(COALESCE(p.city,''))=lower(COALESCE((SELECT city FROM me),'')) AND COALESCE(p.city,'')<>'') AS same_city
      FROM users u JOIN user_profiles p ON p.user_id=u.id
      WHERE u.id<>${user.sub} AND u.is_active=true
        AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=${user.sub} AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=${user.sub}))
        AND NOT EXISTS(SELECT 1 FROM user_follows f WHERE f.follower_id=${user.sub} AND f.followed_id=u.id)
      ORDER BY (coalesce((SELECT count(*)::int FROM unnest(COALESCE(p.skills,ARRAY[]::text[])) candidate(skill) WHERE p.public_skills AND EXISTS(SELECT 1 FROM me WHERE lower(candidate.skill)=ANY(SELECT lower(x) FROM unnest(me.skills) x))),0)*3
        + CASE WHEN p.public_city AND lower(COALESCE(p.city,''))=lower(COALESCE((SELECT city FROM me),'')) AND COALESCE(p.city,'')<>'' THEN 2 ELSE 0 END
        + coalesce((SELECT count(*)::int FROM user_follows f1 JOIN user_follows f2 ON f1.followed_id=f2.followed_id WHERE f1.follower_id=${user.sub} AND f2.follower_id=u.id),0)*2
        + CASE WHEN u.is_verified THEN 1 ELSE 0 END) DESC,u.created_at DESC LIMIT 30`;
    return json({ok:true,data:rows});
  }

  const hidePost=path.match(/^\/api\/admin\/posts\/([0-9a-f-]{36})\/hide$/i);
  if(hidePost&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    if(user.role!=="admin")return fail("Akses admin diperlukan.",403);
    const rows=await sql`UPDATE feed_posts SET status='hidden',updated_at=now() WHERE id=${hidePost[1]} RETURNING id,status`;
    return rows.length?json({ok:true,data:rows[0]}):fail("Postingan tidak ditemukan.",404);
  }
  const warn=path.match(/^\/api\/admin\/users\/([0-9a-f-]{36})\/warn$/i);
  if(warn&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    if(user.role!=="admin")return fail("Akses admin diperlukan.",403);
    let body;try{body=await readJson(req)}catch{return fail("Format peringatan tidak valid.");}
    const reason=String(body.reason||"").trim().slice(0,1000);
    if(reason.length<3)return fail("Alasan peringatan minimal tiga karakter.");
    const exists=await sql`SELECT id FROM users WHERE id=${warn[1]} AND is_active=true LIMIT 1`;
    if(!exists.length)return fail("Pengguna tidak ditemukan.",404);
    const rows=await sql`INSERT INTO admin_user_warnings(user_id,admin_id,reason) VALUES(${warn[1]},${user.sub},${reason}) RETURNING id,user_id,reason,created_at`;
    return json({ok:true,data:rows[0]},201);
  }
  if(path==="/api/account/warnings"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`SELECT id,reason,created_at FROM admin_user_warnings WHERE user_id=${user.sub} ORDER BY created_at DESC LIMIT 50`;
    return json({ok:true,data:rows});
  }
  return null;
}
