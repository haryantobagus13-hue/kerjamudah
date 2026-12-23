const base=(process.env.API_BASE||"https://kerjamudah-api-test.haryantobagus13.workers.dev").replace(/\/$/,"");
const origin=process.env.PREVIEW_ORIGIN||"https://feat-social-purple-redesign.kerjamudah.pages.dev";
function assert(ok,message){if(!ok)throw new Error(message)}
async function request(path,options={}){const r=await fetch(base+path,{...options,headers:{origin,...(options.headers||{})}});const data=await r.json().catch(()=>null);return {r,data}}
const health=await request("/api/health");
assert(health.r.ok&&health.data?.ok===true,"TEST API health check failed.");
assert(health.data.environment==="test","Refusing to test a non-TEST API environment.");
assert(health.r.headers.get("access-control-allow-origin")===origin,"TEST API CORS does not allow the social redesign preview.");
console.log("PASS isolated TEST API health and preview CORS.");
const feed=await request("/api/feed?post_type=info");
assert(feed.r.ok&&feed.data?.ok===true&&Array.isArray(feed.data.data),"Information feed endpoint failed: HTTP "+feed.r.status+" "+JSON.stringify(feed.data));
console.log("PASS information feed endpoint.");
const firstFeedPage=await request("/api/feed?limit=1");
assert(firstFeedPage.r.ok&&firstFeedPage.data?.ok&&Array.isArray(firstFeedPage.data.data),"Feed cursor first page failed.");
if(firstFeedPage.data.data.length){
 const last=firstFeedPage.data.data[firstFeedPage.data.data.length-1];
 const nextFeedPage=await request("/api/feed?limit=1&before="+encodeURIComponent(last.created_at)+"&before_id="+encodeURIComponent(last.id));
 assert(nextFeedPage.r.ok&&nextFeedPage.data?.ok&&Array.isArray(nextFeedPage.data.data),"Feed cursor next page failed.");
 assert(!nextFeedPage.data.data.some(row=>row.id===last.id),"Feed cursor repeated the last post from the previous page.");
}
console.log("PASS feed cursor pagination.");
const feedLoadStarted=Date.now();
const concurrentFeed=await Promise.all(Array.from({length:8},()=>request("/api/feed?limit=10")));
assert(concurrentFeed.every(item=>item.r.ok&&item.data?.ok&&Array.isArray(item.data.data)),"Concurrent feed smoke test failed.");
console.log("PASS 8 concurrent feed requests in "+(Date.now()-feedLoadStarted)+" ms.");
const jobCategories=await request("/api/job-categories");
const jobs=await request("/api/jobs");
const serviceCategories=await request("/api/categories");
const services=await request("/api/services");
assert(jobCategories.r.ok&&jobCategories.data?.ok&&Array.isArray(jobCategories.data.data),"Public job categories endpoint failed.");
assert(jobs.r.ok&&jobs.data?.ok&&Array.isArray(jobs.data.data),"Public jobs endpoint failed.");
assert(serviceCategories.r.ok&&serviceCategories.data?.ok&&Array.isArray(serviceCategories.data.data),"Public service categories endpoint failed.");
assert(services.r.ok&&services.data?.ok&&Array.isArray(services.data.data),"Public services endpoint failed.");
if(jobs.data.data.length){
 const detail=await request("/api/jobs/"+jobs.data.data[0].id);
 assert(detail.r.ok&&detail.data?.ok&&detail.data.data?.id===jobs.data.data[0].id,"Public job detail endpoint failed.");
}
console.log("PASS public job/service categories, job list/detail and service catalog endpoints.");
const email=process.env.ADMIN_TEST_EMAIL,password=process.env.ADMIN_TEST_PASSWORD;
if(email&&password){
 const login=await request("/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password})});
 assert(login.r.ok&&login.data?.ok&&login.data.data?.token,"Admin QA login failed: HTTP "+login.r.status+" "+JSON.stringify(login.data));
 const token=login.data.data.token,refreshToken=login.data.data.refresh_token,auth={authorization:"Bearer "+token};
 try {
 const wsUrl=base.replace(/^https:/i,"wss:").replace(/^http:/i,"ws:")+"/api/chat/realtime";
 const realtimeSocket=new WebSocket(wsUrl,["km-chat-v1","bearer."+token]);
 const realtimeReady=await new Promise((resolve,reject)=>{
  const timeout=setTimeout(()=>{realtimeSocket.close();reject(new Error("Chat realtime handshake timed out."))},10000);
  realtimeSocket.addEventListener("message",event=>{clearTimeout(timeout);try{resolve(JSON.parse(event.data))}catch{reject(new Error("Chat realtime sent invalid JSON."))}},{once:true});
  realtimeSocket.addEventListener("error",()=>{clearTimeout(timeout);reject(new Error("Chat realtime WebSocket connection failed."))},{once:true});
 });
 assert(realtimeSocket.protocol==="km-chat-v1","Chat realtime did not negotiate the expected WebSocket protocol.");
 assert(realtimeReady?.type==="ready"&&realtimeReady.connected===true,"Chat realtime did not confirm a ready connection.");
  const selfPresence=await request("/api/chat/presence/"+encodeURIComponent(login.data.data.user.id),{headers:auth});
  assert(selfPresence.r.ok&&selfPresence.data?.ok&&selfPresence.data.data?.online===true,"Connected chat socket must report the current account as online.");
  console.log("PASS authenticated live presence reports an active WebSocket.");
 realtimeSocket.close(1000,"QA complete");
 console.log("PASS authenticated chat realtime WebSocket handshake and ready event.");
 const mediaInit=await request("/api/feed/media/multipart",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_type:"image/jpeg",size:1024*1024})});
 assert(mediaInit.r.status===201&&mediaInit.data?.ok&&mediaInit.data.data?.upload_id&&mediaInit.data.data?.media_key,"Direct multipart upload initialization failed: HTTP "+mediaInit.r.status+" "+JSON.stringify(mediaInit.data));
 const mediaSession=mediaInit.data.data;
 const signedPart=await request("/api/feed/media/sign-part",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_key:mediaSession.media_key,upload_id:mediaSession.upload_id,part_number:1})});
 assert(signedPart.r.ok&&signedPart.data?.ok&&signedPart.data.data?.signed_url,"Multipart part signing failed.");
 const partUpload=await fetch(signedPart.data.data.signed_url,{method:"PUT",headers:{"content-type":"application/octet-stream"},body:Buffer.alloc(1024*1024,0x61)});
 assert(partUpload.ok,"Direct upload to TEST Object Storage failed: HTTP "+partUpload.status);
 const listedParts=await request("/api/feed/media/list-parts",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_key:mediaSession.media_key,upload_id:mediaSession.upload_id})});
 if(!(listedParts.r.ok&&listedParts.data?.ok&&listedParts.data.data?.length===1&&listedParts.data.data[0].part_number===1)){await request("/api/feed/media/abort",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_key:mediaSession.media_key,upload_id:mediaSession.upload_id})}).catch(()=>{});assert(false,"Listing uploaded multipart parts failed: HTTP "+listedParts.r.status+" "+JSON.stringify(listedParts.data));}
 const uploadedEtag=partUpload.headers.get("etag");
 if(!uploadedEtag||listedParts.data.data[0].etag!==uploadedEtag){await request("/api/feed/media/abort",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_key:mediaSession.media_key,upload_id:mediaSession.upload_id})}).catch(()=>{});assert(false,"Multipart ETag mismatch: upload response="+JSON.stringify(uploadedEtag)+" list parts="+JSON.stringify(listedParts.data.data[0]));}
 const completedMedia=await request("/api/feed/media/complete",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_key:mediaSession.media_key,upload_id:mediaSession.upload_id})});
 if(!(completedMedia.r.status===201&&completedMedia.data?.ok&&completedMedia.data.data?.media_key===mediaSession.media_key)){await request("/api/feed/media/abort",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_key:mediaSession.media_key,upload_id:mediaSession.upload_id})}).catch(()=>{});assert(false,"Completing direct multipart upload failed: HTTP "+completedMedia.r.status+" "+JSON.stringify(completedMedia.data));}
 // Upload a real thumbnail object as a child of the media key, then verify the feed returns a readable signed URL.
 const thumbnailBytes=Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAX/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABBQJ//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPwF//8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPwF//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAGPwJ//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPyF//9oADAMBAAIAAwAAAB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAwEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAgEBPxB//8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxB//9k=","base64");
 const thumbInit=await request("/api/feed/media/multipart",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_type:"image/jpeg",size:thumbnailBytes.length,parent_key:mediaSession.media_key})});
 assert(thumbInit.r.status===201&&thumbInit.data?.ok&&thumbInit.data.data?.media_key===mediaSession.media_key+".thumb.jpg","Thumbnail multipart initialization failed: "+JSON.stringify(thumbInit.data));
 const thumbSession=thumbInit.data.data;
 const thumbSigned=await request("/api/feed/media/sign-part",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_key:thumbSession.media_key,upload_id:thumbSession.upload_id,part_number:1})});
 assert(thumbSigned.r.ok&&thumbSigned.data?.ok&&thumbSigned.data.data?.signed_url,"Thumbnail part signing failed.");
 const thumbPut=await fetch(thumbSigned.data.data.signed_url,{method:"PUT",headers:{"content-type":"application/octet-stream"},body:thumbnailBytes});
 assert(thumbPut.ok&&thumbPut.headers.get("etag"),"Thumbnail Object Storage PUT failed: HTTP "+thumbPut.status);
 const thumbComplete=await request("/api/feed/media/complete",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_key:thumbSession.media_key,upload_id:thumbSession.upload_id})});
 assert(thumbComplete.r.status===201&&thumbComplete.data?.ok,"Thumbnail multipart completion failed.");
 const qaPost=await request("/api/feed/posts",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({post_type:"info",body:"QA thumbnail visibility check",media_key:mediaSession.media_key,media_type:"image"})});
 assert(qaPost.r.status===201&&qaPost.data?.ok&&qaPost.data.data?.id,"Creating temporary thumbnail QA post failed.");
 try {
  const visibleFeed=await request("/api/feed?post="+encodeURIComponent(qaPost.data.data.id),{headers:auth});
  const visiblePost=visibleFeed.data?.data?.[0];
  assert(visibleFeed.r.ok&&visibleFeed.data?.ok&&visiblePost?.media_thumbnail_url,"Feed did not return a thumbnail URL for the uploaded media.");
  const thumbRead=await fetch(visiblePost.media_thumbnail_url);
  assert(thumbRead.ok&&thumbRead.headers.get("content-type")?.includes("image/jpeg"),"Signed thumbnail URL cannot read the stored JPEG: HTTP "+thumbRead.status);
  const thumbReadBytes=Buffer.from(await thumbRead.arrayBuffer());
  assert(thumbReadBytes.length===thumbnailBytes.length,"Stored thumbnail bytes do not match the uploaded thumbnail.");
  console.log("PASS thumbnail multipart upload, completion, feed URL signing and Object Storage readback.");
 } finally {
  const removedPost=await request("/api/feed/posts/"+encodeURIComponent(qaPost.data.data.id),{method:"DELETE",headers:auth});
  assert(removedPost.r.ok&&removedPost.data?.ok,"Cleaning up temporary thumbnail QA post failed.");
 }
 const deletedMedia=await request("/api/feed/media",{method:"DELETE",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({media_key:mediaSession.media_key})});
 assert(deletedMedia.r.ok&&deletedMedia.data?.ok,"Cleaning up temporary TEST media and thumbnail failed.");
 console.log("PASS direct multipart Object Storage upload, signed part, resume/list parts, completion and cleanup.");

 const profile=await request("/api/profile",{headers:auth});
 assert(profile.r.ok&&profile.data?.ok&&profile.data.data?.id,"Authenticated TEST profile endpoint failed.");
 const id=profile.data.data.id;
 const chatLoadStarted=Date.now();
 const concurrentChats=await Promise.all(Array.from({length:8},()=>request("/api/conversations",{headers:auth})));
 assert(concurrentChats.every(item=>item.r.ok&&item.data?.ok&&Array.isArray(item.data.data)),"Concurrent conversation-list smoke test failed.");
 console.log("PASS 8 concurrent conversation-list requests in "+(Date.now()-chatLoadStarted)+" ms.");
 assert(Number.isInteger(profile.data.data.friend_count),"Profile API must return the total friend count.");
 assert(Number.isInteger(profile.data.data.incoming_friend_requests_count),"Profile API must return the incoming friend request count.");
 const followers=await request("/api/users/"+id+"/followers",{headers:auth});
 const following=await request("/api/users/"+id+"/following",{headers:auth});
 const friends=await request("/api/users/"+id+"/friends",{headers:auth});
 const incoming=await request("/api/friend-requests?type=incoming",{headers:auth});
 const outgoing=await request("/api/friend-requests?type=outgoing",{headers:auth});
 assert(followers.r.ok&&followers.data?.ok&&Array.isArray(followers.data.data),"Followers endpoint failed.");
 assert(following.r.ok&&following.data?.ok&&Array.isArray(following.data.data),"Following endpoint failed.");
 assert(friends.r.ok&&friends.data?.ok&&Array.isArray(friends.data.data),"Friends endpoint failed: HTTP "+friends.r.status+" "+JSON.stringify(friends.data));
 assert(incoming.r.ok&&incoming.data?.ok&&Array.isArray(incoming.data.data),"Incoming friend requests endpoint failed.");
 assert(outgoing.r.ok&&outgoing.data?.ok&&Array.isArray(outgoing.data.data),"Outgoing friend requests endpoint failed.");
 const blocked=await request("/api/blocked-users",{headers:auth});
 const reports=await request("/api/admin/reports?status=pending",{headers:auth});
 const verification=await request("/api/verification/me",{headers:auth});
 const verificationQueue=await request("/api/admin/verifications?status=pending",{headers:auth});
 const publicProfile=await request("/api/users/"+id+"/profile",{headers:auth});
 const savedPosts=await request("/api/feed/saved",{headers:auth});
 const drafts=await request("/api/feed/drafts",{headers:auth});
 const collections=await request("/api/saved-collections",{headers:auth});
 const notificationPreferences=await request("/api/notification-preferences",{headers:auth});
 const sessions=await request("/api/account/sessions",{headers:auth});
 const securityEvents=await request("/api/account/security-events",{headers:auth});
 const recommendations=await request("/api/recommendations",{headers:auth});
 const warnings=await request("/api/account/warnings",{headers:auth});
 assert(collections.r.ok&&collections.data?.ok&&Array.isArray(collections.data.data),"Saved collections endpoint failed.");
 assert(notificationPreferences.r.ok&&notificationPreferences.data?.ok&&typeof notificationPreferences.data.data?.messages==="boolean","Notification preferences endpoint failed.");
 assert(sessions.r.ok&&sessions.data?.ok&&Array.isArray(sessions.data.data),"Device sessions endpoint failed.");
 const currentSession=sessions.data.data.find(session=>session.current===true);
 assert(currentSession?.expires_at,"Current device session must include an expiry.");
 assert(Date.parse(currentSession.expires_at)>Date.now(),"Current device session must have a future expiry.");
 assert(typeof currentSession.device_label==="string"&&currentSession.device_label.trim().length>0,"Current device session must record a device label.");
 assert(securityEvents.r.ok&&securityEvents.data?.ok&&Array.isArray(securityEvents.data.data),"Security event history endpoint failed.");
 assert(recommendations.r.ok&&recommendations.data?.ok&&Array.isArray(recommendations.data.data),"Personalized recommendations endpoint failed.");
 assert(warnings.r.ok&&warnings.data?.ok&&Array.isArray(warnings.data.data),"Account warnings endpoint failed.");
 const preferenceValues=notificationPreferences.data.data;
 const savedPreferences=await request("/api/notification-preferences",{method:"PUT",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({likes:preferenceValues.likes,comments:preferenceValues.comments,messages:preferenceValues.messages,friend_requests:preferenceValues.friend_requests,follows:preferenceValues.follows,system_updates:preferenceValues.system_updates})});
 assert(savedPreferences.r.ok&&savedPreferences.data?.ok,"Saving existing notification preferences failed.");
 const collectionName="qa-check-"+Date.now();
 const createdCollection=await request("/api/saved-collections",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({name:collectionName})});
 assert(createdCollection.r.status===201&&createdCollection.data?.ok&&createdCollection.data.data?.id,"Creating a saved-post collection failed.");
 const removedCollection=await request("/api/saved-collections/"+createdCollection.data.data.id,{method:"DELETE",headers:auth});
 assert(removedCollection.r.ok&&removedCollection.data?.ok,"Removing the temporary QA collection failed.");
 const fakeConversation="00000000-0000-4000-8000-000000000001",fakePost="00000000-0000-4000-8000-000000000002";
 const pinned=await request("/api/conversations/"+fakeConversation+"/pinned",{headers:auth});
 const messageSearch=await request("/api/conversations/"+fakeConversation+"/search?q=halo",{headers:auth});
 const postAnalytics=await request("/api/posts/"+fakePost+"/analytics",{headers:auth});
 const postView=await request("/api/posts/"+fakePost+"/view",{method:"POST",headers:{...auth,"content-type":"application/json"},body:"{}"});
 const hideMissingPost=await request("/api/admin/posts/"+fakePost+"/hide",{method:"POST",headers:{...auth,"content-type":"application/json"},body:"{}"});
 const warnMissingUser=await request("/api/admin/users/"+fakePost+"/warn",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({reason:"Uji endpoint tanpa target nyata"})});
 assert(pinned.r.ok&&pinned.data?.ok&&Array.isArray(pinned.data.data),"Pinned messages endpoint failed.");
 assert(messageSearch.r.status===404,"Searching a missing conversation must return 404.");
 assert(postAnalytics.r.status===404,"Analytics must not expose a post that does not belong to this account.");
 assert(postView.r.ok&&postView.data?.ok&&postView.data.data?.counted===false,"Missing post view must not be counted.");
 assert(hideMissingPost.r.status===404,"Moderation hide endpoint must reject a missing post.");
 assert(warnMissingUser.r.status===404,"Moderation warning endpoint must reject a missing user.");
 const accountExport=await request("/api/account/export",{headers:auth});
 const deletionRequest=await request("/api/account/deletion-request",{headers:auth});
 const deletionQueue=await request("/api/admin/account-deletions?status=pending",{headers:auth});
 assert(savedPosts.r.ok&&savedPosts.data?.ok&&Array.isArray(savedPosts.data.data),"Saved posts endpoint failed.");
 assert(drafts.r.ok&&drafts.data?.ok&&Array.isArray(drafts.data.data),"Post drafts endpoint failed.");
 assert(accountExport.r.ok&&accountExport.data?.ok&&accountExport.data.data?.account?.id===id,"Account data export endpoint failed.");
 assert(deletionRequest.r.ok&&deletionRequest.data?.ok,"Account deletion request status endpoint failed.");
 assert(deletionQueue.r.ok&&deletionQueue.data?.ok&&Array.isArray(deletionQueue.data.data),"Admin account deletion queue endpoint failed.");
 assert(blocked.r.ok&&blocked.data?.ok&&Array.isArray(blocked.data.data),"Blocked-user list endpoint failed.");
 assert(reports.r.ok&&reports.data?.ok&&Array.isArray(reports.data.data),"Admin report queue endpoint failed.");
 assert(verification.r.ok&&verification.data?.ok&&typeof verification.data.data?.is_verified==="boolean","User verification status endpoint failed.");
 assert(verificationQueue.r.ok&&verificationQueue.data?.ok&&Array.isArray(verificationQueue.data.data),"Admin verification queue endpoint failed.");
 assert(publicProfile.r.ok&&publicProfile.data?.ok&&typeof publicProfile.data.data?.is_verified==="boolean","Public profile verification badge field is missing.");
 assert(!("email" in publicProfile.data.data)&&!("phone" in publicProfile.data.data),"Public profile exposes private contact details.");
 const invalidVerification=await request("/api/verification-requests",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({verification_type:"personal",legal_name:""})});
 assert(invalidVerification.r.status===400,"Invalid verification request must be rejected without creating a request.");
 const selfReport=await request("/api/users/"+id+"/report",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({reason:"spam",details:""})});
 assert(selfReport.r.status===400,"Self-report must be rejected without writing a report.");
 const selfFollow=await request("/api/users/"+id+"/follow",{method:"POST",headers:{...auth,"content-type":"application/json"},body:"{}"});
 const selfFriend=await request("/api/users/"+id+"/friend-request",{method:"POST",headers:{...auth,"content-type":"application/json"},body:"{}"});
 assert(selfFollow.r.status===400,"Self-follow must be rejected without writing a relationship.");
 assert(selfFriend.r.status===400,"Self friend request must be rejected without writing a relationship.");
 const invalidDraft=await request("/api/feed/drafts",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({post_type:"unknown"})});
 const invalidDeletion=await request("/api/account/deletion-request",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({reason:"uji tanpa kata sandi"})});
 const missingPostReport=await request("/api/feed/posts/00000000-0000-4000-8000-000000000000/report",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({reason:"spam"})});
 assert(invalidDraft.r.status===400,"Invalid draft type must be rejected without writing a draft.");
 assert(invalidDeletion.r.status===400,"Account deletion must require password confirmation.");
 assert(missingPostReport.r.status===404,"Reporting a missing post must not create a report.");
 const oldCv=await request("/api/cv",{headers:auth});
 assert(oldCv.r.status===404,"Dedicated CV endpoint must be removed.");
 console.log("PASS authenticated profile, friends, followers/following, requests, blocks/reports, verification, saved posts and collections, notification preferences, expiring device sessions/security events, recommendations, warnings, chat search/pins, post analytics, moderation guards, drafts, account export/deletion status, admin queues, self-action guards and removed CV API.");
 } finally {
  const logout=await request("/api/auth/logout",{method:"POST",headers:{...auth,"content-type":"application/json"},body:JSON.stringify({refresh_token:refreshToken})});
  assert(logout.r.ok&&logout.data?.ok,"Admin QA session logout failed.");
 }
}else{
 console.log("SKIP authenticated API checks: ADMIN_TEST_EMAIL/ADMIN_TEST_PASSWORD secrets are not configured.");
}
