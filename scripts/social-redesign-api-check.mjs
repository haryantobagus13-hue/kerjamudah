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
const email=process.env.ADMIN_TEST_EMAIL,password=process.env.ADMIN_TEST_PASSWORD;
if(email&&password){
 const login=await request("/api/auth/login",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password})});
 assert(login.r.ok&&login.data?.ok&&login.data.data?.token,"Admin QA login failed.");
 const token=login.data.data.token,auth={authorization:"Bearer "+token};
 const profile=await request("/api/profile",{headers:auth});
 assert(profile.r.ok&&profile.data?.ok&&profile.data.data?.id,"Authenticated TEST profile endpoint failed.");
 const id=profile.data.data.id;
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
 const oldCv=await request("/api/cv",{headers:auth});
 assert(oldCv.r.status===404,"Dedicated CV endpoint must be removed.");
 console.log("PASS authenticated profile, friends, followers/following, incoming/outgoing requests, blocked-user list, admin reports, user verification and admin verification queue, self-action guards and removed CV API.");
}else{
 console.log("SKIP authenticated API checks: ADMIN_TEST_EMAIL/ADMIN_TEST_PASSWORD secrets are not configured.");
}
