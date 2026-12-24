// Additive Beranda feed, media, social-action and direct-message API routes.
async function notificationEnabled(sql,userId,key){let rows;if(key==="likes")rows=await sql`SELECT likes AS enabled FROM user_notification_preferences WHERE user_id=${userId} LIMIT 1`;else if(key==="comments")rows=await sql`SELECT comments AS enabled FROM user_notification_preferences WHERE user_id=${userId} LIMIT 1`;else return true;return rows.length?rows[0].enabled!==false:true;}
export async function handleFeedRoutes({req,env,url,path,sql,auth,json,fail,readJson,avatarReadUrl,storagePut,storageDelete,storageCreateMultipart,storageSignPart,storageListParts,storageCompleteMultipart,storageAbortMultipart,readLimitedBody,imageExtension}) {
  const me = async () => { try { return await auth(req,env); } catch { return null; } };
  const isBlocked=async(a,b)=>{const rows=await sql`SELECT 1 FROM user_blocks WHERE (blocker_id=${a} AND blocked_id=${b}) OR (blocker_id=${b} AND blocked_id=${a}) LIMIT 1`;return rows.length>0;};
  if (path === "/api/feed" && req.method === "GET") {
    const type = url.searchParams.get("type") || "";
    const city = String(url.searchParams.get("city") || "").trim().slice(0,100);
    const postType = String(url.searchParams.get("post_type") || "");
    const sharedPost = String(url.searchParams.get("post") || "");
    const limit = Math.min(30, Math.max(1, Number.parseInt(url.searchParams.get("limit") || "20", 10) || 20));
    const offset = Math.max(0, Number.parseInt(url.searchParams.get("offset") || "0", 10) || 0);
    const beforeRaw = String(url.searchParams.get("before") || "");
    const beforeDate = beforeRaw && Number.isFinite(Date.parse(beforeRaw)) ? new Date(beforeRaw).toISOString() : null;
    const beforeIdRaw = String(url.searchParams.get("before_id") || "");
    const beforeId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(beforeIdRaw) ? beforeIdRaw : null;
    const validPostId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sharedPost) ? sharedPost : "";
    const validType = ["offline","online","skill"].includes(type) ? type : "";
    const validPostType = ["job","service","skill","info"].includes(postType) ? postType : "";
    const viewer=await me();
    const rows = await sql`
      SELECT p.id,p.owner_id,p.post_type,p.category,p.city,p.address,p.body,p.wage_amount_idr,p.wage_negotiable,
             p.skill_name,p.media_url,p.media_type,p.created_at,u.full_name,u.username,u.is_verified,
             COALESCE((SELECT json_agg(json_build_object('media_url',pm.media_key,'media_type',pm.media_type,'sort_order',pm.sort_order) ORDER BY pm.sort_order) FROM feed_post_media pm WHERE pm.post_id=p.id),'[]'::json) AS media_items,
             EXISTS(SELECT 1 FROM user_follows f WHERE f.follower_id=${viewer?.sub||null} AND f.followed_id=p.owner_id) AS is_following,
             EXISTS(SELECT 1 FROM saved_feed_posts s WHERE s.user_id=${viewer?.sub||null} AND s.post_id=p.id) AS is_saved,\n              EXISTS(SELECT 1 FROM feed_post_likes own_like WHERE own_like.user_id=${viewer?.sub||null} AND own_like.post_id=p.id) AS is_liked,u.username,
             up.avatar_url,CASE WHEN up.public_bio THEN up.bio ELSE NULL END AS bio,CASE WHEN up.public_skills THEN up.skills ELSE ARRAY[]::text[] END AS skills,
             EXISTS(SELECT 1 FROM feed_post_likes l WHERE l.post_id=p.id AND l.user_id=${viewer?.sub||null}) AS is_liked,
             (SELECT COUNT(*)::int FROM feed_post_likes l WHERE l.post_id=p.id) AS like_count,
             (SELECT COUNT(*)::int FROM feed_post_comments cm WHERE cm.post_id=p.id) AS comment_count,
             (SELECT COUNT(*)::int FROM feed_post_shares sh WHERE sh.post_id=p.id) AS share_count
      FROM feed_posts p JOIN users u ON u.id=p.owner_id
      LEFT JOIN user_profiles up ON up.user_id=u.id
      WHERE p.status='published'
        AND (${validType}='' OR p.category=${validType} OR (${validType}='skill' AND p.post_type='skill'))
        AND (${city}='' OR p.city ILIKE ${"%"+city+"%"})
        AND (${validPostType}='' OR p.post_type=${validPostType})
        AND (${validPostId}='' OR p.id::text=${validPostId})
        AND (${beforeDate}::timestamptz IS NULL OR (p.created_at,p.id) < (${beforeDate}::timestamptz,${beforeId}::uuid))
        AND (${viewer?.sub||null}::uuid IS NULL OR NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=${viewer?.sub||null} AND b.blocked_id=p.owner_id) OR (b.blocker_id=p.owner_id AND b.blocked_id=${viewer?.sub||null})))
      ORDER BY p.created_at DESC,p.id DESC
      LIMIT ${limit} OFFSET ${beforeDate?0:offset}`;
    const data = await Promise.all(rows.map(async r => {
      let gallery=r.media_items;if(typeof gallery==="string"){try{gallery=JSON.parse(gallery)}catch{gallery=[]}}if(!Array.isArray(gallery))gallery=[];
      const media_items=await Promise.all(gallery.map(async item=>({...item,media_url:await avatarReadUrl(env,item.media_url),media_thumbnail_url:await avatarReadUrl(env,item.media_url+".thumb.jpg")})));
      if(!media_items.length&&r.media_url)media_items.push({media_url:await avatarReadUrl(env,r.media_url),media_type:r.media_type,media_thumbnail_url:await avatarReadUrl(env,r.media_url+".thumb.jpg"),sort_order:0});
      return {...r,avatar_url:await avatarReadUrl(env,r.avatar_url),media_url:r.media_url?await avatarReadUrl(env,r.media_url):null,media_thumbnail_url:r.media_url?await avatarReadUrl(env,r.media_url+".thumb.jpg"):null,media_items,post_kind:r.post_type,post_type:({job:"LOWONGAN",service:"JASA",skill:"KEAHLIAN",info:"INFORMASI"})[r.post_type]||String(r.category||"").toUpperCase()};
    }));
    return json({ok:true,data});
  }
  if(path==="/api/feed/media/multipart"&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let b;try{b=await readJson(req)}catch{return fail("Data unggahan tidak valid.");}
    const type=String(b.media_type||"").toLowerCase(),size=Number(b.size||0);
    const image=["image/jpeg","image/png","image/webp"].includes(type),video=["video/mp4","video/webm","video/quicktime"].includes(type);
    if(!image&&!video)return fail("Format foto atau video tidak didukung.");
    if(!Number.isSafeInteger(size)||size<1||size>(image?15:500)*1024*1024)return fail(image?"Foto maksimal 15 MB.":"Video maksimal 500 MB.");
    const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","video/mp4":"mp4","video/webm":"webm","video/quicktime":"mov"})[type];
    const parentKey=String(b.parent_key||"");
    if(parentKey&&(!parentKey.startsWith("feed-media/"+user.sub+"/")||parentKey.includes("..")||type!=="image/jpeg"||size>2*1024*1024))return fail("Thumbnail media tidak valid.",403);
    const key=parentKey?parentKey+".thumb.jpg":"feed-media/"+user.sub+"/"+crypto.randomUUID()+"."+ext;
    const uploadId=await storageCreateMultipart(env,key,type);
    return json({ok:true,data:{media_key:key,upload_id:uploadId,part_size:10*1024*1024,media_type:image?"image":"video"}},201);
  }
  if(path==="/api/feed/media/list-parts"&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let b;try{b=await readJson(req)}catch{return fail("Data daftar bagian tidak valid.");}
    const key=String(b.media_key||""),uploadId=String(b.upload_id||"");
    if(!key.startsWith("feed-media/"+user.sub+"/")||key.includes("..")||!uploadId||uploadId.length>1024)return fail("Data unggahan tidak valid.",403);
    return json({ok:true,data:await storageListParts(env,key,uploadId)});
  }
  if(path==="/api/feed/media/sign-part"&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let b;try{b=await readJson(req)}catch{return fail("Data bagian unggahan tidak valid.");}
    const key=String(b.media_key||""),uploadId=String(b.upload_id||""),part=Number(b.part_number);
    if(!key.startsWith("feed-media/"+user.sub+"/")||key.includes("..")||!uploadId||uploadId.length>1024||!Number.isInteger(part)||part<1||part>50)return fail("Bagian unggahan tidak valid.",403);
    const signed_url=await storageSignPart(env,key,uploadId,part);
    return json({ok:true,data:{signed_url}});
  }
  if(path==="/api/feed/media/abort"&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let b;try{b=await readJson(req)}catch{return fail("Data pembatalan tidak valid.");}
    const key=String(b.media_key||""),uploadId=String(b.upload_id||"");
    if(!key.startsWith("feed-media/"+user.sub+"/")||key.includes("..")||!uploadId)return fail("Data unggahan tidak valid.",403);
    await storageAbortMultipart(env,key,uploadId);return json({ok:true});
  }
  if(path==="/api/feed/media/complete"&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let b;try{b=await readJson(req)}catch{return fail("Data penyelesaian unggahan tidak valid.");}
    const key=String(b.media_key||""),uploadId=String(b.upload_id||"");
    if(!key.startsWith("feed-media/"+user.sub+"/")||key.includes("..")||!uploadId)return fail("Data unggahan tidak valid.",403);
    const normalized=(await storageListParts(env,key,uploadId)).sort((a,b)=>a.part_number-b.part_number);
    if(normalized.length<1||normalized.length>50||normalized.some((p,i)=>p.part_number!==i+1||!p.etag))return fail("Daftar bagian unggahan tidak lengkap.");
    try{await storageCompleteMultipart(env,key,uploadId,normalized)}catch(error){return fail("Object Storage gagal menyelesaikan unggahan: "+String(error?.message||"").slice(0,300),502);}
    const mediaType=(key.endsWith(".thumb.jpg")||/\.(jpg|png|webp)$/i.test(key))?"image":"video";
    return json({ok:true,data:{media_key:key,media_type:mediaType}},201);
  }
  if (path === "/api/feed/media" && req.method === "POST") {
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const type=(req.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();
    const isImage=["image/jpeg","image/png","image/webp"].includes(type);
    const isVideo=["video/mp4","video/webm","video/quicktime"].includes(type);
    if(!isImage&&!isVideo)return fail("Gunakan foto JPG, PNG, WebP atau video MP4, WebM, MOV.");
    let bytes;try{bytes=await readLimitedBody(req,isImage?5*1024*1024:20*1024*1024)}catch(e){return fail("Ukuran media terlalu besar atau file tidak dapat dibaca.",413);}
    if(!bytes.length)return fail("File media kosong.");
    let ext;
    if(isImage)ext=imageExtension(bytes,type);
    else if(type==="video/mp4"&&String.fromCharCode(...bytes.slice(4,8))==="ftyp")ext="mp4";
    else if(type==="video/webm"&&bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3)ext="webm";
    else if(type==="video/quicktime"&&String.fromCharCode(...bytes.slice(4,8))==="ftyp")ext="mov";
    if(!ext)return fail("Isi file tidak cocok dengan format media.");
    const uploadId=req.headers.get("x-upload-id")||"";const stableId=/^[0-9a-f-]{36}$/i.test(uploadId)?uploadId:crypto.randomUUID();const key="feed-media/"+user.sub+"/"+stableId+"."+ext;
    await storagePut(env,key,bytes,type);
    return json({ok:true,data:{media_key:key,media_type:isImage?"image":"video"}},201);
  }
  if (path === "/api/feed/media" && req.method === "DELETE") {
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let b;try{b=await readJson(req)}catch{return fail("Format permintaan tidak valid.");}
    const key=String(b.media_key||"");
    if(!key.startsWith("feed-media/"+user.sub+"/")||key.includes(".."))return fail("Media tidak valid.",403);
    const used=await sql`SELECT id FROM feed_posts WHERE owner_id=${user.sub} AND media_url=${key} AND status='published' UNION ALL SELECT p.id FROM feed_posts p JOIN feed_post_media pm ON pm.post_id=p.id WHERE p.owner_id=${user.sub} AND pm.media_key=${key} AND p.status='published' UNION ALL SELECT id FROM feed_post_drafts WHERE owner_id=${user.sub} AND media_key=${key} LIMIT 1`;
    if(used.length)return fail("Media sudah digunakan oleh postingan.",409);
    await storageDelete(env,key);try{await storageDelete(env,key+".thumb.jpg")}catch{}return json({ok:true});
  }
  if (path === "/api/feed/posts" && req.method === "POST") {
    const user = await me(); if (!user) return fail("Silakan masuk terlebih dahulu.",401);
    let b; try { b=await readJson(req); } catch { return fail("Format postingan tidak valid."); }
    const postType = String(b.post_type||"");
    const category = String(b.category||"").toLowerCase();
    const body = String(b.body||"").trim().slice(0,8000);
    const city = String(b.city||"").trim().slice(0,100);
    const address = String(b.address||"").trim().slice(0,250);
    const skill = String(b.skill_name||"").trim().slice(0,100);
    const mediaKey=String(b.media_key||"").trim(),mediaType=String(b.media_type||"");
    const mediaItems=Array.isArray(b.media_items)?b.media_items:[];
    if(mediaItems.length>10)return fail("Maksimal 10 foto dalam satu postingan.");
    const normalizedMedia=mediaItems.map((item,index)=>({media_key:String(item?.media_key||"").trim(),media_type:String(item?.media_type||""),sort_order:index}));
    const negotiable = b.wage_negotiable === true;
    const wage = b.wage_amount_idr === "" || b.wage_amount_idr == null ? null : Number(b.wage_amount_idr);
    if (!["job","service","skill","info"].includes(postType)) return fail("Jenis postingan tidak valid.");
    if (body.length<1) return fail("Isi postingan wajib diisi.");
    if (["job","service"].includes(postType) && !city) return fail("Kota wajib diisi.");
    if (["job","service"].includes(postType) && !["offline","online"].includes(category)) return fail("Pilih kategori Offline atau Online.");
    if (["job","service"].includes(postType) && !negotiable && (!Number.isSafeInteger(wage)||wage<0||wage>9000000000000000)) return fail("Upah wajib diisi dengan nominal atau Bisa dinegosiasikan.");
    if (postType==="skill" && !skill) return fail("Keahlian Anda wajib diisi.");
    if(mediaKey&&(!mediaKey.startsWith("feed-media/"+user.sub+"/")||mediaKey.includes("..")||!["image","video"].includes(mediaType)))return fail("Media postingan tidak valid atau bukan milik akunmu.");
    if(!mediaKey&&mediaType)return fail("Data media tidak lengkap.");
    if(normalizedMedia.some(item=>!item.media_key.startsWith("feed-media/"+user.sub+"/")||item.media_key.includes("..")||item.media_type!=="image"))return fail("Setiap lampiran galeri harus berupa foto milik akunmu.");
    if(normalizedMedia.length&&(mediaKey||mediaType))return fail("Pilih satu video atau maksimal 10 foto, jangan dicampur.");
    const firstMediaKey=normalizedMedia[0]?.media_key||mediaKey,firstMediaType=normalizedMedia[0]?.media_type||mediaType;
    const rows = await sql`
      INSERT INTO feed_posts(owner_id,post_type,category,city,address,body,wage_amount_idr,wage_negotiable,skill_name,media_url,media_type)
      VALUES(${user.sub},${postType},${["skill","info"].includes(postType)?null:category},${["skill","info"].includes(postType)?null:city},${["skill","info"].includes(postType)?null:address},${body},
      ${["skill","info"].includes(postType)||negotiable?null:wage},${["skill","info"].includes(postType)?false:negotiable},${postType==="skill"?skill:null},${firstMediaKey||null},${firstMediaKey?firstMediaType:null})
      RETURNING id,post_type,category,city,address,body,wage_amount_idr,wage_negotiable,skill_name,media_url,media_type,created_at
    `;
    if(normalizedMedia.length){
      await sql`
        INSERT INTO feed_post_media(post_id,media_key,media_type,sort_order)
        SELECT ${rows[0].id},m.media_key,m.media_type,m.sort_order
        FROM jsonb_to_recordset(${JSON.stringify(normalizedMedia)}::jsonb) AS m(media_key text,media_type text,sort_order integer)
      `;
    }
    return json({ok:true,data:{...rows[0],media_items:normalizedMedia.map(({media_key,media_type,sort_order})=>({media_url:media_key,media_type,sort_order}))}},201);
  }
  const ownPostMatch=path.match(/^\/api\/feed\/posts\/([0-9a-f-]{36})$/i);
  if(ownPostMatch&&req.method==="PATCH"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let b;try{b=await readJson(req)}catch{return fail("Format postingan tidak valid.");}
    const body=String(b.body||"").trim().slice(0,8000);if(!body)return fail("Isi postingan wajib diisi.");
    const rows=await sql`UPDATE feed_posts SET body=${body},updated_at=now() WHERE id=${ownPostMatch[1]} AND owner_id=${user.sub} AND status='published' RETURNING id,body,updated_at`;
    if(!rows.length)return fail("Postingan tidak ditemukan atau bukan milik akunmu.",404);
    return json({ok:true,data:rows[0]});
  }
  if(ownPostMatch&&req.method==="DELETE"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`UPDATE feed_posts SET status='removed',updated_at=now() WHERE id=${ownPostMatch[1]} AND owner_id=${user.sub} AND status='published' RETURNING id`;
    if(!rows.length)return fail("Postingan tidak ditemukan atau bukan milik akunmu.",404);
    return json({ok:true,data:{removed:true,id:rows[0].id}});
  }
  const postLikeMatch = path.match(/^\/api\/feed\/posts\/([0-9a-f-]{36})\/like$/i);
  if(postLikeMatch && req.method==="POST"){
    const user=await me(); if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const exists=await sql`SELECT id,owner_id FROM feed_posts WHERE id=${postLikeMatch[1]} AND status='published' LIMIT 1`;
    if(!exists.length)return fail("Postingan tidak ditemukan.",404);
    if(exists[0].owner_id!==user.sub&&await isBlocked(user.sub,exists[0].owner_id))return fail("Postingan tidak tersedia.",404);
    const prior=await sql`DELETE FROM feed_post_likes WHERE post_id=${postLikeMatch[1]} AND user_id=${user.sub} RETURNING post_id`;
    if(!prior.length)await sql`INSERT INTO feed_post_likes(post_id,user_id) VALUES(${postLikeMatch[1]},${user.sub}) ON CONFLICT DO NOTHING`;
    if(!prior.length&&exists[0].owner_id!==user.sub&&await notificationEnabled(sql,exists[0].owner_id,"likes"))await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${exists[0].owner_id},'post_like','Postinganmu mendapat suka baru','Seseorang menyukai postinganmu.','post',${postLikeMatch[1]})`;
    const count=await sql`SELECT COUNT(*)::int AS like_count FROM feed_post_likes WHERE post_id=${postLikeMatch[1]}`;
    return json({ok:true,data:{liked:!prior.length,like_count:count[0].like_count}});
  }
  const postCommentsMatch = path.match(/^\/api\/feed\/posts\/([0-9a-f-]{36})\/comments$/i);
  if(postCommentsMatch && req.method==="GET"){
    const viewer=await me();
    const owner=await sql`SELECT owner_id FROM feed_posts WHERE id=${postCommentsMatch[1]} AND status='published' LIMIT 1`;
    if(!owner.length)return fail("Postingan tidak ditemukan.",404);
    if(viewer&&owner[0].owner_id!==viewer.sub&&await isBlocked(viewer.sub,owner[0].owner_id))return fail("Postingan tidak tersedia.",404);
    const rows=await sql`SELECT c.id,c.user_id,c.body,c.created_at,u.full_name,up.avatar_url FROM feed_post_comments c JOIN users u ON u.id=c.user_id LEFT JOIN user_profiles up ON up.user_id=u.id WHERE c.post_id=${postCommentsMatch[1]} ORDER BY c.created_at ASC LIMIT 100`;
    const data=await Promise.all(rows.map(async row=>({...row,avatar_url:await avatarReadUrl(env,row.avatar_url)})));
    return json({ok:true,data});
  }
  if(postCommentsMatch && req.method==="POST"){
    const user=await me(); if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let b;try{b=await readJson(req)}catch{return fail("Format komentar tidak valid.");}
    const body=String(b.body||"").trim().slice(0,2000);if(!body)return fail("Komentar tidak boleh kosong.");
    const exists=await sql`SELECT id,owner_id FROM feed_posts WHERE id=${postCommentsMatch[1]} AND status='published' LIMIT 1`;
    if(!exists.length)return fail("Postingan tidak ditemukan.",404);
    if(exists[0].owner_id!==user.sub&&await isBlocked(user.sub,exists[0].owner_id))return fail("Postingan tidak tersedia.",404);
    const recentDuplicate=await sql`SELECT id FROM feed_post_comments WHERE post_id=${postCommentsMatch[1]} AND user_id=${user.sub} AND lower(trim(body))=lower(${body}) AND created_at>now()-interval '60 seconds' LIMIT 1`;
    if(recentDuplicate.length)return fail("Komentar yang sama baru saja dikirim. Tunggu sebentar sebelum mengirim ulang.",409);
    const recentVolume=await sql`SELECT COUNT(*)::int AS total FROM feed_post_comments WHERE user_id=${user.sub} AND created_at>now()-interval '1 minute'`;
    if(Number(recentVolume[0]?.total||0)>=10)return fail("Terlalu banyak komentar dalam waktu singkat. Coba lagi sebentar.",429);
    const rows=await sql`INSERT INTO feed_post_comments(post_id,user_id,body) VALUES(${postCommentsMatch[1]},${user.sub},${body}) RETURNING id,body,created_at`;
    if(exists[0].owner_id!==user.sub&&await notificationEnabled(sql,exists[0].owner_id,"comments"))await sql`INSERT INTO notifications(user_id,type,title,body,reference_type,reference_id) VALUES(${exists[0].owner_id},'post_comment','Komentar baru pada postinganmu','Seseorang mengomentari postinganmu.','post',${postCommentsMatch[1]})`;
    return json({ok:true,data:rows[0]},201);
  }
  const conversationStart = path.match(/^\/api\/feed\/posts\/([0-9a-f-]{36})\/conversation$/i);
  if (conversationStart && req.method === "POST") {
    const user = await me(); if (!user) return fail("Silakan masuk terlebih dahulu.",401);
    const posts = await sql`SELECT id,owner_id FROM feed_posts WHERE id=${conversationStart[1]} AND status='published' LIMIT 1`;
    if (!posts.length) return fail("Postingan tidak ditemukan.",404);
    const owner = posts[0].owner_id;
    if (owner===user.sub) return fail("Kamu tidak dapat memulai chat dengan akun sendiri.",409);
    const low = owner < user.sub ? owner : user.sub, high = owner < user.sub ? user.sub : owner;
    const rows = await sql`INSERT INTO direct_conversations(user_low_id,user_high_id)
      VALUES(${low},${high}) ON CONFLICT(user_low_id,user_high_id)
      DO UPDATE SET updated_at=now()
      RETURNING id,user_low_id,user_high_id`;
    return json({ok:true,data:{...rows[0],owner_id:owner}},201);
  }
  if (path === "/api/conversations" && req.method === "GET") {
    const user = await me(); if (!user) return fail("Silakan masuk terlebih dahulu.",401);
    const rows = await sql`SELECT c.id,c.updated_at,
      CASE WHEN c.user_low_id=${user.sub} THEN c.user_high_id ELSE c.user_low_id END AS other_user_id,
      u.full_name AS other_user_name,
      (SELECT body FROM direct_messages m WHERE m.conversation_id=c.id ORDER BY created_at DESC LIMIT 1) AS last_message,
      (SELECT created_at FROM direct_messages m WHERE m.conversation_id=c.id ORDER BY created_at DESC LIMIT 1) AS last_message_at
      FROM direct_conversations c JOIN users u ON u.id=CASE WHEN c.user_low_id=${user.sub} THEN c.user_high_id ELSE c.user_low_id END
      WHERE c.user_low_id=${user.sub} OR c.user_high_id=${user.sub}
      ORDER BY c.updated_at DESC LIMIT 100`;
    return json({ok:true,data:rows});
  }
  const messagesMatch = path.match(/^\/api\/conversations\/([0-9a-f-]{36})\/messages$/i);
  if (messagesMatch && req.method === "GET") {
    const user = await me(); if (!user) return fail("Silakan masuk terlebih dahulu.",401);
    const c = await sql`SELECT id FROM direct_conversations WHERE id=${messagesMatch[1]} AND (user_low_id=${user.sub} OR user_high_id=${user.sub}) LIMIT 1`;
    if (!c.length) return fail("Percakapan tidak ditemukan.",404);
    await sql`UPDATE direct_messages SET read_at=now() WHERE conversation_id=${c[0].id} AND sender_id<>${user.sub} AND read_at IS NULL`;
    const rows = await sql`SELECT m.id,m.sender_id,m.body,m.created_at,m.read_at,u.full_name AS sender_name
      FROM direct_messages m JOIN users u ON u.id=m.sender_id
      WHERE m.conversation_id=${c[0].id} ORDER BY m.created_at ASC LIMIT 200`;
    return json({ok:true,data:rows});
  }
  if (messagesMatch && req.method === "POST") {
    const user = await me(); if (!user) return fail("Silakan masuk terlebih dahulu.",401);
    let b; try { b=await readJson(req); } catch { return fail("Format pesan tidak valid."); }
    const body=String(b.body||"").trim().slice(0,4000);
    if (!body) return fail("Pesan tidak boleh kosong.");
    const c=await sql`SELECT id FROM direct_conversations WHERE id=${messagesMatch[1]} AND (user_low_id=${user.sub} OR user_high_id=${user.sub}) LIMIT 1`;
    if (!c.length) return fail("Percakapan tidak ditemukan.",404);
    const rows=await sql`INSERT INTO direct_messages(conversation_id,sender_id,body) VALUES(${c[0].id},${user.sub},${body}) RETURNING id,sender_id,body,created_at,read_at`;
    await sql`UPDATE direct_conversations SET updated_at=now() WHERE id=${c[0].id}`;
    return json({ok:true,data:rows[0]},201);
  }
  if (path === "/api/post-notifications" && req.method === "GET") {
    const user=await me(); if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`SELECT p.id AS post_id,p.created_at,r.read_at,u.full_name AS owner_name,p.post_type,p.body
      FROM feed_posts p JOIN users u ON u.id=p.owner_id
      JOIN users recipient ON recipient.id=${user.sub}
      LEFT JOIN post_notification_reads r ON r.post_id=p.id AND r.user_id=${user.sub}
      WHERE p.owner_id<>${user.sub} AND p.status='published' AND p.created_at>=recipient.created_at
      ORDER BY p.created_at DESC LIMIT 50`;
    return json({ok:true,data:rows});
  }
  if(path==="/api/post-notifications/read-all" && req.method==="PATCH"){
    const user=await me(); if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`INSERT INTO post_notification_reads(user_id,post_id)
      SELECT ${user.sub},p.id FROM feed_posts p JOIN users recipient ON recipient.id=${user.sub}
      WHERE p.owner_id<>${user.sub} AND p.status='published' AND p.created_at>=recipient.created_at
      ON CONFLICT(user_id,post_id) DO UPDATE SET read_at=now()
      RETURNING post_id`;
    return json({ok:true,data:{marked_count:rows.length}});
  }
  const readPostNotification=path.match(/^\/api\/post-notifications\/([0-9a-f-]{36})\/read$/i);
  if(readPostNotification && req.method==="PATCH"){
    const user=await me(); if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`INSERT INTO post_notification_reads(user_id,post_id)
      SELECT ${user.sub},p.id FROM feed_posts p
      WHERE p.id=${readPostNotification[1]} AND p.owner_id<>${user.sub} AND p.status='published'
      ON CONFLICT(user_id,post_id) DO UPDATE SET read_at=now()
      RETURNING post_id,read_at`;
    if(!rows.length)return fail("Notifikasi tidak ditemukan.",404);
    return json({ok:true,data:{id:rows[0].post_id,read_at:rows[0].read_at}});
  }
  const reportPost=path.match(/^\/api\/feed\/posts\/([0-9a-f-]{36})\/report$/i);
  if(reportPost&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let b;try{b=await readJson(req)}catch{return fail("Format laporan tidak valid.");}
    const reason=["spam","scam","harassment","fake_account","inappropriate","other"].includes(b.reason)?b.reason:"";
    const details=String(b.details||"").trim().slice(0,1500);
    if(!reason)return fail("Pilih alasan laporan yang tersedia.");
    const post=await sql`SELECT id,owner_id,body FROM feed_posts WHERE id=${reportPost[1]} AND status='published' LIMIT 1`;
    if(!post.length)return fail("Postingan tidak ditemukan.",404);
    if(post[0].owner_id===user.sub)return fail("Kamu tidak dapat melaporkan postingan sendiri.",400);
    if(await isBlocked(user.sub,post[0].owner_id))return fail("Postingan tidak tersedia.",404);
    const duplicate=await sql`SELECT id FROM user_reports WHERE reporter_id=${user.sub} AND reported_post_id=${post[0].id} AND status IN ('open','reviewing') LIMIT 1`;
    if(duplicate.length)return fail("Postingan ini sudah kamu laporkan dan sedang ditinjau.",409);
    const rows=await sql`INSERT INTO user_reports(reporter_id,reported_user_id,reported_post_id,reason,details,reference_url)
      VALUES(${user.sub},${post[0].owner_id},${post[0].id},${reason},${details},${"/index.html?post="+post[0].id}) RETURNING id,status,created_at`;
    return json({ok:true,data:rows[0]},201);
  }
  // Saved posts: private to the signed-in owner.
  if(path==="/api/feed/saved"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`SELECT p.id,p.owner_id,p.post_type,p.category,p.city,p.address,p.body,p.wage_amount_idr,p.wage_negotiable,p.skill_name,p.media_url,p.media_type,p.created_at,s.collection_id,u.full_name,u.username,u.is_verified,up.avatar_url,
      (SELECT COUNT(*)::int FROM feed_post_likes l WHERE l.post_id=p.id) AS like_count,
      (SELECT COUNT(*)::int FROM feed_post_comments cm WHERE cm.post_id=p.id) AS comment_count
      FROM saved_feed_posts s JOIN feed_posts p ON p.id=s.post_id JOIN users u ON u.id=p.owner_id LEFT JOIN user_profiles up ON up.user_id=u.id
      WHERE s.user_id=${user.sub} AND p.status='published'
        AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE (b.blocker_id=${user.sub} AND b.blocked_id=p.owner_id) OR (b.blocker_id=p.owner_id AND b.blocked_id=${user.sub}))
      ORDER BY s.created_at DESC LIMIT 200`;
    return json({ok:true,data:await Promise.all(rows.map(async p=>({...p,is_saved:true,avatar_url:await avatarReadUrl(env,p.avatar_url),media_url:p.media_url?await avatarReadUrl(env,p.media_url):null,media_thumbnail_url:p.media_url?await avatarReadUrl(env,p.media_url+".thumb.jpg"):null})))});
  }
  const savePost=path.match(/^\/api\/feed\/posts\/([0-9a-f-]{36})\/save$/i);
  if(savePost&&(req.method==="POST"||req.method==="DELETE")){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const post=await sql`SELECT id,owner_id FROM feed_posts WHERE id=${savePost[1]} AND status='published' LIMIT 1`;
    if(!post.length)return fail("Postingan tidak ditemukan.",404);
    if(post[0].owner_id!==user.sub&&await isBlocked(user.sub,post[0].owner_id))return fail("Postingan tidak tersedia.",404);
    if(req.method==="POST")await sql`INSERT INTO saved_feed_posts(user_id,post_id) VALUES(${user.sub},${post[0].id}) ON CONFLICT DO NOTHING`;
    else await sql`DELETE FROM saved_feed_posts WHERE user_id=${user.sub} AND post_id=${post[0].id}`;
    return json({ok:true,data:{saved:req.method==="POST"}});
  }
  // Drafts are private and can be edited or removed only by their owner.
  if(path==="/api/feed/drafts"&&req.method==="GET"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`SELECT id,post_type,category,city,address,body,wage_amount_idr,wage_negotiable,skill_name,media_key,media_type,created_at,updated_at
      FROM feed_post_drafts WHERE owner_id=${user.sub} ORDER BY updated_at DESC LIMIT 50`;
    return json({ok:true,data:rows});
  }
  if(path==="/api/feed/drafts"&&req.method==="POST"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    let b;try{b=await readJson(req)}catch{return fail("Data draf tidak valid.");}
    const type=String(b.post_type||"");
    if(!["job","service","skill","info"].includes(type))return fail("Jenis postingan tidak valid.");
    const id=String(b.id||"");
    if(id&&!/^[0-9a-f-]{36}$/i.test(id))return fail("Draf tidak valid.");
    const category=["offline","online"].includes(String(b.category||""))?String(b.category):null;
    const city=String(b.city||"").trim().slice(0,100)||null,address=String(b.address||"").trim().slice(0,250)||null;
    const body=String(b.body||"").slice(0,8000),skill=String(b.skill_name||"").trim().slice(0,100)||null;
    const negotiable=b.wage_negotiable===true;
    const wage=negotiable||b.wage_amount_idr==null||b.wage_amount_idr===""?null:Number(b.wage_amount_idr);
    if(wage!==null&&(!Number.isSafeInteger(wage)||wage<0||wage>1000000000000))return fail("Nominal upah tidak valid.");
    const mediaKey=String(b.media_key||"").trim()||null,mediaType=String(b.media_type||"").trim()||null;
    if(mediaKey&&(!mediaKey.startsWith("feed-media/"+user.sub+"/")||mediaKey.includes("..")||!["image","video"].includes(mediaType)))return fail("Media draf tidak valid atau bukan milik akunmu.");
    if(!mediaKey&&mediaType)return fail("Data media draf tidak lengkap.");
    if(id){
      const rows=await sql`UPDATE feed_post_drafts SET post_type=${type},category=${category},city=${city},address=${address},body=${body},wage_amount_idr=${wage},wage_negotiable=${negotiable},skill_name=${skill},media_key=${mediaKey},media_type=${mediaType},updated_at=now()
        WHERE id=${id} AND owner_id=${user.sub} RETURNING id,updated_at`;
      if(!rows.length)return fail("Draf tidak ditemukan.",404);
      return json({ok:true,data:rows[0]});
    }
    const rows=await sql`INSERT INTO feed_post_drafts(owner_id,post_type,category,city,address,body,wage_amount_idr,wage_negotiable,skill_name,media_key,media_type)
      VALUES(${user.sub},${type},${category},${city},${address},${body},${wage},${negotiable},${skill},${mediaKey},${mediaType}) RETURNING id,updated_at`;
    return json({ok:true,data:rows[0]},201);
  }
  const draftId=path.match(/^\/api\/feed\/drafts\/([0-9a-f-]{36})$/i);
  if(draftId&&req.method==="DELETE"){
    const user=await me();if(!user)return fail("Silakan masuk terlebih dahulu.",401);
    const rows=await sql`DELETE FROM feed_post_drafts WHERE id=${draftId[1]} AND owner_id=${user.sub} RETURNING media_key`;
    if(!rows.length)return fail("Draf tidak ditemukan.",404);
    if(rows[0].media_key&&url.searchParams.get("keep_media")!=="1"){const used=await sql`SELECT 1 FROM feed_post_drafts WHERE media_key=${rows[0].media_key} UNION ALL SELECT 1 FROM feed_posts WHERE media_url=${rows[0].media_key} LIMIT 1`;if(!used.length){try{await storageDelete(env,rows[0].media_key);await storageDelete(env,rows[0].media_key+".thumb.jpg")}catch(err){console.error("Draft media cleanup failed",err?.message||"unknown")}}}
    return json({ok:true,data:{deleted:true}});
  }
  return null;
}
