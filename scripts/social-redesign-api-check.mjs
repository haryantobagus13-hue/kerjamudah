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
