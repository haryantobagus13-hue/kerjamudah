// User discovery, public profiles and rich direct messaging.
import { sendUserPushes } from "./fcm.js";
async function notificationEnabled(sql,userId,key){let rows;if(key==="messages")rows=await sql`SELECT messages AS enabled FROM user_notification_preferences WHERE user_id=${userId} LIMIT 1`;else if(key==="friend_requests")rows=await sql`SELECT friend_requests AS enabled FROM user_notification_preferences WHERE user_id=${userId} LIMIT 1`;else if(key==="system_updates")rows=await sql`SELECT system_updates AS enabled FROM user_notification_preferences WHERE user_id=${userId} LIMIT 1`;else if(key==="follows")rows=await sql`SELECT follows AS enabled FROM user_notification_preferences WHERE user_id=${userId} LIMIT 1`;else return true;return rows.length?rows[0].enabled!==false:true;}

// All routes are authenticated where personal data or conversations are involved.
export async function handleSocialRoutes({req,env,url,path,sql,auth,json,fail,readJson,avatarReadUrl,storageReadUrl,storagePut,readLimitedBody,imageExtension}) {
  const me=async()=>{try{return await auth(req,env)}catch{return null}};
  if(path==="/api/push-tokens"&&(req.method==="POST"||req.method==="DELETE")){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    if(req.method==="DELETE"){
      let body={};try{body=await readJson(req)}catch{}
      const token=String(body.token||"").trim();
      if(token)await sql`DELETE FROM user_push_tokens WHERE user_id=${user.sub} AND token=${token}`;
      return json({ok:true,data:{removed:true}});
    }
    let body;try{body=await readJson(req)}catch{return fail("Format token perangkat tidak valid.");}
    const token=String(body.token||"").trim();
    if(token.length<40||token.length>4096||/[\\s<>]/.test(token))return fail("Token perangkat tidak valid.");
    await sql`INSERT INTO user_push_tokens(user_id,token,platform,last_seen_at,updated_at)
      VALUES(${user.sub},${token},'android',now(),now())
      ON CONFLICT(token) DO UPDATE SET user_id=EXCLUDED.user_id,platform=EXCLUDED.platform,last_seen_at=now(),updated_at=now()`;
    return json({ok:true,data:{registered:true}},201);
  }
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const isBlocked=async(a,b)=>{const rows=await sql`SELECT 1 FROM user_blocks WHERE (blocker_id=${a} AND blocked_id=${b}) OR (blocker_id=${b} AND blocked_id=${a}) LIMIT 1`;return rows.length>0;};
  const blockTarget=path.match(/^\/api\/users\/([0-9a-f-]{36})\/block$/i);
  if(blockTarget&&(req.method==="POST"||req.method==="DELETE")){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const target=blockTarget[1];if(!uuid.test(target)||target===user.sub)return fail("Pengguna tidak valid.",400);
    const exists=await sql`SELECT id FROM users WHERE id=${target} AND is_active=true LIMIT 1`;
    if(!exists.length)return fail("Pengguna tidak ditemukan.",404);
    if(req.method==="POST"){
      await sql`INSERT INTO user_blocks(blocker_id,blocked_id) VALUES(${user.sub},${target}) ON CONFLICT DO NOTHING`;
      await sql`DELETE FROM user_follows WHERE (follower_id=${user.sub} AND followed_id=${target}) OR (follower_id=${target} AND followed_id=${user.sub})`;
      const low=target<user.sub?target:user.sub,high=target<user.sub?user.sub:target;
      await sql`DELETE FROM user_friendships WHERE user_low_id=${low} AND user_high_id=${high}`;
      await sql`UPDATE friend_requests SET status='cancelled',updated_at=now() WHERE user_low_id=${low} AND user_high_id=${high} AND status='pending'`;
      return json({ok:true,data:{blocked:true}});
    }
    await sql`DELETE FROM user_blocks WHERE blocker_id=${user.sub} AND blocked_id=${target}`;
    return json({ok:true,data:{blocked:false}});
  }
  if(path==="/api/blocked-users"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`SELECT u.id,u.username,u.full_name,b.created_at FROM user_blocks b JOIN users u ON u.id=b.blocked_id WHERE b.blocker_id=${user.sub} ORDER BY b.created_at DESC LIMIT 200`;
    return json({ok:true,data:rows});
  }
  const reportTarget=path.match(/^\/api\/users\/([0-9a-f-]{36})\/report$/i);
  if(reportTarget&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const target=reportTarget[1];if(!uuid.test(target)||target===user.sub)return fail("Pengguna tidak valid.",400);
    let body;try{body=await readJson(req)}catch{return fail("Format laporan tidak valid.");}
    const reason=["spam","scam","harassment","fake_account","inappropriate","other"].includes(body.reason)?body.reason:"";
    const details=String(body.details||"").trim().slice(0,1500);
    if(!reason)return fail("Pilih alasan laporan yang tersedia.");
    const exists=await sql`SELECT id FROM users WHERE id=${target} AND is_active=true LIMIT 1`;
    if(!exists.length)return fail("Pengguna tidak ditemukan.",404);
    const rows=await sql`INSERT INTO user_reports(reporter_id,reported_user_id,reason,details,reference_url) VALUES(${user.sub},${target},${reason},${details},${String(body.reference_url||"").slice(0,500)||null}) RETURNING id,status,created_at`;
    return json({ok:true,data:rows[0]},201);
  }
  if(path==="/api/admin/reports"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    if(user.role!=="admin")return fail("Akses admin diperlukan.",403);
    const status=["open","reviewing","resolved","dismissed"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"open";
    const rows=await sql`SELECT r.id,r.reason,r.details,r.reference_url,r.reported_post_id,r.status,r.created_at,r.updated_at,reporter.full_name AS reporter_name,reported.full_name AS reported_name,reported.id AS reported_user_id,rp.body AS reported_post_body,rp.post_type AS reported_post_type FROM user_reports r JOIN users reporter ON reporter.id=r.reporter_id JOIN users reported ON reported.id=r.reported_user_id LEFT JOIN feed_posts rp ON rp.id=r.reported_post_id WHERE r.status=${status} ORDER BY r.created_at ASC LIMIT 200`;
    return json({ok:true,data:rows});
  }
  const adminReport=path.match(/^\/api\/admin\/reports\/([0-9a-f-]{36})$/i);
  if(adminReport&&req.method==="PATCH"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    if(user.role!=="admin")return fail("Akses admin diperlukan.",403);
    let body;try{body=await readJson(req)}catch{return fail("Format pembaruan laporan tidak valid.");}
    const status=["reviewing","resolved","dismissed"].includes(body.status)?body.status:"";
    if(!status)return fail("Status laporan tidak valid.");
    const rows=await sql`UPDATE user_reports SET status=${status},updated_at=now() WHERE id=${adminReport[1]} RETURNING id,status,updated_at`;
    if(!rows.length)return fail("Laporan tidak ditemukan.",404);
    return json({ok:true,data:rows[0]});
  }
  if(path==="/api/verification/me"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`SELECT u.is_verified,latest.id AS request_id,latest.verification_type,latest.legal_name,latest.status,latest.admin_note,latest.created_at,latest.reviewed_at
      FROM users u LEFT JOIN LATERAL (SELECT id,verification_type,legal_name,status,admin_note,created_at,reviewed_at FROM user_verification_requests WHERE user_id=u.id ORDER BY created_at DESC LIMIT 1) latest ON true
      WHERE u.id=${user.sub} LIMIT 1`;
    return json({ok:true,data:rows[0]||{is_verified:false,status:null}});
  }
  if(path==="/api/verification-requests"&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let body;try{body=await readJson(req)}catch{return fail("Format permohonan verifikasi tidak valid.");}
    const type=["personal","business"].includes(body.verification_type)?body.verification_type:"";
    const legalName=String(body.legal_name||"").trim().slice(0,160);
    const note=String(body.note||"").trim().slice(0,1500);
    if(!type||legalName.length<3)return fail("Pilih jenis verifikasi dan isi nama lengkap atau nama usaha yang benar.");
    const state=await sql`SELECT is_verified FROM users WHERE id=${user.sub} LIMIT 1`;
    if(state[0]?.is_verified)return fail("Akun ini sudah terverifikasi.",409);
    const rows=await sql`INSERT INTO user_verification_requests(user_id,verification_type,legal_name,note)
      VALUES(${user.sub},${type},${legalName},${note}) ON CONFLICT DO NOTHING
      RETURNING id,status,verification_type,created_at`;
    if(!rows.length)return fail("Masih ada permohonan verifikasi yang menunggu pemeriksaan.",409);
    return json({ok:true,data:rows[0]},201);
  }
  if(path==="/api/admin/verifications"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    if(user.role!=="admin")return fail("Akses admin diperlukan.",403);
    const status=["pending","approved","rejected"].includes(url.searchParams.get("status"))?url.searchParams.get("status"):"pending";
    const rows=await sql`SELECT r.id,r.user_id,r.verification_type,r.legal_name,r.note,r.status,r.created_at,u.full_name,u.username,u.email
      FROM user_verification_requests r JOIN users u ON u.id=r.user_id
      WHERE r.status=${status} ORDER BY r.created_at ASC LIMIT 200`;
    return json({ok:true,data:rows});
  }
  const adminVerification=path.match(/^\/api\/admin\/verifications\/([0-9a-f-]{36})$/i);
  if(adminVerification&&req.method==="PATCH"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    if(user.role!=="admin")return fail("Akses admin diperlukan.",403);
    let body;try{body=await readJson(req)}catch{return fail("Format keputusan verifikasi tidak valid.");}
    const status=["approved","rejected"].includes(body.status)?body.status:"";
    if(!status)return fail("Pilih keputusan verifikasi yang valid.");
    const note=String(body.admin_note||"").trim().slice(0,500);
    const rows=await sql`WITH reviewed AS (
        UPDATE user_verification_requests SET status=${status},admin_note=${note},reviewed_by=${user.sub},reviewed_at=now(),updated_at=now()
        WHERE id=${adminVerification[1]} AND status='pending' RETURNING user_id,status
      ), changed AS (
        UPDATE users u SET is_verified=(r.status='approved'),verified_at=CASE WHEN r.status='approved' THEN now() ELSE NULL END,updated_at=now()
        FROM reviewed r WHERE u.id=r.user_id RETURNING u.id,u.is_verified
      )
      SELECT reviewed.user_id,reviewed.status,changed.is_verified FROM reviewed JOIN changed ON changed.id=reviewed.user_id`;
    if(!rows.length)return fail("Permohonan tidak ditemukan atau sudah diproses.",404);
    const title=status==="approved"?"Akun berhasil diverifikasi":"Permohonan verifikasi belum disetujui";
    const message=status==="approved"?"Akunmu sekarang memiliki tanda terverifikasi.":(note||"Permohonan verifikasi belum disetujui. Kamu dapat memperbaiki informasi lalu mengajukan kembali.");
    if(await notificationEnabled(sql,rows[0].user_id,"system_updates"))await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${rows[0].user_id},'verification_status',${title},${message},'verification_request',${adminVerification[1]})`;
    return json({ok:true,data:rows[0]});
  }
  const userSearch=path==="/api/users/search"&&req.method==="GET";
  if(userSearch){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const q=String(url.searchParams.get("q")||"").trim().replace(/\s+/g," ").slice(0,80);
    if(q.length<2)return json({ok:true,data:[]});
    await sql`INSERT INTO user_search_history(user_id,query) VALUES(${user.sub},${q})`;
    const rows=await sql`SELECT u.id,u.username,u.full_name,u.is_verified,p.avatar_url,
      CASE WHEN p.public_bio THEN p.bio ELSE NULL END AS bio,
      CASE WHEN p.public_skills THEN p.skills ELSE ARRAY[]::text[] END AS skills,
      (SELECT COUNT(*)::int FROM user_follows f WHERE f.followed_id=u.id) AS followers_count,
      (SELECT COUNT(*)::int FROM user_follows f WHERE f.follower_id=u.id) AS following_count,
      (SELECT COUNT(*)::int FROM user_friendships fr WHERE fr.user_low_id=u.id OR fr.user_high_id=u.id) AS friend_count,
      CASE WHEN EXISTS(SELECT 1 FROM user_friendships fr WHERE fr.user_low_id=LEAST(u.id,${user.sub}) AND fr.user_high_id=GREATEST(u.id,${user.sub})) THEN 'friends'
        WHEN EXISTS(SELECT 1 FROM friend_requests fr WHERE fr.requester_id=${user.sub} AND fr.recipient_id=u.id AND fr.status='pending') THEN 'outgoing_pending'
        WHEN EXISTS(SELECT 1 FROM friend_requests fr WHERE fr.requester_id=u.id AND fr.recipient_id=${user.sub} AND fr.status='pending') THEN 'incoming_pending'
        ELSE 'none' END AS friend_status,
      EXISTS(SELECT 1 FROM user_follows f WHERE f.follower_id=${user.sub} AND f.followed_id=u.id) AS is_following
      FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id
      WHERE u.is_active=true AND u.id<>${user.sub}
        AND (u.full_name ILIKE ${"%"+q+"%"} OR u.username ILIKE ${"%"+q+"%"} OR (COALESCE(p.public_skills,false)=true AND EXISTS(SELECT 1 FROM unnest(p.skills) AS skill(value) WHERE skill.value ILIKE ${"%"+q+"%"})))
        AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=${user.sub} AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=${user.sub}))
      ORDER BY CASE WHEN lower(u.username)=lower(${q}) THEN 0 WHEN lower(u.full_name)=lower(${q}) THEN 1 ELSE 2 END,u.full_name
      LIMIT 40`;
    const data=await Promise.all(rows.map(async r=>({...r,avatar_url:await avatarReadUrl(env,r.avatar_url)})));
    return json({ok:true,data});
  }
  const followMatch=path.match(/^\/api\/users\/([0-9a-f-]{36})\/follow$/i);
  if(followMatch&&(req.method==="POST"||req.method==="DELETE")){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const target=followMatch[1];if(!uuid.test(target)||target===user.sub)return fail("Pengguna tidak valid.",400);
    const exists=await sql`SELECT id FROM users WHERE id=${target} AND is_active=true LIMIT 1`;
    if(!exists.length)return fail("Pengguna tidak ditemukan.",404);
    if(await isBlocked(user.sub,target))return fail("Aksi tidak tersedia karena ada pemblokiran antara kedua akun.",403);
    if(req.method==="POST"){const inserted=await sql`INSERT INTO user_follows(follower_id,followed_id) VALUES(${user.sub},${target}) ON CONFLICT DO NOTHING RETURNING follower_id`;if(inserted.length&&await notificationEnabled(sql,target,"follows")){const actor=await sql`SELECT full_name FROM users WHERE id=${user.sub} LIMIT 1`;const notificationType="follow",referenceType="user";await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${target},${notificationType},"Pengikut baru",${(actor[0]?.full_name||"Seseorang")+" mulai mengikutimu."},${referenceType},${user.sub})`;}}
    else await sql`DELETE FROM user_follows WHERE follower_id=${user.sub} AND followed_id=${target}`;
    const counts=await sql`SELECT (SELECT COUNT(*)::int FROM user_follows WHERE followed_id=${target}) AS followers_count,(SELECT COUNT(*)::int FROM user_follows WHERE follower_id=${target}) AS following_count,EXISTS(SELECT 1 FROM user_follows WHERE follower_id=${user.sub} AND followed_id=${target}) AS is_following`;
    return json({ok:true,data:counts[0]});
  }
  const followListMatch=path.match(/^\/api\/users\/([0-9a-f-]{36})\/(followers|following)$/i);
  if(followListMatch&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const target=followListMatch[1],kind=followListMatch[2];
    if(!uuid.test(target))return fail("Pengguna tidak ditemukan.",404);
    const exists=await sql`SELECT id FROM users WHERE id=${target} AND is_active=true LIMIT 1`;
    if(!exists.length)return fail("Pengguna tidak ditemukan.",404);
    const rows=kind==="followers"?await sql`SELECT u.id,u.username,u.full_name,p.avatar_url,CASE WHEN p.public_bio THEN p.bio ELSE NULL END AS bio,EXISTS(SELECT 1 FROM user_follows mine WHERE mine.follower_id=${user.sub} AND mine.followed_id=u.id) AS is_following FROM user_follows f JOIN users u ON u.id=f.follower_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE f.followed_id=${target} AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=${user.sub} AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=${user.sub})) ORDER BY f.created_at DESC LIMIT 200`:await sql`SELECT u.id,u.username,u.full_name,p.avatar_url,CASE WHEN p.public_bio THEN p.bio ELSE NULL END AS bio,EXISTS(SELECT 1 FROM user_follows mine WHERE mine.follower_id=${user.sub} AND mine.followed_id=u.id) AS is_following FROM user_follows f JOIN users u ON u.id=f.followed_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE f.follower_id=${target} AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=${user.sub} AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=${user.sub})) ORDER BY f.created_at DESC LIMIT 200`;
    return json({ok:true,data:await Promise.all(rows.map(async r=>({...r,avatar_url:await avatarReadUrl(env,r.avatar_url)})))});
  }
  // Facebook-style friend requests are separate from one-way follows.
  const friendRequestTarget=path.match(/^\/api\/users\/([0-9a-f-]{36})\/friend-request$/i);
  if(friendRequestTarget&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const target=friendRequestTarget[1];if(!uuid.test(target)||target===user.sub)return fail("Pengguna tidak valid.",400);
    const exists=await sql`SELECT id,full_name FROM users WHERE id=${target} AND is_active=true LIMIT 1`;
    if(!exists.length)return fail("Pengguna tidak ditemukan.",404);
    if(await isBlocked(user.sub,target))return fail("Permintaan pertemanan tidak tersedia karena ada pemblokiran.",403);
    const low=target<user.sub?target:user.sub,high=target<user.sub?user.sub:target;
    const friendship=await sql`SELECT 1 FROM user_friendships WHERE user_low_id=${low} AND user_high_id=${high} LIMIT 1`;
    if(friendship.length)return json({ok:true,data:{status:"friends"}});
    const prior=await sql`SELECT id,requester_id,recipient_id,status FROM friend_requests WHERE user_low_id=${low} AND user_high_id=${high} LIMIT 1`;
    if(prior[0]?.status==="pending"){
      if(prior[0].requester_id===target&&prior[0].recipient_id===user.sub){
        await sql`INSERT INTO user_friendships(user_low_id,user_high_id) VALUES(${low},${high}) ON CONFLICT DO NOTHING`;
        await sql`UPDATE friend_requests SET status='accepted',updated_at=now() WHERE id=${prior[0].id}`;
        if(await notificationEnabled(sql,target,"friend_requests"))await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${target},'friend_accepted','Permintaan teman diterima',${"Permintaan pertemanan dari "+(user.full_name||"pengguna")+" diterima."},'friend_request',${prior[0].id})`;
        return json({ok:true,data:{status:"friends"}});
      }
      return json({ok:true,data:{status:"outgoing_pending",request_id:prior[0].id}});
    }
    const request=prior.length
      ? await sql`UPDATE friend_requests SET requester_id=${user.sub},recipient_id=${target},status='pending',created_at=now(),updated_at=now() WHERE id=${prior[0].id} AND status IN ('declined','cancelled') RETURNING id`
      : await sql`INSERT INTO friend_requests(user_low_id,user_high_id,requester_id,recipient_id) VALUES(${low},${high},${user.sub},${target}) ON CONFLICT(user_low_id,user_high_id) DO NOTHING RETURNING id`;
    if(!request.length)return fail("Permintaan pertemanan sedang diproses. Muat ulang profil.",409);
    const actor=await sql`SELECT full_name FROM users WHERE id=${user.sub} LIMIT 1`;
    if(await notificationEnabled(sql,target,"friend_requests"))await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${target},'friend_request','Permintaan pertemanan baru',${(actor[0]?.full_name||"Seseorang")+" ingin berteman denganmu."},'friend_request',${request[0].id})`;
    return json({ok:true,data:{status:"outgoing_pending",request_id:request[0].id}},201);
  }
  if(path==="/api/friend-requests"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const kind=url.searchParams.get("type")==="outgoing"?"outgoing":"incoming";
    const rows=kind==="incoming"
      ? await sql`SELECT fr.id AS request_id,fr.created_at,u.id,u.username,u.full_name,p.avatar_url,CASE WHEN p.public_bio THEN p.bio ELSE NULL END AS bio FROM friend_requests fr JOIN users u ON u.id=fr.requester_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE fr.recipient_id=${user.sub} AND fr.status='pending' ORDER BY fr.created_at DESC LIMIT 200`
      : await sql`SELECT fr.id AS request_id,fr.created_at,u.id,u.username,u.full_name,p.avatar_url,CASE WHEN p.public_bio THEN p.bio ELSE NULL END AS bio FROM friend_requests fr JOIN users u ON u.id=fr.recipient_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE fr.requester_id=${user.sub} AND fr.status='pending' ORDER BY fr.created_at DESC LIMIT 200`;
    return json({ok:true,data:await Promise.all(rows.map(async r=>({...r,avatar_url:await avatarReadUrl(env,r.avatar_url)})))});
  }
  const friendRequestAction=path.match(/^\/api\/friend-requests\/([0-9a-f-]{36})\/(accept|decline)$/i);
  if(friendRequestAction&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const request=await sql`SELECT id,user_low_id,user_high_id,requester_id,recipient_id FROM friend_requests WHERE id=${friendRequestAction[1]} AND status='pending' LIMIT 1`;
    if(!request.length)return fail("Permintaan tidak ditemukan atau sudah diproses.",404);
    const r=request[0];
    if(friendRequestAction[2]==="accept"){
      if(r.recipient_id!==user.sub)return fail("Hanya penerima yang dapat menerima permintaan ini.",403);
      await sql`INSERT INTO user_friendships(user_low_id,user_high_id) VALUES(${r.user_low_id},${r.user_high_id}) ON CONFLICT DO NOTHING`;
      await sql`UPDATE friend_requests SET status='accepted',updated_at=now() WHERE id=${r.id} AND status='pending'`;
      const actor=await sql`SELECT full_name FROM users WHERE id=${user.sub} LIMIT 1`;
      if(await notificationEnabled(sql,r.requester_id,"friend_requests"))await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${r.requester_id},'friend_accepted','Permintaan teman diterima',${(actor[0]?.full_name||"Pengguna")+" menerima permintaan pertemananmu."},'friend_request',${r.id})`;
      return json({ok:true,data:{status:"friends"}});
    }
    if(r.recipient_id!==user.sub)return fail("Hanya penerima yang dapat menolak permintaan ini.",403);
    await sql`UPDATE friend_requests SET status='declined',updated_at=now() WHERE id=${r.id} AND status='pending'`;
    return json({ok:true,data:{status:"declined"}});
  }
  const cancelFriendRequest=path.match(/^\/api\/friend-requests\/([0-9a-f-]{36})$/i);
  if(cancelFriendRequest&&req.method==="DELETE"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`UPDATE friend_requests SET status='cancelled',updated_at=now() WHERE id=${cancelFriendRequest[1]} AND requester_id=${user.sub} AND status='pending' RETURNING id`;
    if(!rows.length)return fail("Permintaan tidak ditemukan atau tidak dapat dibatalkan.",404);
    return json({ok:true,data:{cancelled:true}});
  }
  const friendRemove=path.match(/^\/api\/users\/([0-9a-f-]{36})\/friend$/i);
  if(friendRemove&&req.method==="DELETE"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const target=friendRemove[1];if(!uuid.test(target)||target===user.sub)return fail("Pengguna tidak valid.",400);
    const low=target<user.sub?target:user.sub,high=target<user.sub?user.sub:target;
    const removed=await sql`DELETE FROM user_friendships WHERE user_low_id=${low} AND user_high_id=${high} RETURNING user_low_id`;
    if(!removed.length)return fail("Pertemanan tidak ditemukan.",404);
    await sql`UPDATE friend_requests SET status='cancelled',updated_at=now() WHERE user_low_id=${low} AND user_high_id=${high} AND status='accepted'`;
    return json({ok:true,data:{removed:true}});
  }
  const friendList=path.match(/^\/api\/users\/([0-9a-f-]{36})\/friends$/i);
  if(friendList&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const target=friendList[1];if(!uuid.test(target))return fail("Pengguna tidak ditemukan.",404);
    const exists=await sql`SELECT id FROM users WHERE id=${target} AND is_active=true LIMIT 1`;
    if(!exists.length)return fail("Pengguna tidak ditemukan.",404);
    const rows=await sql`SELECT u.id,u.username,u.full_name,p.avatar_url,CASE WHEN p.public_bio THEN p.bio ELSE NULL END AS bio,EXISTS(SELECT 1 FROM user_follows mine WHERE mine.follower_id=${user.sub} AND mine.followed_id=u.id) AS is_following FROM user_friendships fr JOIN users u ON u.id=CASE WHEN fr.user_low_id=${target} THEN fr.user_high_id ELSE fr.user_low_id END LEFT JOIN user_profiles p ON p.user_id=u.id WHERE (fr.user_low_id=${target} OR fr.user_high_id=${target}) AND u.is_active=true AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=${user.sub} AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=${user.sub})) ORDER BY fr.created_at DESC LIMIT 200`;
    return json({ok:true,data:await Promise.all(rows.map(async r=>({...r,avatar_url:await avatarReadUrl(env,r.avatar_url)})))});
  }
  if(path==="/api/users/search-history"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`SELECT id,query,searched_at FROM user_search_history WHERE user_id=${user.sub} ORDER BY searched_at DESC LIMIT 20`;
    return json({ok:true,data:rows});
  }
  if(path==="/api/users/search-history"&&req.method==="DELETE"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    await sql`DELETE FROM user_search_history WHERE user_id=${user.sub}`;
    return json({ok:true,data:{cleared:true}});
  }
  if(path==="/api/profile/posts"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`SELECT id,post_type,category,city,body,wage_amount_idr,wage_negotiable,skill_name,media_url,media_type,status,created_at
      FROM feed_posts WHERE owner_id=${user.sub} ORDER BY created_at DESC LIMIT 100`;
    return json({ok:true,data:await Promise.all(rows.map(async p=>({...p,media_url:p.media_url?await storageReadUrl(env,p.media_url):null})))});
  }
  const publicProfile=path.match(/^\/api\/users\/([0-9a-f-]{36})\/profile$/i);
  if(publicProfile&&req.method==="GET"){
    const target=publicProfile[1];if(!uuid.test(target))return fail("Profil tidak ditemukan.",404);
    const viewer=await me();
    if(viewer&&viewer.sub!==target&&await isBlocked(viewer.sub,target))return fail("Profil tidak tersedia.",404);
    const rows=await sql`SELECT u.id,u.username,u.full_name,u.is_verified,p.avatar_url,p.cover_url,
      CASE WHEN p.public_bio THEN p.bio ELSE NULL END AS bio,
      CASE WHEN p.public_city THEN p.city ELSE NULL END AS city,
      CASE WHEN p.public_city THEN p.province ELSE NULL END AS province,
      CASE WHEN p.public_skills THEN p.skills ELSE ARRAY[]::text[] END AS skills,
      CASE WHEN p.public_experience THEN p.experience_summary ELSE NULL END AS experience_summary,
      CASE WHEN p.public_education THEN p.education_level ELSE NULL END AS education_level,
      CASE WHEN p.public_education THEN p.education_detail ELSE NULL END AS education_detail,
      COALESCE(p.public_posts,false) AS public_posts,
      (SELECT COUNT(*)::int FROM user_follows f WHERE f.followed_id=u.id) AS followers_count,
      (SELECT COUNT(*)::int FROM user_follows f WHERE f.follower_id=u.id) AS following_count,
      (SELECT COUNT(*)::int FROM user_friendships fr WHERE fr.user_low_id=u.id OR fr.user_high_id=u.id) AS friend_count,
      CASE WHEN ${viewer?.sub||null}::uuid IS NULL THEN 'none'
        WHEN EXISTS(SELECT 1 FROM user_friendships fr WHERE fr.user_low_id=LEAST(u.id,${viewer?.sub||"00000000-0000-0000-0000-000000000000"}::uuid) AND fr.user_high_id=GREATEST(u.id,${viewer?.sub||"00000000-0000-0000-0000-000000000000"}::uuid)) THEN 'friends'
        WHEN EXISTS(SELECT 1 FROM friend_requests fr WHERE fr.requester_id=${viewer?.sub||null} AND fr.recipient_id=u.id AND fr.status='pending') THEN 'outgoing_pending'
        WHEN EXISTS(SELECT 1 FROM friend_requests fr WHERE fr.requester_id=u.id AND fr.recipient_id=${viewer?.sub||null} AND fr.status='pending') THEN 'incoming_pending'
        ELSE 'none' END AS friend_status,
      EXISTS(SELECT 1 FROM user_follows f WHERE f.follower_id=${viewer?.sub||null} AND f.followed_id=u.id) AS is_following
      FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id
      WHERE u.id=${target} AND u.is_active=true LIMIT 1`;
    if(!rows.length)return fail("Profil tidak ditemukan.",404);
    const profile=rows[0];
    const posts=profile.public_posts?await sql`SELECT id,post_type,category,city,body,wage_amount_idr,wage_negotiable,skill_name,media_url,media_type,created_at
      FROM feed_posts WHERE owner_id=${target} AND status='published' ORDER BY created_at DESC LIMIT 30`:[];
    return json({ok:true,data:{...profile,avatar_url:await avatarReadUrl(env,profile.avatar_url),cover_url:await avatarReadUrl(env,profile.cover_url),posts:await Promise.all(posts.map(async p=>({...p,media_url:p.media_url?await storageReadUrl(env,p.media_url):null}))) }});
  }
  const userConversation=path.match(/^\/api\/users\/([0-9a-f-]{36})\/conversation$/i);
  const postConversation=path.match(/^\/api\/feed\/posts\/([0-9a-f-]{36})\/conversation$/i);
  if((userConversation||postConversation)&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let target;
    if(userConversation)target=userConversation[1];
    else{
      const posts=await sql`SELECT owner_id FROM feed_posts WHERE id=${postConversation[1]} AND status='published' LIMIT 1`;
      if(!posts.length)return fail("Postingan tidak ditemukan.",404);
      target=posts[0].owner_id;
    }
    if(!uuid.test(target))return fail("Pengguna tidak ditemukan.",404);
    if(target===user.sub)return fail("Kamu tidak dapat memulai chat dengan akun sendiri.",409);
    if(await isBlocked(user.sub,target))return fail("Pesan tidak dapat dimulai karena ada pemblokiran antara kedua akun.",403);
    const exists=await sql`SELECT id FROM users WHERE id=${target} AND is_active=true LIMIT 1`;
    if(!exists.length)return fail("Pengguna tidak ditemukan.",404);
    const low=target<user.sub?target:user.sub,high=target<user.sub?user.sub:target;
    const rows=await sql`INSERT INTO direct_conversations(user_low_id,user_high_id) VALUES(${low},${high})
      ON CONFLICT(user_low_id,user_high_id) DO UPDATE SET updated_at=now()
      RETURNING id,user_low_id,user_high_id`;
    await sql`INSERT INTO direct_conversation_user_state(conversation_id,user_id,hidden_at)
      VALUES(${rows[0].id},${user.sub},NULL)
      ON CONFLICT(conversation_id,user_id) DO UPDATE SET hidden_at=NULL`;
    return json({ok:true,data:{...rows[0],other_user_id:target}},201);
  }
  if(path==="/api/conversations"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const q=String(url.searchParams.get("q")||"").trim().slice(0,80);
    const rows=await sql`SELECT c.id,c.updated_at,u.id AS other_user_id,u.full_name AS other_user_name,u.username,
      p.avatar_url,
      (SELECT CASE WHEN m.message_type='location' THEN 'Lokasi' WHEN m.message_type='image' THEN 'Foto' WHEN m.message_type='video' THEN 'Video' WHEN m.message_type='file' THEN COALESCE(m.media_file_name,'File') ELSE m.body END
       FROM direct_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
      (SELECT created_at FROM direct_messages m WHERE m.conversation_id=c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at,
      (SELECT COUNT(*)::int FROM direct_messages m WHERE m.conversation_id=c.id AND m.sender_id<> ${user.sub} AND m.read_at IS NULL) AS unread_count
      FROM direct_conversations c
      JOIN users u ON u.id=CASE WHEN c.user_low_id=${user.sub} THEN c.user_high_id ELSE c.user_low_id END
      LEFT JOIN user_profiles p ON p.user_id=u.id
      LEFT JOIN direct_conversation_user_state s ON s.conversation_id=c.id AND s.user_id=${user.sub}
      WHERE (c.user_low_id=${user.sub} OR c.user_high_id=${user.sub}) AND s.hidden_at IS NULL
        AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=${user.sub} AND b.blocked_id=u.id) OR (b.blocker_id=u.id AND b.blocked_id=${user.sub}))
        AND (${q}='' OR u.full_name ILIKE ${"%"+q+"%"} OR u.username ILIKE ${"%"+q+"%"})
      ORDER BY COALESCE((SELECT MAX(m.created_at) FROM direct_messages m WHERE m.conversation_id=c.id),c.updated_at) DESC LIMIT 100`;
    return json({ok:true,data:await Promise.all(rows.map(async r=>({...r,avatar_url:await avatarReadUrl(env,r.avatar_url)})))});
  }
  const conversation=path.match(/^\/api\/conversations\/([0-9a-f-]{36})$/i);
  if(conversation&&req.method==="DELETE"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const c=await sql`SELECT id FROM direct_conversations WHERE id=${conversation[1]} AND (user_low_id=${user.sub} OR user_high_id=${user.sub}) LIMIT 1`;
    if(!c.length)return fail("Percakapan tidak ditemukan.",404);
    await sql`INSERT INTO direct_conversation_user_state(conversation_id,user_id,hidden_at)
      VALUES(${c[0].id},${user.sub},now()) ON CONFLICT(conversation_id,user_id) DO UPDATE SET hidden_at=now()`;
    return json({ok:true,data:{hidden:true}});
  }
  const mediaUpload=path.match(/^\/api\/conversations\/([0-9a-f-]{36})\/media$/i);
  if(mediaUpload&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const c=await sql`SELECT id,user_low_id,user_high_id FROM direct_conversations WHERE id=${mediaUpload[1]} AND (user_low_id=${user.sub} OR user_high_id=${user.sub}) LIMIT 1`;
    if(!c.length)return fail("Percakapan tidak ditemukan.",404);
    const mediaPeer=c[0].user_low_id===user.sub?c[0].user_high_id:c[0].user_low_id;
    if(await isBlocked(user.sub,mediaPeer))return fail("Lampiran tidak dapat dikirim karena ada pemblokiran.",403);
    const mime=(req.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
    const image=["image/jpeg","image/png","image/webp"].includes(mime);
    const video=["video/mp4","video/webm","video/quicktime"].includes(mime);
    const officeTypes=["application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/vnd.openxmlformats-officedocument.presentationml.presentation"];
    const legacyOffice=["application/msword","application/vnd.ms-excel","application/vnd.ms-powerpoint"];
    const file=["application/pdf","text/plain","text/csv","application/rtf","text/rtf",...officeTypes,...legacyOffice].includes(mime);
    if(!image&&!video&&!file)return fail("Format file tidak didukung.");
    const max=image?20*1024*1024:video?100*1000*1000:10*1024*1024;
    let bytes;try{bytes=await readLimitedBody(req,max)}catch{return fail("Ukuran file terlalu besar atau file tidak dapat dibaca.",413)}
    if(!bytes.length)return fail("File kosong.");
    const zip=bytes[0]===0x50&&bytes[1]===0x4b&&bytes[2]===0x03&&bytes[3]===0x04;
    const ole=bytes.slice(0,8).join(",")==="208,207,17,224,161,177,26,225";
    const textValid=()=>{try{const value=new TextDecoder("utf-8",{fatal:true}).decode(bytes);return !value.includes("\u0000")}catch{return false}};
    const rtfValid=()=>new TextDecoder().decode(bytes.slice(0,6)).startsWith("{\\\\rtf");
    let ext=image?imageExtension(bytes,mime):video?(mime==="video/webm"&&bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3?"webm":(["video/mp4","video/quicktime"].includes(mime)&&String.fromCharCode(...bytes.slice(4,8))==="ftyp"?(mime==="video/mp4"?"mp4":"mov"):null)):mime==="application/pdf"?(new TextDecoder().decode(bytes.slice(0,5))==="%PDF-"?"pdf":null):mime==="text/plain"?(textValid()?"txt":null):mime==="text/csv"?(textValid()?"csv":null):(["application/rtf","text/rtf"].includes(mime)?(rtfValid()?"rtf":null):officeTypes.includes(mime)&&zip?({"application/vnd.openxmlformats-officedocument.wordprocessingml.document":"docx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":"xlsx","application/vnd.openxmlformats-officedocument.presentationml.presentation":"pptx"}[mime]):legacyOffice.includes(mime)&&ole?({"application/msword":"doc","application/vnd.ms-excel":"xls","application/vnd.ms-powerpoint":"ppt"}[mime]):null);
    if(!ext)return fail("Isi file tidak cocok dengan format yang dipilih.");
    const uploadId=req.headers.get("x-upload-id")||"";const stableId=/^[0-9a-f-]{36}$/i.test(uploadId)?uploadId:crypto.randomUUID();const key="chat-media/"+user.sub+"/"+stableId+"."+ext;
    await storagePut(env,key,bytes,mime);
    return json({ok:true,data:{media_key:key,media_mime_type:mime,media_type:image?"image":video?"video":"file"}},201);
  }
  const messages=path.match(/^\/api\/conversations\/([0-9a-f-]{36})\/messages$/i);
  if(messages&&(req.method==="GET"||req.method==="POST")){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const c=await sql`SELECT id,user_low_id,user_high_id FROM direct_conversations WHERE id=${messages[1]} AND (user_low_id=${user.sub} OR user_high_id=${user.sub}) LIMIT 1`;
    if(!c.length)return fail("Percakapan tidak ditemukan.",404);
    const blockedPeer=c[0].user_low_id===user.sub?c[0].user_high_id:c[0].user_low_id;
    if(await isBlocked(user.sub,blockedPeer))return fail("Percakapan tidak tersedia karena ada pemblokiran.",403);
    if(req.method==="GET"){
      const sinceRaw=String(url.searchParams.get("since")||"");
      const sinceDate=sinceRaw&&Number.isFinite(Date.parse(sinceRaw))?new Date(sinceRaw).toISOString():null;
      if(sinceDate){
        await sql`UPDATE direct_messages SET read_at=now() WHERE conversation_id=${c[0].id} AND sender_id<>${user.sub} AND read_at IS NULL AND created_at>${sinceDate}::timestamptz`;
      }else{
        await sql`UPDATE direct_messages SET read_at=now() WHERE conversation_id=${c[0].id} AND sender_id<>${user.sub} AND read_at IS NULL`;
      }
      const rows=await sql`SELECT * FROM (
        SELECT m.id,m.sender_id,m.body,m.message_type,m.media_mime_type,m.media_file_name,m.location_latitude,m.location_longitude,m.created_at,m.read_at,u.full_name AS sender_name
          ,m.media_key,m.reply_to_message_id,parent.body AS reply_to_body
        FROM direct_messages m JOIN users u ON u.id=m.sender_id LEFT JOIN direct_messages parent ON parent.id=m.reply_to_message_id
        WHERE m.conversation_id=${c[0].id} AND (${sinceDate}::timestamptz IS NULL OR m.created_at>${sinceDate}::timestamptz)
        ORDER BY m.created_at DESC LIMIT ${sinceDate?50:100}
      ) recent_messages ORDER BY created_at ASC`;
      return json({ok:true,data:await Promise.all(rows.map(async m=>({...m,media_url:m.media_key?await storageReadUrl(env,m.media_key):null,media_key:undefined})))});
    }
    let b;try{b=await readJson(req)}catch{return fail("Format pesan tidak valid.");}
    const type=["text","image","video","file","location"].includes(b.message_type)?b.message_type:"text";
    const body=String(b.body||"").trim().slice(0,4000);
    const mediaKey=String(b.media_key||"").trim(),mime=String(b.media_mime_type||"").trim().toLowerCase().slice(0,120),fileName=String(b.media_file_name||"").replace(/[\/\x00-\x1f\x7f]/g,"").slice(0,160);
    const allowedMimeByType={image:["image/jpeg","image/png","image/webp"],video:["video/mp4","video/webm","video/quicktime"],file:["application/pdf","text/plain","text/csv","application/rtf","text/rtf","application/vnd.openxmlformats-officedocument.wordprocessingml.document","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","application/vnd.openxmlformats-officedocument.presentationml.presentation","application/msword","application/vnd.ms-excel","application/vnd.ms-powerpoint"]};
    const lat=b.location_latitude==null?null:Number(b.location_latitude),lon=b.location_longitude==null?null:Number(b.location_longitude);
    const replyTo=b.reply_to_message_id?String(b.reply_to_message_id):null;
    if(replyTo){if(!uuid.test(replyTo))return fail("Referensi balasan tidak valid.");const parent=await sql`SELECT id FROM direct_messages WHERE id=${replyTo} AND conversation_id=${c[0].id} LIMIT 1`;if(!parent.length)return fail("Pesan yang dibalas tidak ditemukan.",404)}
    if(type==="text"&&!body)return fail("Pesan tidak boleh kosong.");
    if(["image","video","file"].includes(type)&&(!mediaKey.startsWith("chat-media/"+user.sub+"/")||mediaKey.includes("..")||!allowedMimeByType[type].includes(mime)))return fail("Lampiran tidak valid, formatnya tidak cocok, atau bukan milik akunmu.",403);
    if(type==="location"&&(!Number.isFinite(lat)||lat< -90||lat>90||!Number.isFinite(lon)||lon< -180||lon>180))return fail("Titik lokasi tidak valid.");
    if(type==="text"&&(mediaKey||lat!==null||lon!==null))return fail("Isi pesan tidak konsisten.");
    const clientMessageId=b.client_message_id==null?"":String(b.client_message_id).trim();
    if(clientMessageId&&!uuid.test(clientMessageId))return fail("ID pesan tidak valid.");
    const rows=await sql`INSERT INTO direct_messages(conversation_id,sender_id,body,message_type,media_key,media_mime_type,media_file_name,location_latitude,location_longitude,reply_to_message_id,client_message_id)
      VALUES(${c[0].id},${user.sub},${type==="text"?body:null},${type},${["image","video","file"].includes(type)?mediaKey:null},${["image","video","file"].includes(type)?mime:null},${["image","video","file"].includes(type)?(fileName||"Lampiran"):null},${type==="location"?lat:null},${type==="location"?lon:null},${replyTo},${clientMessageId||null})
      ON CONFLICT (conversation_id,sender_id,client_message_id) WHERE client_message_id IS NOT NULL DO NOTHING
      RETURNING id,sender_id,body,message_type,media_mime_type,media_file_name,location_latitude,location_longitude,created_at,read_at,media_key,reply_to_message_id`;
    const inserted=rows.length>0;
    if(!inserted){
      const existing=await sql`SELECT id,sender_id,body,message_type,media_mime_type,media_file_name,location_latitude,location_longitude,created_at,read_at,media_key,reply_to_message_id FROM direct_messages WHERE conversation_id=${c[0].id} AND sender_id=${user.sub} AND client_message_id=${clientMessageId} LIMIT 1`;
      if(!existing.length)return fail("Pesan belum tersimpan. Silakan coba lagi.",503);
      rows.push(existing[0]);
    }
    await sql`UPDATE direct_conversations SET updated_at=now() WHERE id=${c[0].id}`;
    const other=c[0].user_low_id===user.sub?c[0].user_high_id:c[0].user_low_id;
    if(inserted&&await notificationEnabled(sql,other,"messages")){
      await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${other},'message','Pesan baru','Kamu menerima pesan baru.','conversation',${c[0].id})`;
      await sendUserPushes(env,sql,other,{title:"Pesan baru",body:"Kamu menerima pesan baru di KerjaMudah.",data:{type:"message",conversation_id:c[0].id}});
    }
    await sql`INSERT INTO direct_conversation_user_state(conversation_id,user_id,hidden_at) VALUES(${c[0].id},${user.sub},NULL),(${c[0].id},${other},NULL)
      ON CONFLICT(conversation_id,user_id) DO UPDATE SET hidden_at=NULL`;
    const created=rows[0];
    if(inserted&&env.CHAT_INBOX){
      const event={type:"message",conversation_id:c[0].id,message_id:created.id,sender_id:user.sub,created_at:created.created_at};
      await Promise.allSettled([user.sub,other].map(userId=>env.CHAT_INBOX.getByName(userId).broadcast(event)));
    }
    return json({ok:true,data:{...created,media_url:created.media_key?await storageReadUrl(env,created.media_key):null,media_key:undefined}},inserted?201:200);
  }
  return null;
}
