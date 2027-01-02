/* Stallion Registry nearby discovery. Browser coordinates are used only in memory.
   No network request, analytics payload, cookie or local storage contains the user's position. */
(function () {
  "use strict";
  const $=id=>document.getElementById(id);
  const use=$("sr-near-use"), choose=$("sr-near-choose"), picker=$("sr-near-picker"),
    select=$("sr-near-location"), status=$("sr-near-status"), result=$("sr-near-results"),
    title=$("sr-near-title"), context=$("sr-near-context"), note=$("sr-near-note"),
    list=$("sr-near-list"), more=$("sr-near-more"), expand=$("sr-near-expand"),
    back=$("sr-near-back"), all=$("sr-near-full"), close=$("sr-near-clear"), world=$("sr-near-world");
  if(!use||!choose||!picker||!select||!status||!result||!title||!list||
     typeof stallions==="undefined"||typeof farms==="undefined"||typeof SR_FARM_LOCALITIES==="undefined")return;
  const locales=SR_FARM_LOCALITIES, norm=v=>String(v||"").trim().toLowerCase();
  const farmKey=(n,r)=>norm(n)+"||"+norm(r);
  const geo=new Map();
  const farmMap=new Map(farms.map(f=>[farmKey(f.name,f.region),f]));
  locales.forEach((loc,i)=>loc.farms.forEach(f=>geo.set(farmKey(f,loc.region),{...loc,index:i})));
  const regions=[...new Set(stallions.map(s=>s.region))].sort((a,b)=>a.localeCompare(b));
  const candidates=stallions.map((s,idx)=>({s,idx,loc:geo.get(farmKey(s.farm,s.region)),farm:farmMap.get(farmKey(s.farm,s.region))}))
    .filter(({s})=>{
      // Reference/historical/pending entries stay in the complete directory, not the nearby nomination discovery.
      if(["pending","reference"].includes(s.profileVerification)||s.region==="United Arab Emirates")return false;
      if(/deceased|died|pensioned|not standing|under verification|regional reference|export status/i.test(String(s.bt||"")))return false;
      if(s.farm==="Haras La Quebrada")return false; // roster status not confirmed
      return (/\d/.test(String(s.fee||""))||/private/i.test(String(s.fee||"")))&&!/^Verify with farm/i.test(String(s.fee||""));
    });
  function option(parent,value,label){const o=document.createElement("option");o.value=value;o.textContent=label;parent.append(o)}
  // Both region and town are supported, including unmapped country-level farms.
  regions.forEach(region=>{
    const group=document.createElement("optgroup");group.label=region;
    option(group,"country:"+region,"All "+region);
    locales.map((loc,i)=>({loc,i})).filter(x=>x.loc.region===region)
      .sort((a,b)=>a.loc.label.localeCompare(b.loc.label))
      .forEach(({loc,i})=>option(group,"town:"+i,loc.label));
    select.append(group);
  });
  let state=null, requestID=0, pageSize=6;
  const rad=x=>x*Math.PI/180;
  function kmDistance(a,b){
    const y=rad(b.lat-a.lat),x=rad(b.lon-a.lon);
    const h=Math.sin(y/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(x/2)**2;
    return 6371.0088*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
  }
  function sorted(origin){
    return candidates.filter(x=>x.loc).map(x=>({...x,km:kmDistance(origin,x.loc)}))
      .sort((a,b)=>a.km-b.km||Number(b.s.profileVerification==="verified")-Number(a.s.profileVerification==="verified")||a.s.name.localeCompare(b.s.name));
  }
  // UK and US use miles; other manually chosen markets use km. Browser locale is fallback.
  const unitsFor=region=>region?(/United States|England/.test(region)?"mi":"km"):/^en-(US|GB)\b/i.test(navigator.language||"")?"mi":"km";
  const kmTo=(km,unit)=>unit==="mi"?km/1.609344:km;
  const unitTo=(d,unit)=>unit==="mi"?d*1.609344:d;
  const displayDistance=(km,unit)=>{
    const v=kmTo(km,unit);
    return v<5?"Within ~5 "+unit:"~"+(Math.round(v/5)*5).toLocaleString()+" "+unit;
  };
  const writeStatus=(message)=>{status.textContent=message;status.hidden=!message};
  function showPicker(show=true, focus=false){
    picker.hidden=!show;choose.setAttribute("aria-expanded",String(show));if(show&&focus)select.focus();
  }
  function clearStatus(){writeStatus("");use.disabled=false;use.removeAttribute("aria-busy")}
  function invalidateRequest(){requestID++;clearStatus()}
  const radiusSteps=[50,100,250,500,1000,2500,5000,10000,20000];
  function startDistance(origin,label,region,accuracy){
    const unit=unitsFor(region);const rows=sorted(origin);
    const closest=rows.length?kmTo(rows[0].km,unit):0;
    // A small radius first, unless none are within it; one clearly labeled nearest cluster.
    const radius=radiusSteps.find(r=>r>=Math.max(50,closest+0.01))||20000;
    state={kind:"distance",origin,label,region,unit,rows,radius,initialRadius:radius,innerRadius:0,limit:pageSize,accuracy:accuracy||0};
    render(true);
  }
  function startCountry(region){
    const rows=candidates.filter(x=>x.s.region===region).sort((a,b)=>
      Number(b.s.profileVerification==="verified")-Number(a.s.profileVerification==="verified")||
      (a.loc?.label||a.farm?.location||"").localeCompare(b.loc?.label||b.farm?.location||"")||a.s.name.localeCompare(b.s.name));
    state={kind:"country",region,rows,limit:pageSize};render(true);
  }
  function rowNode(row){
    const article=document.createElement("article");article.className="sr-near-entry";
    const main=document.createElement("div");const a=document.createElement("a");
    const path=typeof getRecordProfileUrl==="function"?getRecordProfileUrl(row.s):"";
    a.className="sr-near-sire";a.textContent=row.s.name;
    a.href=path||"/?region="+encodeURIComponent(row.s.region)+"&stallion="+encodeURIComponent(row.s.name)+"#directory";
    const p=document.createElement("p");p.className="sr-near-farm";
    p.textContent=row.s.farm+" · "+(row.loc?.label||row.farm?.location||row.s.region)+(row.loc?" · "+row.s.region:"");
    main.append(a,p);article.append(main);
    if(state.kind==="distance"){
      const d=document.createElement("span");d.className="sr-near-distance";d.textContent=displayDistance(row.km,state.unit);article.append(d);
    }
    return article;
  }
  function nextSearchRadius(){
    if(!state||state.kind!=="distance")return null;
    const farther=state.rows.find(x=>kmTo(x.km,state.unit)>state.radius+.001);
    return farther?radiusSteps.find(r=>r>state.radius&&r>=kmTo(farther.km,state.unit))||null:null;
  }
  function render(focus=false){
    if(!state)return;
    const distance=state.kind==="distance";
    const visible=distance?state.rows.filter(x=>x.km<=unitTo(state.radius,state.unit)+.001&&(!state.innerRadius||x.km>unitTo(state.innerRadius,state.unit)+.001)):state.rows;
    result.hidden=false;list.replaceChildren();
    title.textContent=distance?(state.innerRadius?"More stallions farther afield":"Nearest listed stallions"):"Stallions in "+state.region;
    const closest=distance&&state.rows.length?kmTo(state.rows[0].km,state.unit):null;
    const shown=Math.min(state.limit,visible.length);
    if(distance){
      context.textContent=state.label+" · "+shown+" of "+visible.length+(state.innerRadius?" between ~"+state.innerRadius.toLocaleString()+" and "+state.radius.toLocaleString()+" "+state.unit:" within ~"+state.radius.toLocaleString()+" "+state.unit);
      note.textContent=(state.innerRadius?"Additional results beyond the previous search area. ":closest!==null&&closest>50?"No mapped listings within 50 "+state.unit+". Showing the nearest mapped breeding area. ":"Sorted by approximate distance to farm localities. ")+(state.accuracy>50000?"Your browser reported a broad location; choose a locality for a more useful result.":"");
    }else{
      context.textContent=shown+" of "+visible.length+" eligible listed stallions";
      note.textContent="Choose a breeding locality to sort by distance. Listings are not a confirmation of current availability.";
    }
    visible.slice(0,state.limit).forEach(row=>list.append(rowNode(row)));
    if(!visible.length){const p=document.createElement("p");p.className="sr-near-empty";p.textContent=distance?"No mapped stallion listings in this area. Expand your search or choose a breeding country.":"No currently eligible discovery listings in this market. The full directory includes research and reference records.";list.append(p)}
    more.hidden=visible.length<=state.limit;more.textContent=distance?"Show more nearby":"Show more in "+state.region;
    const nextRadius=distance?nextSearchRadius():null;
    expand.hidden=!distance||!nextRadius;back.hidden=!distance||!state.innerRadius;
    expand.textContent=nextRadius?"Expand to "+nextRadius.toLocaleString()+" "+state.unit:"Expand search area";
    all.textContent=distance?"Explore worldwide":"View full "+state.region+" directory";
    all.href=distance?"/stallion-directory":"/stallion-directory#"+state.region.toLowerCase().replace(/[^a-z0-9]+/g,"-");
    if(focus){title.focus({preventScroll:true});result.scrollIntoView({behavior:"smooth",block:"nearest"})}
  }
  use.addEventListener("click",()=>{
    const id=++requestID;use.disabled=true;use.setAttribute("aria-busy","true");
    writeStatus("Allow location access to discover the closest listed stallions. Your location is used in this browser only.");
    if(!navigator.geolocation){if(id===requestID){clearStatus();writeStatus("Location access is not available. Choose a breeding location instead.");showPicker(true,true)}return}
    function fail(err){
      if(id!==requestID)return;clearStatus();
      const message=err?.code===1?"Location access was not allowed. Choose a breeding location instead.":"We couldn't determine your location. Choose a breeding location instead.";
      writeStatus(message);showPicker(true,true);
    }
    try{
      navigator.geolocation.getCurrentPosition(pos=>{
        if(id!==requestID)return;const lat=Number(pos.coords.latitude),lon=Number(pos.coords.longitude);
        if(!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180){fail();return}
        clearStatus();showPicker(false);
        startDistance({lat,lon},"From your location",null,Number(pos.coords.accuracy)||0);
      },fail,{enableHighAccuracy:false,timeout:11000,maximumAge:0});
    }catch(error){fail(error)}
  });
  choose.addEventListener("click",()=>{invalidateRequest();showPicker(picker.hidden,true)});
  picker.addEventListener("submit",event=>{
    event.preventDefault();invalidateRequest();let value=select.value;
    if(value.startsWith("town:")){
      const loc=locales[Number(value.slice(5))];if(loc)startDistance(loc,loc.label,loc.region,0);
    }else if(value.startsWith("country:")){
      const region=value.slice(8);if(regions.includes(region))startCountry(region);
    }
  });
  more.addEventListener("click",()=>{if(state){state.limit+=pageSize;render(false);if(more.hidden)title.focus({preventScroll:true})}});
  expand.addEventListener("click",()=>{if(!state||state.kind!=="distance")return;const next=nextSearchRadius();if(next){state.innerRadius=state.radius;state.radius=next;state.limit=pageSize;render(true)}});
  back.addEventListener("click",()=>{if(state?.kind==="distance"){state.innerRadius=0;state.radius=state.initialRadius;state.limit=pageSize;render(true)}});
  close.addEventListener("click",()=>{invalidateRequest();state=null;result.hidden=true;list.replaceChildren();use.focus()});
  world?.addEventListener("click",event=>{if(typeof browseRegion==="function"){event.preventDefault();browseRegion("ALL")}});
})();
